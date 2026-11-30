import argparse
import json
import os
import random
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Deque, Dict, List, Optional, Sequence, Tuple

from visai_common.bus import Bus, stream_dets
from visai_common.fire_smoke_model import DetectionTuple, FireSmokeDetector
from visai_common.logging_setup import setup_logger
from visai_common.profiler import get_global_profiler
from visai_common.schemas import Detection, DetectionsMsg, FrameMeta
from visai_common.shm_ring import ShmRing


Box = Tuple[float, float, float, float]


def box_iou(box_a: Box, box_b: Box) -> float:
    ax1, ay1, ax2, ay2 = box_a
    bx1, by1, bx2, by2 = box_b

    inter_x1 = max(ax1, bx1)
    inter_y1 = max(ay1, by1)
    inter_x2 = min(ax2, bx2)
    inter_y2 = min(ay2, by2)

    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    intersection = inter_w * inter_h

    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    union = area_a + area_b - intersection

    return intersection / union if union > 0.0 else 0.0


def normalized_center_distance(
    box_a: Box,
    box_b: Box,
    frame_width: int,
    frame_height: int,
) -> float:
    ax = (box_a[0] + box_a[2]) / 2.0
    ay = (box_a[1] + box_a[3]) / 2.0
    bx = (box_b[0] + box_b[2]) / 2.0
    by = (box_b[1] + box_b[3]) / 2.0

    dx = (ax - bx) / max(1.0, float(frame_width))
    dy = (ay - by) / max(1.0, float(frame_height))
    return (dx * dx + dy * dy) ** 0.5


