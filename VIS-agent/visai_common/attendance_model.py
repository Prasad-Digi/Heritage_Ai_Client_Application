import os
import cv2
import numpy as np
import pickle
import json
import threading
import time
import sqlite3
from pathlib import Path
from datetime import datetime
from typing import Dict, Optional, Any, List, Tuple
from collections import defaultdict, deque
from insightface.app import FaceAnalysis
from visai_common.schemas import AttendanceEvent
from visai_common.unauthorized_access_detector import UnauthorizedAccessDetector
from visai_common.websocket_handler import create_websocket_handler
import queue
from concurrent.futures import ThreadPoolExecutor
from visai_common.evidence_utils import (
    generate_event_id,
    save_evidence_image,
)

class PersonTracker:
    """Track a recognized person across frames for exit detection.

    NOTE: This tracker is keyed by recognized employee name/code (string). It is not a full multi-object tracker.
    """

    def __init__(self, tracking_frames: int = 10):
        self.last_seen_frame = 0
        self.employee_code = None
        self.confidence = 0.0
        self.exit_triggered = False  # Flag to prevent duplicate exits

        # Exit-zone state
        self.in_exit_zone = False
        self.frames_in_zone = 0
        self.zone_entry_side = None  # 'left' | 'right'

        # Movement history: store centers (x, y)
        from collections import deque
        self.positions = deque(maxlen=max(2, tracking_frames))

    def update_position(
        self,
        frame_num: int,
        center_x: float = None,
        center_y: float = None,
        in_exit_zone: bool = None,
        frame_width: int = None,
        exit_zone: dict = None,
    ):
        """Update tracker state for this frame.

        Backwards compatible: callers may still pass only (frame_num).
        """
        self.last_seen_frame = frame_num

        if center_x is None or center_y is None or in_exit_zone is None or frame_width is None or exit_zone is None:
            return

        prev_in_zone = self.in_exit_zone
        prev_pos = self.positions[-1] if len(self.positions) else None

        self.positions.append((float(center_x), float(center_y)))
        self.in_exit_zone = bool(in_exit_zone)

        if self.in_exit_zone:
            self.frames_in_zone = self.frames_in_zone + 1 if prev_in_zone else 1

            # On first entry into zone determine entry side (based on previous x vs zone)
            if not prev_in_zone:
                x_start_px = float(exit_zone["x_start"]) * float(frame_width)
                x_end_px = float(exit_zone["x_end"]) * float(frame_width)

                entry_side = None
                if prev_pos is not None:
                    prev_x = float(prev_pos[0])
                    if prev_x < x_start_px:
                        entry_side = "left"
                    elif prev_x > x_end_px:
                        entry_side = "right"

                if entry_side is None:
                    zone_center = (x_start_px + x_end_px) / 2.0
                    entry_side = "left" if float(center_x) <= zone_center else "right"

                self.zone_entry_side = entry_side
        else:
            self.frames_in_zone = 0
            self.zone_entry_side = None

    def get_movement_direction(self, min_step_px: float = 5.0, consistency_threshold: float = 0.65):
        """Return 'left_to_right' or 'right_to_left' if motion is consistent, else None."""
        if len(self.positions) < 3:
            return None

        diffs = []
        prev_x = self.positions[0][0]
        for x, _y in list(self.positions)[1:]:
            diffs.append(float(x) - float(prev_x))
            prev_x = float(x)

        pos = sum(1 for d in diffs if d > min_step_px)
        neg = sum(1 for d in diffs if d < -min_step_px)
        total = pos + neg
        if total == 0:
            return None

        if (pos / total) >= consistency_threshold:
            return "left_to_right"
        if (neg / total) >= consistency_threshold:
            return "right_to_left"
        return None

    def get_horizontal_distance_traveled(self) -> float:
        if len(self.positions) < 2:
            return 0.0
        xs = [p[0] for p in self.positions]
        return float(max(xs) - min(xs))

