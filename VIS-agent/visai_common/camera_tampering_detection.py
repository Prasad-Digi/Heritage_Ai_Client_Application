import cv2
import numpy as np
import json
import time
import threading
from pathlib import Path
from datetime import datetime
from typing import Dict, Optional, List
from collections import deque
import os
import traceback
from visai_common.evidence_utils import (
    generate_event_id,
    save_evidence_video,
    save_evidence_image,
    create_frame_buffer
)
from visai_common.websocket_handler import create_websocket_handler

class CameraTamperingDetector:
    """
    Detects camera tampering:
    1. Feed disconnection (no frames received for 5+ seconds)
    2. Black screen obstruction (sustained black feed for 2+ seconds)
    """

    def __init__(self, camera_id: str, camera_name: str, org_id: str,
                 location: str, log_dir: str = "./camera_tampering_logs",
                 websocket_url: str = "wss://api-vai.heritageaiofficial.com/ws/",
                 video_duration_sec: float = 10.0,
                 fps_capture: float = 12.0):
        self.camera_id = camera_id
        self.camera_name = camera_name
        self.org_id = org_id
        self.location = location
        self.log_dir = Path(log_dir) / camera_id
        self.evidence_dir = self.log_dir / "evidence"
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        self.json_log_path = self.log_dir / f"tampering_{camera_id}.json"
        # self.websocket_url = websocket_url
        # self.ws = None
        # self.ws_connected = False
        # self.ws_lock = threading.Lock()

        # API Configuration - FIXED: Single upload endpoint for both image and video
        # base_url = os.getenv("HERITAGE_BASE_URL", "https://api-vai.heritageaiofficial.com").rstrip("/")
        # upload_path = os.getenv("HERITAGE_UPLOAD_PATH", "/v1/incidents/video/upload/cam")

        # self.upload_api_url = f"{base_url}{upload_path}"
        # self.api_key = os.getenv("HERITAGE_API_KEY", "")
        # self.upload_timeout = int(os.getenv("UPLOAD_TIMEOUT_SEC", "120"))

        # Category IDs are organization-specific.
        # Keep the existing client defaults, but use the Demo categories when
        # this detector is started for the Demo organization. Environment
        # variables can override either value without editing this file again.
        demo_org_id = "ad95fa55-52a0-4dce-b957-1f6bcf4f78b7"
        default_category_ids = {
            "disconnection": "c8b8588e-792c-4c88-9d54-3c3df5d14704",
            "obstruction": "2b3e4e62-3c3c-4fbf-95c4-19b1640c1de5",
        }
        demo_category_ids = {
            "disconnection": "f4dac80c-152e-4e1a-b03b-2d3a1bd13c72",
            "obstruction": "681f165f-8ecd-4b6a-b0fb-da20d967095b",
        }

        selected_category_ids = (
            demo_category_ids if self.org_id == demo_org_id else default_category_ids
        )
        self.category_ids = {
            "disconnection": os.getenv(
                "TAMPERING_DISCONNECTION_CATEGORY_ID",
                selected_category_ids["disconnection"],
            ),
            "obstruction": os.getenv(
                "TAMPERING_OBSTRUCTION_CATEGORY_ID",
                selected_category_ids["obstruction"],
            ),
        }
