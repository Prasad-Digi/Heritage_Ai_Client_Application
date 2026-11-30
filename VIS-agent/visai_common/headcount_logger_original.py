import json
import os
import cv2
import threading
import numpy as np
from pathlib import Path
from typing import List, Optional
from datetime import datetime
from visai_common.websocket_handler import create_websocket_handler
from visai_common.evidence_utils import create_frame_buffer


class HeadcountLogger:
    """Handles file I/O for headcount logs with WebSocket integration and image evidence"""
    
    def __init__(self, raw_log_dir: str = "./headcount_logs",
                 agg_log_dir: str = "./headcount_logs/headcount_aggregation"):
        self.raw_log_dir = Path(raw_log_dir)
        self.agg_log_dir = Path(agg_log_dir)
        self.evidence_dir = Path(raw_log_dir) / "evidence_images"
        self.frame_buffer = create_frame_buffer(duration_sec=10.0, fps=20.0)
        self.raw_log_dir.mkdir(parents=True, exist_ok=True)
        self.agg_log_dir.mkdir(parents=True, exist_ok=True)
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        
        self.ws_handler = create_websocket_handler()
        self.ws_lock = threading.Lock()
        
        print(f"[HeadcountLogger] Raw logs: {self.raw_log_dir}")
        print(f"[HeadcountLogger] Aggregated logs: {self.agg_log_dir}")
        print(f"[HeadcountLogger] Evidence images: {self.evidence_dir}")
        
        if self.ws_handler:
            print(f"[HeadcountLogger] WebSocket handler initialized")
        else:
            print(f"[HeadcountLogger] No WebSocket handler available")
    
    def save_evidence_image(self, camera_id: str, org_id: str, 
                           frame: np.ndarray, timestamp: float,
                           headcount: int) -> Optional[str]:
        """
        Save evidence image with bounding boxes drawn.
        
        Args:
            camera_id: Camera identifier
            org_id: Organization identifier
            frame: Annotated frame with bounding boxes already drawn
            timestamp: Unix timestamp
            headcount: Number of people detected
            
        Returns:
            Path to saved image or None if failed
        """
        try:
            # Create camera-specific evidence directory
            cam_evidence_dir = self.evidence_dir / camera_id
            cam_evidence_dir.mkdir(parents=True, exist_ok=True)
            
            # Generate filename with timestamp and headcount
            ts_ms = int(timestamp * 1000)
            date_str = datetime.fromtimestamp(timestamp).strftime("%Y%m%d")
            time_str = datetime.fromtimestamp(timestamp).strftime("%H%M%S")
            filename = f"headcount_{camera_id}_{date_str}_{time_str}_{ts_ms}_count{headcount}.jpg"
            
            image_path = cam_evidence_dir / filename
            
            # Save image with high quality
            cv2.imwrite(str(image_path), frame, [cv2.IMWRITE_JPEG_QUALITY, 95])
            
            print(f"[HeadcountLogger] Evidence image saved: {image_path}")
            return str(image_path)
            
        except Exception as e:
            print(f"[HeadcountLogger] Error saving evidence image: {e}")
            return None
    
    def log_frame(self, camera_id: str, org_id: str, seq: int, 
                  timestamp: float, headcount: int, detections: List[dict],
                  evidence_image: Optional[str] = None):
        """Log raw frame detection with evidence image path"""
        cam_log_dir = self.raw_log_dir / camera_id
        cam_log_dir.mkdir(parents=True, exist_ok=True)
        
        log_file = cam_log_dir / f"headcount_{camera_id}.json"
        
        record = {
            "camera_id": camera_id,
            "org_id": org_id,
            "timestamp": timestamp,
            "datetime": datetime.fromtimestamp(timestamp).isoformat(),
            "seq": seq,
            "headcount": headcount,
            "detections": detections,
            "evidence_image": evidence_image
        }
        
        try:
            with open(log_file, "a") as f:
                f.write(json.dumps(record) + "\n")
        except Exception as e:
            print(f"[HeadcountLogger] Error logging frame: {e}")
    
    def log_aggregated_window(self, camera_id: str, org_id: str,
                             window_start: float, window_end: float,
                             total_headcount: int):
        """
        Log aggregated 60-second window and send WebSocket event.
        This is where the WebSocket event is triggered!
        """
        log_file = self.agg_log_dir / f"headcount_aggregated_{camera_id}.json"
        
        record = {
            "camera_id": camera_id,
            "org_id": org_id,
            "window_start": window_start,
            "window_end": window_end,
            "window_start_iso": datetime.fromtimestamp(window_start).isoformat(),
            "window_end_iso": datetime.fromtimestamp(window_end).isoformat(),
            "total_headcount": total_headcount
        }
        
        try:
            # 1. Write to JSON file
            with open(log_file, "a") as f:
                f.write(json.dumps(record) + "\n")
            
            print(f"[HeadcountLogger] Aggregated window: camera={camera_id} count={total_headcount} "
                  f"[{datetime.fromtimestamp(window_start).strftime('%H:%M:%S')} - "
                  f"{datetime.fromtimestamp(window_end).strftime('%H:%M:%S')}]")
            
            # 2. Send WebSocket event (just like camera tampering does)
            self._send_websocket_event(camera_id, window_start, window_end, total_headcount)
            
        except Exception as e:
            print(f"[HeadcountLogger] Error logging aggregated window: {e}")
    
    def _send_websocket_event(self, camera_id: str, window_start: float, 
                             window_end: float, total_headcount: int):
        """
        Send headcount WebSocket event (similar to camera tampering alerts).
        This is triggered automatically when writing aggregated logs.
        """
        if not self.ws_handler:
            return
        
        try:
            with self.ws_lock:
                success = self.ws_handler.send_headcount_data(
                    camera_id=camera_id,
                    count=total_headcount,
                    start_time=int(window_start),
                    end_time=int(window_end)
                )
                
                if success:
                    print(f"[HeadcountLogger] WebSocket event sent: camera={camera_id} "
                          f"count={total_headcount} window=[{int(window_start)}, {int(window_end)}]")
                else:
                    print(f"[HeadcountLogger] WebSocket send failed for camera {camera_id}")
        
        except Exception as e:
            print(f"[HeadcountLogger] WebSocket error: {e}")
    
    def get_raw_log_path(self, camera_id: str) -> Optional[Path]:
        """Get path to raw log file"""
        cam_log_dir = self.raw_log_dir / camera_id
        log_file = cam_log_dir / f"headcount_{camera_id}.json"
        return log_file if log_file.exists() else None
    
    def get_evidence_image_path(self, camera_id: str, timestamp: float) -> Optional[Path]:
        """Get path to evidence image for a specific timestamp"""
        cam_evidence_dir = self.evidence_dir / camera_id
        if not cam_evidence_dir.exists():
            return None
        
        ts_ms = int(timestamp * 1000)
        # Search for image with matching timestamp
        for img_file in cam_evidence_dir.glob(f"*_{ts_ms}_*.jpg"):
            return img_file
        
        return None
    
    def discover_cameras(self) -> List[tuple]:
        """Discover all cameras with logs"""
        cameras = []
        
        if not self.raw_log_dir.exists():
            return cameras
        
        for cam_dir in self.raw_log_dir.iterdir():
            if not cam_dir.is_dir():
                continue
            
            camera_id = cam_dir.name
            log_file = cam_dir / f"headcount_{camera_id}.json"
            
            if not log_file.exists():
                continue
            
            org_id = "unknown"
            try:
                with open(log_file, "r") as f:
                    first_line = f.readline()
                    if first_line:
                        record = json.loads(first_line)
                        org_id = record.get("org_id", "unknown")
            except Exception:
                pass
            
            cameras.append((camera_id, org_id))
        
        return cameras
    
    def close(self):
        """Close WebSocket connection gracefully (like camera tampering)"""
        if self.ws_handler:
            try:
                self.ws_handler.disconnect()
                print(f"[HeadcountLogger] WebSocket connection closed")
            except Exception as e:
                print(f"[HeadcountLogger] Error closing WebSocket: {e}")