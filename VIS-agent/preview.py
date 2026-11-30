import argparse
import json
import time
import threading
from collections import defaultdict, deque
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Tuple, Optional
import os
import cv2
import numpy as np
from visai_common.bus import Bus
from visai_common.schemas import FrameMeta, DetectionsMsg
from visai_common.shm_ring import ShmRing
from visai_common.logging_setup import setup_logger


class AttendancePreviewMonitor:
    """Real-time visual monitoring for attendance system"""
    
    def __init__(self, config_path: str):
        with open(config_path, "r") as f:
            self.cfg = json.load(f)
        
        self.logger = setup_logger("attendance_preview", "monitor")
        self.bus = Bus(self.cfg["redis_url"])
        
        # Camera configurations
        self.cameras = self.cfg.get("cameras", [])
        self.preview_fps = self.cfg.get("preview_fps", 12)
        self.grid_layout = self.cfg.get("grid_layout", "auto")
        self.window_scale = self.cfg.get("window_scale", 0.5)
        
        # State tracking
        self.latest_frames = {}
        self.latest_detections = defaultdict(list)
        self.camera_configs = {}
        self.shm_cache = {}
        self.frame_lock = threading.Lock()
        
        # Stats tracking
        self.fps_counters = defaultdict(lambda: deque(maxlen=30))
        self.event_counts = defaultdict(lambda: {"entry": 0, "exit": 0, "unauthorized": 0})
        self.last_events = defaultdict(lambda: deque(maxlen=10))
        
        # Visual settings
        self.colors = {
            "recognized": (0, 255, 0),      # Green
            "unrecognized": (0, 0, 255),    # Red
            "blacklisted": (255, 0, 255),   # Magenta
            "exit_zone": (255, 255, 0),     # Yellow
            "unauth_zone": (0, 165, 255),   # Orange
            "text_bg": (0, 0, 0),           # Black
            "text": (255, 255, 255),        # White
        }
        
        self.stop_flag = False
        
        # Load camera configs from Redis
        self._load_camera_configs()
        
        # Setup consumer groups
        self._setup_streams()
        
        self.logger.info("[Preview] Monitor initialized for {} cameras", len(self.cameras))
    
    def _load_camera_configs(self):
        """Load camera configurations from Redis"""
        for cam in self.cameras:
            tenant = cam["tenant"]
            cam_id = cam["cam_id"]
            
            try:
                config_key = f"cam_config:{tenant}:{cam_id}"
                config = self.bus.get_value(config_key)
                
                if config:
                    self.camera_configs[(tenant, cam_id)] = config
                    
                    # Debug: Print what we got from Redis
                    exit_zone = config.get("exitZoneConfig")
                    unauth_zone = config.get("unauthorized_cfg", {}).get("zone") if "unauthorized_cfg" in config else None
                    
                    self.logger.info("[Preview] Loaded config for {}/{}:", tenant, cam_id)
                    self.logger.info("[Preview]   - exitZoneConfig: {}", exit_zone)
                    self.logger.info("[Preview]   - unauthorized_zone: {}", unauth_zone)
                else:
                    self.logger.warning("[Preview] No config found for {}/{}", tenant, cam_id)
                    
            except Exception as e:
                self.logger.error("[Preview] Error loading config for {}/{}: {}", 
                                tenant, cam_id, e)
    
    def _setup_streams(self):
        """Setup Redis stream consumer groups"""
        group = "g_preview_monitor"
        
        # Subscribe to common attendance stream for frames
        try:
            self.bus.xgroup_create("frames.attendance", group)
        except Exception:
            pass
        
        # Subscribe to detection streams for each camera
        for cam in self.cameras:
            tenant = cam["tenant"]
            cam_id = cam["cam_id"]
            stream = f"dets.{tenant}.{cam_id}"
            
            try:
                self.bus.xgroup_create(stream, group)
            except Exception:
                pass
    
    def _normalize_zone_config(self, zone: Dict) -> Optional[Dict]:
        """Normalize zone configuration to expected format - handles multiple formats"""
        if not zone:
            return None
        
        # Format 1: Already normalized {x1, y1, x2, y2}
        if all(k in zone for k in ["x1", "y1", "x2", "y2"]):
            return zone
        
        # Format 2: {startX, startY, endX, endY}
        elif all(k in zone for k in ["startX", "startY", "endX", "endY"]):
            return {
                "x1": zone["startX"],
                "y1": zone["startY"],
                "x2": zone["endX"],
                "y2": zone["endY"]
            }
        
        # Format 3: exitZoneConfig format {exitZoneXStart, exitZoneXEnd, ...}
        elif all(k in zone for k in ["exitZoneXStart", "exitZoneXEnd", "exitZoneYStart", "exitZoneYEnd"]):
            return {
                "x1": zone["exitZoneXStart"],
                "y1": zone["exitZoneYStart"],
                "x2": zone["exitZoneXEnd"],
                "y2": zone["exitZoneYEnd"]
            }
        
        else:
            self.logger.warning("[Preview] Unknown zone format: {}", list(zone.keys()))
            return None
    
    def _draw_zone(self, frame: np.ndarray, zone: Dict, color: Tuple[int, int, int], 
                   label: str, alpha: float = 0.3):
        """Draw a semi-transparent zone overlay"""
        normalized_zone = self._normalize_zone_config(zone)
        if not normalized_zone:
            self.logger.warning("[Preview] Could not normalize zone: {}", zone)
            return
        
        h, w = frame.shape[:2]
        
        # Convert normalized coordinates to pixel coordinates
        x1 = int(normalized_zone["x1"] * w)
        y1 = int(normalized_zone["y1"] * h)
        x2 = int(normalized_zone["x2"] * w)
        y2 = int(normalized_zone["y2"] * h)
        
        # Ensure coordinates are within frame bounds
        x1 = max(0, min(x1, w-1))
        y1 = max(0, min(y1, h-1))
        x2 = max(0, min(x2, w-1))
        y2 = max(0, min(y2, h-1))
        
        self.logger.debug("[Preview] Drawing zone '{}': ({}, {}) -> ({}, {})", 
                         label, x1, y1, x2, y2)
        
        # Draw semi-transparent rectangle
        overlay = frame.copy()
        cv2.rectangle(overlay, (x1, y1), (x2, y2), color, -1)
        cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0, frame)
        
        # Draw border (thicker for better visibility)
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 3)
        
        # Draw corner markers for better visibility
        corner_length = 20
        for corner in [(x1, y1), (x2, y1), (x1, y2), (x2, y2)]:
            cx, cy = corner
            cv2.line(frame, (cx - corner_length, cy), (cx + corner_length, cy), color, 4)
            cv2.line(frame, (cx, cy - corner_length), (cx, cy + corner_length), color, 4)
        
        # Draw label with larger background
        label_size = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.8, 2)[0]
        label_x = x1
        label_y = max(y1 - 10, label_size[1] + 10)
        
        cv2.rectangle(frame, 
                     (label_x, label_y - label_size[1] - 10), 
                     (label_x + label_size[0] + 20, label_y + 5), 
                     color, -1)
        cv2.putText(frame, label, (label_x + 10, label_y - 5),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
    
    def _draw_detection(self, frame: np.ndarray, detection: Dict, tenant: str, cam_id: str):
        """Draw a single detection with rich visual information"""
        bbox = detection.get("bbox", (0, 0, 0, 0))
        x1, y1, x2, y2 = [int(v) for v in bbox]
        
        metadata = detection.get("metadata", {})
        employee_name = metadata.get("employee_name", "Unknown")
        confidence = detection.get("conf", 0.0)
        event_type = metadata.get("event_type", "")
        is_recognized = employee_name != "Unknown"
        
        # Determine color based on recognition status
        if is_recognized:
            color = self.colors["recognized"]
            status = "RECOGNIZED"
        else:
            color = self.colors["unrecognized"]
            status = "UNKNOWN"
        
        # Draw bounding box
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 3)
        
        # Draw corner markers for better visibility
        corner_length = 15
        for corner in [(x1, y1), (x2, y1), (x1, y2), (x2, y2)]:
            cx, cy = corner
            # Horizontal line
            cv2.line(frame, (cx - corner_length, cy), (cx + corner_length, cy), color, 3)
            # Vertical line
            cv2.line(frame, (cx, cy - corner_length), (cx, cy + corner_length), color, 3)
        
        # Prepare label text
        if is_recognized:
            label_lines = [
                f"{employee_name}",
                f"{status} ({confidence:.2f})",
            ]
            if event_type:
                label_lines.append(f"Event: {event_type.upper()}")
        else:
            label_lines = [
                "UNRECOGNIZED PERSON",
                f"Confidence: {confidence:.2f}"
            ]
        
        # Draw multi-line label with background
        y_offset = y1 - 10
        for line in reversed(label_lines):
            (text_w, text_h), baseline = cv2.getTextSize(
                line, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2
            )
            
            # Draw background rectangle
            cv2.rectangle(frame, 
                         (x1, y_offset - text_h - baseline - 5),
                         (x1 + text_w + 10, y_offset),
                         color, -1)
            
            # Draw text
            cv2.putText(frame, line, (x1 + 5, y_offset - 5),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            
            y_offset -= (text_h + baseline + 5)
        
        # Draw center point
        center_x = (x1 + x2) // 2
        center_y = (y1 + y2) // 2
        cv2.circle(frame, (center_x, center_y), 5, color, -1)
        cv2.circle(frame, (center_x, center_y), 8, (255, 255, 255), 2)
    
    def _draw_stats_panel(self, frame: np.ndarray, tenant: str, cam_id: str):
        """Draw statistics panel on frame"""
        h, w = frame.shape[:2]
        panel_height = 150
        panel_width = 350
        
        # Create semi-transparent panel
        overlay = frame.copy()
        cv2.rectangle(overlay, (10, 10), (panel_width, panel_height), (0, 0, 0), -1)
        cv2.addWeighted(overlay, 0.7, frame, 0.3, 0, frame)
        
        # Draw border
        cv2.rectangle(frame, (10, 10), (panel_width, panel_height), (255, 255, 255), 2)
        
        # Get stats
        fps_deque = self.fps_counters[(tenant, cam_id)]
        avg_fps = sum(fps_deque) / len(fps_deque) if fps_deque else 0
        events = self.event_counts[(tenant, cam_id)]
        
        # Draw stats text
        stats_lines = [
            f"Camera: {cam_id[:8]}...",
            f"FPS: {avg_fps:.1f}",
            f"Entry Events: {events['entry']}",
            f"Exit Events: {events['exit']}",
            f"Unauthorized: {events['unauthorized']}",
        ]
        
        y_pos = 35
        for line in stats_lines:
            cv2.putText(frame, line, (20, y_pos),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
            y_pos += 25
    
    def _draw_recent_events(self, frame: np.ndarray, tenant: str, cam_id: str):
        """Draw recent events log"""
        h, w = frame.shape[:2]
        events = list(self.last_events[(tenant, cam_id)])
        
        if not events:
            return
        
        panel_height = min(200, 30 + len(events) * 25)
        panel_width = 400
        panel_x = w - panel_width - 10
        panel_y = 10
        
        # Create semi-transparent panel
        overlay = frame.copy()
        cv2.rectangle(overlay, (panel_x, panel_y), 
                     (panel_x + panel_width, panel_y + panel_height), 
                     (0, 0, 0), -1)
        cv2.addWeighted(overlay, 0.7, frame, 0.3, 0, frame)
        
        # Draw border
        cv2.rectangle(frame, (panel_x, panel_y), 
                     (panel_x + panel_width, panel_y + panel_height),
                     (255, 255, 255), 2)
        
        # Draw title
        cv2.putText(frame, "Recent Events", (panel_x + 10, panel_y + 25),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Draw events
        y_pos = panel_y + 50
        for event in reversed(events[-6:]):  # Show last 6 events
            timestamp = datetime.fromtimestamp(event["time"]).strftime("%H:%M:%S")
            event_text = f"{timestamp} - {event['name']} ({event['type']})"
            cv2.putText(frame, event_text, (panel_x + 10, y_pos),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
            y_pos += 25
    
    def _process_frame_with_overlays(self, frame: np.ndarray, tenant: str, cam_id: str) -> np.ndarray:
        """Process frame and add all visual overlays"""
        frame_copy = frame.copy()
        
        # Get camera config
        config = self.camera_configs.get((tenant, cam_id), {})
        
        # Draw exit zone if configured
        exit_zone = config.get("exitZoneConfig")
        if exit_zone:
            self.logger.debug("[Preview] Drawing exit zone for {}/{}", tenant, cam_id)
            self._draw_zone(frame_copy, exit_zone, self.colors["exit_zone"], 
                          "EXIT ZONE", alpha=0.25)
        else:
            self.logger.debug("[Preview] No exit zone configured for {}/{}", tenant, cam_id)
        
        # Draw unauthorized zone if configured
        # Check multiple possible locations for unauthorized zone
        unauth_zone = None
        if "unauthorized_cfg" in config:
            unauth_zone = config["unauthorized_cfg"].get("zone")
        elif "unauthorized_zone" in config:
            unauth_zone = config["unauthorized_zone"]
        
        if unauth_zone:
            self.logger.debug("[Preview] Drawing unauthorized zone for {}/{}", tenant, cam_id)
            self._draw_zone(frame_copy, unauth_zone, self.colors["unauth_zone"],
                          "RESTRICTED ZONE", alpha=0.25)
        else:
            self.logger.debug("[Preview] No unauthorized zone configured for {}/{}", tenant, cam_id)
        
        # Draw detections
        detections = self.latest_detections.get((tenant, cam_id), [])
        for detection in detections:
            self._draw_detection(frame_copy, detection, tenant, cam_id)
        
        # Draw stats panel
        self._draw_stats_panel(frame_copy, tenant, cam_id)
        
        # Draw recent events
        self._draw_recent_events(frame_copy, tenant, cam_id)
        
        # Draw timestamp
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cv2.putText(frame_copy, timestamp, (10, frame_copy.shape[0] - 10),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        
        return frame_copy
    
    def _handle_frame(self, stream: str, msg_id: str, payload: dict):
        """Handle incoming frame from Redis stream"""
        try:
            meta = FrameMeta(**payload)
            
            # Attach to SHM
            key = (meta.shm_name, meta.slots, meta.shape)
            ring = self.shm_cache.get(key)
            if ring is None:
                ring = ShmRing(meta.shm_name, meta.slots, meta.shape, create=False)
                self.shm_cache[key] = ring
                self.logger.info("[Preview] Attached SHM {} for {}/{}", 
                               meta.shm_name, meta.tenant, meta.cam_id)
            
            # Read frame
            frame = ring.read(meta.slot).copy()

            DEBUG_SHM = os.getenv("DEBUG_SHM", "0") == "1"
            if DEBUG_SHM:
                try:
                    f2 = ring.read(meta.slot).copy()
                    diff = float(np.mean(cv2.absdiff(frame, f2)))
                    thr = float(os.getenv("DEBUG_SHM_DIFF", "2.0"))
                    if diff > thr:
                        self.logger.error(
                            f"[DBG_SHM_RACE] tenant={meta.tenant} cam={meta.cam_id} seq={meta.seq} slot={meta.slot} diff={diff:.2f} thr={thr}"
                        )
                        outdir = Path(os.getenv("DEBUG_SAVE_DIR", "./_runtime_cfg/debug_frames"))
                        outdir.mkdir(parents=True, exist_ok=True)
                        cv2.imwrite(str(outdir / f"shm_a_{meta.tenant}_{meta.cam_id}_{meta.seq}.jpg"), frame)
                        cv2.imwrite(str(outdir / f"shm_b_{meta.tenant}_{meta.cam_id}_{meta.seq}.jpg"), f2)
                except Exception as e:
                    self.logger.error(f"[DBG_SHM_RACE] error: {e}")
            # Update latest frame
            with self.frame_lock:
                self.latest_frames[(meta.tenant, meta.cam_id)] = frame
                
                # Update FPS
                self.fps_counters[(meta.tenant, meta.cam_id)].append(
                    1.0 / max(0.001, time.time() - getattr(self, '_last_frame_time', time.time()))
                )
                self._last_frame_time = time.time()
        
        except Exception as e:
            self.logger.error("[Preview] Error handling frame: {}", e)
    
    def _handle_detections(self, stream: str, msg_id: str, payload: dict):
        """Handle incoming detections from Redis stream"""
        try:
            # Try standard format first
            try:
                msg = DetectionsMsg(**payload)
                tenant = msg.tenant
                cam_id = msg.cam_id
                dets = msg.dets
            except:
                # Handle alternative format from headcount or other models
                # Skip if it doesn't have proper detection data
                if "dets" in payload and isinstance(payload["dets"], str):
                    # Parse JSON string
                    try:
                        dets_list = json.loads(payload["dets"])
                        if not dets_list:
                            return  # Empty detection list
                    except:
                        return
                else:
                    return
                
                # Try to extract tenant/cam_id from stream name
                parts = stream.split(".")
                if len(parts) >= 3 and parts[0] == "dets":
                    tenant = parts[1]
                    cam_id = parts[2]
                else:
                    return
                
                # Convert to Detection objects
                from visai_common.schemas import Detection
                dets = []
                for det_data in dets_list:
                    try:
                        dets.append(Detection(**det_data))
                    except:
                        continue
            
            # Convert Detection objects to dict format
            detections = []
            for det in dets:
                det_dict = {
                    "bbox": det.bbox,
                    "conf": det.conf,
                    "cls": det.cls,
                    "metadata": det.metadata or {}
                }
                detections.append(det_dict)
            
            # Update latest detections
            with self.frame_lock:
                self.latest_detections[(tenant, cam_id)] = detections
                
                # Update event counts and log
                for det in detections:
                    metadata = det.get("metadata", {})
                    event_type = metadata.get("event_type", "")
                    employee_name = metadata.get("employee_name", "Unknown")
                    
                    if event_type:
                        self.event_counts[(tenant, cam_id)][event_type] += 1
                        
                        # Add to recent events
                        self.last_events[(tenant, cam_id)].append({
                            "time": time.time(),
                            "name": employee_name,
                            "type": event_type.upper()
                        })
        
        except Exception as e:
            self.logger.error("[Preview] Error handling detections: {}", e)
    
    def _consume_streams(self):
        """Background thread to consume Redis streams"""
        group = "g_preview_monitor"
        consumer = f"preview_{int(time.time())}"
        
        # Build stream list
        streams = ["frames.attendance"]
        for cam in self.cameras:
            streams.append(f"dets.{cam['tenant']}.{cam['cam_id']}")
        
        self.logger.info("[Preview] Starting stream consumer for {} streams", len(streams))
        
        def route_message(stream, msg_id, payload):
            if stream == "frames.attendance":
                self._handle_frame(stream, msg_id, payload)
            elif stream.startswith("dets."):
                self._handle_detections(stream, msg_id, payload)
        
        while not self.stop_flag:
            try:
                self.bus.xreadgroup_loop(group, consumer, streams, 
                                        route_message, block_ms=100)
            except Exception as e:
                self.logger.error("[Preview] Stream consumer error: {}", e)
                time.sleep(1)
    
    def _calculate_grid_layout(self, num_cameras: int) -> Tuple[int, int]:
        """Calculate optimal grid layout for cameras"""
        if self.grid_layout != "auto":
            rows, cols = map(int, self.grid_layout.split("x"))
            return rows, cols
        
        # Auto calculate
        if num_cameras == 1:
            return 1, 1
        elif num_cameras <= 4:
            return 2, 2
        elif num_cameras <= 6:
            return 2, 3
        elif num_cameras <= 9:
            return 3, 3
        else:
            cols = int(np.ceil(np.sqrt(num_cameras)))
            rows = int(np.ceil(num_cameras / cols))
            return rows, cols
    
    def run(self):
        """Main display loop"""
        # Start stream consumer thread
        consumer_thread = threading.Thread(target=self._consume_streams, daemon=True)
        consumer_thread.start()
        
        self.logger.info("[Preview] Starting display loop")
        
        # Calculate grid layout
        num_cameras = len(self.cameras)
        grid_rows, grid_cols = self._calculate_grid_layout(num_cameras)
        
        self.logger.info("[Preview] Grid layout: {}x{} for {} cameras", 
                        grid_rows, grid_cols, num_cameras)
        
        try:
            while not self.stop_flag:
                display_start = time.time()
                
                with self.frame_lock:
                    frames_to_display = []
                    
                    for cam in self.cameras:
                        tenant = cam["tenant"]
                        cam_id = cam["cam_id"]
                        
                        frame = self.latest_frames.get((tenant, cam_id))
                        
                        if frame is not None:
                            # Process frame with overlays
                            processed = self._process_frame_with_overlays(
                                frame, tenant, cam_id
                            )
                            
                            # Resize for display
                            h, w = processed.shape[:2]
                            new_w = int(w * self.window_scale)
                            new_h = int(h * self.window_scale)
                            resized = cv2.resize(processed, (new_w, new_h))
                            
                            frames_to_display.append((tenant, cam_id, resized))
                        else:
                            # Create placeholder frame
                            placeholder = np.zeros((360, 640, 3), dtype=np.uint8)
                            cv2.putText(placeholder, f"Waiting for {cam_id[:8]}...",
                                      (180, 180), cv2.FONT_HERSHEY_SIMPLEX, 
                                      0.7, (255, 255, 255), 2)
                            frames_to_display.append((tenant, cam_id, placeholder))
                
                # Create grid display
                if frames_to_display:
                    grid_frames = []
                    for i in range(grid_rows):
                        row_frames = []
                        for j in range(grid_cols):
                            idx = i * grid_cols + j
                            if idx < len(frames_to_display):
                                _, _, frame = frames_to_display[idx]
                                row_frames.append(frame)
                            else:
                                # Empty placeholder
                                if row_frames:
                                    h, w = row_frames[0].shape[:2]
                                    placeholder = np.zeros((h, w, 3), dtype=np.uint8)
                                    row_frames.append(placeholder)
                        
                        if row_frames:
                            row_image = np.hstack(row_frames)
                            grid_frames.append(row_image)
                    
                    if grid_frames:
                        grid_image = np.vstack(grid_frames)
                        
                        # Display
                        cv2.imshow("Attendance Live Preview", grid_image)
                
                # Handle key press
                key = cv2.waitKey(1) & 0xFF
                if key == ord('q'):
                    self.logger.info("[Preview] Quit signal received")
                    break
                elif key == ord('r'):
                    # Reset stats
                    self.event_counts.clear()
                    self.last_events.clear()
                    self.logger.info("[Preview] Stats reset")
                elif key == ord('s'):
                    # Save screenshot
                    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                    filename = f"attendance_preview_{timestamp}.jpg"
                    if 'grid_image' in locals():
                        cv2.imwrite(filename, grid_image)
                        self.logger.info("[Preview] Screenshot saved: {}", filename)
                
                # Maintain target FPS
                elapsed = time.time() - display_start
                sleep_time = (1.0 / self.preview_fps) - elapsed
                if sleep_time > 0:
                    time.sleep(sleep_time)
        
        except KeyboardInterrupt:
            self.logger.info("[Preview] Interrupted by user")
        
        finally:
            self.stop_flag = True
            cv2.destroyAllWindows()
            self.logger.info("[Preview] Shutdown complete")


def main():
    parser = argparse.ArgumentParser(
        description="Attendance Live Preview Monitor - Real-time visual debugging"
    )
    parser.add_argument("--config", required=True, 
                       help="JSON config file with cameras and Redis URL")
    args = parser.parse_args()
    
    monitor = AttendancePreviewMonitor(args.config)
    
    print("\n" + "="*60)
    print("Attendance Live Preview Monitor")
    print("="*60)
    print("\nControls:")
    print("  Q - Quit")
    print("  R - Reset statistics")
    print("  S - Save screenshot")
    print("\nColor Legend:")
    print("  GREEN boxes  - Recognized employees")
    print("  RED boxes    - Unrecognized persons")
    print("  YELLOW zone  - Exit detection zone")
    print("  ORANGE zone  - Unauthorized/restricted zone")
    print("="*60 + "\n")
    
    monitor.run()


if __name__ == "__main__":
    main()