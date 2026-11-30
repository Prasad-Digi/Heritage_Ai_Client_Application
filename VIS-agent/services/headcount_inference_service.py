import argparse
import json
import time
import random
import threading
import cv2
import os
import math
import uuid
from pathlib import Path
from collections import defaultdict
from typing import Dict, Tuple, List, Optional
import numpy as np

from visai_common.bus import Bus
from visai_common.schemas import FrameMeta
from visai_common.shm_ring import ShmRing
from visai_common.logging_setup import setup_logger
from visai_common.profiler import get_global_profiler
from visai_common.headcount_detector import HeadcountDetector
from visai_common.headcount_logger import HeadcountLogger
from monitoring.system_monitor import SystemMonitor


def _l2norm(x: np.ndarray, eps: float = 1e-12) -> np.ndarray:
    """L2 normalize a vector with epsilon for numerical stability."""
    n = np.linalg.norm(x) + eps
    return x / n


def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    """Compute cosine similarity between two vectors."""
    a = _l2norm(a)
    b = _l2norm(b)
    return float(np.dot(a, b))


def iou_xyxy(a, b) -> float:
    """Compute IoU (Intersection over Union) for two bounding boxes in xyxy format."""
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    ix1 = max(ax1, bx1)
    iy1 = max(ay1, by1)
    ix2 = min(ax2, bx2)
    iy2 = min(ay2, by2)
    iw = max(0.0, ix2 - ix1)
    ih = max(0.0, iy2 - iy1)
    inter = iw * ih
    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    union = area_a + area_b - inter + 1e-9
    return float(inter / union)


class SimpleIoUTracker:
    """Simple tracker that matches detections across frames using IoU."""

    def __init__(self, iou_threshold: float = 0.3, max_age_sec: float = 2.0):
        self.iou_threshold = iou_threshold
        self.max_age_sec = max_age_sec
        self.next_id = 1
        self.tracks: Dict[int, Dict] = {}  # id -> {"bbox":..., "last":...}
        print(f"[Tracker] SimpleIoUTracker initialized | iou_threshold={iou_threshold} max_age_sec={max_age_sec}")


    def update(self, det_bboxes: List[List[float]], now_ts: float) -> List[int]:
        """Update tracker with new detections and return track IDs."""
        print(f"[Tracker] update() called | detections={len(det_bboxes)} active_tracks={len(self.tracks)}")

        # Remove dead tracks (not seen for max_age_sec)
        dead = [tid for tid, t in self.tracks.items() if (now_ts - t["last"]) > self.max_age_sec]
        for tid in dead:
            del self.tracks[tid]
        if dead:
            print(f"[Tracker] Pruned {len(dead)} dead tracks")

        assigned_track_ids = [-1] * len(det_bboxes)
        used_tracks = set()

        # Match detections to existing tracks by best IoU
        for i, bb in enumerate(det_bboxes):
            best_tid = None
            best_iou = 0.0
            for tid, t in self.tracks.items():
                if tid in used_tracks:
                    continue
                s = iou_xyxy(bb, t["bbox"])
                if s > best_iou:
                    best_iou = s
                    best_tid = tid

            if best_tid is not None and best_iou >= self.iou_threshold:
                assigned_track_ids[i] = best_tid
                used_tracks.add(best_tid)
                self.tracks[best_tid]["bbox"] = bb
                self.tracks[best_tid]["last"] = now_ts

        # Create new tracks for unmatched detections
        new_tracks = 0
        for i, bb in enumerate(det_bboxes):
            if assigned_track_ids[i] != -1:
                continue
            tid = self.next_id
            self.next_id += 1
            self.tracks[tid] = {"bbox": bb, "last": now_ts}
            assigned_track_ids[i] = tid
            new_tracks += 1

        print(f"[Tracker] update() complete | matched={len(used_tracks)} new={new_tracks} total_active={len(self.tracks)}")
        return assigned_track_ids