class AttendanceRecognitionSystem:
    """Face recognition-based attendance with entry/exit detection."""

    def __init__(self, camera_id: str, camera_name: str, org_id: str,
                inference_pid: int,
                api_attendance_model: Optional[Dict[str, Any]] = None,
                unauthorized_model: Optional[Dict[str, Any]] = None,
                global_face_model = None,
                global_employee_db: Optional[Dict[str, np.ndarray]] = None):

        if api_attendance_model is None:
            raise ValueError("[ATTENDANCE] Missing Attendance Model configuration")

        self.camera_id = camera_id
        self.camera_name = camera_name
        self.org_id = org_id
        self.inference_pid = inference_pid

        self.train_dir = api_attendance_model.get("train_dir")
        self.base_log_dir = Path(api_attendance_model.get("log_dir", "./attendance_output"))
        self.output_dir = self.base_log_dir / camera_id
        self.threshold = api_attendance_model.get("threshold", 0.45)
        self.db_path = api_attendance_model.get("db_path")

        if not self.db_path:
            self.db_path = str(self.output_dir / "employee_test_diadam.pkl")

        self.location = api_attendance_model.get("location", "Unknown")

        # ==================================================================
        # CAMERA ROLE LOGIC: "entry" | "exit"
        # ==================================================================
        # IMPORTANT:
        #   api_attendance_model["type"] is normally the MODEL KIND
        #   ("attendance"), not the Mongo attendance camera role.
        #
        # The backend maps Mongo attendance.type to model["case"]. Therefore
        # the role must be read from "case" first. We also read api_cache.json
        # because some generated infer_attendance_<camera>.json files omit
        # "case" and contain only type="attendance".
        #
        # api_cache.json is checked periodically, so when the supervisor polls
        # Mongo/API and updates the cache, this running model switches between
        # ENTRY and EXIT without requiring a manual code edit.
        self._attendance_config = dict(api_attendance_model)
        self.camera_type_refresh_interval = max(
            1.0,
            float(api_attendance_model.get("camera_type_refresh_interval", 5.0))
        )
        self._last_camera_type_refresh = 0.0
        self._camera_type_source = "startup"
        self._runtime_api_cache_path = self._find_api_cache_path()

        config_type, config_source = self._extract_camera_type(api_attendance_model)
        runtime_type, runtime_source = self._read_camera_type_from_runtime()

        # Runtime API cache is authoritative because it reflects Mongo/API.
        # The passed config is the next choice. Environment is fallback only.
        env_type = self._normalize_camera_type(
            os.environ.get("VISAI_CAMERA_TYPE", "")
        )

        if runtime_type:
            self.camera_type = runtime_type
            self._camera_type_source = runtime_source
        elif config_type:
            self.camera_type = config_type
            self._camera_type_source = config_source
        elif env_type:
            self.camera_type = env_type
            self._camera_type_source = "environment:VISAI_CAMERA_TYPE"
        else:
            self.camera_type = "entry"
            self._camera_type_source = "safe-default"
            print(
                "[ATTENDANCE] WARNING: Camera role was not found. "
                "Defaulting to ENTRY until api_cache.json provides case=entry/exit."
            )

        direct_model_type = str(api_attendance_model.get("type", "")).strip().lower()
        if direct_model_type and direct_model_type not in ("entry", "exit"):
            print(
                f"[ATTENDANCE] Ignoring model type={direct_model_type!r}; "
                "camera role comes from case=entry/exit."
            )

        # BIG STARTUP BANNER - impossible to miss in console
        print("\n" + "="*78)
        print("[ATTENDANCE] MODEL VERSION: mongo-role-presence-sync-v2")
        print(f"[ATTENDANCE] CAMERA MODE:    {self.camera_type.upper()}")
        print(f"[ATTENDANCE] ROLE SOURCE:   {self._camera_type_source}")
        print(f"[ATTENDANCE] CAMERA ID:     {camera_id}")
        print(f"[ATTENDANCE] CAMERA NAME:   {camera_name}")
        print(f"[ATTENDANCE] API CACHE:     {self._runtime_api_cache_path or 'not found yet'}")
        print("="*78 + "\n")

        # Exit detection configuration (kept for reference / legacy, but NOT used for type-based logic)
        self.exit_direction = api_attendance_model.get("exit_direction", "left_to_right")
        exit_zone = api_attendance_model.get("exitZoneConfig", {})
        self.exit_zone = {
            "x_start": exit_zone.get("exitZoneXStart", 0.4),
            "x_end": exit_zone.get("exitZoneXEnd", 1.0),
            "y_start": exit_zone.get("exitZoneYStart", 0.0),
            "y_end": exit_zone.get("exitZoneYEnd", 1.0),
            "frames_in_required": int(exit_zone.get("framesInZoneRequired", 8)),
        }

        self.tracking_frames = int(api_attendance_model.get("tracking_frames", 10))
        self.min_crossing_distance = float(api_attendance_model.get("min_crossing_distance", 50))
        self.direction_consistency_threshold = float(api_attendance_model.get("direction_consistency_threshold", 0.5))

        movement_threshold = float(api_attendance_model.get("movement_threshold", 50))
        self._movement_step_px = float(max(3.0, movement_threshold / 10.0))

        self.images_dir = self.output_dir / "attendance_images"
        self.logs_dir = self.output_dir / "logs"
        self.images_dir.mkdir(parents=True, exist_ok=True)
        self.logs_dir.mkdir(parents=True, exist_ok=True)

        # Shared durable presence store. Entry and exit camera processes use the
        # same SQLite file, so presence does not disappear when a person leaves
        # the camera frame or when the supervisor restarts a worker.
        configured_presence_db = (
            api_attendance_model.get("presence_db_path")
            or api_attendance_model.get("presenceDbPath")
            or api_attendance_model.get("session_db_path")
            or api_attendance_model.get("sessionDbPath")
        )
        if configured_presence_db:
            self.presence_db_path = Path(configured_presence_db)
        else:
            self.presence_db_path = (
                self.base_log_dir / "_shared" / self.org_id /
                "attendance_presence.sqlite3"
            )
        self.presence_db_path.parent.mkdir(parents=True, exist_ok=True)
        self._presence_db_lock = threading.RLock()
        self._initialize_presence_store()
        print(f"[ATTENDANCE] Shared presence DB: {self.presence_db_path}")

        timestamp = int(time.time() * 1000)
        process_id = os.getpid()
        self.json_log_path = self.logs_dir / f"attendance_{camera_id}_{process_id}_{timestamp}.json"
        self.summary_log_path = self.logs_dir / f"attendance_summary_{camera_id}_{process_id}_{timestamp}.json"
        self.current_summary_path = self.logs_dir / f"attendance_current_{camera_id}.json"
        print(f"[ATTENDANCE] Per-camera log file: {self.json_log_path}")
        print(f"[ATTENDANCE] Current presence snapshot: {self.current_summary_path}")

        # Tracking state
        self.trackers: Dict[str, PersonTracker] = {}
        self.current_frame_num = 0
        self.tracker_timeout_frames = 120

        # Entry/exit time tracking
        self.entry_times: Dict[str, float] = {}
        self.exit_times: Dict[str, float] = {}
        self.daily_sessions: Dict[str, List[Dict]] = defaultdict(list)

        # Presence tracking
        self.employee_presence: Dict[str, bool] = defaultdict(bool)
        self.employee_last_seen: Dict[str, float] = {}
        # Presence is attendance state, not face visibility. It must remain
        # present after ENTRY until an EXIT event changes it.
        self.presence_timeout = 0.0

        # Cooldowns
        self.last_seen: Dict[str, float] = {}
        self.last_entry_time: Dict[str, float] = {}
        self.last_exit_time: Dict[str, float] = {}
        self.entry_cooldown = 15.0
        self.exit_cooldown = 15.0

        # Summary generation state
        self.last_summary_time = time.time()
        self.summary_interval = 3600
        self.daily_stats: Dict[str, Dict] = defaultdict(lambda: {
            "total_entries": 0,
            "total_exits": 0,
            "total_time_spent": 0.0,
            "last_entry": None,
            "last_exit": None,
            "sessions": []
        })

        try:
            self.ws_handler = create_websocket_handler()
            if self.ws_handler:
                print(f"[ATTENDANCE] WebSocket handler initialized for camera {self.camera_id}")
            else:
                self.ws_handler = None
        except Exception as e:
            print(f"[ATTENDANCE] WebSocket handler creation failed: {e}")
            self.ws_handler = None

        # Unauthorized access detector setup
        unauth_cfg = unauthorized_model or {}
        if not unauth_cfg and api_attendance_model:
            unauth_cfg = api_attendance_model.get("unauthorized_cfg") or \
                        api_attendance_model.get("unauthorized") or \
                        api_attendance_model.get("unauthorized_access") or {}

        log_dir = unauth_cfg.get("logDir") or "./unauthorized_access_logs"
        blacklisted = unauth_cfg.get("blacklisted_people") or []
        allowed = unauth_cfg.get("allowed_people") or []
        zone = unauth_cfg.get("zone")
        cooldown = unauth_cfg.get("cooldown_s") or 10.0

        if unauth_cfg.get("enabled", True):
            self.unauthorized_detector = UnauthorizedAccessDetector(
                camera_id=self.camera_id,
                camera_name=self.camera_name,
                org_id=self.org_id,
                location=self.location,
                log_dir=log_dir,
                blacklisted_employees=blacklisted,
                allowed_employees=allowed,
                unauthorized_zone=zone,
                video_duration_sec=unauth_cfg.get("video_duration_sec", 10.0),
                fps_capture=unauth_cfg.get("fps_capture", 20.0),
                alert_cooldown=cooldown
            )
        else:
            self.unauthorized_detector = None
            print("[ATTENDANCE] Unauthorized-access detection disabled by camera config")

        # Initialize face recognition model
        if global_face_model is not None:
            self.app = global_face_model
            print(f"[ATTENDANCE] Using global face model for PID {self.inference_pid}")
        else:
            print(f"[ATTENDANCE] WARNING: No global model provided, creating new one for camera {camera_id}")
            try:
                self.app = FaceAnalysis(name='buffalo_l', providers=['CUDAExecutionProvider'])
                self.app.prepare(ctx_id=0, det_size=(320, 320))
                print(f"[ATTENDANCE] Face recognition initialized for PID {self.inference_pid}")
            except Exception as e:
                print(f"[ATTENDANCE] GPU initialization failed, falling back to CPU: {e}")
                try:
                    self.app = FaceAnalysis(name='buffalo_l', providers=['CPUExecutionProvider'])
                    self.app.prepare(ctx_id=-1, det_size=(320, 320))
                    print(f"[ATTENDANCE] Face recognition initialized with CPU for PID {self.inference_pid}")
                except Exception as cpu_error:
                    print(f"[ATTENDANCE] Failed to initialize face recognition: {cpu_error}")
                    raise

        # Load employee database
        if global_employee_db is not None:
            self.employee_db = global_employee_db
            print(f"[ATTENDANCE] Using global database with {len(self.employee_db)} employees for camera {camera_id}")
        else:
            print(f"[ATTENDANCE] WARNING: No global database provided, loading for camera {camera_id}")
            self.employee_db = self._build_or_load_database(self.train_dir)

        # Upload queue for async operations
        self.upload_queue = queue.Queue(maxsize=2000)
        self.upload_executor = ThreadPoolExecutor(max_workers=3, thread_name_prefix=f"upload_{camera_id}")
        self.upload_stop = threading.Event()

        for i in range(3):
            self.upload_executor.submit(self._upload_worker, worker_id=i)

        print(f"[ATTENDANCE] Async upload queue initialized with 3 workers for {self.camera_name}")
        print(f"[ATTENDANCE] Ready | Camera: {self.camera_name}, DB size: {len(self.employee_db)}, PID: {self.inference_pid}")

    @staticmethod
    def _normalize_camera_type(value: Any) -> Optional[str]:
        """Return entry/exit for a valid camera role, otherwise None."""
        if value is None:
            return None
        normalized = str(value).strip().lower()
        return normalized if normalized in ("entry", "exit") else None

    def _extract_camera_type(
        self,
        config: Optional[Dict[str, Any]]
    ) -> Tuple[Optional[str], Optional[str]]:
        """Extract the camera role without confusing model type='attendance'."""
        if not isinstance(config, dict):
            return None, None

        # These are explicit role keys. `case` is what api_cache.json currently
        # uses after mapping Mongo attendance.type.
        for key in (
            "case",
            "camera_role",
            "cameraRole",
            "camera_type",
            "cameraType",
            "attendance_type",
            "attendanceType",
            "mode",
        ):
            value = self._normalize_camera_type(config.get(key))
            if value:
                return value, f"config:{key}"

        # A full camera document may be supplied instead of only the model.
        nested = config.get("attendance")
        if isinstance(nested, dict):
            for key in (
                "type",
                "case",
                "camera_role",
                "cameraRole",
                "camera_type",
                "cameraType",
                "mode",
            ):
                value = self._normalize_camera_type(nested.get(key))
                if value:
                    return value, f"config:attendance.{key}"

        # Direct `type` is accepted only when it is literally entry/exit.
        # Values such as "attendance" are model kinds and must be ignored.
        direct_type = self._normalize_camera_type(config.get("type"))
        if direct_type:
            return direct_type, "config:type"

        return None, None

    def _runtime_config_candidates(self) -> List[Path]:
        """Return possible runtime files for this project/camera."""
        candidates: List[Path] = []

        cwd = Path.cwd().resolve()
        candidates.append(cwd / "_runtime_cfg" / "api_cache.json")
        candidates.append(
            cwd / "_runtime_cfg" / f"infer_attendance_{self.camera_id}.json"
        )

        try:
            current_file = Path(__file__).resolve()
            for parent in list(current_file.parents)[:6]:
                candidates.append(parent / "_runtime_cfg" / "api_cache.json")
                candidates.append(
                    parent / "_runtime_cfg" /
                    f"infer_attendance_{self.camera_id}.json"
                )
        except Exception:
            pass

        unique: List[Path] = []
        seen = set()
        for candidate in candidates:
            key = str(candidate)
            if key not in seen:
                seen.add(key)
                unique.append(candidate)
        return unique

    def _find_api_cache_path(self) -> Optional[Path]:
        for candidate in self._runtime_config_candidates():
            if candidate.name == "api_cache.json" and candidate.exists():
                return candidate
        return None

    def _read_camera_type_from_runtime(
        self
    ) -> Tuple[Optional[str], Optional[str]]:
        """Read this camera's current role from supervisor runtime files."""
        for path in self._runtime_config_candidates():
            if not path.exists():
                continue

            try:
                with open(path, "r", encoding="utf-8") as handle:
                    payload = json.load(handle)
            except (OSError, ValueError, TypeError) as exc:
                # The supervisor may be replacing the file at this exact moment.
                # Keep the last valid role and retry on the next refresh.
                if getattr(self, "_last_runtime_read_error", None) != str(exc):
                    print(
                        f"[ATTENDANCE] Runtime role read delayed for {path}: {exc}"
                    )
                    self._last_runtime_read_error = str(exc)
                continue

            if path.name == "api_cache.json":
                desired = payload.get("desired", payload)
                models = desired.get("models", {}) if isinstance(desired, dict) else {}

                if isinstance(models, dict):
                    exact_id = f"attendance_{self.camera_id}"

                    # Prefer exact model key/id for this camera.
                    ordered_models = []
                    if exact_id in models and isinstance(models[exact_id], dict):
                        ordered_models.append((exact_id, models[exact_id]))

                    for model_id, model_cfg in models.items():
                        if not isinstance(model_cfg, dict):
                            continue
                        if model_id == exact_id:
                            continue

                        cfg_id = str(model_cfg.get("id", ""))
                        cfg_cam_id = str(
                            model_cfg.get("cam_id")
                            or model_cfg.get("camera_id")
                            or model_cfg.get("cameraId")
                            or ""
                        )

                        if (
                            cfg_cam_id == self.camera_id
                            or cfg_id == exact_id
                            or (
                                cfg_id.startswith("attendance_")
                                and cfg_id.endswith(self.camera_id)
                            )
                        ):
                            ordered_models.append((model_id, model_cfg))

                    for model_id, model_cfg in ordered_models:
                        runtime_location = str(model_cfg.get("location") or "").strip()
                        if runtime_location and (
                            not getattr(self, "location", None)
                            or str(self.location).strip().lower() == "unknown"
                        ):
                            self.location = runtime_location
                        role, source = self._extract_camera_type(model_cfg)
                        if role:
                            self._runtime_api_cache_path = path
                            return (
                                role,
                                f"{path.name}:models.{model_id}.{source}"
                            )

                # Optional fallback if the cache later contains full cameras.
                tenants = desired.get("tenants", []) if isinstance(desired, dict) else []
                if isinstance(tenants, list):
                    for tenant in tenants:
                        if not isinstance(tenant, dict):
                            continue
                        for camera in tenant.get("cameras", []) or []:
                            if not isinstance(camera, dict):
                                continue
                            camera_id = str(
                                camera.get("id")
                                or camera.get("_id")
                                or camera.get("camera_id")
                                or ""
                            )
                            if camera_id != self.camera_id:
                                continue
                            role, source = self._extract_camera_type(camera)
                            if role:
                                self._runtime_api_cache_path = path
                                return role, f"{path.name}:camera.{source}"

            else:
                # Per-camera inference config may eventually include `case`.
                model_cfg = payload.get("model", payload)
                role, source = self._extract_camera_type(model_cfg)
                if role:
                    return role, f"{path.name}:{source}"

        return None, None

    def _clear_role_specific_runtime_state(self) -> None:
        """Prevent entry state leaking into exit mode, or vice versa."""
        for attr_name in (
            "last_seen",
            "last_entry_time",
            "last_exit_time",
            "employee_last_seen",
            "trackers",
        ):
            value = getattr(self, attr_name, None)
            if hasattr(value, "clear"):
                value.clear()

    def _refresh_camera_type_from_runtime(self, force: bool = False) -> bool:
        """Refresh role from api_cache.json. Return True when mode changes."""
        now = time.time()
        if (
            not force
            and now - self._last_camera_type_refresh
            < self.camera_type_refresh_interval
        ):
            return False

        self._last_camera_type_refresh = now
        runtime_type, runtime_source = self._read_camera_type_from_runtime()
        if not runtime_type:
            return False

        if runtime_type == self.camera_type:
            self._camera_type_source = runtime_source or self._camera_type_source
            return False

        previous = self.camera_type
        self.camera_type = runtime_type
        self._camera_type_source = runtime_source or "runtime"
        self._clear_role_specific_runtime_state()

        print("\n" + "!" * 78)
        print(
            f"[ATTENDANCE] CAMERA MODE CHANGED: "
            f"{previous.upper()} -> {self.camera_type.upper()}"
        )
        print(f"[ATTENDANCE] SOURCE: {self._camera_type_source}")
        print(
            "[ATTENDANCE] New detections will now be logged only as "
            f"{self.camera_type.upper()}."
        )
        print("!" * 78 + "\n")
        return True


    def _presence_connection(self) -> sqlite3.Connection:
        """Open the shared attendance presence database."""
        connection = sqlite3.connect(
            str(self.presence_db_path),
            timeout=30.0,
            isolation_level=None,
        )
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA busy_timeout = 30000")
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("PRAGMA synchronous = NORMAL")
        return connection

    def _initialize_presence_store(self) -> None:
        """Create the shared presence table used by all attendance cameras."""
        with self._presence_db_lock:
            connection = self._presence_connection()
            try:
                connection.execute(
                    """
                    CREATE TABLE IF NOT EXISTS attendance_presence (
                        org_id TEXT NOT NULL,
                        employee_code TEXT NOT NULL,
                        is_present INTEGER NOT NULL DEFAULT 0,
                        entry_time REAL,
                        last_event_time REAL NOT NULL,
                        last_event_type TEXT NOT NULL,
                        camera_id TEXT,
                        updated_at_iso TEXT NOT NULL,
                        PRIMARY KEY (org_id, employee_code)
                    )
                    """
                )
            finally:
                connection.close()

    def _read_presence_row(self, employee_code: str) -> Optional[Dict[str, Any]]:
        """Return the latest shared presence row for one employee."""
        with self._presence_db_lock:
            connection = self._presence_connection()
            try:
                row = connection.execute(
                    """
                    SELECT org_id, employee_code, is_present, entry_time,
                           last_event_time, last_event_type, camera_id,
                           updated_at_iso
                    FROM attendance_presence
                    WHERE org_id = ? AND employee_code = ?
                    """,
                    (self.org_id, employee_code),
                ).fetchone()
                return dict(row) if row else None
            finally:
                connection.close()

    def _is_employee_present_shared(self, employee_code: str) -> bool:
        row = self._read_presence_row(employee_code)
        return bool(row and int(row.get("is_present", 0)) == 1)

    def _record_shared_entry(
        self,
        employee_code: str,
        timestamp: float,
    ) -> Tuple[bool, Optional[float]]:
        """Atomically mark an employee present.

        Returns (accepted, entry_time). A repeated ENTRY while already present
        is rejected so it cannot create duplicate attendance rows.
        """
        with self._presence_db_lock:
            connection = self._presence_connection()
            try:
                connection.execute("BEGIN IMMEDIATE")
                row = connection.execute(
                    """
                    SELECT is_present, entry_time, last_event_type
                    FROM attendance_presence
                    WHERE org_id = ? AND employee_code = ?
                    """,
                    (self.org_id, employee_code),
                ).fetchone()

                if row and int(row["is_present"]) == 1:
                    connection.execute("COMMIT")
                    return False, (
                        float(row["entry_time"])
                        if row["entry_time"] is not None
                        else None
                    )

                iso_time = datetime.fromtimestamp(timestamp).isoformat()
                connection.execute(
                    """
                    INSERT INTO attendance_presence (
                        org_id, employee_code, is_present, entry_time,
                        last_event_time, last_event_type, camera_id,
                        updated_at_iso
                    )
                    VALUES (?, ?, 1, ?, ?, 'entry', ?, ?)
                    ON CONFLICT(org_id, employee_code) DO UPDATE SET
                        is_present = 1,
                        entry_time = excluded.entry_time,
                        last_event_time = excluded.last_event_time,
                        last_event_type = 'entry',
                        camera_id = excluded.camera_id,
                        updated_at_iso = excluded.updated_at_iso
                    """,
                    (
                        self.org_id,
                        employee_code,
                        timestamp,
                        timestamp,
                        self.camera_id,
                        iso_time,
                    ),
                )
                connection.execute("COMMIT")
                return True, timestamp
            except Exception:
                try:
                    connection.execute("ROLLBACK")
                except Exception:
                    pass
                raise
            finally:
                connection.close()

    def _record_shared_exit(
        self,
        employee_code: str,
        timestamp: float,
    ) -> Tuple[bool, Optional[float]]:
        """Atomically mark an employee absent.

        An unmatched first EXIT is accepted for backward compatibility.
        Repeated EXIT events while already absent are rejected.
        Returns (accepted, previous_entry_time).
        """
        with self._presence_db_lock:
            connection = self._presence_connection()
            try:
                connection.execute("BEGIN IMMEDIATE")
                row = connection.execute(
                    """
                    SELECT is_present, entry_time, last_event_type
                    FROM attendance_presence
                    WHERE org_id = ? AND employee_code = ?
                    """,
                    (self.org_id, employee_code),
                ).fetchone()

                if (
                    row
                    and int(row["is_present"]) == 0
                    and str(row["last_event_type"]).lower() == "exit"
                ):
                    connection.execute("COMMIT")
                    return False, None

                entry_time = None
                if row and int(row["is_present"]) == 1:
                    if row["entry_time"] is not None:
                        entry_time = float(row["entry_time"])

                iso_time = datetime.fromtimestamp(timestamp).isoformat()
                connection.execute(
                    """
                    INSERT INTO attendance_presence (
                        org_id, employee_code, is_present, entry_time,
                        last_event_time, last_event_type, camera_id,
                        updated_at_iso
                    )
                    VALUES (?, ?, 0, NULL, ?, 'exit', ?, ?)
                    ON CONFLICT(org_id, employee_code) DO UPDATE SET
                        is_present = 0,
                        entry_time = NULL,
                        last_event_time = excluded.last_event_time,
                        last_event_type = 'exit',
                        camera_id = excluded.camera_id,
                        updated_at_iso = excluded.updated_at_iso
                    """,
                    (
                        self.org_id,
                        employee_code,
                        timestamp,
                        self.camera_id,
                        iso_time,
                    ),
                )
                connection.execute("COMMIT")
                return True, entry_time
            except Exception:
                try:
                    connection.execute("ROLLBACK")
                except Exception:
                    pass
                raise
            finally:
                connection.close()

    def _get_shared_present_employees(self) -> List[str]:
        """Return all employees currently marked present for this organization."""
        with self._presence_db_lock:
            connection = self._presence_connection()
            try:
                rows = connection.execute(
                    """
                    SELECT employee_code
                    FROM attendance_presence
                    WHERE org_id = ? AND is_present = 1
                    ORDER BY employee_code
                    """,
                    (self.org_id,),
                ).fetchall()
                return [str(row["employee_code"]) for row in rows]
            finally:
                connection.close()

    def _build_or_load_database(self, train_dir: str) -> Dict[str, np.ndarray]:
        """Build or load the employee face database."""
        if os.path.exists(self.db_path):
            print(f"[ATTENDANCE] Loading existing database from {self.db_path}")
            with open(self.db_path, "rb") as f:
                return pickle.load(f)

        if not train_dir or not os.path.exists(train_dir):
            print(f"[ATTENDANCE] WARNING: Train dir not found: {train_dir}")
            return {}

        print(f"[ATTENDANCE] Building new database from {train_dir}")
        db = {}

        for person_name in os.listdir(train_dir):
            person_folder = os.path.join(train_dir, person_name)
            if not os.path.isdir(person_folder):
                continue

            embeddings = []
            for img_file in os.listdir(person_folder):
                img_path = os.path.join(person_folder, img_file)
                img = cv2.imread(img_path)
                if img is None:
                    continue

                faces = self.app.get(img)
                if faces:
                    embeddings.append(faces[0].embedding)

            if embeddings:
                db[person_name] = np.mean(embeddings, axis=0)
                print(f"[ATTENDANCE] Added {person_name} with {len(embeddings)} embeddings")

        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        with open(self.db_path, "wb") as f:
            pickle.dump(db, f)

        print(f"[ATTENDANCE] Database saved with {len(db)} employees")
        return db

    def _recognize_face(self, face_embedding: np.ndarray) -> tuple[Optional[str], float]:
        """Recognize face using cosine similarity. Returns (name, confidence)."""
        if not self.employee_db:
            return None, 0.0

        best_match, max_sim = None, -1

        for name, db_emb in self.employee_db.items():
            sim = np.dot(face_embedding, db_emb) / (
                np.linalg.norm(face_embedding) * np.linalg.norm(db_emb)
            )
            if sim > self.threshold and sim > max_sim:
                best_match, max_sim = name, sim

        return best_match, max_sim if best_match else 0.0

    def _check_entry_cooldown(self, employee_name: str) -> bool:
        """Check if enough time has passed since last entry detection."""
        now = time.time()
        last_time = self.last_seen.get(employee_name, 0)

        if now - last_time >= self.entry_cooldown:
            self.last_seen[employee_name] = now
            self.last_entry_time[employee_name] = now
            return True
        return False

    def _check_exit_cooldown(self, employee_name: str) -> bool:
        """Check if enough time has passed since last exit detection."""
        now = time.time()
        last_time = self.last_exit_time.get(employee_name, 0)

        if now - last_time >= self.exit_cooldown:
            self.last_exit_time[employee_name] = now
            return True
        return False

    def _is_point_in_exit_zone(self, point: Tuple[float, float], frame_width: int, frame_height: int) -> bool:
        """Check if point is inside exit zone"""
        x, y = point
        x_norm = x / frame_width
        y_norm = y / frame_height

        return (self.exit_zone['x_start'] <= x_norm <= self.exit_zone['x_end'] and
                self.exit_zone['y_start'] <= y_norm <= self.exit_zone['y_end'])

    def _should_trigger_exit(self, tracker: PersonTracker, current_in_zone: bool) -> bool:
        # Kept for backward compatibility but NOT used in type-based logic
        if not self.employee_presence.get(tracker.employee_code, False):
            return False

        if tracker.exit_triggered:
            return False

        if not current_in_zone:
            return False

        if tracker.frames_in_zone < self.exit_zone["frames_in_required"]:
            return False

        expected_dir = self.exit_direction if self.exit_direction in ("left_to_right", "right_to_left") else "left_to_right"
        expected_entry_side = "left" if expected_dir == "left_to_right" else "right"

        if tracker.zone_entry_side != expected_entry_side:
            return False

        movement_dir = tracker.get_movement_direction(
            min_step_px=getattr(self, "_movement_step_px", 5.0),
            consistency_threshold=self.direction_consistency_threshold,
        )
        if movement_dir != expected_dir:
            return False

        distance = tracker.get_horizontal_distance_traveled()
        if distance < self.min_crossing_distance:
            return False

        print(
            f"[ATTENDANCE] EXIT TRIGGERED (zone logic): Direction={expected_dir}, Entry={tracker.zone_entry_side}, "
            f"Movement={movement_dir}, Distance={distance:.1f}"
        )
        return True

    def _cleanup_old_trackers(self):
        """Remove trackers that haven't been updated recently"""
        to_remove = []
        for employee_code, tracker in self.trackers.items():
            if self.current_frame_num - tracker.last_seen_frame > self.tracker_timeout_frames:
                to_remove.append(employee_code)

        for employee_code in to_remove:
            tracker = self.trackers[employee_code]
            if tracker.in_exit_zone and not tracker.exit_triggered:
                print(f"[ATTENDANCE] WARNING: {employee_code} disappeared in exit zone without triggering exit")
            del self.trackers[employee_code]
            print(f"[ATTENDANCE] Removed stale tracker for {employee_code}")

    def _cleanup_presence(self):
        """Keep attendance presence until an explicit EXIT event.

        Camera visibility is not attendance state. A person walking away from
        the frame must remain present after ENTRY, so no timeout-based clearing
        is performed here.
        """
        return

    def _draw_overlay(self, frame: np.ndarray, events: List[AttendanceEvent] = None) -> np.ndarray:
        """Draw timestamp, camera name, and event info on frame."""
        h, w = frame.shape[:2]
        overlay = frame.copy()

        # Draw semi-transparent header bar
        cv2.rectangle(overlay, (0, 0), (w, 60), (0, 0, 0), -1)
        cv2.addWeighted(overlay, 0.6, frame, 0.4, 0, frame)

        # Current timestamp
        now = datetime.now()
        timestamp_str = now.strftime("%Y-%m-%d %H:%M:%S")

        # Camera name, type and timestamp
        mode_color = (0, 255, 0) if self.camera_type == "entry" else (0, 140, 255)
        mode_str = f"[{self.camera_type.upper()}]"
        cv2.putText(frame, f"CAM: {self.camera_name} {mode_str}", (10, 25),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, mode_color, 2)
        cv2.putText(frame, timestamp_str, (10, 50),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1)

        # Draw recent events
        if events:
            y_offset = h - 30
            for evt in events[-3:]:  # Show last 3 events
                evt_time = datetime.fromtimestamp(evt.timestamp).strftime("%H:%M:%S")
                text = f"{evt.event_type.upper()}: {evt.employee_name} @ {evt_time}"
                color = (0, 255, 0) if evt.event_type == "entry" else (0, 140, 255)
                cv2.putText(frame, text, (10, y_offset),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
                y_offset -= 25

        return frame

    def _save_evidence_with_overlay(self, frame: np.ndarray, tag: str, event_type: str,
                                     bbox: tuple, label: str, confidence: float) -> str:
        """Save evidence image with overlay drawn."""
        overlay_frame = self._draw_overlay(frame.copy())

        x1, y1, x2, y2 = map(int, bbox)
        color = (0, 255, 0) if event_type == "entry" else (0, 140, 255)
        cv2.rectangle(overlay_frame, (x1, y1), (x2, y2), color, 2)

        label_text = f"{label} ({confidence:.2f})"
        cv2.putText(overlay_frame, label_text, (x1, y1 - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)

        badge_text = event_type.upper()
        (tw, th), _ = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)
        cv2.rectangle(overlay_frame, (x1, y2), (x1 + tw + 10, y2 + th + 10), color, -1)
        cv2.putText(overlay_frame, badge_text, (x1 + 5, y2 + th + 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)

        img_path = save_evidence_image(
            frame=overlay_frame,
            evidence_dir=self.images_dir,
            tag=tag,
            event_type=event_type,
            bbox=bbox,
            label=label,
            confidence=confidence
        )
        return img_path

    def _format_duration(self, seconds: float) -> str:
        """Format seconds into human-readable duration."""
        if seconds < 60:
            return f"{int(seconds)}s"
        elif seconds < 3600:
            mins = int(seconds // 60)
            secs = int(seconds % 60)
            return f"{mins}m {secs}s"
        else:
            hrs = int(seconds // 3600)
            mins = int((seconds % 3600) // 60)
            return f"{hrs}h {mins}m"

    def _log_event_json(self, org_id: str, user_id: str, employee_code: str,
                        camera_id: str, location: str, log_time: float,
                        log_type: str, evidence_image: str,
                        frame: Optional[np.ndarray] = None,
                        bbox: Optional[tuple] = None,
                        confidence: float = 1.0,
                        inference_pid: Optional[int] = None,
                        time_spent: Optional[float] = None):
        """Write attendance event to JSON log file with inference PID."""
        pid_to_log = inference_pid if inference_pid is not None else self.inference_pid

        record = {
            "orgId": org_id,
            "userId": user_id,
            "code": employee_code,
            "cameraId": camera_id,
            "location": location,
            "logTime": log_time,
            "logType": log_type,
            "evidenceImage": evidence_image,
            "inferencePid": pid_to_log,
        }

        if time_spent is not None:
            record["timeSpentSeconds"] = round(time_spent, 2)
            record["timeSpentFormatted"] = self._format_duration(time_spent)

        try:
            with open(self.json_log_path, "a") as f:
                f.write(json.dumps(record) + "\n")
        except Exception as e:
            print(f"[ATTENDANCE] Failed to write JSON log: {e}")

        self._send_attendance_websocket(
            user_id=user_id,
            employee_code=employee_code,
            log_time=log_time,
            log_type=log_type,
            evidence_image=evidence_image,
            time_spent=time_spent
        )

    def _send_attendance_websocket(self, user_id: str, employee_code: str,
                              log_time: float, log_type: str,
                              evidence_image: str,
                              time_spent: float = None):
        """Queue attendance event for async WebSocket send"""
        if not self.ws_handler:
            return

        try:
            task = {
                "type": "attendance",
                "user_id": user_id,
                "employee_code": employee_code,
                "log_time": log_time,
                "log_type": log_type,
                "evidence_image": evidence_image,
            }

            if time_spent is not None:
                task["time_spent_seconds"] = time_spent
                task["time_spent_formatted"] = self._format_duration(time_spent)

            try:
                self.upload_queue.put(task, block=False)
            except queue.Full:
                print(f"[ATTENDANCE] WARNING: Upload queue full, dropping task for {user_id}")

        except Exception as e:
            print(f"[ATTENDANCE] Error queueing task: {e}")

    def _upload_worker(self, worker_id: int):
        """Background worker thread for async evidence uploads and backend sends."""
        print(f"[ATTENDANCE] Upload worker {worker_id} started")

        while not self.upload_stop.is_set():
            task = None
            try:
                try:
                    task = self.upload_queue.get(timeout=1.0)
                except queue.Empty:
                    continue

                if task is None:
                    break

                if task.get("type") != "attendance":
                    continue

                user_id = task.get("user_id")
                log_time = task.get("log_time")
                log_type = task.get("log_type")
                evidence_image = task.get("evidence_image")
                time_spent = task.get("time_spent_seconds")

                if not self.ws_handler:
                    print(
                        f"[ATTENDANCE] BACKEND SEND SKIPPED | "
                        f"{str(log_type).upper()} | employee={user_id} | "
                        "WebSocket handler unavailable"
                    )
                    continue

                evidence_url = evidence_image
                if evidence_image and os.path.exists(evidence_image):
                    uploaded_url = self.ws_handler.upload_evidence_image(
                        evidence_image
                    )
                    if uploaded_url:
                        evidence_url = uploaded_url

                payload = {
                    "user_id": user_id,
                    "camera_id": self.camera_id,
                    "location": self.location,
                    "log_type": str(log_type).upper(),
                    "log_time": int(log_time),
                    "evidence_image": evidence_url,
                    "upload_image": False,
                }

                result = self.ws_handler.send_attendance_data(**payload)
                if result is False:
                    print(
                        f"[ATTENDANCE] BACKEND SEND FAILED | "
                        f"{str(log_type).upper()} | employee={user_id} | "
                        f"result={result!r}"
                    )
                else:
                    print(
                        f"[ATTENDANCE] BACKEND SEND COMPLETE | "
                        f"{str(log_type).upper()} | employee={user_id} | "
                        f"result={result!r}"
                    )

            except Exception as exc:
                print(
                    f"[ATTENDANCE] [WORKER-{worker_id}] Backend/upload error: "
                    f"{exc}"
                )
                import traceback
                traceback.print_exc()
            finally:
                if task is not None:
                    try:
                        self.upload_queue.task_done()
                    except ValueError:
                        pass

    def _generate_summary(self, force: bool = False) -> Optional[Dict]:
        """Generate and persist the latest attendance presence snapshot."""
        now = time.time()

        if not force and (now - self.last_summary_time) < self.summary_interval:
            return None

        self.last_summary_time = now

        present_employees = self.get_present_employees()
        absent_employees = self.get_absent_employees()
        present_set = set(present_employees)

        summary = {
            "generated_at": now,
            "generated_at_iso": datetime.fromtimestamp(now).isoformat(),
            "camera_id": self.camera_id,
            "camera_name": self.camera_name,
            "org_id": self.org_id,
            "location": self.location,
            "inference_pid": self.inference_pid,
            "camera_type": self.camera_type,
            "present_count": len(present_employees),
            "absent_count": len(absent_employees),
            "present_employees": present_employees,
            "absent_employees": absent_employees,
            "employees": {},
        }

        all_employee_codes = (
            set(self.employee_db.keys())
            | set(self.daily_stats.keys())
            | present_set
        )

        for emp_code in sorted(all_employee_codes):
            stats = self.daily_stats.get(emp_code, {})
            sessions = stats.get("sessions", [])
            total_time = float(stats.get("total_time_spent", 0.0) or 0.0)
            summary["employees"][emp_code] = {
                "total_entries": int(stats.get("total_entries", 0) or 0),
                "total_exits": int(stats.get("total_exits", 0) or 0),
                "total_time_spent_seconds": round(total_time, 2),
                "total_time_spent_formatted": self._format_duration(total_time),
                "last_entry": stats.get("last_entry"),
                "last_exit": stats.get("last_exit"),
                "session_count": len(sessions),
                "currently_present": emp_code in present_set,
                "sessions": sessions[-10:],
            }

        try:
            # Append-only history.
            with open(self.summary_log_path, "a", encoding="utf-8") as handle:
                handle.write(json.dumps(summary) + "\n")

            # One always-current snapshot that can be inspected by another
            # process without parsing the history file.
            temp_path = self.current_summary_path.with_suffix(".json.tmp")
            temp_path.write_text(
                json.dumps(summary, indent=2),
                encoding="utf-8",
            )
            os.replace(temp_path, self.current_summary_path)

            print(
                f"[ATTENDANCE] Presence summary updated | "
                f"present={len(present_employees)} | "
                f"absent={len(absent_employees)} | "
                f"current={self.current_summary_path}"
            )
        except Exception as exc:
            print(f"[ATTENDANCE] Failed to write summary: {exc}")

        return summary

    def get_present_employees(self) -> List[str]:
        """Get durable organization-wide presence from the shared store."""
        try:
            present = self._get_shared_present_employees()
            for employee in self.employee_db.keys():
                self.employee_presence[employee] = employee in set(present)
            return present
        except Exception as exc:
            print(
                f"[ATTENDANCE] Shared presence read failed; "
                f"using local cache: {exc}"
            )
            return sorted(
                emp
                for emp, is_present in self.employee_presence.items()
                if is_present
            )

    def get_absent_employees(self) -> List[str]:
        """Get registered employees not currently marked present."""
        present = set(self.get_present_employees())
        all_employees = set(self.employee_db.keys())
        return sorted(all_employees - present)

    def _update_stats(
        self,
        employee_code: str,
        event_type: str,
        timestamp: float,
        time_spent: float = None,
    ):
        """Update per-process daily statistics for an employee."""
        stats = self.daily_stats[employee_code]

        if event_type == "entry":
            stats["total_entries"] += 1
            stats["last_entry"] = datetime.fromtimestamp(timestamp).isoformat()
            self.entry_times[employee_code] = timestamp
            return

        if event_type != "exit":
            return

        stats["total_exits"] += 1
        stats["last_exit"] = datetime.fromtimestamp(timestamp).isoformat()

        entry_time = self.entry_times.get(employee_code)
        if entry_time is None and time_spent is not None:
            entry_time = timestamp - float(time_spent)

        if entry_time is not None:
            duration = (
                float(time_spent)
                if time_spent is not None
                else timestamp - float(entry_time)
            )
            duration = max(0.0, duration)
            session = {
                "entry": datetime.fromtimestamp(entry_time).isoformat(),
                "exit": datetime.fromtimestamp(timestamp).isoformat(),
                "duration_seconds": round(duration, 2),
                "duration_formatted": self._format_duration(duration),
            }
            stats["sessions"].append(session)
            stats["total_time_spent"] += duration
            self.entry_times.pop(employee_code, None)

    def _create_attendance_event(self, **kwargs) -> AttendanceEvent:
        """Create AttendanceEvent with graceful fallback for unsupported fields."""
        try:
            return AttendanceEvent(**kwargs)
        except Exception as e:
            basic_fields = {
                "employee_name", "event_type", "timestamp", "confidence",
                "bbox", "image_path", "org_id", "camera_id", "location",
                "user_id", "employee_code"
            }
            safe_kwargs = {k: v for k, v in kwargs.items() if k in basic_fields}
            try:
                return AttendanceEvent(**safe_kwargs)
            except Exception as e2:
                print(f"[ATTENDANCE] ERROR: Failed to create AttendanceEvent: {e2}")
                return AttendanceEvent(
                    employee_name=kwargs.get("employee_name", "unknown"),
                    event_type=kwargs.get("event_type", "entry"),
                    timestamp=kwargs.get("timestamp", time.time()),
                    confidence=kwargs.get("confidence", 0.0)
                )

    def process_frame_for_events(self, frame: np.ndarray, seq: int) -> List[AttendanceEvent]:
        """Process frame and return attendance events (entry/exit)."""
        self.current_frame_num = seq
        events = []

        # Keep the mode synchronized with Mongo/API through api_cache.json.
        # Supervisor currently polls every 20 seconds; this local check is cheap
        # and notices the updated `case` value without requiring code changes.
        self._refresh_camera_type_from_runtime()

        # DEBUG: print mode once at frame 0 so you know what branch is active
        if seq == 0:
            print(f"[ATTENDANCE] FRAME 0 START | camera_type='{self.camera_type}' | "
                  f"logic={'ENTRY ONLY' if self.camera_type=='entry' else 'EXIT ONLY'}")

        if self.unauthorized_detector:
            self.unauthorized_detector.buffer_frame(frame)

        self._cleanup_old_trackers()
        self._cleanup_presence()
        self._generate_summary()

        h, w = frame.shape[:2]

        try:
            faces = self.app.get(frame)
            recognized_employees = []
            detected_this_frame = set()

            for face in faces:
                name, confidence = self._recognize_face(face.embedding)
                bbox_tuple = (float(face.bbox[0]), float(face.bbox[1]),
                            float(face.bbox[2]), float(face.bbox[3]))
                center_x = (bbox_tuple[0] + bbox_tuple[2]) / 2
                center_y = (bbox_tuple[1] + bbox_tuple[3]) / 2

                if not name:
                    recognized_employees.append({
                        "employee_code": "UNKNOWN",
                        "employee_name": "Unknown",
                        "confidence": float(confidence),
                        "bbox": bbox_tuple,
                        "is_recognized": False
                    })
                    continue

                detected_this_frame.add(name)

                # Keep tracker alive for visualization / legacy
                if name not in self.trackers:
                    self.trackers[name] = PersonTracker(tracking_frames=getattr(self, "tracking_frames", 10))
                    self.trackers[name].employee_code = name

                tracker = self.trackers[name]
                tracker.update_position(
                    frame_num=seq,
                    center_x=center_x,
                    center_y=center_y,
                    in_exit_zone=False,
                    frame_width=w,
                    exit_zone=self.exit_zone,
                )
                tracker.confidence = confidence

                # ==================================================================
                # ENTRY CAMERA  ->  detect ENTRY only
                # ==================================================================
                if self.camera_type == "entry":
                    self.employee_last_seen[name] = time.time()

                    already_present = self._is_employee_present_shared(name)
                    if not already_present and self._check_entry_cooldown(name):
                        timestamp = time.time()

                        accepted, _entry_time = self._record_shared_entry(
                            name,
                            timestamp,
                        )
                        if accepted:
                            self.employee_presence[name] = True
                            self.employee_last_seen[name] = timestamp

                            img_path = self._save_evidence_with_overlay(
                                frame=frame,
                                tag=name,
                                event_type="entry",
                                bbox=bbox_tuple,
                                label=name,
                                confidence=confidence,
                            )

                            self._log_event_json(
                                org_id=self.org_id,
                                user_id=name,
                                employee_code=name,
                                camera_id=self.camera_id,
                                location=self.location,
                                log_time=timestamp,
                                log_type="entry",
                                evidence_image=img_path,
                                frame=frame,
                                bbox=bbox_tuple,
                                confidence=float(confidence),
                                inference_pid=self.inference_pid,
                            )

                            self._update_stats(name, "entry", timestamp)

                            event = self._create_attendance_event(
                                employee_name=name,
                                event_type="entry",
                                timestamp=timestamp,
                                confidence=float(confidence),
                                bbox=bbox_tuple,
                                image_path=img_path,
                                org_id=self.org_id,
                                camera_id=self.camera_id,
                                location=self.location,
                                user_id=name,
                                employee_code=name,
                                camera_name=self.camera_name,
                            )
                            events.append(event)

                            # Force an immediate summary after attendance state
                            # changes. The old code waited up to one hour.
                            self._generate_summary(force=True)

                            print(
                                f"[ATTENDANCE] ENTRY EVENT: {name} | "
                                f"present={self.get_present_employees()}"
                            )

                # ==================================================================
                # EXIT CAMERA  ->  detect EXIT only
                # ==================================================================
                else:
                    if self._check_exit_cooldown(name):
                        timestamp = time.time()

                        accepted, entry_time = self._record_shared_exit(
                            name,
                            timestamp,
                        )
                        if accepted:
                            time_spent = None
                            if entry_time is not None:
                                time_spent = max(0.0, timestamp - entry_time)

                            self.employee_presence[name] = False

                            img_path = self._save_evidence_with_overlay(
                                frame=frame,
                                tag=name,
                                event_type="exit",
                                bbox=bbox_tuple,
                                label=name,
                                confidence=confidence,
                            )

                            self._log_event_json(
                                org_id=self.org_id,
                                user_id=name,
                                employee_code=name,
                                camera_id=self.camera_id,
                                location=self.location,
                                log_time=timestamp,
                                log_type="exit",
                                evidence_image=img_path,
                                frame=frame,
                                bbox=bbox_tuple,
                                confidence=float(confidence),
                                inference_pid=self.inference_pid,
                                time_spent=time_spent,
                            )

                            self._update_stats(
                                name,
                                "exit",
                                timestamp,
                                time_spent,
                            )

                            event = self._create_attendance_event(
                                employee_name=name,
                                event_type="exit",
                                timestamp=timestamp,
                                confidence=float(confidence),
                                bbox=bbox_tuple,
                                image_path=img_path,
                                org_id=self.org_id,
                                camera_id=self.camera_id,
                                location=self.location,
                                user_id=name,
                                employee_code=name,
                                camera_name=self.camera_name,
                                time_spent=time_spent,
                            )
                            events.append(event)

                            self._generate_summary(force=True)

                            print(
                                f"[ATTENDANCE] EXIT EVENT: {name} | "
                                f"Time spent: "
                                f"{self._format_duration(time_spent) if time_spent is not None else 'N/A'} | "
                                f"present={self.get_present_employees()}"
                            )

                recognized_employees.append({
                    "employee_code": name,
                    "employee_name": name,
                    "confidence": float(confidence),
                    "bbox": bbox_tuple,
                    "is_recognized": True
                })

            # Check for unauthorized access
            if recognized_employees and self.unauthorized_detector:
                try:
                    unauthorized_events = self.unauthorized_detector.check_attendance_events(
                        frame, recognized_employees, (h, w)
                    )
                    if unauthorized_events:
                        print(f"[ATTENDANCE] {len(unauthorized_events)} unauthorized event(s) detected")
                except Exception as ue:
                    print(f"[ATTENDANCE] ERROR in unauthorized check: {ue}")

        except Exception as e:
            print(f"[ATTENDANCE] Error processing frame: {e}")
            import traceback
            traceback.print_exc()

        self._draw_overlay(frame, events)

        return events

    def get_daily_summary(self, employee_code: Optional[str] = None) -> Dict:
        """Get attendance summary for today. Optionally filter by employee."""
        if employee_code:
            return {
                "employee_code": employee_code,
                "stats": self.daily_stats.get(employee_code, {})
            }
        return dict(self.daily_stats)

    def cleanup(self):
        """Cleanup resources"""
        print(f"[ATTENDANCE] System cleanup started for {self.camera_name}")

        self._generate_summary(force=True)

        self.upload_stop.set()

        try:
            for _ in range(3):
                self.upload_queue.put(None, timeout=1.0)
        except queue.Full:
            pass

        try:
            self.upload_executor.shutdown(wait=True, timeout=5.0)
            print(f"[ATTENDANCE] Upload executor shut down")
        except Exception as e:
            print(f"[ATTENDANCE] Error shutting down executor: {e}")

        try:
            if self.unauthorized_detector:
                self.unauthorized_detector.close()
        except Exception as e:
            print(f"[ATTENDANCE] Error closing unauthorized detector: {e}")

        print(f"[ATTENDANCE] System cleanup complete")
