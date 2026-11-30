from pydantic import BaseModel
from typing import List, Tuple, Optional, Dict, Any

class ModelDef(BaseModel):
    id: str
    engine: str = "dummy"   # 'dummy' or 'onnx'
    onnx_path: Optional[str] = None
    input_size: Tuple[int,int] = (640,640)
    labels: List[str] = ["fire","smoke"]
    conf: float = 0.4
    iou: float = 0.5
    target_fps: float = 6.0
    cooldown_s: float = 10.0

class UnauthorizedAccessConfig(BaseModel):
    zone: Optional[Dict[str, float]] = None  
    allowed_employees: List[str] = [] 
    
class BlacklistConfig(BaseModel):
    blacklisted_employees: List[Dict[str, str]] = [] 

class UnauthorizedAccessEvent(BaseModel):
    employee_name: str
    employee_code: str
    event_type: str 
    timestamp: float
    confidence: float
    bbox: Tuple[float, float, float, float]
    image_path: Optional[str] = None
    video_path: Optional[str] = None
    org_id: str
    camera_id: str
    location: Optional[str] = None
    zone_entered: Optional[Dict[str, float]] = None

class UnauthorizedAccessMsg(BaseModel):
    tenant: str
    cam_id: str
    seq: int
    model_id: str
    events: List[UnauthorizedAccessEvent]

class AttendanceModelDef(BaseModel):
    id: str
    type: str = "attendance"
    train_dir: str
    log_dir: str = "./attendance_logs"
    threshold: float = 0.45
    db_path: Optional[str] = None
    exit_direction: str = "right_to_left"
    movement_threshold: int = 50
    tracking_frames: int = 10
    min_crossing_distance: int = 70
    direction_consistency_threshold: float = 0.65
    target_fps: float = 6.0

class FireSmokeModelDef(BaseModel):
    id: str
    type: str = "fire_smoke"
    onnx: str
    conf: float = 0.4
    iou: float = 0.3
    labels: List[str] = ["fire", "smoke"]
    inputSize: List[int] = [512, 512]
    targetFps: float = 6.0
    cooldown_s: float = 10.0

class HeadcountDetection(BaseModel):
    bbox: Tuple[float, float, float, float]
    confidence: float

class HeadcountEvent(BaseModel):
    camera_id: str
    org_id: str
    timestamp: float
    datetime: str
    seq: int
    headcount: int
    detections: List[HeadcountDetection]

class HeadcountMsg(BaseModel):
    tenant: str
    cam_id: str
    seq: int
    model_id: str
    headcount: int
    detections: List[HeadcountDetection]

class HeadcountModelDef(BaseModel):
    id: str
    type: str = "headcount"
    onnx: str
    conf_threshold: float = 0.5
    log_dir: str = "./headcount_logs"
    target_fps: float = 6.0

class FrameMeta(BaseModel):
    tenant: str
    cam_id: str
    seq: int
    shm_name: str
    slots: int
    slot: int
    shape: Tuple[int,int,int]
    dtype: str
    t_monotonic: float
    t_utc: float

class Detection(BaseModel):
    cls: str
    conf: float
    bbox: Tuple[float,float,float,float]
    metadata: Optional[Dict[str, Any]] = None

class DetectionsMsg(BaseModel):
    tenant: str
    cam_id: str
    seq: int
    model_id: str
    dets: List[Detection]

class IncidentMsg(BaseModel):
    tenant: str
    cam_id: str
    kind: str
    score: float
    seq: int
    t_event: float
    bbox: Optional[Tuple[float,float,float,float]] = None

class AttendanceEvent(BaseModel):
    employee_name: str
    event_type: str  
    timestamp: float
    confidence: float
    bbox: Optional[Tuple[float,float,float,float]] = None
    image_path: Optional[str] = None
    org_id: str
    camera_id: str
    location: Optional[str] = None  
    user_id: Optional[str] = None 
    employee_code: Optional[str] = None 

class AttendanceMsg(BaseModel):
    tenant: str
    cam_id: str
    seq: int
    model_id: str
    events: List[AttendanceEvent]