class FireSmokeInference:
    """
    Unified fire/smoke inference worker for continuous CCTV feeds.

    Factory-oriented safeguards:
      * class-specific confidence and persistence
      * spatial consistency across frames
      * class-aware cooldown
      * small-object support for distant CCTV views
      * cap on boxes per class to prevent evidence flooding
    """

    # The current ONNX model also contains a "default" class. It must remain
    # in model_config["labels"] for channel alignment, but only these classes
    # are eligible to create incidents.
    VALID_CLASSES = ("fire", "smoke")

    def __init__(
        self,
        redis_url: str,
        model_config: Dict,
        group: str,
        consumer: str,
    ):
        self.redis_url = redis_url
        self.bus = Bus(redis_url)
        self.model_config = dict(model_config)
        self.group = group
        self.consumer = consumer

        self.inference_pid = self._get_pid_from_pidmap(consumer)
        self.logger = setup_logger(
            "firesmoke_inference_v3",
            f"{consumer}_{self.inference_pid}",
        )
        self.profiler = get_global_profiler().get_profiler(
            "firesmoke_inference_v3"
        )
        self.profiler.periodic_dump(interval_sec=30)

        self.model_id = str(
            model_config.get("id") or "firesmoke_unified_v3"
        )
        self.onnx_path = model_config.get("onnx")
        if not self.onnx_path:
            raise ValueError("[FireSmoke] Missing model.onnx in inference config")
        if not Path(self.onnx_path).is_file():
            raise FileNotFoundError(
                f"[FireSmoke] ONNX model not found: {self.onnx_path}"
            )

        configured_labels = model_config.get("labels")

        if not configured_labels:
            raise ValueError(
                "[FireSmoke] Missing model labels in inference configuration"
            )

        self.labels = [
            str(label).strip().lower()
            for label in configured_labels
        ]

        if len(set(self.labels)) != len(self.labels):
            raise ValueError(
                f"[FireSmoke] Duplicate model labels are not allowed: "
                f"{self.labels}"
            )

        missing_incident_classes = [
            class_name
            for class_name in self.VALID_CLASSES
            if class_name not in self.labels
        ]
        if missing_incident_classes:
            raise ValueError(
                "[FireSmoke] Model labels are missing required incident "
                f"classes: {missing_incident_classes}; labels={self.labels}"
            )

        self.output_format = str(
            model_config.get("output_format", "auto")
        ).lower()
        self.scores_are_logits = bool(
            model_config.get("scores_are_logits", False)
        )

        self.conf_threshold = float(model_config.get("conf", 0.30))
        self.iou_threshold = float(model_config.get("iou", 0.45))
        self.fire_conf_threshold = float(
            model_config.get("fire_conf_threshold", self.conf_threshold)
        )
        self.smoke_conf_threshold = float(
            model_config.get("smoke_conf_threshold", self.conf_threshold)
        )

        base_consecutive = max(
            1,
            int(model_config.get("min_consecutive_detections", 3)),
        )
        self.required_frames = {
            "fire": max(
                1,
                int(
                    model_config.get(
                        "fire_min_consecutive_detections",
                        base_consecutive,
                    )
                ),
            ),
            "smoke": max(
                1,
                int(
                    model_config.get(
                        "smoke_min_consecutive_detections",
                        base_consecutive,
                    )
                ),
            ),
        }

        self.cooldown_s = float(model_config.get("cooldown_s", 30.0))
        self.video_duration_sec = float(
            model_config.get("video_duration_sec", 10.0)
        )
        self.log_dir = str(
            model_config.get("log_dir", "./logs/firesmoke_logs")
        )
        self.warmup_frames = max(
            0,
            int(model_config.get("warmup_frames", 3)),
        )

        # Distant CCTV fire may be small; 50x50 was too aggressive.
        self.min_box_width = float(model_config.get("min_box_width", 12))
        self.min_box_height = float(model_config.get("min_box_height", 12))
        self.min_area_ratio = float(
            model_config.get("min_area_ratio", 0.00005)
        )
        self.max_area_ratio = float(
            model_config.get("max_area_ratio", 0.85)
        )
        self.max_detections_per_class = max(
            1,
            int(model_config.get("max_detections_per_class", 3)),
        )

        # Spatial matching is intentionally lenient for drifting smoke.
        self.tracking_iou = {
            "fire": float(model_config.get("fire_tracking_iou", 0.08)),
            "smoke": float(model_config.get("smoke_tracking_iou", 0.02)),
        }
        self.max_center_shift_ratio = {
            "fire": float(
                model_config.get("fire_max_center_shift_ratio", 0.15)
            ),
            "smoke": float(
                model_config.get("smoke_max_center_shift_ratio", 0.25)
            ),
        }

        self.capture_fps = float(
            os.getenv(
                "CAPTURE_FPS",
                str(model_config.get("capture_fps", 12.0)),
            )
        )
        self.target_fps = float(model_config.get("target_fps", 6.0))
        self.step = max(
            1,
            int(
                round(
                    self.capture_fps
                    / max(1e-6, self.target_fps)
                )
            ),
        )
        self.effective_fps = self.capture_fps / self.step

        self.debug_log_every_n_frames = max(
            1,
            int(model_config.get("debug_log_every_n_frames", 120)),
        )
        self.processed_frames = defaultdict(int)

        self.shm_cache: Dict[Tuple, ShmRing] = {}
        self.last_shm_warning_time = defaultdict(float)
        self.shm_miss_count = defaultdict(int)
        self.detectors: Dict[str, FireSmokeDetector] = {}
        self.last_processed_seq = defaultdict(int)

        max_required = max(self.required_frames.values())
        history_size = max(5, max_required + 2)
        self.class_box_history: Dict[
            Tuple[str, str],
            Deque[List[DetectionTuple]],
        ] = defaultdict(lambda: deque(maxlen=history_size))

        # Cooldown is per camera and class. A smoke alert does not block fire.
        self.last_alert_time: Dict[Tuple[str, str], float] = {}

        self.logger.info(
            "[FireSmoke] Initialized V3 PID={} model={} labels={} "
            "capture_fps={} target_fps={} effective_fps={} step={} "
            "conf_fire={} conf_smoke={} required={} cooldown={}s",
            self.inference_pid,
            self.onnx_path,
            self.labels,
            self.capture_fps,
            self.target_fps,
            self.effective_fps,
            self.step,
            self.fire_conf_threshold,
            self.smoke_conf_threshold,
            self.required_frames,
            self.cooldown_s,
        )

    def _get_pid_from_pidmap(self, consumer: str) -> int:
        pid_map_path = Path("./_runtime_cfg/pids.json")

        for attempt in range(10):
            try:
                if pid_map_path.exists():
                    pid_map = json.loads(
                        pid_map_path.read_text(encoding="utf-8")
                    )

                    direct = pid_map.get(consumer)
                    if (
                        direct
                        and direct.get("role") == "inference"
                        and direct.get("pid")
                    ):
                        return int(direct["pid"])

                    for record in pid_map.values():
                        if (
                            record.get("role") == "inference"
                            and record.get("consumer") == consumer
                            and record.get("pid")
                        ):
                            return int(record["pid"])
            except Exception:
                pass

            if attempt < 9:
                time.sleep(0.5)

        fallback_pid = os.getpid()
        print(
            f"[FireSmoke] Warning: PID map did not contain consumer "
            f"{consumer}; using process PID {fallback_pid}"
        )
        return fallback_pid

    def start(self) -> None:
        self.bus.xgroup_create("frames.firesmoke", self.group)
        self.logger.info(
            "[FireSmoke] Starting V3 group={} consumer={} PID={}",
            self.group,
            self.consumer,
            self.inference_pid,
        )

        while True:
            self.bus.xreadgroup_loop(
                self.group,
                self.consumer,
                ["frames.firesmoke"],
                self.handle_frame,
                block_ms=200,
            )

    def _get_or_create_detector(
        self,
        tenant: str,
        camera_id: str,
    ) -> Optional[FireSmokeDetector]:
        detector = self.detectors.get(camera_id)
        if detector is not None:
            return detector

        try:
            detector = FireSmokeDetector(
                onnx_path=self.onnx_path,
                conf_threshold=min(
                    self.fire_conf_threshold,
                    self.smoke_conf_threshold,
                ),
                iou_threshold=self.iou_threshold,
                org_id=tenant,
                camera_id=camera_id,
                log_dir=self.log_dir,
                warmup_frames=self.warmup_frames,
                video_duration_sec=self.video_duration_sec,
                fps_capture=self.effective_fps,
                debug=os.getenv("DEBUG_INFERENCE", "0") == "1",
                labels=self.labels,
                output_format=self.output_format,
                scores_are_logits=self.scores_are_logits,
                max_detections=(
                    self.max_detections_per_class
                    * max(1, len(self.labels))
                    * 2
                ),
                debug_interval_frames=self.debug_log_every_n_frames,
            )
        except Exception as exc:
            self.logger.error(
                "[FireSmoke] Failed to create detector for cam {}: {}",
                camera_id,
                exc,
                exc_info=True,
            )
            return None

        self.detectors[camera_id] = detector
        self.logger.info(
            "[FireSmoke] Created detector for cam {} PID={}",
            camera_id,
            self.inference_pid,
        )
        return detector

    def _filter_detections(
        self,
        frame_shape: Sequence[int],
        raw_detections: Sequence[DetectionTuple],
    ) -> Dict[str, List[DetectionTuple]]:
        height, width = int(frame_shape[0]), int(frame_shape[1])
        frame_area = float(max(1, height * width))

        accepted: Dict[str, List[DetectionTuple]] = {
            class_name: [] for class_name in self.VALID_CLASSES
        }

        for detection in raw_detections:
            x1, y1, x2, y2, confidence, class_name = detection
            class_name = str(class_name).lower()

            if class_name not in accepted:
                continue

            box_width = max(0.0, x2 - x1)
            box_height = max(0.0, y2 - y1)
            if (
                box_width < self.min_box_width
                or box_height < self.min_box_height
            ):
                continue

            area_ratio = (box_width * box_height) / frame_area
            if (
                area_ratio < self.min_area_ratio
                or area_ratio > self.max_area_ratio
            ):
                continue

            threshold = (
                self.fire_conf_threshold
                if class_name == "fire"
                else self.smoke_conf_threshold
            )
            if confidence < threshold:
                continue

            accepted[class_name].append(detection)

        for class_name in accepted:
            accepted[class_name].sort(
                key=lambda item: float(item[4]),
                reverse=True,
            )
            accepted[class_name] = accepted[class_name][
                : self.max_detections_per_class
            ]

        return accepted

    def _is_spatially_consistent(
        self,
        camera_id: str,
        class_name: str,
        frame_width: int,
        frame_height: int,
    ) -> bool:
        required = self.required_frames[class_name]
        history = list(
            self.class_box_history[(camera_id, class_name)]
        )

        if len(history) < required:
            return False

        recent = history[-required:]
        if any(not frame_detections for frame_detections in recent):
            return False

        # Start from the strongest current box and trace backwards.
        current_box: Box = tuple(recent[-1][0][:4])  # type: ignore[assignment]

        for previous_frame_detections in reversed(recent[:-1]):
            best_match = None
            best_quality = -1.0

            for previous_detection in previous_frame_detections:
                previous_box: Box = tuple(
                    previous_detection[:4]
                )  # type: ignore[assignment]
                overlap = box_iou(current_box, previous_box)
                center_shift = normalized_center_distance(
                    current_box,
                    previous_box,
                    frame_width,
                    frame_height,
                )

                if (
                    overlap >= self.tracking_iou[class_name]
                    or center_shift
                    <= self.max_center_shift_ratio[class_name]
                ):
                    quality = overlap - center_shift
                    if quality > best_quality:
                        best_quality = quality
                        best_match = previous_box

            if best_match is None:
                return False

            current_box = best_match

        return True

    def _record_histories(
        self,
        camera_id: str,
        accepted: Dict[str, List[DetectionTuple]],
    ) -> None:
        for class_name in self.VALID_CLASSES:
            self.class_box_history[
                (camera_id, class_name)
            ].append(list(accepted.get(class_name, [])))

    def _classes_ready_for_alert(
        self,
        camera_id: str,
        accepted: Dict[str, List[DetectionTuple]],
        frame_width: int,
        frame_height: int,
        now: float,
    ) -> List[str]:
        ready: List[str] = []

        for class_name in self.VALID_CLASSES:
            if not accepted.get(class_name):
                continue

            if not self._is_spatially_consistent(
                camera_id,
                class_name,
                frame_width,
                frame_height,
            ):
                continue

            last_alert = self.last_alert_time.get(
                (camera_id, class_name),
                0.0,
            )
            if now - last_alert < self.cooldown_s:
                continue

            ready.append(class_name)

        return ready

    def handle_frame(
        self,
        stream: str,
        message_id: str,
        payload: dict,
    ) -> None:
        preprocess_start = time.time()
        inference_time_ms = 0.0
        postprocess_time_ms = 0.0
        event_count = 0

        try:
            meta = FrameMeta(**payload)

            previous_seq = self.last_processed_seq.get(meta.cam_id)
            key = (
                meta.shm_name,
                int(meta.slots),
                tuple(meta.shape),
            )
            if previous_seq is not None:
                seq_delta = meta.seq - previous_seq
                if 0 <= seq_delta < self.step:
                    return
                if seq_delta < 0:
                    # Capture restarts its sequence at 1. Redis can still
                    # deliver a few queued messages from the previous run;
                    # accept the new run instead of throttling it until its
                    # sequence catches up with the stale one.
                    self.logger.warning(
                        "[FireSmoke] Capture sequence reset for cam {}: {} -> {}",
                        meta.cam_id,
                        previous_seq,
                        meta.seq,
                    )
                    # Capture can restart while this worker is still alive.
                    # The new capture may have recreated the same named SHM
                    # segment, so discard the old mapped handle before reading
                    # frames from the new sequence.
                    stale_ring = self.shm_cache.pop(key, None)
                    if stale_ring is not None:
                        try:
                            stale_ring.close()
                        except Exception:
                            pass

            ring = self.shm_cache.get(key)
            try:
                if ring is None:
                    ring = ShmRing(
                        meta.shm_name,
                        meta.slots,
                        meta.shape,
                        create=False,
                    )
                    self.shm_cache[key] = ring
                    self.logger.info(
                        "[FireSmoke] Attached SHM {} for cam {}",
                        meta.shm_name,
                        meta.cam_id,
                    )

                frame = ring.read(meta.slot).copy()
            except FileNotFoundError:
                # On startup, Redis can deliver a frame message just before
                # capture has created its SHM block. Drop that frame and retry
                # on the next message; do not mark its sequence as processed.
                stale_ring = self.shm_cache.pop(key, None)
                if stale_ring is not None:
                    try:
                        stale_ring.close()
                    except Exception:
                        pass

                self.shm_miss_count[meta.cam_id] += 1
                now_mono = time.monotonic()
                if now_mono - self.last_shm_warning_time[meta.cam_id] >= 5.0:
                    self.logger.warning(
                        "[FireSmoke] Waiting for capture SHM {} for cam {}; "
                        "skipped {} frame(s) since last warning",
                        meta.shm_name,
                        meta.cam_id,
                        self.shm_miss_count[meta.cam_id],
                    )
                    self.last_shm_warning_time[meta.cam_id] = now_mono
                    self.shm_miss_count[meta.cam_id] = 0
                return

            self.last_processed_seq[meta.cam_id] = meta.seq
            self.shm_miss_count[meta.cam_id] = 0
            preprocess_time_ms = (
                time.time() - preprocess_start
            ) * 1000.0

            detector = self._get_or_create_detector(
                meta.tenant,
                meta.cam_id,
            )
            if detector is None:
                return

            inference_start = time.time()
            raw_detections = detector.detect(frame)
            inference_time_ms = (
                time.time() - inference_start
            ) * 1000.0

            postprocess_start = time.time()
            accepted = self._filter_detections(
                frame.shape,
                raw_detections,
            )
            self._record_histories(meta.cam_id, accepted)

            self.processed_frames[meta.cam_id] += 1
            if (
                self.processed_frames[meta.cam_id]
                % self.debug_log_every_n_frames
                == 0
            ):
                self.logger.info(
                    "[FireSmoke] Health cam={} seq={} raw={} "
                    "accepted_fire={} accepted_smoke={} diagnostics={}",
                    meta.cam_id,
                    meta.seq,
                    len(raw_detections),
                    len(accepted["fire"]),
                    len(accepted["smoke"]),
                    detector.get_last_diagnostics(),
                )

            now = time.time()
            frame_height, frame_width = frame.shape[:2]
            ready_classes = self._classes_ready_for_alert(
                meta.cam_id,
                accepted,
                frame_width,
                frame_height,
                now,
            )

            if ready_classes:
                event_detections: List[DetectionTuple] = []
                for class_name in ready_classes:
                    event_detections.extend(accepted[class_name])

                evidence_video_path = detector.save_evidence_video(
                    event_detections
                )
                evidence_image_path = detector.save_evidence_image(
                    frame,
                    event_detections,
                )
                detector.log_incident(
                    event_detections,
                    evidence_video_path,
                    evidence_image_path,
                )

                outgoing: List[Detection] = []
                for (
                    x1,
                    y1,
                    x2,
                    y2,
                    confidence,
                    class_name,
                ) in event_detections:
                    outgoing.append(
                        Detection(
                            cls=class_name,
                            conf=float(confidence),
                            bbox=(
                                float(x1),
                                float(y1),
                                float(x2),
                                float(y2),
                            ),
                            metadata={
                                "inference_pid": self.inference_pid,
                                "evidence_video": evidence_video_path,
                                "evidence_image": evidence_image_path,
                                "timestamp": now,
                                "camera_id": meta.cam_id,
                            },
                        )
                    )

                if outgoing:
                    message = DetectionsMsg(
                        tenant=meta.tenant,
                        cam_id=meta.cam_id,
                        seq=meta.seq,
                        model_id=self.model_id,
                        dets=outgoing,
                    )
                    self.bus.xadd(
                        stream_dets(meta.tenant, meta.cam_id),
                        message.model_dump(),
                        maxlen=2048,
                    )
                    event_count = len(outgoing)

                    # Only start cooldown after the event has been saved and
                    # published successfully.
                    for class_name in ready_classes:
                        self.last_alert_time[
                            (meta.cam_id, class_name)
                        ] = now

                    self.logger.info(
                        "[FireSmoke] Published {} detections for cam {} "
                        "classes={} image={} video={}",
                        event_count,
                        meta.cam_id,
                        ready_classes,
                        evidence_image_path,
                        evidence_video_path,
                    )

            postprocess_time_ms = (
                time.time() - postprocess_start
            ) * 1000.0

            self.profiler.record(
                inference_time_ms=inference_time_ms,
                preprocess_time_ms=preprocess_time_ms,
                postprocess_time_ms=postprocess_time_ms,
                event_type=f"firesmoke_detections_{event_count}",
            )

        except Exception as exc:
            self.logger.error(
                "[FireSmoke] Error processing frame: {}",
                exc,
                exc_info=True,
            )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fire/Smoke Inference Service V3"
    )
    parser.add_argument(
        "--config",
        required=True,
        help="JSON inference configuration",
    )
    parser.add_argument(
        "--consumer",
        default=None,
        help="Redis stream consumer name",
    )
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as handle:
        config = json.load(handle)

    redis_url = config["redis_url"]
    model_config = config["model"]
    group = config.get("group", "g_firesmoke_v3")
    consumer = args.consumer or (
        f"c_firesmoke_v3_{int(time.time())}_"
        f"{random.randint(1000, 9999)}"
    )

    service = FireSmokeInference(
        redis_url,
        model_config,
        group,
        consumer,
    )
    service.start()


if __name__ == "__main__":
    main()
