import json
import time
import threading
import requests
from pathlib import Path
from typing import Dict, List

MONITORING_DIR = Path("./monitoring/cameras")
MONITORING_DIR.mkdir(parents=True, exist_ok=True)

class CameraAvailabilityMonitor:
    """Monitor RTSP stream availability"""
    
    def __init__(self, cameras: List[Dict], check_interval: int =10):
        self.cameras = cameras
        self.check_interval = check_interval
        self.availability_log = MONITORING_DIR / "availability.json"
        self.running = True
        
        threading.Thread(target=self._monitor_loop, daemon=True).start()
    
    def _monitor_loop(self):
        """Monitor camera availability periodically"""
        while self.running:
            try:
                self._check_all_cameras()
            except Exception as e:
                print(f"[CAMERA_MONITOR] Error: {e}")
            
            time.sleep(self.check_interval)
    
    def _check_all_cameras(self):
        """Check all camera streams"""
        results = []
        offline_count = 0
        
        for cam in self.cameras:
            cam_id = cam.get("id")
            rtsp = cam.get("rtsp", "")
            
            if rtsp.startswith("mock://"):
                # Skip mock cameras
                continue
            
            is_available = self._check_rtsp_stream(rtsp)
            
            if not is_available:
                offline_count += 1
            
            result = {
                "timestamp": time.time(),
                "camera_id": cam_id,
                "rtsp_url": rtsp,
                "available": is_available
            }
            
            results.append(result)
            self._log_availability(result)
        
        # Alert if all cameras offline
        if offline_count == len(self.cameras):
            self._log_critical_alert("all_cameras_offline", {
                "total_cameras": len(self.cameras)
            })
    
    def _check_rtsp_stream(self, rtsp_url: str) -> bool:
        """Check if RTSP stream is available"""
        try:
            import cv2
            cap = cv2.VideoCapture(rtsp_url)
            ret, _ = cap.read()
            cap.release()
            return ret
        except Exception:
            return False
    
    def _log_availability(self, result: dict):
        """Log availability check"""
        with open(self.availability_log, "a") as f:
            f.write(json.dumps(result) + "\n")
    
    def _log_critical_alert(self, alert_type: str, details: dict):
        """Log critical alert"""
        alert = {
            "timestamp": time.time(),
            "alert_type": alert_type,
            "severity": "critical",
            "details": details
        }
        
        alert_log = MONITORING_DIR / "alerts.json"
        with open(alert_log, "a") as f:
            f.write(json.dumps(alert) + "\n")
        
        print(f"[CAMERA_MONITOR] CRITICAL: {alert_type}")