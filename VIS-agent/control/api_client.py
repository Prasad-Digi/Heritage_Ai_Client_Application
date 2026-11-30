import json
import os
import time

import requests
from dotenv import load_dotenv

CACHE_FILE = "./_runtime_cfg/api_cache.json"
load_dotenv()
base_url = os.getenv("HERITAGE_BASE_URL")
api_key = os.getenv("HERITAGE_API_KEY")
org_id = os.getenv("ORG_ID")

class DesiredFetcher:

    def __init__(self, api_base: str, agent_id: str, org_id: str):
        self.api_base = api_base.rstrip("/")
        self.agent_id = agent_id
        self.org_id = org_id
        self.api_key = os.getenv("HERITAGE_API_KEY")
        self.last_fetch_time = 0
        self.cached_desired = None
    
    def _normalize_zone(self, zone: dict) -> dict:

        if not zone:
            return None
        
        return {
            "x1": float(zone.get("x1", 0)) / 100.0,
            "y1": float(zone.get("y1", 0)) / 100.0,
            "x2": float(zone.get("x2", 100)) / 100.0,
            "y2": float(zone.get("y2", 100)) / 100.0
        }
    
    def fetch(self):
        """Fetch cameras from API and sync configs to Redis"""
        try:
            headers = {
                "apiKey": self.api_key,
                "Content-Type": "application/json"
            }
            
            url = f"{self.api_base}/v1/cameras/cam-info"
            r = requests.get(url, headers=headers, timeout=15)
            r.raise_for_status()
            
            all_cameras = r.json()
            desired = self._build_desired_state(all_cameras)
            
            self.cached_desired = desired
            self.last_fetch_time = time.time()
            
            # Persist cache
            os.makedirs(os.path.dirname(CACHE_FILE), exist_ok=True)
            with open(CACHE_FILE, "w") as f:
                json.dump({"desired": desired}, f)
            
            return desired
        except Exception as e:
            print(f"[Heritage AI API] Error fetching: {e}")
            return None
    
    def _build_desired_state(self, cameras):
        tenants = {}
        models = {}

        org_cameras = [
            cam for cam in cameras
            if cam.get("orgId") == self.org_id
            and str(cam.get("status", "")).lower() == "online"
        ]

        for cam in org_cameras:
            org_id = cam.get("orgId")
            cam_id = cam.get("id", cam.get("_id")) 
            
            if not cam_id or not org_id:
                continue
            
            if org_id not in tenants:
                tenants[org_id] = {"id": org_id, "cameras": []}
            
            cam_config = {
                "id": cam_id,
                "status": cam.get("status"),
                "rtsp": cam.get("cameraPath", f"mock://{cam_id}"),
                "target_h": 720,
                "slots": 8,
                "models": []
            }
            
            headcount_cfg = cam.get("headCount")
            attendance_cfg = cam.get("attendance")
            unauth_cfg = cam.get("unauthorized_access")
            firesmoke_cfg = cam.get("fireSmoke")

            if firesmoke_cfg:
                # Fire/smoke settings are isolated to this model entry. The
                # current ONNX model uses class order fire/default/smoke at
                # 800x800. "default" is needed for correct channel decoding
                # and is ignored later by the inference service.
                model_id = f"firesmoke_{cam_id}"
                cam_config["models"].append({"id": model_id})

                models[model_id] = {
                    "id": model_id,
                    "type": "firesmoke",
                    "onnx": firesmoke_cfg.get("onnx"),
                    "input_size": firesmoke_cfg.get(
                        "inputSize",
                        [800, 800],
                    ),
                    "conf": firesmoke_cfg.get("conf", 0.25),
                    "iou": firesmoke_cfg.get("iou", 0.45),
                    "labels": firesmoke_cfg.get(
                        "labels",
                        ["fire", "default", "smoke"],
                    ),
                    "target_fps": firesmoke_cfg.get("targetFps", 8),
                    "fire_conf_threshold": firesmoke_cfg.get(
                        "fireConfThreshold",
                        firesmoke_cfg.get("conf", 0.25),
                    ),
                    "smoke_conf_threshold": firesmoke_cfg.get(
                        "smokeConfThreshold",
                        0.45,
                    ),
                    "min_consecutive_detections": 3,
                    "fire_min_consecutive_detections": firesmoke_cfg.get(
                        "fireMinConsecutiveDetections",
                        3,
                    ),
                    "smoke_min_consecutive_detections": firesmoke_cfg.get(
                        "smokeMinConsecutiveDetections",
                        5,
                    ),
                    "cooldown_s": 30.0,
                    "warmup_frames": 3,
                    "video_duration_sec": 10.0,
                    "log_dir": "./logs/firesmoke_logs",
                    "min_box_width": 12,
                    "min_box_height": 12,
                    "min_area_ratio": 0.00005,
                    "max_area_ratio": 0.85,
                    "max_detections_per_class": 3,
                    "fire_tracking_iou": 0.08,
                    "smoke_tracking_iou": 0.02,
                    "fire_max_center_shift_ratio": 0.15,
                    "smoke_max_center_shift_ratio": 0.25,
                    "output_format": "yolo_cls",
                    "scores_are_logits": False,
                    "debug_log_every_n_frames": 120,
                }

            if unauth_cfg:

                blacklisted = []
                for emp in unauth_cfg.get("blacklisted_people", []):
                    emp_code = emp.get("employee_code")
                    emp_name = emp.get("employee_name")
                    blacklisted.append({
                        "employee_code": emp_code,
                        "employee_name": emp_name
                    })
                
                cam_config["unauthorized_access"] = {
                    "blacklisted_people": blacklisted,
                    "cameras": []
                }

                for c in unauth_cfg.get("cameras", []):
                    if c.get("camera_id") == cam_id:
                        
                        # normalize zone
                        raw_zone = c.get("zone", {})
                        normalized_zone = self._normalize_zone(raw_zone)

                        allowed = []
                        for emp in c.get("allowed_people", []):
                            emp_code = emp.get("employee_code")
                            emp_name = emp.get("employee_name")
                            allowed.append({
                                "employee_code": emp_code,
                                "employee_name": emp_name, #kc added comma
                            })

                        cam_config["unauthorized_access"]["cameras"].append({
                            "camera_id": cam_id,
                            "zone": normalized_zone,
                            "allowed_people": allowed,#kc added comma
                        })


            if headcount_cfg:
                model_id = f"headcount_{cam_id}"
                cam_config["models"].append({"id": model_id})
                models[model_id] = {
                    "id": model_id,
                    "type": "headcount",
                    "onnx": headcount_cfg.get("onnx"),
                    "confThreshold": headcount_cfg.get("confThreshold"),
                    "logDir": headcount_cfg.get("logDir"),
                    "targetFps": headcount_cfg.get("targetFps"),
                }
            
            if attendance_cfg and attendance_cfg.get("trainDir"):
                model_id = f"attendance_{cam_id}"
                cam_config["models"].append({"id": model_id})
                
                models[model_id] = {
                    "id": model_id,
                    "type": "attendance",
                    "case":attendance_cfg.get("type"),
                    "cam_id": cam_id,
                    "train_dir": attendance_cfg.get("trainDir"),
                    "db_path": attendance_cfg.get("dbPath"),
                    "threshold": attendance_cfg.get("threshold", 0.45),
                    "log_dir": attendance_cfg.get("logDir", "./attendance_logs"),
                    "target_fps": 12.0,
                    "exit_direction": attendance_cfg.get("exitDirection", "right_to_left"),
                    "exitZoneConfig": attendance_cfg.get("exitZoneConfig", {}),
                    "movement_threshold": attendance_cfg.get("movementThreshold", 50),
                    "tracking_frames": attendance_cfg.get("trackingFrames", 10),
                    "min_crossing_distance": attendance_cfg.get("minCrossingDistance", 70),
                    "direction_consistency_threshold": attendance_cfg.get("directionConsistencyThreshold", 0.65),
                    "location": cam.get("location", "Unknown")
                }
            
            tenants[org_id]["cameras"].append(cam_config)
        
        return {
            "redis_url": os.environ.get("REDIS_URL", "redis://localhost:7001/0"),
            "tenants": list(tenants.values()),
            "models": models
        }
    
    @staticmethod
    def load_cached():
        try:
            with open(CACHE_FILE, "r") as f:
                return json.load(f).get("desired")
        except Exception:
            return None


# Add helper method to UnauthorizedAccessDetector class:
# def _matches_employee(self, employee_code: str, employee_dict: dict) -> bool:
#     """Check if employee_code matches any identifier in employee_dict"""
#     code = str(employee_code).strip()
#     dict_code = str(employee_dict.get("employee_code", "")).strip()
#     dict_name = str(employee_dict.get("employee_name", "")).strip()
#     return code == dict_code or code == dict_name

if __name__ == "__main__":
    api = DesiredFetcher(base_url, "agent_1", org_id)
    desired_state = api.fetch()
    print(json.dumps(desired_state, indent=2))