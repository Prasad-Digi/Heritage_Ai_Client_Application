import os
import json
import time
import threading
import numpy as np
import traceback
import cv2
from pathlib import Path
from datetime import datetime
from typing import Dict, List, Optional, Tuple

from visai_common.evidence_utils import (
    generate_event_id,
    save_evidence_video,
    save_evidence_image,
    create_frame_buffer
)
from visai_common.websocket_handler import create_websocket_handler


# These can be overridden from environment variables.
# If backend says "Category not found", set these env values to the real Category _id values from Mongo.
BLACKLISTED_USER_CAT = os.getenv("BLACKLISTED_USER_CAT", "8152e851-2d51-4628-b230-eaf7241b67ea")
CAMERA_SPECIFIC_CAT  = os.getenv("CAMERA_SPECIFIC_CAT", "f5996e19-37ec-4403-aa49-0560c1b66cb3")
ALLOWED_USER_CAT     = os.getenv("ALLOWED_USER_CAT", "a1b2c3d4-e5f6-7890-abcd-ef1234567890")

# Color constants for bounding boxes (BGR format for OpenCV)
COLOR_GREEN = (0, 255, 0)      # Allowed persons
COLOR_RED = (0, 0, 255)        # Unauthorized / Unknown
COLOR_YELLOW = (0, 255, 255)   # Blacklisted
COLOR_ZONE = (0, 0, 255)       # Restricted zone (red)


