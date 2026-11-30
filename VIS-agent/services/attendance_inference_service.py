import argparse, json, time, random, os
from typing import Dict, List
from collections import defaultdict
from insightface.app import FaceAnalysis
from visai_common.bus import Bus, stream_dets
from visai_common.logging_setup import setup_logger
from visai_common.schemas import Detection, DetectionsMsg, FrameMeta
from visai_common.shm_ring import ShmRing
from visai_common.attendance_model import AttendanceRecognitionSystem
import pickle
import cv2
import numpy as np

class AttendanceInference:
    """Single inference worker consuming from common attendance stream."""
    
    def __init__(self, redis_url: str, model_config: Dict, group: str, consumer: str):
        self.redis_url = redis_url
        self.bus = Bus(redis_url)
        
        # Get actual PID from pids.json (set by supervisor)
        self.inference_pid = self._get_pid_from_pidmap(consumer)
        
        self.logger = setup_logger("attendance_inference", f"{consumer}_{self.inference_pid}")
        
        self.model_config = model_config
        self.model_id = "attendance_unified"
        self.group = group
        self.consumer = consumer
        
        # Shared model config
        self.train_dir = model_config.get("train_dir")
        self.db_path = model_config.get("db_path")
        self.threshold = model_config.get("threshold", 0.45)
        self.log_dir = model_config.get("log_dir", "./attendance_logs")
        
        self.shm_cache = {}
        self.attendance_systems = {}  
        
        # FPS throttling
        self.capture_fps = 12.0
        self.target_fps = model_config.get("target_fps", 12.0)
        self.step = max(1, int(round(self.capture_fps / max(1e-6, self.target_fps))))
        self.logger.info("[Attendance] FPS config: capture={} target={} step={}", 
                self.capture_fps, self.target_fps, self.step)
        self.last_processed_seq = defaultdict(int)
        
        self.org_id = os.getenv("ORG_ID", "default_org")
        self.logger.info("[Attendance] ===== INITIALIZING GLOBAL MODELS =====")
        self.global_face_model = self._init_global_face_model()
        self.global_employee_db = self._load_global_database()
        self.logger.info("[Attendance] ===== GLOBAL MODELS READY =====")
        
        self.logger.info("[Attendance] Initialized with PID={} | step={} target_fps={}", 
                        self.inference_pid, self.step, self.target_fps)
        

    def _init_global_face_model(self):
        
        self.logger.info("[Attendance] Initializing global face recognition model...")
        try:
            model = FaceAnalysis(name='buffalo_l', providers=['CUDAExecutionProvider'])
            try:
                providers_info = model.models[list(model.models.keys())[0]].session.get_providers()
                self.logger.info("[Attendance] Using providers: {}", providers_info)
            except (AttributeError, IndexError, KeyError):
                self.logger.info("[Attendance] Face recognition initialized (provider info not available)")
            
            model.prepare(ctx_id=0, det_size=(320, 320))
            self.logger.info("[Attendance]  Global face model ready (GPU)")
            return model
        except Exception as e:
            self.logger.warning("[Attendance] GPU initialization failed, falling back to CPU: {}", e)
            try:
                model = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
                model.prepare(ctx_id=-1, det_size=(320, 320))
                self.logger.info("[Attendance]  Global face model ready (CPU)")
                return model
            except Exception as cpu_error:
                self.logger.error("[Attendance] Failed to initialize face recognition: {}", cpu_error)
                raise

    def _load_global_database(self):
        self.logger.info("[Attendance] Loading global employee database...")

        # Keep the shipped/source database untouched. The local test config may
        # seed a separate writable database from it on first startup.
        db = {}
        if os.path.exists(self.db_path):
            self.logger.info("[Attendance] Loading existing database from {}", self.db_path)
            with open(self.db_path, "rb") as f:
                db = pickle.load(f)
            self.logger.info("[Attendance] Database loaded with {} employees", len(db))
        else:
            base_db_path = self.model_config.get("base_db_path")
            if base_db_path and os.path.exists(base_db_path):
                self.logger.info("[Attendance] Seeding local database from {}", base_db_path)
                with open(base_db_path, "rb") as f:
                    db = pickle.load(f)

        if not self.train_dir or not os.path.exists(self.train_dir):
            self.logger.warning("[Attendance] Train dir not found: {}, keeping {} loaded employees", self.train_dir, len(db))
            return db

        self.logger.info("[Attendance] Loading/merging employee folders from {}", self.train_dir)
        folder_employee_count = 0
        
        for person_name in sorted(os.listdir(self.train_dir)):
            person_folder = os.path.join(self.train_dir, person_name)
            if not os.path.isdir(person_folder):
                continue
            
            embeddings = []
            for img_file in os.listdir(person_folder):
                img_path = os.path.join(person_folder, img_file)
                img = cv2.imread(img_path)
                if img is None:
                    continue
                
                faces = self.global_face_model.get(img)
                if faces:
                    embeddings.append(faces[0].embedding)
            
            if embeddings:
                db[person_name] = np.mean(embeddings, axis=0)
                folder_employee_count += 1
                self.logger.info("[Attendance] Added {} with {} embeddings", person_name, len(embeddings))
        
        if self.db_path:
            db_parent = os.path.dirname(self.db_path)
            if db_parent:
                os.makedirs(db_parent, exist_ok=True)
            with open(self.db_path, "wb") as f:
                pickle.dump(db, f)
        
        self.logger.info(
            "[Attendance] Database saved with {} employees ({} from photo folders)",
            len(db), folder_employee_count,
        )
        return db
    
    def _get_pid_from_pidmap(self, consumer: str) -> int:
        pid_map_path = "./_runtime_cfg/pids.json"
        max_retries = 10
        retry_delay = 0.5

        for attempt in range(max_retries):
            try:
                if os.path.exists(pid_map_path):
                    with open(pid_map_path, "r") as f:
                        pid_map = json.load(f)

                    info = pid_map.get(consumer)
                    if info and info.get("role") == "inference" and info.get("pid"):
                        return int(info["pid"])

                    for _, rec in pid_map.items():
                        if rec.get("role") == "inference" and rec.get("consumer") == consumer and rec.get("pid"):
                            return int(rec["pid"])

                    if attempt < max_retries - 1:
                        time.sleep(retry_delay)
                        continue
                else:
                    if attempt < max_retries - 1:
                        time.sleep(retry_delay)
                        continue
            except Exception:
                if attempt < max_retries - 1:
                    time.sleep(retry_delay)
                    continue
        fallback_pid = os.getpid()
        print(f"[Attendance] Warning: Could not map consumer '{consumer}' to PID via {pid_map_path}; using os.getpid()={fallback_pid}")
        return fallback_pid

    
    def start(self):
        """Start consuming from common attendance stream"""
        self.bus.xgroup_create("frames.attendance", self.group)
        
        self.logger.info("[Attendance] Starting | group={} consumer={} PID={}", 
                        self.group, self.consumer, self.inference_pid)
        
        while True:
            self.bus.xreadgroup_loop(
                self.group, 
                self.consumer, 
                ["frames.attendance"], 
                self.handle_frame, 
                block_ms=200
            )

    
    def _get_cam_config(self, tenant: str, cam_id: str) -> Dict:
        try:
            key = f"cam_config:{tenant}:{cam_id}"
            config = self.bus.get_value(key)
            if config:
                return config
        except Exception as e:
            self.logger.warning("[Attendance] Error fetching cam config: {}", e)
        return {}
    
    def _get_or_create_attendance_system(self, tenant: str, cam_id: str, 
                                       cam_config: Dict) -> AttendanceRecognitionSystem:
        """Create attendance system with correct inference PID from pidmap"""
        if cam_id not in self.attendance_systems:
            try:
                system = AttendanceRecognitionSystem(
                    camera_id=cam_id,
                    camera_name=f"{tenant}_{cam_id}",
                    org_id=self.org_id,
                    inference_pid=self.inference_pid,
                    global_face_model=self.global_face_model,
                    global_employee_db=self.global_employee_db,
                    api_attendance_model={
                        "train_dir": self.train_dir,
                        "db_path": self.db_path,
                        "threshold": self.threshold,
                        "log_dir": self.log_dir,
                        **cam_config  
                    }
                )
                self.attendance_systems[cam_id] = system
                self.logger.info("[Attendance] Created system for cam {} with PID {}", 
                               cam_id, self.inference_pid)
            except Exception as e:
                self.logger.error("[Attendance] Failed to create system for cam {}: {}", 
                                cam_id, e)
                return None
        
        return self.attendance_systems[cam_id]
    
    def handle_frame(self, stream: str, msg_id: str, payload: dict):
        """Process frame from any camera"""
        try:
            meta = FrameMeta(**payload)
            
            # Throttle per camera
            if (meta.seq - self.last_processed_seq[meta.cam_id]) < self.step:
                return
            self.last_processed_seq[meta.cam_id] = meta.seq
            self.logger.info(
                "[Attendance] ****: tenant={} cam_id={} seq={} PID={}",
                meta.tenant, meta.cam_id, meta.seq, self.inference_pid
            )
            
            # Fetch camera-specific config from Redis
            cam_config = self._get_cam_config(meta.tenant, meta.cam_id)
            
            if not cam_config:
                self.logger.warning("[Attendance] No config in Redis for cam {}, skipping", 
                                  meta.cam_id)
                return
            
            # Attach to SHM
            key = (meta.shm_name, meta.slots, meta.shape)
            ring = self.shm_cache.get(key)
            if ring is None:
                ring = ShmRing(meta.shm_name, meta.slots, meta.shape, create=False)
                self.shm_cache[key] = ring
                self.logger.info("[Attendance] Attached SHM {} for cam {}", 
                               meta.shm_name, meta.cam_id)
            
            frame = ring.read(meta.slot).copy()
            att_system = self._get_or_create_attendance_system(meta.tenant, meta.cam_id, cam_config)
            if not att_system:
                return
            

            detections = self.run_inference(frame, meta, att_system, cam_config)
            
            # Publish detections
            if detections:
                msg = DetectionsMsg(
                    tenant=meta.tenant,
                    cam_id=meta.cam_id,
                    seq=meta.seq,
                    model_id=self.model_id,
                    dets=detections
                )
                self.bus.xadd(
                    stream_dets(meta.tenant, meta.cam_id),
                    msg.model_dump(),
                    maxlen=2048
                )
                self.logger.info("[Attendance] Published {} dets for cam {} from PID {}", 
                                len(detections), meta.cam_id, self.inference_pid)
        
        except Exception as e:
            self.logger.error("[Attendance] Error: {}", e)
    
    def run_inference(self, frame, meta: FrameMeta, 
                     att_system: AttendanceRecognitionSystem, 
                     cam_config: Dict) -> List[Detection]:
        """Run inference using attendance model"""
        try:
            events = att_system.process_frame_for_events(frame, meta.seq)
            if events:
                self.logger.info(
                    "[Attendance] **** Detected {} faces: tenant={} cam_id={} seq={} PID={}",
                    len(events), meta.tenant, meta.cam_id, meta.seq, self.inference_pid
                )
            detections = []
            for event in events:
                detection = Detection(
                    cls="person",
                    conf=event.confidence,
                    bbox=event.bbox if event.bbox else (0.0, 0.0, 0.0, 0.0),
                    metadata={
                        "employee_name": event.employee_name,
                        "user_id": event.user_id or event.employee_code,
                        "event_type": event.event_type,
                        "timestamp": event.timestamp,
                        "location": event.location or cam_config.get("location", "Unknown"),
                        "exit_direction": cam_config.get("exit_direction"),
                        "exitZoneConfig": cam_config.get("exitZoneConfig"),
                        "movement_threshold": cam_config.get("movement_threshold"),
                        "tracking_frames": cam_config.get("tracking_frames"),
                        "min_crossing_distance": cam_config.get("min_crossing_distance"),
                        "direction_consistency_threshold": cam_config.get("direction_consistency_threshold"),
                        "image_path": event.image_path,
                        "employee_code": event.employee_code,
                        "inference_pid": self.inference_pid 
                    }
                )
                detections.append(detection)
            
            return detections
        
        except Exception as e:
            self.logger.error("[Attendance] Inference error: {}", e)
            return []


def main():
    ap = argparse.ArgumentParser(description="Attendance Inference Service")
    ap.add_argument("--config", required=True, help="JSON config file")
    ap.add_argument("--consumer", default=None, help="Consumer name")
    args = ap.parse_args()
    
    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    
    redis_url = cfg["redis_url"]
    model_config = cfg["model"]
    group = cfg.get("group", "g_attendance")
    consumer = args.consumer or f"c_att_{int(time.time())}_{random.randint(1000, 9999)}"
    
    service = AttendanceInference(redis_url, model_config, group, consumer)
    service.start()


if __name__ == "__main__":
    main()