class ReIDExtractor:
    """
    Custom ReID feature extractor using torchreid models.
    Handles PyTorch 2.6+ weights_only security and custom weight loading.
    """

    def __init__(self, weight_path: str = None, device: str = None,
                 model_name: str = "osnet_ain_x1_0"):
        self.ok = False
        self.model = None
        self.device = device
        self.weight_path = weight_path
        self.model_name = model_name
        self.init_error = None

        self._initialize()

    def _initialize(self):
        """Initialize model with proper error handling"""
        try:
            import torch
            from torchreid import models

            if self.device is None:
                self.device = "cuda" if torch.cuda.is_available() else "cpu"

            print(f"[ReID] Initializing {self.model_name} on {self.device}")
            print(f"[ReID] PyTorch version: {torch.__version__}", flush=True)

            # Build model
            model = models.build_model(
                name=self.model_name,
                num_classes=1000,
                loss="softmax",
                pretrained=not self.weight_path  # Use pretrained if no custom weights
            )

            model = model.to(self.device)

            # Load custom weights if provided
            if self.weight_path and os.path.exists(self.weight_path):
                print(f"[ReID] Loading custom weights: {self.weight_path}", flush=True)
                try:
                    # PyTorch 2.6+ security: use weights_only=False for legacy .tar files
                    checkpoint = torch.load(
                        self.weight_path,
                        map_location=self.device,
                        weights_only=False  # Required for old .pth.tar files
                    )

                    # Handle different checkpoint formats
                    if isinstance(checkpoint, dict) and 'state_dict' in checkpoint:
                        state_dict = checkpoint['state_dict']
                    else:
                        state_dict = checkpoint

                    # Load with strict=False to handle architecture mismatches
                    model.load_state_dict(state_dict, strict=False)
                    print(f"[ReID] [OK] Custom weights loaded successfully", flush=True)
                except Exception as e:
                    print(f"[ReID] Warning: Failed to load custom weights: {e}", flush=True)
                    print(f"[ReID] Will use pretrained model instead", flush=True)

            model.eval()
            self.model = model
            self.ok = True
            print(f"[ReID] [OK] Extractor initialized successfully", flush=True)

        except Exception as e:
            self.init_error = str(e)
            print(f"[ReID] [FAIL] Initialization failed: {e}", flush=True)
            import traceback
            traceback.print_exc()

    def extract(self, crop_bgr: np.ndarray) -> Optional[np.ndarray]:
        """
        Extract embedding from BGR image crop.

        Args:
            crop_bgr: BGR image as numpy array (H, W, 3)

        Returns:
            Normalized embedding vector (float32) or None
        """
        if not self.ok or self.model is None:
            return None

        try:
            import torch

            # Convert BGR to RGB
            crop_rgb = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)

            # Resize to model input size (256, 128)
            crop_resized = cv2.resize(crop_rgb, (128, 256))  # width, height

            # Normalize to [0, 1] and convert to tensor
            crop_tensor = torch.from_numpy(crop_resized).float() / 255.0

            # Convert to CHW format (PyTorch expects this)
            crop_tensor = crop_tensor.permute(2, 0, 1)  # HWC -> CHW

            # Add batch dimension
            crop_tensor = crop_tensor.unsqueeze(0)  # 1, C, H, W

            # Move to device
            crop_tensor = crop_tensor.to(self.device)

            # Extract feature
            with torch.no_grad():
                feat = self.model(crop_tensor)

            # Convert to numpy
            feat = feat.cpu().numpy()[0]  # Remove batch dimension
            feat = feat.astype(np.float32)

            # L2 normalization
            norm = np.linalg.norm(feat) + 1e-12
            feat = feat / norm

            return feat

        except Exception as e:
            print(f"[ReID] Feature extraction error: {e}", flush=True)
            return None

    def is_available(self) -> bool:
        """Check if extractor is ready and working"""
        return self.ok and self.model is not None