#         "DISCONNECTION": "c8b8588e-792c-4c88-9d54-3c3df5d14704",
# "OBSTRUCTION": "2b3e4e62-3c3c-4fbf-95c4-19b1640c1de5"

        self.last_frame_time = time.time()
        self.frame_count = 0
        self.disconnection_threshold = 5.0
        self.last_alert_time = {}
        self.cooldown = 60
        self.brightness_threshold = 30
        self.black_pixel_ratio = 0.95
        self.fps_capture = float(fps_capture)
        self.video_duration_sec = float(video_duration_sec)
        # self.buffer_size = max(1, int(self.fps_capture * self.video_duration_sec))
        # self.frame_buffer = deque(maxlen=self.buffer_size)
        self.frame_buffer = create_frame_buffer(self.video_duration_sec, self.fps_capture)
        self.black_frame_buffer = deque(maxlen=60)
        self.sustain_threshold_seconds = 2.0
        self.required_black_frames = max(24, int(self.sustain_threshold_seconds * self.fps_capture))
        self.is_connected = True
        self.is_obstructed = False
        self.lock = threading.Lock()

        # self._connect_websocket()

        self.ws_handler = create_websocket_handler()
        if not self.ws_handler:
            print(f"[TAMPERING] WARNING: No WebSocket handler available")
        else:
            # WebSocketHandler normally reads ORG_ID from the environment.
            # The detector already receives the authoritative org_id, so keep
            # the outgoing incident payload aligned with this camera instance.
            self.ws_handler.org_id = self.org_id
            print(f"[TAMPERING] WebSocket handler initialized")
            print(f"[TAMPERING] WebSocket org ID: {self.ws_handler.org_id}")

        print(f"[TAMPERING] Initialized for {camera_name} at {location}")
        # print(f"[TAMPERING] Evidence buffer: {self.buffer_size} frames ({self.video_duration_sec}s)")
        print(f"[TAMPERING] Black screen detection: {self.required_black_frames} frames ({self.sustain_threshold_seconds}s)")
        print(f"[TAMPERING] Evidence directory: {self.evidence_dir}")
        print(
            f"[TAMPERING] Categories: "
            f"disconnection={self.category_ids['disconnection']} "
            f"obstruction={self.category_ids['obstruction']}"
        )
        # print(f"[TAMPERING] Upload API: {self.upload_api_url}")
        # print(f"[TAMPERING] WebSocket URL: {self.websocket_url}")

    # def _connect_websocket(self):
    #     """Initialize WebSocket connection with error handling."""
    #     try:
    #         with self.ws_lock:
    #             if self.ws:
    #                 try:
    #                     self.ws.close()
    #                 except:
    #                     pass

    #             self.ws = websocket.WebSocket()
    #             self.ws.connect(self.websocket_url, timeout=10)
    #             self.ws_connected = True
    #             print(f"[TAMPERING] WebSocket connected to {self.websocket_url}")
    #     except Exception as e:
    #         print(f"[TAMPERING] WebSocket connection failed: {e}")
    #         self.ws_connected = False

    # def _ensure_websocket_connected(self):
    #     """Ensure WebSocket is connected before sending."""
    #     with self.ws_lock:
    #         if not self.ws_connected or not self.ws:
    #             print(f"[TAMPERING] WebSocket not connected, attempting reconnect...")
    #             self._connect_websocket()
    #         return self.ws_connected

    # def _generate_event_id(self) -> str:
    #     """Generate unique event ID - matching unauthorized_access_detector pattern."""
    #     return f"TAM-{self.camera_id}-{str(uuid.uuid4())}"

    # def _upload_evidence_image(self, image_path: str) -> Optional[str]:
    #     """
    #     Upload image evidence and return cleanUrl from API response.
    #     Uses the SAME endpoint as video upload (matches unauthorized_access_detector).
    #     """
    #     if not image_path or not os.path.exists(image_path):
    #         print(f"[TAMPERING] _upload_evidence_image: missing file {image_path}")
    #         return None

    #     print(f"[TAMPERING] ===== IMAGE UPLOAD START =====")
    #     print(f"[TAMPERING] Timestamp: {datetime.now()}")
    #     print(f"[TAMPERING] Image path: {image_path}")
    #     # print(f"[TAMPERING] Upload URL: {self.upload_api_url}")

    #     try:
    #         with open(image_path, "rb") as f:
    #             # Use "upload" field name - same as video upload
    #             files = {"upload": (os.path.basename(image_path), f, "image/jpeg")}
    #             headers = {}

    #             print(f"[TAMPERING] Sending POST request...")
    #             response = requests.post(
    #                 self.upload_api_url,
    #                 files=files,
    #                 headers=headers,
    #                 timeout=self.upload_timeout,
    #             )

    #         print(f"[TAMPERING] HTTP Status: {response.status_code}")
    #         print(f"[TAMPERING] Response text: {response.text[:500]}")

    #         response.raise_for_status()

    #         # Parse response to get cleanUrl
    #         response_data = response.json()
    #         clean_url = response_data.get("cleanUrl")

    #         if not clean_url:
    #             print(f"[TAMPERING] ERROR: Upload response missing cleanUrl")
    #             print(f"[TAMPERING] Full response: {json.dumps(response_data, indent=2)}")
    #             return None

    #         print(f"[TAMPERING] IMAGE UPLOAD SUCCESS: cleanUrl={clean_url}")
    #         return clean_url

    #     except requests.exceptions.Timeout:
    #         print(f"[TAMPERING] ERROR: Image upload timeout after {self.upload_timeout}s")
    #         return None
    #     except requests.exceptions.RequestException as e:
    #         print(f"[TAMPERING] ERROR: Image upload request failed: {e}")
    #         if hasattr(e, "response") and e.response is not None:
    #             print(f"[TAMPERING] Error response: {e.response.text}")
    #         return None
    #     except json.JSONDecodeError as e:
    #         print(f"[TAMPERING] ERROR: Failed to parse image upload response: {e}")
    #         print(f"[TAMPERING] Response text: {response.text}")
    #         return None
    #     except Exception as e:
    #         print(f"[TAMPERING] ERROR: Unexpected image upload error: {e}")
    #         traceback.print_exc()
    #         return None

    # def _upload_and_send_image_evidence(self, event_id: str, image_path: Optional[str]):
    #     """
    #     Upload image and send incident-evidence for tampering IMAGE synchronously.
    #     Called immediately after the incident event.
    #     """
    #     if not image_path:
    #         print(f"[TAMPERING] No image_path provided, skipping image evidence for {event_id}")
    #         return

    #     print(f"[TAMPERING] ===== IMAGE EVIDENCE FLOW START =====")
    #     print(f"[TAMPERING] Event ID: {event_id}")
    #     print(f"[TAMPERING] Local image path: {image_path}")

    #     clean_url = self._upload_evidence_image(image_path)
    #     if not clean_url:
    #         print(f"[TAMPERING] ERROR: Failed to upload image evidence for event {event_id}")
    #         return

    #     # Send incident-evidence with the cleanUrl
    #     self._send_incident_evidence(event_id, [clean_url])
    #     print(f"[TAMPERING] SUCCESS: Image incident-evidence event sent successfully for {event_id}")

    # def _upload_evidence_video(self, video_path: str) -> Optional[str]:
    #     """
    #     Upload evidence video to Heritage API and return the cleanUrl.
    #     Uses the SAME endpoint as image upload - matches unauthorized_access_detector.
    #     """
    #     print(f"[TAMPERING] ===== VIDEO UPLOAD START =====")
    #     print(f"[TAMPERING] Timestamp: {datetime.now()}")
    #     print(f"[TAMPERING] Video path: {video_path}")

    #     if not video_path or not os.path.exists(video_path):
    #         print(f"[TAMPERING] ERROR: Video path invalid: {video_path}")
    #         return None

    #     file_size = os.path.getsize(video_path)
    #     print(f"[TAMPERING] Video file size: {file_size} bytes ({file_size/1024/1024:.2f} MB)")

    #     if file_size == 0:
    #         print(f"[TAMPERING] ERROR: Video file is empty")
    #         return None

    #     try:
    #         headers = {}

    #         print(f"[TAMPERING] Uploading to: {self.upload_api_url}")
    #         print(f"[TAMPERING] Timeout: {self.upload_timeout}s")

    #         with open(video_path, "rb") as f:
    #             files = {
    #                 "upload": (os.path.basename(video_path), f, "video/mp4")
    #             }

    #             print(f"[TAMPERING] Sending POST request...")
    #             response = requests.post(
    #                 self.upload_api_url,
    #                 files=files,
    #                 headers=headers,
    #                 timeout=self.upload_timeout
    #             )

    #         print(f"[TAMPERING] Response status: {response.status_code}")
    #         print(f"[TAMPERING] Response text: {response.text[:500]}")

    #         response.raise_for_status()

    #         response_data = response.json()
    #         video_url = response_data.get("cleanUrl")

    #         if not video_url:
    #             print(f"[TAMPERING] ERROR: Upload response missing cleanUrl")
    #             print(f"[TAMPERING] Full response: {json.dumps(response_data, indent=2)}")
    #             return None

    #         print(f"[TAMPERING] ===== VIDEO UPLOAD SUCCESS =====")
    #         print(f"[TAMPERING] cleanUrl: {video_url}")
    #         print(f"[TAMPERING] Timestamp: {datetime.now()}")
    #         return video_url

    #     except requests.exceptions.Timeout:
    #         print(f"[TAMPERING] ERROR: Upload timeout after {self.upload_timeout}s")
    #         return None
    #     except requests.exceptions.RequestException as e:
    #         print(f"[TAMPERING] ERROR: Upload request failed: {e}")
    #         if hasattr(e, 'response') and e.response is not None:
    #             print(f"[TAMPERING] Error response: {e.response.text}")
    #         return None
    #     except json.JSONDecodeError as e:
    #         print(f"[TAMPERING] ERROR: Failed to parse upload response: {e}")
    #         print(f"[TAMPERING] Response text: {response.text}")
    #         return None
    #     except Exception as e:
    #         print(f"[TAMPERING] ERROR: Unexpected upload error: {e}")
    #         traceback.print_exc()
    #         return None

    # def _upload_and_send_evidence_async(self, event_id: str, video_path: str):
    #     """
    #     Upload video and send evidence in background thread.
    #     This prevents blocking the main detection flow.
    #     """
    #     def upload_task():
    #         try:
    #             print(f"[TAMPERING] [BACKGROUND] Starting upload for event {event_id}")
    #             uploaded_url = self._upload_evidence_video(video_path)

    #             if uploaded_url:
    #                 print(f"[TAMPERING] [BACKGROUND] Upload successful, sending evidence...")
    #                 self._send_incident_evidence(event_id, [uploaded_url])
    #                 print(f"[TAMPERING] [BACKGROUND] Evidence sent for event {event_id}")
    #             else:
    #                 print(f"[TAMPERING] [BACKGROUND] Upload failed for event {event_id}")

    #         except Exception as e:
    #             print(f"[TAMPERING] [BACKGROUND] Error in upload task: {e}")
    #             traceback.print_exc()

    #     thread = threading.Thread(target=upload_task, daemon=True)
    #     thread.start()
    #     print(f"[TAMPERING] Started background upload thread for event {event_id}")

    # def _save_evidence_video(self, tampering_type: str) -> Optional[str]:
    #     """Save buffered frames as evidence video."""
    #     print(f"[TAMPERING] ===== SAVING EVIDENCE VIDEO =====")
    #     print(f"[TAMPERING] Timestamp: {datetime.now()}")
    #     print(f"[TAMPERING] Buffer size: {len(self.frame_buffer)} frames")

    #     if not self.frame_buffer or len(self.frame_buffer) == 0:
    #         print(f"[TAMPERING] ERROR: No frames in buffer to save")
    #         return None

    #     try:
    #         timestamp = int(time.time() * 1000)
    #         filename = f"{tampering_type}_{self.camera_id}_{timestamp}.mp4"
    #         video_path = self.evidence_dir / filename

    #         print(f"[TAMPERING] Output path: {video_path}")

    #         first_frame = self.frame_buffer[0]
    #         h, w = first_frame.shape[:2]
    #         print(f"[TAMPERING] Frame dimensions: {w}x{h}")

    #         fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    #         out = cv2.VideoWriter(str(video_path), fourcc, self.fps_capture, (w, h))

    #         if not out.isOpened():
    #             print(f"[TAMPERING] MP4 codec failed, trying AVI...")
    #             filename = f"{tampering_type}_{self.camera_id}_{timestamp}.avi"
    #             video_path = self.evidence_dir / filename
    #             fourcc = cv2.VideoWriter_fourcc(*"MJPG")
    #             out = cv2.VideoWriter(str(video_path), fourcc, self.fps_capture, (w, h))

    #         if not out.isOpened():
    #             print(f"[TAMPERING] ERROR: VideoWriter failed to open")
    #             return None

    #         frames_written = 0
    #         for frame in self.frame_buffer:
    #             out.write(frame)
    #             frames_written += 1

    #         out.release()

    #         if not os.path.exists(video_path):
    #             print(f"[TAMPERING] ERROR: Video file was not created")
    #             return None

    #         file_size = os.path.getsize(video_path)
    #         print(f"[TAMPERING] SUCCESS: Video saved")
    #         print(f"[TAMPERING] Path: {video_path}")
    #         print(f"[TAMPERING] Frames: {frames_written}")
    #         print(f"[TAMPERING] Size: {file_size} bytes ({file_size/1024/1024:.2f} MB)")
    #         print(f"[TAMPERING] Timestamp: {datetime.now()}")

    #         return str(video_path)

    #     except Exception as e:
    #         print(f"[TAMPERING] ERROR: Failed to save evidence video: {e}")
    #         traceback.print_exc()
    #         return None

    # def _save_evidence_image(self, frame: np.ndarray, tampering_type: str) -> Optional[str]:
    #     """Save current frame as evidence image."""
    #     print(f"[TAMPERING] ===== SAVING EVIDENCE IMAGE =====")
    #     print(f"[TAMPERING] Timestamp: {datetime.now()}")

    #     if frame is None or frame.size == 0:
    #         print(f"[TAMPERING] ERROR: Invalid frame for image save")
    #         return None

    #     try:
    #         timestamp = int(time.time() * 1000)
    #         filename = f"{tampering_type}_{self.camera_id}_{timestamp}.jpg"
    #         image_path = self.evidence_dir / filename

    #         print(f"[TAMPERING] Output path: {image_path}")

    #         cv2.imwrite(str(image_path), frame, [cv2.IMWRITE_JPEG_QUALITY, 95])

    #         if not os.path.exists(image_path):
    #             print(f"[TAMPERING] ERROR: Image file was not created")
    #             return None

    #         file_size = os.path.getsize(image_path)
    #         print(f"[TAMPERING] SUCCESS: Image saved")
    #         print(f"[TAMPERING] Path: {image_path}")
    #         print(f"[TAMPERING] Size: {file_size} bytes ({file_size/1024:.2f} KB)")
    #         print(f"[TAMPERING] Timestamp: {datetime.now()}")

    #         return str(image_path)

    #     except Exception as e:
    #         print(f"[TAMPERING] ERROR: Failed to save evidence image: {e}")
    #         traceback.print_exc()
    #         return None

    # def _send_incident_evidence(self, event_id: str, evidence_urls: List[str]):
    #     """
    #     Send evidence URLs as incident-evidence type.
    #     Only sends S3/HTTP URLs (cleanUrl from upload API).
    #     FIXED: Ensures WebSocket is connected before sending.
    #     """
    #     print(f"[TAMPERING] ===== SENDING EVIDENCE =====")
    #     print(f"[TAMPERING] Timestamp: {datetime.now()}")
    #     print(f"[TAMPERING] Event ID: {event_id}")

    #     try:
    #         for evidence_url in evidence_urls:
    #             if not evidence_url.startswith(("http://", "https://", "s3://")):
    #                 print(f"[TAMPERING] ERROR: Skipping invalid evidence URL: {evidence_url}")
    #                 continue

    #             message = {
    #                 "type": "incident-evidence",
    #                 "data": {
    #                     "eventId": event_id,
    #                     "evidence": evidence_url
    #                 }
    #             }

    #             print(f"[TAMPERING] ========== INCIDENT-EVIDENCE PAYLOAD ==========")
    #             print(f"[TAMPERING] {json.dumps(message, indent=2)}")
    #             print(f"[TAMPERING] ==================================================")

    #             # FIXED: Ensure connection before sending
    #             if not self._ensure_websocket_connected():
    #                 print(f"[TAMPERING] ERROR: Could not establish WebSocket connection")
    #                 continue

    #             with self.ws_lock:
    #                 try:
    #                     self.ws.send(json.dumps(message))
    #                     print(f"[TAMPERING] SUCCESS: Evidence sent for event {event_id}")
    #                 except Exception as e:
    #                     print(f"[TAMPERING] ERROR: Failed to send evidence: {e}")
    #                     self.ws_connected = False

    #     except Exception as e:
    #         print(f"[TAMPERING] ERROR: Failed to send incident evidence: {e}")
    #         traceback.print_exc()

    # def _send_websocket_alert(self, alert_type: str, event_id: str, started_at: int):
    #     """
    #     Send tampering alert to WebSocket - incident message only (no evidence).
    #     Evidence is sent separately via _send_incident_evidence after upload.
    #     FIXED: Ensures WebSocket is connected before sending.
    #     """
    #     print(f"[TAMPERING] ===== SENDING WEBSOCKET ALERT =====")
    #     print(f"[TAMPERING] Timestamp: {datetime.now()}")

    #     try:
    #         category_id = self.category_ids.get(alert_type)
    #         if not category_id:
    #             print(f"[TAMPERING] ERROR: Unknown alert type: {alert_type}")
    #             return

    #         current_time = int(time.time())

    #         message = {
    #             "type": "incident",
    #             "data": {
    #                 "orgId": self.org_id,
    #                 "cameraId": self.camera_id,
    #                 "kind": alert_type,
    #                 "categoryId": category_id,
    #                 "score": None,
    #                 "startedAt": started_at,
    #                 "logTime": current_time,
    #                 "title": f"Camera {alert_type}",
    #                 "eventId": event_id,
    #             }
    #         }

    #         print(f"[TAMPERING] ========== INCIDENT PAYLOAD ==========")
    #         print(f"[TAMPERING] {json.dumps(message, indent=2)}")
    #         print(f"[TAMPERING] =======================================")

    #         # FIXED: Ensure connection before sending
    #         if not self._ensure_websocket_connected():
    #             print(f"[TAMPERING] ERROR: Could not establish WebSocket connection")
    #             return

    #         with self.ws_lock:
    #             try:
    #                 self.ws.send(json.dumps(message))
    #                 print(f"[TAMPERING] SUCCESS: Incident message sent for event {event_id}")
    #             except Exception as e:
    #                 print(f"[TAMPERING] ERROR: Failed to send incident: {e}")
    #                 self.ws_connected = False

    #     except Exception as e:
    #         print(f"[TAMPERING] ERROR: Failed to send WebSocket alert: {e}")
    #         print(traceback.format_exc())
    #         with self.ws_lock:
    #             self.ws_connected = False

    def _log_tampering_event(self, alert_type: str, event_id: str, video_path: Optional[str],
                            image_path: Optional[str], details: str):
        """Write tampering event to JSON log file."""
        try:
            timestamp = time.time()
            event = {
                "camera_id": self.camera_id,
                "camera_name": self.camera_name,
                "org_id": self.org_id,
                "location": self.location,
                "event_type": alert_type,
                "event_id": event_id,
                "timestamp": timestamp,
                "datetime": datetime.fromtimestamp(timestamp).isoformat(),
                "details": details,
                "evidence_video": video_path,
                "evidence_image": image_path,
                "local_video_path": video_path,
                "local_image_path": image_path,
                "frame_count": self.frame_count,
                "category_id": self.category_ids.get(alert_type),
            }

            with open(self.json_log_path, "a", encoding="utf-8") as f:
                f.write(json.dumps(event) + "\n")

            print(f"[TAMPERING] Event logged to {self.json_log_path}")

        except Exception as e:
            print(f"[TAMPERING] ERROR: Failed to log event: {e}")
            traceback.print_exc()

    def check_frame(self, frame: np.ndarray) -> List[Dict]:
        """
        Analyze frame for black screen obstruction.
        Only alerts if frame stays black for 2+ seconds.
        Saves both video AND image evidence.
        """
        alerts = []

        with self.lock:
            self.last_frame_time = time.time()
            self.frame_count += 1

        if frame is None or frame.size == 0:
            alert = self._create_alert("disconnection", "Frame is None or empty")

            event_id = generate_event_id("TAM", self.camera_id)
            started_at = int(time.time())

            print(f"[TAMPERING] ========================================")
            print(f"[TAMPERING] DISCONNECTION DETECTED!")
            print(f"[TAMPERING] Camera: {self.camera_id}")
            print(f"[TAMPERING] Event ID: {event_id}")
            print(f"[TAMPERING] ========================================")

            print(f"[TAMPERING] Step 1: Saving evidence video locally...")
            video_path = save_evidence_video(
                frame_buffer=self.frame_buffer,
                evidence_dir=self.evidence_dir,
                tag=self.camera_id,
                event_type="disconnection",
                fps=self.fps_capture
            )

            print(f"[TAMPERING] Step 2: Saving evidence image locally...")
            image_path = None
            if self.frame_buffer and len(self.frame_buffer) > 0:
                last_frame = self.frame_buffer[-1]
                image_path = save_evidence_image(
                    frame=last_frame,
                    evidence_dir=self.evidence_dir,
                    tag=self.camera_id,
                    event_type="disconnection"
                )

            print(f"[TAMPERING] Step 3: Logging event to JSON...")
            self._log_tampering_event("disconnection", event_id, video_path, image_path,
                                     "Frame is None or empty")

            print(f"[TAMPERING] Step 4: Sending WebSocket alert (no evidence)...")
            if self.ws_handler:
                self.ws_handler.send_tampering_alert(
                    camera_id=self.camera_id,
                    alert_type="disconnection",
                    event_id=event_id,
                    started_at=started_at,
                    category_id=self.category_ids["disconnection"]
                )

            print(f"[TAMPERING] Step 5: Uploading image evidence and sending incident-evidence...")
            if self.ws_handler and image_path:
                self.ws_handler.upload_and_send_image_evidence(event_id, image_path)

            if self.ws_handler and video_path:
                print(f"[TAMPERING] Step 6: Starting background video upload...")
                self.ws_handler.upload_and_send_video_evidence_async(event_id, video_path)

            alerts.append(alert)
            print(f"[TAMPERING] SUCCESS: Disconnection event initiated | EventID: {event_id}")
            print(f"[TAMPERING] Evidence: Video={video_path}, Image={image_path}")
            print(f"[TAMPERING] Upload and evidence sending will continue in background")
            return alerts

        self.frame_buffer.append(frame.copy())

        is_black = self._is_black_frame(frame)

        with self.lock:
            self.black_frame_buffer.append({
                "is_black": is_black,
                "time": time.time(),
                "brightness": self._get_mean_brightness(frame)
            })

            if self._is_sustained_black():
                alert = self._create_alert("obstruction", "Black screen detected (sustained for 2+ seconds)")
                if self._should_alert("obstruction"):
                    event_id = generate_event_id("TAM", self.camera_id)
                    started_at = int(time.time())

                    print(f"[TAMPERING] ========================================")
                    print(f"[TAMPERING] OBSTRUCTION DETECTED!")
                    print(f"[TAMPERING] Camera: {self.camera_id}")
                    print(f"[TAMPERING] Event ID: {event_id}")
                    print(f"[TAMPERING] ========================================")

                    print(f"[TAMPERING] Step 1: Saving evidence video locally...")
                    video_path = save_evidence_video(
                        frame_buffer=self.frame_buffer,
                        evidence_dir=self.evidence_dir,
                        tag=self.camera_id,
                        event_type="obstruction",
                        fps=self.fps_capture
                    )

                    print(f"[TAMPERING] Step 2: Saving evidence image locally...")
                    image_path = save_evidence_image(
                        frame=frame,
                        evidence_dir=self.evidence_dir,
                        tag=self.camera_id,
                        event_type="obstruction"
                    )

                    print(f"[TAMPERING] Step 3: Logging event to JSON...")
                    self._log_tampering_event("obstruction", event_id, video_path, image_path,
                                             "Black screen detected (sustained for 2+ seconds)")

                    print(f"[TAMPERING] Step 4: Sending WebSocket alert (no evidence)...")
                    if self.ws_handler:
                        self.ws_handler.send_tampering_alert(
                            camera_id=self.camera_id,
                            alert_type="obstruction",
                            event_id=event_id,
                            started_at=started_at,
                            category_id=self.category_ids["obstruction"]
                        )

                    print(f"[TAMPERING] Step 5: Uploading image evidence and sending incident-evidence...")
                    if self.ws_handler and image_path:
                        self.ws_handler.upload_and_send_image_evidence(event_id, image_path)

                    if self.ws_handler and video_path:
                        print(f"[TAMPERING] Step 6: Starting background video upload...")
                        self.ws_handler.upload_and_send_video_evidence_async(event_id, video_path)

                    alerts.append(alert)
                    print(f"[TAMPERING] SUCCESS: Obstruction event initiated | EventID: {event_id}")
                    print(f"[TAMPERING] Evidence: Video={video_path}, Image={image_path}")
                    print(f"[TAMPERING] Upload and evidence sending will continue in background")

        return alerts

    def _is_black_frame(self, frame: np.ndarray) -> bool:
        """Detect if frame is black/blocked."""
        if frame is None or frame.size == 0:
            return False

        if len(frame.shape) == 3:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        else:
            gray = frame

        h, w = gray.shape

        if h < 100 or w < 100:
            return False

        mean_brightness = np.mean(gray)
        if mean_brightness >= self.brightness_threshold:
            return False

        black_pixels = np.sum(gray < 120)
        total_pixels = h * w
        black_ratio = black_pixels / total_pixels

        if black_ratio >= self.black_pixel_ratio:
            return True

        return False

    def _get_mean_brightness(self, frame: np.ndarray) -> float:
        """Get mean brightness of frame."""
        if frame is None or frame.size == 0:
            return 0.0

        if len(frame.shape) == 3:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        else:
            gray = frame

        return float(np.mean(gray))

    def _is_sustained_black(self) -> bool:
        """Check if frame has been consistently black for 2+ seconds."""
        if len(self.black_frame_buffer) < self.required_black_frames:
            return False

        recent_frames = list(self.black_frame_buffer)[-self.required_black_frames:]

        black_count = sum(1 for f in recent_frames if f["is_black"])

        threshold = int(self.required_black_frames * 0.85)

        is_sustained = black_count >= threshold

        if black_count > 0:
            print(f"[TAMPERING] {self.camera_id}: {black_count}/{self.required_black_frames} black frames")

        return is_sustained

    def check_disconnection(self) -> Optional[Dict]:
        """
        Check if feed is disconnected (no frames received for 5+ seconds).
        Call this periodically from background thread.
        """
        with self.lock:
            now = time.time()
            time_since_frame = now - self.last_frame_time

        if time_since_frame > self.disconnection_threshold:
            if self.is_connected:
                with self.lock:
                    self.is_connected = False

                alert = self._create_alert("disconnection",
                                          f"No frames received for {time_since_frame:.1f}s")

                event_id = generate_event_id("TAM", self.camera_id)
                started_at = int(time.time())

                print(f"[TAMPERING] ========================================")
                print(f"[TAMPERING] DISCONNECTION DETECTED (background check)!")
                print(f"[TAMPERING] Camera: {self.camera_id}")
                print(f"[TAMPERING] Event ID: {event_id}")
                print(f"[TAMPERING] ========================================")

                print(f"[TAMPERING] Step 1: Saving evidence video locally...")
                video_path = save_evidence_video(
                    frame_buffer=self.frame_buffer,
                    evidence_dir=self.evidence_dir,
                    tag=self.camera_id,
                    event_type="disconnection",
                    fps=self.fps_capture
                )

                print(f"[TAMPERING] Step 2: Saving evidence image locally...")
                image_path = None
                if self.frame_buffer and len(self.frame_buffer) > 0:
                    last_frame = self.frame_buffer[-1]
                    image_path = save_evidence_image(
                        frame=last_frame,
                        evidence_dir=self.evidence_dir,
                        tag=self.camera_id,
                        event_type="disconnection"
                    )

                print(f"[TAMPERING] Step 3: Logging event to JSON...")
                self._log_tampering_event("disconnection", event_id, video_path, image_path,
                                         f"No frames received for {time_since_frame:.1f}s")

                print(f"[TAMPERING] Step 4: Sending WebSocket alert (no evidence)...")
                if self.ws_handler:
                    self.ws_handler.send_tampering_alert(
                        camera_id=self.camera_id,
                        alert_type="disconnection",
                        event_id=event_id,
                        started_at=started_at,
                        category_id=self.category_ids["disconnection"]
                    )

                print(f"[TAMPERING] Step 5: Uploading image evidence and sending incident-evidence...")
                if self.ws_handler and image_path:
                    self.ws_handler.upload_and_send_image_evidence(event_id, image_path)

                if self.ws_handler and video_path:
                    print(f"[TAMPERING] Step 6: Starting background video upload...")
                    self.ws_handler.upload_and_send_video_evidence_async(event_id, video_path)

                print(f"[TAMPERING] SUCCESS: Disconnection event initiated | EventID: {event_id}")
                print(f"[TAMPERING] Evidence: Video={video_path}, Image={image_path}")
                return alert
        else:
            if not self.is_connected:
                with self.lock:
                    self.is_connected = True

        return None

    def _should_alert(self, alert_type: str) -> bool:
        """Check if enough time has passed since last alert of this type."""
        now = time.time()
        last_time = self.last_alert_time.get(alert_type, 0)

        if now - last_time >= self.cooldown:
            self.last_alert_time[alert_type] = now
            return True
        return False

    def _create_alert(self, log_type: str, details: str = "") -> Dict:
        """Create standardized alert dict."""
        return {
            "timestamp": time.time(),
            "datetime": datetime.now().isoformat(),
            "camera_id": self.camera_id,
            "camera_name": self.camera_name,
            "org_id": self.org_id,
            "location": self.location,
            "log_type": log_type,
            "details": details,
            "frame_count": self.frame_count
        }

    def get_status(self) -> Dict:
        """Get current tampering detection status."""
        with self.lock:
            black_count = sum(1 for f in self.black_frame_buffer if f["is_black"])
            return {
                "camera_id": self.camera_id,
                "is_connected": self.is_connected,
                "is_obstructed": self.is_obstructed,
                "frame_count": self.frame_count,
                "last_frame_time": self.last_frame_time,
                "recent_black_frames": black_count,
                # "buffer_size": len(self.black_frame_buffer),
                "evidence_buffer_size": len(self.frame_buffer),
                "websocket_connected": self.ws_handler.connected if self.ws_handler else False
            }

    def close(self):
        """Close WebSocket connection gracefully."""
        if self.ws_handler:
            try:
                self.ws_handler.disconnect()
                print(f"[TAMPERING] WebSocket handler disconnected for {self.camera_id}")
            except Exception as e:
                print(f"[TAMPERING] Error disconnecting WebSocket handler: {e}")