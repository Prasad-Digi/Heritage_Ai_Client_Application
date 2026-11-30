import json
import time
import os
from typing import Dict, List, Optional
from visai_common.bus import Bus


class CameraHeartbeat:
    """Manages per-camera heartbeat signals to track camera and inference health"""
    
    def __init__(self, redis_url: str):
        self.bus = Bus(redis_url)
        self.heartbeat_interval = 15  
        
    def send_heartbeat(self, tenant: str, cam_id: str, frames_sent: int, 
                      status: str = "running", inference_pids: Optional[List[int]] = None):
        heartbeat = {
            "camera_id": cam_id,
            "org": tenant,
            "timestamp": time.time(),
            "frames_sent": frames_sent,
            "status": status,
            "inference_pids": inference_pids or [],
            "heartbeat_interval": self.heartbeat_interval
        }
        
        stream_name = f"heartbeat.{tenant}.{cam_id}"
        self.bus.xadd(stream_name, heartbeat, maxlen=1024)
        
        return heartbeat
    
    def get_camera_status(self, tenant: str, cam_id: str) -> Optional[Dict]:
        """Retrieve latest heartbeat for a camera"""
        key = f"camera_heartbeat_latest:{tenant}:{cam_id}"
        return self.bus.get_value(key)
    
    def store_heartbeat_status(self, tenant: str, cam_id: str, heartbeat: Dict):
        """Store latest heartbeat status in Redis for quick lookup"""
        key = f"camera_heartbeat_latest:{tenant}:{cam_id}"
        self.bus.set_value(key, heartbeat, ex=60)  