class HeadcountInferenceService:

    def __init__(self, config_path: str, consumer_name: str):
        with open(config_path, "r") as f:
            cfg = json.load(f)

        self.cfg = cfg
        self.model_cfg = cfg["model"]
        self.consumer = consumer_name

        self.logger = setup_logger("headcount", self.model_cfg["id"])
        self.logger.info("[headcount] Config loaded from: {}", config_path)
        self.logger.info("[headcount] P1")


        self.monitor = SystemMonitor("headcount_inference", cfg["redis_url"])
        self.profiler = get_global_profiler().get_profiler("headcount_inference")
        self.profiler.periodic_dump(interval_sec=30)

        onnx_path = self.model_cfg.get("onnx_path", str(Path("models") / "count.onnx"))
        conf_threshold = float(self.model_cfg.get("conf_threshold", 0.3))
        target_fps = float(self.model_cfg.get("target_fps", 6.0))

        self.logger.info("[headcount] Model: {}", onnx_path)
        self.logger.info("[headcount] Conf threshold: {}", conf_threshold)
        self.logger.info("[headcount] Target FPS: {}", target_fps)
        self.logger.info("[headcount] P2")

        self.detector = HeadcountDetector(
            onnx_path=onnx_path,
            conf_threshold=conf_threshold
        )

        self.bucket_sec = int(self.model_cfg.get("bucket_sec", 15 * 60))
        self.reid_sim_threshold = float(self.model_cfg.get("reid_sim_threshold", 0.65))
        self.enable_reid = bool(self.model_cfg.get("enable_reid", True))
        self.enable_tracker_fallback = bool(self.model_cfg.get("enable_tracker_fallback", True))
        self.logger.info("[headcount] P3")
        # Initialize ReID extractor
        self._init_reid()

        self.tracker = SimpleIoUTracker(iou_threshold=float(self.model_cfg.get("tracker_iou", 0.3)),
                                        max_age_sec=float(self.model_cfg.get("tracker_max_age_sec", 2.0)))

        self.gallery: Dict[Tuple[str, int], List[Dict]] = {}

        self.headcount_logger = HeadcountLogger(
            raw_log_dir="./headcount_logs",
            agg_log_dir="./headcount_logs/headcount_aggregation",
            persist_raw_json=False,
            persist_agg_json=True,
            save_evidence_images=True
        )

        self.bus = Bus(cfg["redis_url"])
        self.streams = cfg["streams"]
        self.group = cfg.get("group", f"g_{self.model_cfg['id']}")

        for s in self.streams:
            self.bus.xgroup_create(s, self.group)

        self.shm_cache = {}
        self.step = max(1, int(12.0 / target_fps))

        self.window_aggregator = {}
        self.aggregation_interval = int(self.model_cfg.get("aggregation_interval", 900))
        self.agg_lock = threading.Lock()

        aggregation_thread = threading.Thread(target=self._aggregation_loop, daemon=True)
        aggregation_thread.start()

        self.logger.info("[headcount] Throttle step={}, target_fps={}", self.step, target_fps)
        self.logger.info("[headcount] Aggregation interval={}s (summing UNIQUE increments)", self.aggregation_interval)
        self.logger.info("[headcount] Bucket dedupe={}s (Redis TTL)", self.bucket_sec)
        self.logger.info("[headcount] P4")
    def _init_reid(self):
        """Initialize ReID extractor with proper error handling"""
        if not self.enable_reid:
            self.logger.info("[headcount] ReID disabled in config")
            self.logger.info("[headcount] P5")
            self.reid = None
            return

        reid_weight_path = str(Path("models") / "osnet_ain_ms_d_m.pth.tar")

        if not os.path.exists(reid_weight_path):
            self.logger.warning("[headcount] ReID weight file not found: {}", reid_weight_path)
            self.logger.warning("[headcount] Will use tracker fallback only")
            self.logger.info("[headcount] P6")
            self.enable_reid = False
            self.reid = None
            return

        try:
            self.logger.info("[headcount] Initializing ReID with weights: {}", reid_weight_path)
            self.logger.info("[headcount] P7")
            self.reid = ReIDExtractor(
                weight_path=reid_weight_path,
                model_name="osnet_ain_x1_0"
            )

            if self.reid.is_available():
                self.logger.info("[headcount] ReID extractor ready")
                self.logger.info("[headcount] P8")
                self.enable_reid = True
            else:
                self.logger.warning("[headcount] ReID initialization failed: {} | Using tracker fallback",
                                  self.reid.init_error)
                self.logger.info("[headcount] P9")
                self.enable_reid = False
                self.reid = None

        except Exception as e:
            self.logger.error("[headcount] ReID setup exception: {}", e, exc_info=True)
            self.logger.info("[headcount] P10")
            self.enable_reid = False
            self.reid = None

    def _bucket_bounds(self, ts: float) -> Tuple[int, int, int]:
        """
        Returns (bucket_start, bucket_end, ttl_seconds)
        """
        self.logger.debug("[headcount] _bucket_bounds() called | ts={}", ts)
        self.logger.info("[headcount] P11")
        bstart = int(ts // self.bucket_sec) * self.bucket_sec
        bend = bstart + self.bucket_sec
        ttl = max(1, int(bend - ts))
        self.logger.debug("[headcount] _bucket_bounds() result | start={} end={} ttl={}", bstart, bend, ttl)
        self.logger.info("[headcount] P12")
        return bstart, bend, ttl

    def _redis_dedupe_hit(self, org_id: str, cam_id: str, bucket_start: int, person_id: str, ttl: int) -> bool:
        """
        Returns True if this person_id is NEW for this bucket (i.e. we should increment).
        Uses Redis SET NX EX (only first set succeeds).
        """
        key = f"hcuniq:{org_id}:{cam_id}:{bucket_start}:{person_id}"
        self.logger.info(f"[headcount] p* line 381 key:{key}" )
        try:
            ok = self.bus.r.set(key, "1", ex=ttl, nx=True)
            return bool(ok)
        except Exception as e:
            self.logger.warning("[headcount] Redis dedupe error (counting anyway): {}", e)
            self.logger.info("[headcount] P13")
            return True

    def _match_or_create_person_id(self, cam_id: str, bucket_start: int, emb: np.ndarray) -> str:
        gkey = (cam_id, bucket_start)
        gallery = self.gallery.get(gkey, [])
        self.logger.info(f"[headcount] p** line392 _match_or_create_person_id start,gkey:{gkey},gallery:{gallery}")

        best_pid = None
        best_sim = -1.0
        for item in gallery:
            sim = cosine_sim(emb, item["emb"])
            if sim > best_sim:
                best_sim = sim
                best_pid = item["pid"]

        if best_pid is not None and best_sim >= self.reid_sim_threshold:
            # update embedding (simple EMA)
            for item in gallery:
                if item["pid"] == best_pid:
                    item["emb"] = _l2norm(0.8 * item["emb"] + 0.2 * emb)
                    break
            self.gallery[gkey] = gallery
            self.logger.debug("[headcount] _match_or_create_person_id() | MATCHED existing pid={} sim={:.3f} gallery_size={}", best_pid, best_sim, len(gallery))
            self.logger.info("[headcount] P14")

            return best_pid

        # new identity
        new_pid = str(uuid.uuid4())
        gallery.append({"pid": new_pid, "emb": emb})
        self.gallery[gkey] = gallery
        self.logger.debug("[headcount] _match_or_create_person_id() | CREATED new pid={} for cam={} bucket={} gallery_size={}", new_pid, cam_id, bucket_start, len(gallery))
        self.logger.info("[headcount] P15")
        return new_pid

    def _prune_old_galleries(self, cam_id: str, current_bucket_start: int):
        stale = [k for k in self.gallery.keys() if k[0] == cam_id and k[1] != current_bucket_start]
        self.logger.debug("[headcount] _prune_old_galleries() | cam={} stale_count={} current_bucket={}", cam_id, len(stale), current_bucket_start)
        for k in stale:
            del self.gallery[k]
        remaining = len([k for k in self.gallery.keys() if k[0] == cam_id])
        self.logger.debug("[headcount] _prune_old_galleries() | complete | remaining_galleries={}", remaining)
        self.logger.info("[headcount] P16")

    def _get_window_key(self, timestamp: float) -> tuple:
        window_start = int(timestamp // self.aggregation_interval) * self.aggregation_interval
        window_end = window_start + self.aggregation_interval
        self.logger.debug("[headcount] _get_window_key() | timestamp={} window=[{}, {}]", timestamp, window_start, window_end)
        self.logger.info("[headcount] P17")
        return (window_start, window_end)

    def _add_to_window(self, camera_id: str, org_id: str, timestamp: float, count_delta: int):
        window_key = self._get_window_key(timestamp)

        with self.agg_lock:
            if camera_id not in self.window_aggregator:
                self.window_aggregator[camera_id] = {
                    "org_id": org_id,
                    "windows": defaultdict(int)
                }
            self.window_aggregator[camera_id]["windows"][window_key] += int(count_delta)
            current_total = self.window_aggregator[camera_id]["windows"][window_key]
            self.logger.debug("[headcount] _add_to_window() | cam={} window={} delta={} total_now={}", camera_id, window_key, count_delta, current_total)
            self.logger.info("[headcount] P18")

    def _aggregation_loop(self):
        self.logger.info("[headcount] Aggregation loop started")
        self.logger.info("[headcount] P19")
        while True:
            try:
                time.sleep(10)
                current_time = time.time()
                current_window_start = int(current_time // self.aggregation_interval) * self.aggregation_interval

                with self.agg_lock:
                    for camera_id, data in list(self.window_aggregator.items()):
                        org_id = data["org_id"]

                        for (window_start, window_end), total_count in list(data["windows"].items()):
                            if window_end <= current_window_start:
                                self.headcount_logger.log_aggregated_window(
                                    camera_id=camera_id,
                                    org_id=org_id,
                                    window_start=window_start,
                                    window_end=window_end,
                                    total_headcount=total_count
                                )
                                del data["windows"][(window_start, window_end)]

            except Exception as e:
                self.logger.error("[headcount] Aggregation loop error: {}", e)
                self.logger.info("[headcount] P20")

    def _draw_detections_on_frame(self, frame, detections):
        self.logger.debug("[headcount] _draw_detections_on_frame() | drawing {} detections", len(detections) if detections else 0)
        self.logger.info(f"[headcount] p* line 482  _draw_detections_on_frame" )
        self.logger.info("[headcount] P21")
        img = frame.copy()
        for d in detections or []:
            if "bbox" not in d:
                continue

            x1, y1, x2, y2 = d["bbox"]
            x1, y1, x2, y2 = int(x1), int(y1), int(x2), int(y2)
            conf = d.get("confidence", 0.0)

            cv2.rectangle(img, (x1, y1), (x2, y2), (0, 255, 0), 2)

            label = f"Person {conf:.2f}"
            (label_w, label_h), baseline = cv2.getTextSize(
                label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2
            )

            cv2.rectangle(img, (x1, y1 - label_h - baseline - 5),
                         (x1 + label_w, y1), (0, 255, 0), -1)
            cv2.putText(img, label, (x1, y1 - 5),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 2)

        self.logger.debug("[headcount] _draw_detections_on_frame() | complete")
        self.logger.info("[headcount] P22")
        return img

    def handle_frame(self, _stream, _id, payload: dict):
        try:
            meta = FrameMeta(**payload)
            if (meta.seq % self.step) != 0:
                return

            key = (meta.shm_name, meta.shape)
            if key not in self.shm_cache:
                self.shm_cache[key] = ShmRing(meta.shm_name, meta.slots, meta.shape, create=False)
                self.logger.info("[headcount] Attached SHM {} shape={}", meta.shm_name, meta.shape)
                self.logger.info("[headcount] P23")

            frame = self.shm_cache[key].read(meta.slot)
            if frame is None:
                return
            frame = frame.copy()

            inference_start = time.time()
            raw_count, detections = self.detector.detect(frame)
            inference_time = (time.time() - inference_start) * 1000.0
            self.monitor.record_frame()
            self.monitor.record_inference_time(inference_time)
            self.logger.info("[headcount] P24")

            ts = time.time()
            bucket_start, bucket_end, ttl = self._bucket_bounds(ts)
            self._prune_old_galleries(meta.cam_id, bucket_start)

            # Prepare bboxes list
            bboxes = []
            for d in detections or []:
                if "bbox" not in d:
                    continue
                x1, y1, x2, y2 = d["bbox"]
                bboxes.append([float(x1), float(y1), float(x2), float(y2)])

            # Tracker IDs (only used for fallback)
            track_ids = []
            if self.enable_tracker_fallback and len(bboxes) > 0:
                track_ids = self.tracker.update(bboxes, ts)

            unique_incr = 0
            identity_debug = []
            self.logger.info("[headcount] P25")

            h, w = frame.shape[:2]
            for i, bb in enumerate(bboxes):
                x1, y1, x2, y2 = bb
                # clip
                x1i = max(0, min(w - 1, int(x1)))
                y1i = max(0, min(h - 1, int(y1)))
                x2i = max(0, min(w, int(x2)))
                y2i = max(0, min(h, int(y2)))
                if x2i <= x1i or y2i <= y1i:
                    continue

                crop = frame[y1i:y2i, x1i:x2i]

                method = "none"
                person_id = None

                # Primary: ReID embedding
                emb = None
                if self.enable_reid and self.reid and self.reid.is_available():
                    emb = self.reid.extract(crop)
                self.logger.info(f"[headcount] P26 {emb}")


                if emb is not None:
                    method = "reid"
                    person_id = self._match_or_create_person_id(meta.cam_id, bucket_start, emb)
                    self.logger.info(f"[headcount] p* line 578 person_id:{person_id}, method:{method}" )
                else:
                    # Fallback: tracker id-based identity
                    if self.enable_tracker_fallback and len(track_ids) == len(bboxes):
                        method = "tracker"
                        person_id = f"trk{track_ids[i]}"
                        self.logger.info(f"[headcount]  line 578 person_id:{person_id}, method:{method}" )

                    else:
                        # last resort: unique UUID
                        method = "uuid"
                        person_id = str(uuid.uuid4())
                    self.logger.info(f"[headcount] p* line 591 person_id:{person_id}, method:{method} " )
                    self.logger.info("[headcount] P27")

                is_new = self._redis_dedupe_hit(

                    org_id=meta.tenant,
                    cam_id=meta.cam_id,
                    bucket_start=bucket_start,
                    person_id=person_id,
                    ttl=ttl
                )

                if is_new:
                    unique_incr += 1
                    self.logger.info(f"[headcount] p* line 604 unique_incr:{unique_incr} " )
                self.logger.info("[headcount] P28")

                identity_debug.append({
                    "bbox": [x1, y1, x2, y2],
                    "method": method,
                    "person_id": person_id,
                    "counted": bool(is_new),
                })
                self.logger.info(f"[headcount] p* line 613 identity_debug:{identity_debug}" )

            # Evidence image (still optional)
            evidence_image_path = None
            if raw_count > 0 and detections:
                annotated_frame = self._draw_detections_on_frame(frame, detections)
                self.logger.info(f"[headcount] p* line 619 annotated_frame:{annotated_frame}" )
                evidence_image_path = self.headcount_logger.save_evidence_image(
                    camera_id=meta.cam_id,
                    org_id=meta.tenant,
                    frame=annotated_frame,
                    timestamp=ts,
                    headcount=raw_count
                )
            self.logger.info("[headcount] P29")

            # Raw log now includes BOTH raw_count + unique_incr
            self.headcount_logger.log_frame(
                camera_id=meta.cam_id,
                org_id=meta.tenant,
                seq=meta.seq,
                timestamp=ts,
                raw_count=raw_count,
                unique_incr=unique_incr,
                detections=identity_debug,
                evidence_image=evidence_image_path,
                bucket_start=bucket_start,
                bucket_end=bucket_end
            )

            # Aggregate unique increments (this is what drives websocket totals)
            self._add_to_window(
                camera_id=meta.cam_id,
                org_id=meta.tenant,
                timestamp=ts,
                count_delta=unique_incr
            )
            self.logger.info("[headcount] P30")
            # Keep publishing detections if you want (optional)
            try:
                dets_payload = []
                for d in detections or []:
                    if "bbox" not in d:
                        continue
                    x1, y1, x2, y2 = d["bbox"]
                    dets_payload.append({
                        "cls": "person",
                        "score": float(d.get("confidence", 0.0)),
                        "bbox": [float(x1), float(y1), float(x2), float(y2)]
                    })

                self.bus.xadd(
                    f"dets.{meta.tenant}.{meta.cam_id}",
                    {
                        "seq": meta.seq,
                        "ts": ts,
                        "model": self.model_cfg["id"],
                        "kind": "headcount",
                        "dets": json.dumps(dets_payload),
                    }
                )
            except Exception as pub_err:
                self.logger.error("[headcount] Dets publish error: {}", pub_err)
                self.logger.info("[headcount] P31")

            self.profiler.record(
                inference_time_ms=inference_time,
                event_type=f"headcount_unique_incr_{unique_incr}"
            )

            self.logger.info(
                "[headcount] {}/{} seq={} raw={} unique_incr={} dets={} infer={:.1f}ms bucket=[{},{}]",
                meta.tenant, meta.cam_id, meta.seq,
                raw_count, unique_incr, len(detections),
                inference_time, bucket_start, bucket_end
            )
            self.logger.info("[headcount] P32")

        except Exception as e:
            self.logger.error("[headcount] Handler error: {}", e, exc_info=True)
            self.logger.info("[headcount] P33")

    def run(self):
        try:
            self.logger.info("[headcount] Starting | group={} consumer={} streams={}",
                            self.group, self.consumer, len(self.streams))
            self.logger.info("[headcount] P34")

            while True:
                self.bus.xreadgroup_loop(self.group, self.consumer, self.streams,
                                        self.handle_frame, block_ms=200)
        except KeyboardInterrupt:
            self.logger.info("[headcount] Shutting down...")
            self.logger.info("[headcount] P35")
        except Exception as e:
            self.logger.error("[headcount] Fatal error: {}", e, exc_info=True)
            self.logger.info("[headcount] P36")
        finally:
            self.headcount_logger.close()
            self.profiler.dump_stats()
            self.logger.info("[headcount] Shutdown complete")
            self.logger.info("[headcount] P37")


def main():
    print("[HeadcountService] main() started | parsing arguments")
    ap = argparse.ArgumentParser(description="Headcount Inference Service")
    ap.add_argument("--config", required=True, help='JSON config file')
    ap.add_argument("--consumer", default=None, help="Consumer name")
    args = ap.parse_args()

    consumer = args.consumer or f"c_headcount_{int(time.time())}_{random.randint(1000,9999)}"
    print(f"[HeadcountService] Consumer name assigned: {consumer}")

    service = HeadcountInferenceService(args.config, consumer)
    service.run()


if __name__ == "__main__":
    main()