class UnauthorizedAccessDetector:

    def __init__(
        self,
        camera_id: str,
        camera_name: str,
        org_id: str,
        location: str,
        log_dir: str = "./unauthorized_access_logs",
        blacklisted_employees: List[Dict] = None,
        allowed_employees: List[Dict] = None,
        unauthorized_zone: Dict[str, float] = None,
        video_duration_sec: float = 10.0,
        fps_capture: float = 12.0,
        alert_cooldown: float = 60.0,
        allowed_presence_cooldown: float = 5.0,
    ):
        self.camera_id = camera_id
        self.camera_name = camera_name
        self.org_id = org_id
        self.location = location

        base = Path(log_dir)
        self.log_dir = base if base.name == camera_id else (base / camera_id)
        self.evidence_dir = self.log_dir / "evidence"
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        self.json_log_path = self.log_dir / f"unauthorized_access_{camera_id}.json"
        self.json_lock = threading.Lock()

        # WebSocket handler
        self.ws_handler = create_websocket_handler()
        if not self.ws_handler:
            print(f"[UNAUTH] WARNING: No WebSocket handler available")
        else:
            print(f"[UNAUTH] WebSocket handler initialized")

        # Parse employee lists
        self.blacklisted_employees = {}
        for emp in (blacklisted_employees or []):
            if isinstance(emp, dict):
                code = emp.get("employee_code") or emp.get("code") or emp.get("id")
                name = emp.get("employee_name") or emp.get("employeeName") or emp.get("name")
            elif isinstance(emp, str):
                code = emp
                name = emp
            else:
                continue
            if code:
                self.blacklisted_employees[str(code)] = name or str(code)
                if name and name != code:
                    self.blacklisted_employees[str(name)] = name

        # Store raw allowed_employees for flexible matching
        self._raw_allowed_employees = allowed_employees or []
        self.allowed_employees = {}
        self.allowed_employee_names = {}
        if allowed_employees:
            for emp in allowed_employees:
                code = emp.get("employee_code") or emp.get("code")
                name = emp.get("employee_name") or emp.get("name") or code
                if code:
                    self.allowed_employees[str(code)] = name
                    if name and name != code:
                        self.allowed_employees[str(name)] = name
                if name:
                    self.allowed_employee_names[str(name)] = emp

        print(f"[UNAUTH] Blacklisted employees: {list(self.blacklisted_employees.keys())}")
        print(f"[UNAUTH] Allowed employees (raw): {self._raw_allowed_employees}")
        print(f"[UNAUTH] Allowed employees (parsed codes): {list(self.allowed_employees.keys())}")
        print(f"[UNAUTH] Allowed employee names: {list(self.allowed_employee_names.keys())}")

        # Zone and buffer setup
        self.unauthorized_zone = unauthorized_zone or {"x1": 0.0, "y1": 0.0, "x2": .75, "y2": 1}
        self.fps_capture = float(fps_capture)
        self.video_duration_sec = float(video_duration_sec)
        self.frame_buffer = create_frame_buffer(self.video_duration_sec, self.fps_capture)
        self.alert_cooldown = float(alert_cooldown)
        self.allowed_presence_cooldown = float(allowed_presence_cooldown)
        self.last_alert_time = {}
        self.last_allowed_update_time = {}

        print(f"[UNAUTH] Initialized cam={self.camera_id} name={self.camera_name} loc={self.location}")

    # ================================================================
    # NORMALIZATION HELPERS
    # ================================================================
    def _normalize(self, text: str) -> str:
        """Normalize text for flexible matching."""
        if text is None:
            return ""
        return str(text).strip().upper().replace("  ", " ").replace("\t", " ")

    def _is_employee_blacklisted(self, employee_code: str) -> bool:
        """Check if employee is blacklisted."""
        return str(employee_code) in self.blacklisted_employees

    def _is_employee_allowed(self, employee_code: str, employee_name: str = "") -> bool:
        """Check if employee is in allowed list with NORMALIZED flexible matching."""
        if not self._raw_allowed_employees:
            return False  # STRICT: No allowed list = no one is allowed

        norm_code = self._normalize(employee_code)
        norm_name = self._normalize(employee_name)

        for emp in self._raw_allowed_employees:
            allowed_code = self._normalize(emp.get("employee_code") or emp.get("code") or "")
            allowed_name = self._normalize(emp.get("employee_name") or emp.get("name") or "")

            if norm_code and allowed_code and norm_code == allowed_code:
                return True
            if norm_name and allowed_name and norm_name == allowed_name:
                return True
            if norm_code and allowed_name and norm_code == allowed_name:
                return True
            if norm_name and allowed_code and norm_name == allowed_code:
                return True
            if norm_code and allowed_code:
                if norm_code in allowed_code or allowed_code in norm_code:
                    return True
            if norm_name and allowed_name:
                if norm_name in allowed_name or allowed_name in norm_name:
                    return True

        return False

    def _check_cooldown(self, employee_code: str, event_type: str) -> bool:
        """Check if enough time passed since last alert."""
        key = (str(employee_code), event_type)
        now = time.time()
        last = self.last_alert_time.get(key, 0.0)
        if now - last >= self.alert_cooldown:
            self.last_alert_time[key] = now
            return True
        return False

    def _check_allowed_cooldown(self, employee_code: str) -> bool:
        """Throttle allowed-person updates."""
        key = str(employee_code)
        now = time.time()
        last = self.last_allowed_update_time.get(key, 0.0)
        if now - last >= self.allowed_presence_cooldown:
            self.last_allowed_update_time[key] = now
            return True
        return False

    def _get_tracking_bboxes_for_person(
        self,
        target_code: str,
        target_name: str = "",
    ) -> List[Optional[List]]:
        """Extract per-frame bounding boxes for a specific person from buffer history.

        Walks through the stored per-frame detection metadata and collects
        the bbox for the matching person on each frame. Enables true per-frame
        face tracking in the evidence video instead of a static box.

        Matching is done by employee_code (primary) or employee_name (fallback).
        """
        if not hasattr(self, "_frame_detections"):
            return []

        bboxes = []
        target_code_norm = self._normalize(target_code)
        target_name_norm = self._normalize(target_name)

        for frame_dets in self._frame_detections:
            matched_bbox = None
            for det in frame_dets:
                det_code = self._normalize(
                    det.get("employee_code") or det.get("name") or ""
                )
                det_name = self._normalize(
                    det.get("employee_name") or det.get("name") or ""
                )
                det_bbox = det.get("bbox")

                if det_code and target_code_norm and det_code == target_code_norm:
                    matched_bbox = det_bbox
                    break
                if det_name and target_name_norm and det_name == target_name_norm:
                    matched_bbox = det_bbox
                    break

            bboxes.append(matched_bbox)

        return bboxes

    def _interpolate_bboxes(self, bboxes: List[Optional[List]]) -> List[Optional[List]]:
        """Fill None gaps in bbox tracking by carrying last known bbox forward.

        This prevents flickering when the detector misses a frame or two.
        """
        if not bboxes or all(b is None for b in bboxes):
            return bboxes

        result = list(bboxes)
        n = len(result)
        last_known = None

        for i in range(n):
            if result[i] is not None:
                last_known = result[i]
            elif last_known is not None:
                result[i] = last_known

        return result

    def _log_event(self, event: Dict):
        """Write event to JSON log file."""
        with self.json_lock:
            with open(self.json_log_path, "a") as f:
                f.write(json.dumps(event) + "\n")
        print(f"[UNAUTH] Event logged to {self.json_log_path}")

    def _is_point_in_zone(self, point: Tuple[float, float], frame_shape: Tuple[int, int]) -> bool:
        """Check if point is inside unauthorized zone."""
        if not self.unauthorized_zone:
            return False
        h, w = frame_shape
        x, y = point
        xn, yn = x / float(w), y / float(h)
        z = self.unauthorized_zone
        return (float(z["x1"]) <= xn <= float(z["x2"])) and (float(z["y1"]) <= yn <= float(z["y2"]))

    def buffer_frame(self, frame: np.ndarray, detections: List[Dict] = None):
        """Add frame to circular buffer, optionally with per-frame detection bboxes.

        Args:
            frame: The video frame.
            detections: Optional list of detection dicts for this frame.
                        Each dict should have keys: "bbox", "employee_code",
                        "employee_name", "confidence", "is_recognized".
                        This enables per-frame face tracking in evidence video.
        """
        if frame is not None:
            self.frame_buffer.append(frame.copy())

        # Store per-frame detection metadata for tracking
        if not hasattr(self, "_frame_detections"):
            self._frame_detections = []
        if detections is not None:
            self._frame_detections.append(detections)
        else:
            self._frame_detections.append([])

        # Keep detection buffer in sync with frame buffer (circular)
        max_len = getattr(self.frame_buffer, "maxlen", None)
        if max_len and len(self._frame_detections) > max_len:
            self._frame_detections.pop(0)

    # ================================================================
    # Draw zone overlay on frame using OpenCV
    # ================================================================
    def _draw_zone_overlay(self, frame: np.ndarray) -> np.ndarray:
        """Draw the restricted zone as a red rectangle with label on the frame."""
        if frame is None or not self.unauthorized_zone:
            return frame

        h, w = frame.shape[:2]
        z = self.unauthorized_zone

        # Convert normalized coordinates to pixel coordinates
        x1 = int(float(z.get("x1", 0.0)) * w)
        y1 = int(float(z.get("y1", 0.0)) * h)
        x2 = int(float(z.get("x2", 0.75)) * w)
        y2 = int(float(z.get("y2", 1)) * h)

        # Ensure proper ordering
        x1, x2 = min(x1, x2), max(x1, x2)
        y1, y2 = min(y1, y2), max(y1, y2)

        overlay = frame.copy()

        # Draw semi-transparent red fill
        cv2.rectangle(overlay, (x1, y1), (x2, y2), COLOR_ZONE, -1)
        alpha = 0.2
        cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0, frame)

        # Draw red border (thicker)
        cv2.rectangle(frame, (x1, y1), (x2, y2), COLOR_ZONE, 3)

        # Draw label at top-left of zone
        label = "RESTRICTED ZONE"
        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = 0.7
        thickness = 2
        (text_w, text_h), _ = cv2.getTextSize(label, font, font_scale, thickness)

        # Background for text
        cv2.rectangle(frame, (x1, y1 - text_h - 10), (x1 + text_w + 10, y1), COLOR_ZONE, -1)
        cv2.putText(frame, label, (x1 + 5, y1 - 5), font, font_scale, (255, 255, 255), thickness)

        return frame

    # ================================================================
    # Draw person bounding box with correct color
    # ================================================================
    def _draw_person_bbox(
        self,
        frame: np.ndarray,
        bbox: List,
        label: str,
        confidence: float,
        color: Tuple[int, int, int],
    ) -> np.ndarray:
        """Draw person bounding box with label and confidence using OpenCV."""
        if frame is None or not bbox or len(bbox) != 4:
            return frame

        h, w = frame.shape[:2]
        x1, y1, x2, y2 = [int(v) for v in bbox]

        # Clamp to frame bounds
        x1 = max(0, min(x1, w - 1))
        y1 = max(0, min(y1, h - 1))
        x2 = max(0, min(x2, w - 1))
        y2 = max(0, min(y2, h - 1))

        # Draw bounding box
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

        # Draw label with background
        text = f"{label} {confidence:.2f}"
        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = 0.6
        thickness = 2
        (text_w, text_h), _ = cv2.getTextSize(text, font, font_scale, thickness)

        # Text background
        cv2.rectangle(frame, (x1, y1 - text_h - 8), (x1 + text_w + 8, y1), color, -1)
        cv2.putText(frame, text, (x1 + 4, y1 - 4), font, font_scale, (255, 255, 255), thickness)

        return frame

    # ================================================================
    # Draw status banner at top of frame
    # ================================================================
    def _draw_status_banner(
        self,
        frame: np.ndarray,
        status_text: str,
        color: Tuple[int, int, int],
    ) -> np.ndarray:
        """Draw a status banner at the top of the frame showing the event type."""
        if frame is None:
            return frame

        h, w = frame.shape[:2]
        banner_height = 40

        # Draw banner background
        overlay = frame.copy()
        cv2.rectangle(overlay, (0, 0), (w, banner_height), color, -1)
        alpha = 0.85
        cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0, frame)

        # Draw status text
        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = 0.8
        thickness = 2
        (text_w, text_h), _ = cv2.getTextSize(status_text, font, font_scale, thickness)
        text_x = (w - text_w) // 2
        text_y = (banner_height + text_h) // 2 - 3
        cv2.putText(frame, status_text, (text_x, text_y), font, font_scale, (255, 255, 255), thickness)

        return frame

    # ================================================================
    # Prepare evidence frame with ALL overlays
    # ================================================================
    def _prepare_evidence_frame(
        self,
        frame: np.ndarray,
        bbox: List,
        label: str,
        confidence: float,
        color: Tuple[int, int, int],
    ) -> np.ndarray:
        """Create evidence frame with zone overlay + person bbox + label."""
        if frame is None:
            return None

        # Make a copy to avoid modifying original
        evidence_frame = frame.copy()

        # Step 1: Draw restricted zone (always red, always present)
        evidence_frame = self._draw_zone_overlay(evidence_frame)

        # Step 2: Draw person bounding box with correct color
        evidence_frame = self._draw_person_bbox(
            evidence_frame, bbox, label, confidence, color
        )

        return evidence_frame

    # ================================================================
    # CORRECTED: Save evidence video with per-frame person tracking
    # ================================================================
    def _save_evidence_video(
        self,
        tag: str,
        event_type: str,
        employee_code: str = "",
        employee_name: str = "",
        confidence: float = 0.85,
        color: Tuple[int, int, int] = COLOR_RED,
        fps: float = None,
    ) -> Optional[str]:
        """Save evidence video with zone overlay + tracked person bbox + label + status banner.

        Uses per-frame detection metadata to draw a moving bounding box that
        follows the person naturally through the video footage.
        Also draws a status banner at the top indicating the event type.
        """
        if fps is None:
            fps = self.fps_capture

        if not self.frame_buffer or len(self.frame_buffer) == 0:
            print(f"[UNAUTH] No frames in buffer for video evidence")
            return None

        # Determine label and color based on event type
        if event_type == "allowed":
            label = employee_name or "Allowed"
            display_color = COLOR_GREEN
            status_banner = f"✓ ALLOWED ACCESS: {label}"
        elif event_type == "blacklisted":
            label = employee_name or "Blacklisted"
            display_color = COLOR_YELLOW
            status_banner = f"⚠ BLACKLISTED: {label}"
        elif event_type == "unauthorized":
            label = employee_name or "Unknown"
            display_color = COLOR_RED
            status_banner = f"✗ UNAUTHORIZED ACCESS: {label}"
        else:
            label = employee_name or "Unknown"
            display_color = color
            status_banner = f"ALERT: {label}"

        # Get per-frame bboxes for this person with interpolation
        tracking_bboxes = self._interpolate_bboxes(
            self._get_tracking_bboxes_for_person(employee_code, employee_name)
        )

        # Generate filename
        ts = datetime.now().strftime("%Y%m%d_%H%M%S_%f")[:-3]
        safe_tag = str(tag).replace(" ", "_").replace("/", "_")
        filename = f"{event_type}_{safe_tag}_{ts}.mp4"
        filepath = self.evidence_dir / filename

        try:
            # Get frame dimensions from first frame
            first_frame = self.frame_buffer[0]
            if first_frame is None:
                return None
            h, w = first_frame.shape[:2]

            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(str(filepath), fourcc, fps, (w, h))

            # Write frames with zone + tracked person bbox + status banner
            frame_count = 0
            for i, raw_frame in enumerate(self.frame_buffer):
                if raw_frame is None:
                    continue

                # Ensure frame size matches
                if raw_frame.shape[:2] != (h, w):
                    raw_frame = cv2.resize(raw_frame, (w, h))

                # Start with a clean copy
                frame_out = raw_frame.copy()

                # Step 1: Draw zone overlay (static, always present)
                frame_out = self._draw_zone_overlay(frame_out)

                # Step 2: Draw person bbox for THIS frame (tracked, moves naturally)
                if i < len(tracking_bboxes) and tracking_bboxes[i] is not None:
                    frame_out = self._draw_person_bbox(
                        frame_out,
                        tracking_bboxes[i],
                        label,
                        confidence,
                        display_color,
                    )

                # Step 3: Draw status banner at top (always visible)
                frame_out = self._draw_status_banner(frame_out, status_banner, display_color)

                writer.write(frame_out)
                frame_count += 1

            writer.release()
            duration = frame_count / fps if fps > 0 else 0
            print(f"[UNAUTH] Evidence video saved: {filepath} ({frame_count} frames, {duration:.1f}s @ {fps}fps)")
            return str(filepath)

        except Exception as e:
            print(f"[UNAUTH] Failed to save evidence video: {e}")
            traceback.print_exc()
            return None

    # ================================================================
    # Save evidence image with overlays drawn by us
    # ================================================================
    def _save_evidence_image_with_overlays(
        self,
        frame: np.ndarray,
        bbox: List,
        label: str,
        confidence: float,
        color: Tuple[int, int, int],
        tag: str,
        event_type: str,
    ) -> Optional[str]:
        """Save evidence image with zone + bbox overlays pre-drawn."""
        if frame is None:
            return None

        # Prepare frame with overlays
        evidence_frame = self._prepare_evidence_frame(frame, bbox, label, confidence, color)

        # Add status banner to image too
        if event_type == "allowed":
            status_banner = f"ALLOWED ACCESS: {label}"
        elif event_type == "blacklisted":
            status_banner = f"BLACKLISTED: {label}"
        elif event_type == "unauthorized":
            status_banner = f"UNAUTHORIZED ACCESS: {label}"
        else:
            status_banner = f"ALERT: {label}"
        evidence_frame = self._draw_status_banner(evidence_frame, status_banner, color)

        # Generate filename
        ts = datetime.now().strftime("%Y%m%d_%H%M%S_%f")[:-3]
        safe_tag = str(tag).replace(" ", "_").replace("/", "_")
        filename = f"{event_type}_{safe_tag}_{ts}.jpg"
        filepath = self.evidence_dir / filename

        try:
            cv2.imwrite(str(filepath), evidence_frame)
            print(f"[UNAUTH] Evidence image saved: {filepath}")
            return str(filepath)
        except Exception as e:
            print(f"[UNAUTH] Failed to save evidence image: {e}")
            return None

    # ================================================================
    # Send person status update to UI/dashboard
    # ================================================================
    def _send_person_status_update(
        self,
        employee_code: str,
        employee_name: str,
        status: str,
        bbox: List,
        confidence: float,
        image_path: Optional[str] = None,
        zone_entered: bool = False,
    ):
        """Send a non-alert status update to dashboard so UI always updates."""
        if not self.ws_handler:
            return

        ts_ms = int(time.time() * 1000)

        if hasattr(self.ws_handler, 'send_person_status_update'):
            try:
                self.ws_handler.send_person_status_update(
                    camera_id=self.camera_id,
                    employee_code=employee_code,
                    employee_name=employee_name,
                    status=status,
                    bbox=bbox,
                    confidence=confidence,
                    timestamp=ts_ms,
                    zone=self.unauthorized_zone,
                    zone_entered=zone_entered,
                )
                print(f"[UNAUTH] Sent person status update via send_person_status_update")
                return
            except Exception as e:
                print(f"[UNAUTH] send_person_status_update failed: {e}")

        if hasattr(self.ws_handler, 'send_frame_metadata'):
            try:
                self.ws_handler.send_frame_metadata(
                    camera_id=self.camera_id,
                    detections=[{
                        "employee_code": employee_code,
                        "employee_name": employee_name,
                        "status": status,
                        "bbox": bbox,
                        "confidence": confidence,
                        "zone_entered": zone_entered,
                    }],
                    zone=self.unauthorized_zone,
                )
                print(f"[UNAUTH] Sent frame metadata update")
                return
            except Exception as e:
                print(f"[UNAUTH] send_frame_metadata failed: {e}")

        if image_path and hasattr(self.ws_handler, 'upload_and_send_image_evidence'):
            try:
                self.ws_handler.upload_and_send_image_evidence(
                    f"{self.camera_id}_{employee_code}_{status}_{ts_ms}",
                    image_path
                )
                print(f"[UNAUTH] Sent image evidence for status={status} to trigger UI")
            except Exception as e:
                print(f"[UNAUTH] Image evidence upload failed: {e}")

    # ================================================================
    # Handle allowed person (GREEN bbox, NO incident)
    # ================================================================
    def _handle_allowed_person(
        self,
        frame: np.ndarray,
        employee_code: str,
        employee_name: str,
        bbox: List,
        confidence: float,
        frame_shape: Tuple[int, int],
        is_in_zone: bool,
    ) -> Optional[Dict]:
        """Handle allowed person: GREEN bbox, save evidence, log JSON, update UI.
        NO unauthorized incident. NO red alert.
        """
        if not self._check_allowed_cooldown(employee_code):
            return None

        print(f"[UNAUTH] ========================================")
        print(f"[UNAUTH] ALLOWED PERSON DETECTED")
        print(f"[UNAUTH] Employee: {employee_name} ({employee_code})")
        print(f"[UNAUTH] In zone: {is_in_zone}")
        print(f"[UNAUTH] ========================================")

        ts_ms = int(time.time() * 1000)
        event_id = generate_event_id("AP", self.camera_id)

        # Step 1: Save evidence image with GREEN bbox + zone overlay
        print(f"[UNAUTH] Saving allowed-person evidence image (GREEN)...")
        image_path = self._save_evidence_image_with_overlays(
            frame=frame,
            bbox=bbox,
            label=employee_name,
            confidence=confidence,
            color=COLOR_GREEN,
            tag=employee_code,
            event_type="allowed",
        )

        # Step 2: Save evidence video - with tracked person bbox + status banner
        video_path = None
        print(f"[UNAUTH] Saving allowed-person evidence video...")
        try:
            video_path = self._save_evidence_video(
                tag=employee_code,
                event_type="allowed",
                employee_code=employee_code,
                employee_name=employee_name,
                confidence=confidence,
                color=COLOR_GREEN,
                fps=self.fps_capture,
            )
            print(f"[UNAUTH] Allowed-person video saved: {video_path}")
        except Exception as e:
            print(f"[UNAUTH] Allowed-person video save failed: {e}")
            traceback.print_exc()

        # Step 3: Log to JSON (audit trail)
        event = {
            "camera_id": self.camera_id,
            "org_id": self.org_id,
            "location": self.location,
            "event_type": "authorized-access",
            "employee_name": employee_name,
            "employee_code": employee_code,
            "confidence": confidence,
            "timestamp": ts_ms,
            "datetime": datetime.fromtimestamp(ts_ms / 1000.0).isoformat(),
            "bbox": bbox,
            "zone_entered": is_in_zone,
            "zone": self.unauthorized_zone,
            "evidence_image": image_path,
            "evidence_video": video_path,
            "title": "authorized-access",
            "kind": "allowed_presence",
            "eventId": event_id,
            "categoryId": ALLOWED_USER_CAT,
            "status": "allowed",
            "bbox_color": "green",
        }
        self._log_event(event)

        # Step 4: Send UI/dashboard update (green overlay)
        self._send_person_status_update(
            employee_code=employee_code,
            employee_name=employee_name,
            status="allowed",
            bbox=bbox,
            confidence=confidence,
            image_path=image_path,
            zone_entered=is_in_zone,
        )

        print(f"[UNAUTH] SUCCESS: Allowed person logged | EventID: {event_id}")
        return event

    def check_attendance_events(
        self,
        frame: np.ndarray,
        detected_faces: List[Dict],
        frame_shape: Tuple[int, int],
    ) -> List[Dict]:
        """Check for unauthorized access events AND allowed person events."""

        print(f"[UNAUTH] Camera: {self.camera_id}")
        print(f"[UNAUTH] Recognized faces: {len(detected_faces)}")
        print(f"[UNAUTH] Blacklisted: {list(self.blacklisted_employees.keys())}")
        print(f"[UNAUTH] Allowed (raw): {self._raw_allowed_employees}")

        events: List[Dict] = []

        if frame is not None:
            self.buffer_frame(frame, detected_faces)

        for face_info in detected_faces:
            employee_code = str(face_info.get("employee_code") or face_info.get("name") or "")
            employee_name = str(face_info.get("employee_name") or face_info.get("name") or employee_code)
            bbox = face_info.get("bbox")
            confidence = float(face_info.get("confidence", 0.0))
            is_recognized = face_info.get("is_recognized", True)

            if not employee_code:
                print(f"[UNAUTH] Skipping employee with no code")
                continue

            print(f"[UNAUTH] Checking: code='{employee_code}' name='{employee_name}' recognized={is_recognized}")

            # === ZONE CHECK ===
            is_in_zone = False
            if self.unauthorized_zone and bbox and len(bbox) == 4:
                x1, y1, x2, y2 = bbox
                cx, cy = (float(x1 + x2) / 2.0, float(y1 + y2) / 2.0)
                is_in_zone = self._is_point_in_zone((cx, cy), frame_shape)

            # === AUTHORIZATION CHECK ===
            # CORRECTED LOGIC:
            # - If not recognized -> unknown (will be unauthorized)
            # - If recognized but NOT in allowed list -> unauthorized with their name
            # - If recognized AND in allowed list -> allowed (green)
            # - Blacklisted overrides everything (yellow)

            is_allowed = False
            if is_recognized:
                is_allowed = self._is_employee_allowed(employee_code, employee_name)
            else:
                is_allowed = False  # Unknown people are NOT allowed

            print(f"[UNAUTH] Authorization: is_allowed={is_allowed} (code='{employee_code}', name='{employee_name}')")

            # ===== CASE 1: BLACKLISTED (highest priority) =====
            if is_recognized and self._is_employee_blacklisted(employee_code):
                if self._check_cooldown(employee_code, "blacklisted_entry"):
                    print(f"[UNAUTH] ========================================")
                    print("### Detected blacklisted employee at time:", int(time.time()))
                    print(f"[UNAUTH] BLACKLISTED EMPLOYEE DETECTED!")
                    print(f"[UNAUTH] Employee: {employee_name} ({employee_code})")
                    print(f"[UNAUTH] Confidence: {confidence:.3f}")
                    print(f"[UNAUTH] ========================================")

                    event_id = generate_event_id("UA", self.camera_id)
                    ts_ms = int(time.time() * 1000)

                    # Save evidence image with YELLOW bbox + zone
                    print(f"[UNAUTH] Saving blacklisted evidence image (YELLOW)...")
                    image_path = self._save_evidence_image_with_overlays(
                        frame=frame,
                        bbox=bbox,
                        label=employee_name,
                        confidence=confidence,
                        color=COLOR_YELLOW,
                        tag=employee_code,
                        event_type="blacklisted",
                    )

                    # Save video - with tracked person bbox + status banner
                    print(f"[UNAUTH] Saving blacklisted evidence video...")
                    video_path = self._save_evidence_video(
                        tag=employee_code,
                        event_type="blacklisted",
                        employee_code=employee_code,
                        employee_name=employee_name,
                        confidence=confidence,
                        color=COLOR_YELLOW,
                        fps=self.fps_capture,
                    )

                    # Log event
                    print("### Sent json log at time:", int(time.time()))
                    event = {
                        "camera_id": self.camera_id,
                        "org_id": self.org_id,
                        "location": self.location,
                        "event_type": "unauthorized-access",
                        "employee_name": employee_name,
                        "employee_code": employee_code,
                        "confidence": confidence,
                        "timestamp": ts_ms,
                        "datetime": datetime.fromtimestamp(ts_ms / 1000.0).isoformat(),
                        "bbox": bbox,
                        "evidence_image": image_path,
                        "evidence_video": video_path,
                        "title": "unauthorized-access",
                        "kind": "blacklisted_entry",
                        "eventId": event_id,
                        "categoryId": BLACKLISTED_USER_CAT,
                        "bbox_color": "yellow",
                    }
                    self._log_event(event)

                    # WebSocket alert
                    print(f"[UNAUTH] Sending WebSocket incident alert...")
                    alert_sent = False
                    if self.ws_handler:
                        alert_sent = self.ws_handler.send_unauthorized_access_alert(
                            camera_id=self.camera_id,
                            started_at=int(ts_ms / 1000),
                            category_id=BLACKLISTED_USER_CAT,
                            event_id=event_id,
                            title="Unauthorized Access",
                            score=confidence,
                        )
                    print(f"[UNAUTH] WebSocket alert_sent={alert_sent} eventId={event_id}")

                    # Upload evidence only after alert is accepted for sending.
                    # A small delay prevents evidence from reaching backend before the Mongo record exists.
                    if alert_sent:
                        time.sleep(1.0)
                        if self.ws_handler and image_path:
                            self.ws_handler.upload_and_send_image_evidence(event_id, image_path)
                        if self.ws_handler and video_path:
                            self.ws_handler.upload_and_send_video_evidence_async(event_id, video_path)
                    else:
                        print(f"[UNAUTH] ERROR: Alert was not sent. Evidence remains local only for eventId={event_id}")

                    events.append(event)
                    print("### Sent video at time:", int(time.time()))
                    print(f"[UNAUTH] SUCCESS: Blacklisted event | EventID: {event_id}")

                continue

            # ===== CASE 2: ALLOWED PERSON (GREEN) =====
            # CORRECTED: Only trigger if explicitly in allowed list
            if is_recognized and is_allowed:
                allowed_event = self._handle_allowed_person(
                    frame=frame,
                    employee_code=employee_code,
                    employee_name=employee_name,
                    bbox=bbox,
                    confidence=confidence,
                    frame_shape=frame_shape,
                    is_in_zone=is_in_zone,
                )
                if allowed_event:
                    events.append(allowed_event)
                continue

            # ===== CASE 3: UNAUTHORIZED (RED) =====
            # CORRECTED LOGIC:
            # - Recognized but NOT in allowed list -> unauthorized with THEIR NAME (red)
            # - Unknown/unrecognized -> unauthorized with "Unknown" tag (red)
            # Both cases trigger if in zone (or if no zone defined)

            trigger_unauthorized = is_in_zone
            if not self.unauthorized_zone or self.unauthorized_zone == {"x1": 0.0, "y1": 0.0, "x2": 1.0, "y2": 1.0}:
                trigger_unauthorized = True

            if trigger_unauthorized:
                if self._check_cooldown(employee_code, "zone_entry"):
                    if is_recognized:
                        # CORRECTED: Recognized but NOT allowed -> show THEIR NAME, not "Unknown"
                        label = employee_name
                        kind = "unauthorized_entry"
                        display_name = employee_name
                    else:
                        # Unknown person
                        label = "Unknown"
                        kind = "unknown_entry"
                        display_name = "Unknown"

                    print(f"[UNAUTH] ========================================")
                    print("### Detected unauthorized at time:", int(time.time()))
                    print(f"[UNAUTH] UNAUTHORIZED DETECTED!")
                    print(f"[UNAUTH] Employee: {display_name} ({employee_code})")
                    print(f"[UNAUTH] Recognized: {is_recognized}, In zone: {is_in_zone}")
                    print(f"[UNAUTH] ========================================")

                    zone_event_id = generate_event_id("UA", self.camera_id)
                    zone_ts_ms = int(time.time() * 1000)

                    # Save evidence image with RED bbox + zone
                    print(f"[UNAUTH] Saving unauthorized evidence image (RED)...")
                    image_path = self._save_evidence_image_with_overlays(
                        frame=frame,
                        bbox=bbox,
                        label=display_name,
                        confidence=confidence,
                        color=COLOR_RED,
                        tag=employee_code,
                        event_type="unauthorized",
                    )

                    # Save video - with tracked person bbox + status banner
                    print(f"[UNAUTH] Saving unauthorized evidence video...")
                    video_path = self._save_evidence_video(
                        tag=employee_code,
                        event_type="unauthorized",
                        employee_code=employee_code,
                        employee_name=display_name,
                        confidence=confidence,
                        color=COLOR_RED,
                        fps=self.fps_capture,
                    )

                    # Log event
                    print("### Sent json log at time:", int(time.time()))
                    event = {
                        "camera_id": self.camera_id,
                        "org_id": self.org_id,
                        "location": self.location,
                        "event_type": "unauthorized-access",
                        "employee_name": display_name,
                        "employee_code": employee_code if is_recognized else "UNKNOWN",
                        "confidence": confidence,
                        "timestamp": zone_ts_ms,
                        "datetime": datetime.fromtimestamp(zone_ts_ms / 1000.0).isoformat(),
                        "bbox": bbox,
                        "zone_entered": self.unauthorized_zone,
                        "evidence_image": image_path,
                        "evidence_video": video_path,
                        "title": "unauthorized-access",
                        "kind": kind,
                        "eventId": zone_event_id,
                        "categoryId": CAMERA_SPECIFIC_CAT,
                        "is_recognized": is_recognized,
                        "bbox_color": "red",
                    }
                    self._log_event(event)

                    # WebSocket alert
                    print(f"[UNAUTH] Sending unauthorized WebSocket alert...")
                    alert_sent = False
                    if self.ws_handler:
                        alert_sent = self.ws_handler.send_unauthorized_access_alert(
                            camera_id=self.camera_id,
                            started_at=int(zone_ts_ms / 1000),
                            category_id=CAMERA_SPECIFIC_CAT,
                            event_id=zone_event_id,
                            title="Unauthorized Access",
                            score=confidence,
                        )
                    print(f"[UNAUTH] WebSocket alert_sent={alert_sent} eventId={zone_event_id}")

                    # Upload evidence only after alert is accepted for sending.
                    # A small delay prevents evidence from reaching backend before the Mongo record exists.
                    if alert_sent:
                        time.sleep(1.0)
                        if self.ws_handler and image_path:
                            self.ws_handler.upload_and_send_image_evidence(zone_event_id, image_path)
                        if self.ws_handler and video_path:
                            self.ws_handler.upload_and_send_video_evidence_async(zone_event_id, video_path)
                    else:
                        print(f"[UNAUTH] ERROR: Alert was not sent. Evidence remains local only for eventId={zone_event_id}")

                    events.append(event)
                    print("### Sent video at time:", int(time.time()))
                    print(f"[UNAUTH] SUCCESS: Unauthorized event | EventID: {zone_event_id}")

        return events

    def close(self):
        """Close connections and clear buffers."""
        if hasattr(self, "_frame_detections"):
            self._frame_detections.clear()
        if self.ws_handler:
            try:
                self.ws_handler.disconnect()
                print(f"[UNAUTH] WebSocket handler disconnected for {self.camera_id}")
            except Exception as e:
                print(f"[UNAUTH] Error disconnecting: {e}")