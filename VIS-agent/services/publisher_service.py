import argparse
import json
import os
import signal
import threading
import time
import uuid
from dotenv import load_dotenv
from collections import defaultdict
from datetime import datetime
import cv2
from visai_common.bus import Bus
from visai_common.schemas import FrameMeta, DetectionsMsg, IncidentMsg, Detection
from visai_common.shm_ring import ShmRing
from visai_common.logging_setup import setup_logger
from visai_common.profiler import get_global_profiler
from visai_common.websocket_handler import create_websocket_handler
from visai_common.cleanup import PreviewVideoCleanup

load_dotenv()

def draw_overlays(img, detections):
    """Draw bounding boxes for general detections"""
    for (x1, y1, x2, y2, conf, label) in detections:
        x1, y1, x2, y2 = int(x1), int(y1), int(x2), int(y2)
        cv2.rectangle(img, (x1, y1), (x2, y2), (0, 255, 0), 2)
        cv2.putText(
            img,
            f"{label} {conf:.2f}",
            (x1, max(0, y1 - 6)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6,
            (0, 255, 0),
            2,
        )

def draw_attendance_overlays(img, attendance_detections):
    """
    Draw attendance information from detection metadata.
    
    Args:
        img: frame to draw on
        attendance_detections: list of Detection objects with attendance metadata
    """
    for det in attendance_detections:
        x1, y1, x2, y2 = [int(v) for v in det.bbox]
        metadata = det.metadata or {}
        
        employee_name = metadata.get("employee_name", "Unknown")
        event_type = metadata.get("event_type", "")
        conf = det.conf
        
        # Color based on event type
        if event_type.lower() == "entry":
            color = (0, 255, 0)  # Green for entry
        elif event_type.lower() == "exit":
            color = (0, 0, 255)  # Red for exit
        else:
            color = (255, 255, 0)  # Yellow for unknown
        
        # Draw bounding box
        cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
        
        # Draw label with background
        label = f"{employee_name} - {event_type.upper()} ({conf:.2f})"
        (label_w, label_h), baseline = cv2.getTextSize(
            label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2
        )
        
        cv2.rectangle(img, (x1, y1 - label_h - baseline - 5), 
                     (x1 + label_w, y1), color, -1)
        cv2.putText(img, label, (x1, y1 - 5),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)

def save_attendance_log(tenant: str, cam_id: str, detections: list, log_dir: str):
    """
    Save attendance events to JSON log file.
    
    Args:
        tenant: tenant ID
        cam_id: camera ID
        detections: list of Detection objects with attendance metadata
        log_dir: directory to save logs
    """
    if not detections:
        return
    
    os.makedirs(log_dir, exist_ok=True)
    
    # Create log file path: logs/attendance/{tenant}_{cam_id}_{date}.json
    date_str = datetime.now().strftime("%Y-%m-%d")
    log_file = os.path.join(log_dir, f"{tenant}_{cam_id}_{date_str}.json")
    
    # Load existing logs or create new
    logs = []
    if os.path.exists(log_file):
        try:
            with open(log_file, "r") as f:
                logs = json.load(f)
        except Exception:
            logs = []
    
    # Append new events
    for det in detections:
        metadata = det.metadata or {}
        log_entry = {
            "timestamp": metadata.get("timestamp", time.time()),
            "camera_id": cam_id,
            "tenant": tenant,
            "employee_name": metadata.get("employee_name", "Unknown"),
            "user_id": metadata.get("user_id", ""),
            "employee_code": metadata.get("employee_code", ""),
            "event_type": metadata.get("event_type", ""),
            "confidence": det.conf,
            "bbox": list(det.bbox),
            "location": metadata.get("location", "Unknown"),
            "image_path": metadata.get("image_path", ""),
            "inference_pid": metadata.get("inference_pid")
        }
        logs.append(log_entry)
    
    # Save updated logs
    try:
        with open(log_file, "w") as f:
            json.dump(logs, f, indent=2)
    except Exception as e:
        print(f"[Publisher] Error saving attendance log: {e}")


def _open_writer(path: str, fps: int, w: int, h: int):
    fourcc = cv2.VideoWriter_fourcc(*"MJPG")
    wr = cv2.VideoWriter(path, fourcc, fps, (w, h))
    if wr.isOpened():
        return wr, path


def _decode_json_value(value):
    """Decode Redis values that may be bytes or JSON-encoded strings."""
    if isinstance(value, bytes):
        value = value.decode("utf-8", errors="replace")

    if isinstance(value, str):
        stripped = value.strip()
        if stripped:
            try:
                return json.loads(stripped)
            except (TypeError, ValueError, json.JSONDecodeError):
                return value

    return value


def normalize_detections_payload(stream_name: str, payload: dict) -> dict:
    """
    Normalize detection messages before Pydantic validation.

    Bus/Redis messages may arrive directly, inside an envelope, or with
    JSON-encoded nested values.
    """
    normalized = _decode_json_value(payload)
    if not isinstance(normalized, dict):
        raise ValueError(
            f"Detection payload must be a dictionary, got "
            f"{type(normalized).__name__}"
        )

    known_keys = {
        "tenant",
        "orgId",
        "cam_id",
        "cameraId",
        "seq",
        "model_id",
        "modelId",
        "dets",
        "detections",
    }

    for _ in range(4):
        if known_keys.intersection(normalized):
            break

        unwrapped = None
        for wrapper_key in ("data", "payload", "message", "body"):
            if wrapper_key not in normalized:
                continue

            candidate = _decode_json_value(normalized[wrapper_key])
            if isinstance(candidate, dict):
                unwrapped = candidate
                break

        if unwrapped is None:
            break

        normalized = unwrapped

    normalized = {
        str(key): _decode_json_value(value)
        for key, value in normalized.items()
    }

    aliases = {
        "orgId": "tenant",
        "tenantId": "tenant",
        "cameraId": "cam_id",
        "camId": "cam_id",
        "modelId": "model_id",
        "detections": "dets",
    }

    for source_key, target_key in aliases.items():
        if target_key not in normalized and source_key in normalized:
            normalized[target_key] = normalized[source_key]

    parts = str(stream_name).split(".", 2)
    if len(parts) == 3 and parts[0] == "dets":
        normalized.setdefault("tenant", parts[1])
        normalized.setdefault("cam_id", parts[2])

    detections = _decode_json_value(normalized.get("dets", []))

    if isinstance(detections, dict):
        detections = (
            detections.get("items")
            or detections.get("detections")
            or detections.get("dets")
            or [detections]
        )

    if not isinstance(detections, list):
        raise ValueError(
            f"Detection field 'dets' must be a list, got "
            f"{type(detections).__name__}: {detections!r}"
        )

    normalized["dets"] = [
        _decode_json_value(detection)
        for detection in detections
    ]

    try:
        normalized["seq"] = int(normalized.get("seq", 0))
    except (TypeError, ValueError):
        normalized["seq"] = 0

    normalized.setdefault("model_id", "unknown")
    return normalized


def _fire_smoke_category_id(kind: str) -> str:
    env_name = (
        "FIRE_CATEGORY_ID"
        if kind == "fire"
        else "SMOKE_CATEGORY_ID"
    )
    return str(os.getenv(env_name, "")).strip()


def main():
    ap = argparse.ArgumentParser(description="Publisher/Evidence Service (multi-cam)")
    ap.add_argument(
        "--config",
        required=True,
        help='JSON {redis_url, cams:[{tenant,cam_id,models:[]}], fps, preview_out, attendance_log_dir}',
    )
    args = ap.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    logger = setup_logger("publisher_service", "all")
    logger.info("[publisher] config path={}", args.config)
    profiler = get_global_profiler().get_profiler("publisher_service")
    profiler.periodic_dump(interval_sec=30)
    
    redis_url = cfg["redis_url"]
    cams = cfg["cams"]
    fps = int(cfg.get("fps", 12))
    preview_out = cfg.get("preview_out", "./_preview")
    attendance_log_dir = cfg.get("attendance_log_dir", "./logs/attendance")
    
    os.makedirs(attendance_log_dir, exist_ok=True)
    
    bus = Bus(redis_url)
    
    # Preview cleanup commented out - not saving preview videos
    # cleanup_manager = PreviewVideoCleanup(
    #     preview_dir=preview_out,
    #     retention_hours=1,
    #     cleanup_interval_sec=300
    # )
    # cleanup_manager.start()
    # logger.info("[publisher] Preview video cleanup manager started | dir={} retention=1h", preview_out)
    
    # WebSocketHandler reads settings from environment variables.
    # The active factory takes no positional configuration argument.
    ws_handler = create_websocket_handler()
    if ws_handler:
        logger.info("[publisher] WebSocket handler initialized")
    else:
        logger.warning(
            "[publisher] WebSocket handler unavailable/disabled; "
            "UI incidents will not be sent"
        )

    # Build stream lists
    s_frames = []
    s_dets = []
    s_inc = []
    
    for c in cams:
        # Check what models this camera uses
        model_types = [m["type"] for m in c.get("models", [])]
        
        if "attendance" in model_types:
            # Attendance frames come from common stream
            if "frames.attendance" not in s_frames:
                s_frames.append("frames.attendance")
        else:
            # Other models use per-camera streams
            for model in c.get("models", []):
                model_type = model.get("type", "unknown")
                stream = f"frames.{c['tenant']}.{c['cam_id']}.{model_type}"
                if stream not in s_frames:
                    s_frames.append(stream)
        
        # Detections and incidents remain per-camera
        s_dets.append(f"dets.{c['tenant']}.{c['cam_id']}")
        s_inc.append(f"incidents.{c['tenant']}.{c['cam_id']}")
    
    group = "g_publisher"
    for s in (s_frames + s_dets + s_inc):
        bus.xgroup_create(s, group)

    # State
    shm_cache = {}
    latest_frame = {}
    latest_dets = defaultdict(list)
    writers = {}
    lock = threading.Lock()
    stop = {"flag": False}

    def handle_signal(*_):
        stop["flag"] = True
        profiler.dump_stats()
        # cleanup_manager.stop()
        # logger.info("[publisher] Preview video cleanup manager stopped")

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    def on_frame(_s, _id, payload):
        frame_start = time.time()
        try:
            meta = FrameMeta(**payload)
            key = (meta.shm_name, meta.slots, meta.shape)
            ring = shm_cache.get(key)
            if ring is None:
                ring = ShmRing(meta.shm_name, meta.slots, meta.shape, create=False)
                shm_cache[key] = ring
                logger.info("[publisher] attached SHM {} slots={} shape={}", 
                          meta.shm_name, meta.slots, meta.shape)
            f = ring.read(meta.slot).copy()
            with lock:
                latest_frame[(meta.tenant, meta.cam_id)] = f
            
            profiler.record(event_type="frame_received")
        except Exception as e:
            logger.error("[publisher] on_frame error: {}", e)
        finally:
            latency_ms = (time.time() - frame_start) * 1000
            profiler.record(latency_ms=latency_ms)

    def on_dets(_s, _id, payload):
        det_start = time.time()
        try:
            normalized_payload = normalize_detections_payload(_s, payload)
            msg = DetectionsMsg.model_validate(normalized_payload)
            
            # Store Detection objects
            detections = list(msg.dets)
            
            with lock:
                latest_dets[(msg.tenant, msg.cam_id)] = detections
            
            # Check if this is attendance model
            if msg.model_id == "attendance_unified":
                # Save to JSON log with metadata from detections
                save_attendance_log(msg.tenant, msg.cam_id, detections, attendance_log_dir)
                
                # Send to WebSocket
                if ws_handler:
                    for det in detections:
                        metadata = det.metadata or {}
                        try:
                            ws_handler.send_attendance_data(
                                user_id=metadata.get("user_id", metadata.get("employee_name", "Unknown")),
                                camera_id=msg.cam_id,
                                location=metadata.get("location", "Unknown"),
                                log_type=metadata.get("event_type", "UNKNOWN").upper(),
                                log_time=int(metadata.get("timestamp", time.time())),
                                evidence_image=metadata.get("image_path", ""),
                                # inference_pid=metadata.get("inference_pid") todo
                            )
                        except Exception as e:
                            logger.error("[publisher] WebSocket attendance error: {}", e)
                
                logger.info("[publisher] Attendance: {}/{} - {} events",
                          msg.tenant, msg.cam_id, len(detections))
            
            # Confirmed fire/smoke events arrive here as DetectionsMsg.
            # Send one UI incident per class, not one incident per box.
            fire_smoke_by_class = defaultdict(list)
            for det in detections:
                class_name = str(det.cls).strip().lower()
                if class_name in ("fire", "smoke"):
                    fire_smoke_by_class[class_name].append(det)

            for detection_type, class_detections in fire_smoke_by_class.items():
                strongest = max(
                    class_detections,
                    key=lambda detection: float(detection.conf),
                )
                metadata = strongest.metadata or {}
                started_at = int(
                    float(metadata.get("timestamp", time.time()))
                )
                event_id = str(
                    metadata.get("event_id")
                    or (
                        f"firesmoke-{msg.cam_id}-{msg.seq}-"
                        f"{detection_type}-{uuid.uuid4().hex[:8]}"
                    )
                )
                category_id = _fire_smoke_category_id(detection_type)

                if not ws_handler:
                    logger.error(
                        "[publisher] {} detected but WebSocket handler "
                        "is unavailable; event_id={}",
                        detection_type,
                        event_id,
                    )
                    continue

                try:
                    sent = ws_handler.send_fire_smoke_alert(
                        camera_id=msg.cam_id,
                        detection_type=detection_type,
                        event_id=event_id,
                        started_at=started_at,
                        category_id=category_id,
                        confidence=float(strongest.conf),
                    )

                    # Fire/smoke inference saves evidence locally and includes
                    # those paths in detection metadata. Upload the video and
                    # attach its backend URL to the incident after it is sent.
                    evidence_video = metadata.get("evidence_video")
                    if sent and evidence_video:
                        if os.path.isfile(evidence_video):
                            ws_handler.upload_and_send_video_evidence_async(
                                event_id,
                                evidence_video,
                            )
                        else:
                            logger.warning(
                                "[publisher] {} evidence video is missing: {}",
                                detection_type,
                                evidence_video,
                            )

                    if sent:
                        logger.info(
                            "[publisher] UI {} incident sent cam={} "
                            "score={:.3f} event_id={} category_id={}",
                            detection_type,
                            msg.cam_id,
                            float(strongest.conf),
                            event_id,
                            category_id or "<empty>",
                        )
                    else:
                        logger.error(
                            "[publisher] UI {} incident send returned False "
                            "cam={} event_id={}",
                            detection_type,
                            msg.cam_id,
                            event_id,
                        )
                except Exception as e:
                    logger.error(
                        "[publisher] WebSocket fire/smoke error: {}",
                        e,
                    )

            profiler.record(event_type=f"detections_received_{len(msg.dets)}")
        except Exception as e:
            logger.error("[publisher] on_dets error: {}", e)
        finally:
            latency_ms = (time.time() - det_start) * 1000
            profiler.record(latency_ms=latency_ms)

    def on_inc(_s, _id, payload):
        try:
            msg = IncidentMsg(**payload)
            logger.info("[publisher] Incident: {}/{} - kind={} score={:.3f}",
                       msg.tenant, msg.cam_id, msg.kind, msg.score)
            profiler.record(event_type=f"incident_{msg.kind}")
            
            if ws_handler:
                try:
                    incident_kind = str(msg.kind).strip().lower()
                    incident_event_id = (
                        f"incident-{msg.cam_id}-"
                        f"{int(float(msg.t_event) * 1000)}-"
                        f"{incident_kind}"
                    )
                    ws_handler.send_incident_data(
                        camera_id=msg.cam_id,
                        kind=incident_kind,
                        score=msg.score,
                        evidence_videos=[],
                        title=f"{incident_kind.upper()} Detection",
                        started_at=int(msg.t_event),
                        category_id=(
                            _fire_smoke_category_id(incident_kind)
                            if incident_kind in ("fire", "smoke")
                            else ""
                        ),
                        event_id=incident_event_id,
                    )
                except Exception as e:
                    logger.error("[publisher] WebSocket incident error: {}", e)

        except Exception as e:
            logger.error("[publisher] on_inc error: {}", e)

    def consume():
        streams = s_frames + s_dets + s_inc
        def route(s, i, p):
            if s in s_frames:
                on_frame(s, i, p)
            elif s in s_dets:
                on_dets(s, i, p)
            else:
                on_inc(s, i, p)
        
        logger.info("[publisher] subscribing: frames={} dets={} inc={}",
                   len(s_frames), len(s_dets), len(s_inc))
        while not stop["flag"]:
            bus.xreadgroup_loop(group, "publisher", streams, route, block_ms=200)

    threading.Thread(target=consume, daemon=True).start()

    # PREVIEW ENCODING DISABLED - Keep main thread alive for consuming
    logger.info("[publisher] Preview video encoding DISABLED - running in consumer-only mode")
    
    try:
        while not stop["flag"]:
            time.sleep(1)
    finally:
        if ws_handler:
            ws_handler.disconnect()
            logger.info("[publisher] WebSocket disconnected")


if __name__ == "__main__":
    main()
