import ast
import json
import os
import time
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np

try:
    import onnxruntime as ort
except Exception as exc:
    raise RuntimeError(
        "onnxruntime is required. Install onnxruntime or onnxruntime-gpu."
    ) from exc


DetectionTuple = Tuple[float, float, float, float, float, str]


def sigmoid(x: np.ndarray) -> np.ndarray:
    """Numerically stable sigmoid for models explicitly exported with logits."""
    x = np.clip(x, -50.0, 50.0)
    return 1.0 / (1.0 + np.exp(-x))


def letterbox(
    image: np.ndarray,
    new_shape: Tuple[int, int] = (640, 640),
    color: Tuple[int, int, int] = (114, 114, 114),
) -> Tuple[np.ndarray, float, Tuple[int, int]]:
    """Resize and pad an image while preserving aspect ratio."""
    original_h, original_w = image.shape[:2]
    target_h, target_w = new_shape

    scale = min(target_w / original_w, target_h / original_h)
    resized_w = max(1, int(round(original_w * scale)))
    resized_h = max(1, int(round(original_h * scale)))

    resized = cv2.resize(
        image,
        (resized_w, resized_h),
        interpolation=cv2.INTER_LINEAR,
    )

    pad_w = target_w - resized_w
    pad_h = target_h - resized_h
    left = pad_w // 2
    right = pad_w - left
    top = pad_h // 2
    bottom = pad_h - top

    padded = cv2.copyMakeBorder(
        resized,
        top,
        bottom,
        left,
        right,
        cv2.BORDER_CONSTANT,
        value=color,
    )
    return padded, scale, (left, top)


def normalize_output_shape(output: np.ndarray) -> np.ndarray:
    """
    Normalize a single YOLO output tensor to [num_predictions, channels].

    Supported examples:
      [1, 6, 8400] -> [8400, 6]
      [1, 8400, 6] -> [8400, 6]
      [8400, 6]    -> [8400, 6]
    """
    output = np.asarray(output)

    if output.ndim == 3:
        if output.shape[0] != 1:
            raise RuntimeError(
                f"Expected batch size 1, received output shape {output.shape}"
            )
        output = output[0]

    if output.ndim != 2:
        raise RuntimeError(
            f"Unsupported ONNX output rank {output.ndim}: shape={output.shape}"
        )

    # YOLO exports commonly use [channels, predictions].
    if output.shape[0] <= 128 and output.shape[1] > output.shape[0]:
        output = output.T

    return np.ascontiguousarray(output, dtype=np.float32)


def xywh_to_xyxy(boxes_xywh: np.ndarray) -> np.ndarray:
    """Convert center-x, center-y, width, height to x1, y1, x2, y2."""
    boxes_xyxy = np.empty_like(boxes_xywh, dtype=np.float32)
    boxes_xyxy[:, 0] = boxes_xywh[:, 0] - boxes_xywh[:, 2] / 2.0
    boxes_xyxy[:, 1] = boxes_xywh[:, 1] - boxes_xywh[:, 3] / 2.0
    boxes_xyxy[:, 2] = boxes_xywh[:, 0] + boxes_xywh[:, 2] / 2.0
    boxes_xyxy[:, 3] = boxes_xywh[:, 1] + boxes_xywh[:, 3] / 2.0
    return boxes_xyxy


def clip_boxes(boxes: np.ndarray, width: int, height: int) -> np.ndarray:
    """Clip xyxy boxes to image boundaries."""
    boxes[:, 0] = np.clip(boxes[:, 0], 0, max(0, width - 1))
    boxes[:, 1] = np.clip(boxes[:, 1], 0, max(0, height - 1))
    boxes[:, 2] = np.clip(boxes[:, 2], 0, max(0, width - 1))
    boxes[:, 3] = np.clip(boxes[:, 3], 0, max(0, height - 1))
    return boxes


def nms_xyxy(
    boxes: np.ndarray,
    scores: np.ndarray,
    iou_threshold: float,
) -> List[int]:
    """CPU non-maximum suppression for one class."""
    if len(boxes) == 0:
        return []

    x1 = boxes[:, 0].astype(np.float32)
    y1 = boxes[:, 1].astype(np.float32)
    x2 = boxes[:, 2].astype(np.float32)
    y2 = boxes[:, 3].astype(np.float32)

    areas = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)
    order = scores.argsort()[::-1]
    keep: List[int] = []

    while order.size > 0:
        current = int(order[0])
        keep.append(current)

        if order.size == 1:
            break

        remaining = order[1:]
        inter_x1 = np.maximum(x1[current], x1[remaining])
        inter_y1 = np.maximum(y1[current], y1[remaining])
        inter_x2 = np.minimum(x2[current], x2[remaining])
        inter_y2 = np.minimum(y2[current], y2[remaining])

        inter_w = np.maximum(0.0, inter_x2 - inter_x1)
        inter_h = np.maximum(0.0, inter_y2 - inter_y1)
        intersection = inter_w * inter_h

        union = areas[current] + areas[remaining] - intersection
        iou = intersection / np.maximum(union, 1e-9)

        order = remaining[iou <= iou_threshold]

    return keep


class FireSmokeDetector:
    """
    ONNX fire/smoke detector for continuous CCTV feeds.

    Class channels are decoded in exactly the order supplied by ``labels``.
    The currently deployed model uses:

        labels = ["fire", "default", "smoke"]
        output = [x_center, y_center, width, height,
                  fire_score, default_score, smoke_score]

    ``default`` is decoded here so channel alignment remains correct. The
    inference service intentionally ignores it when creating incidents.
    """

    SUPPORTED_FORMATS = {"auto", "yolo_cls", "yolo_obj"}

    def __init__(
        self,
        onnx_path: str,
        conf_threshold: float = 0.30,
        iou_threshold: float = 0.45,
        org_id: str = "default",
        camera_id: str = "default",
        log_dir: str = "./logs/firesmoke_logs",
        warmup_frames: int = 3,
        video_duration_sec: float = 10.0,
        fps_capture: float = 6.0,
        debug: bool = False,
        labels: Optional[Sequence[str]] = None,
        output_format: str = "auto",
        scores_are_logits: bool = False,
        max_detections: int = 20,
        debug_interval_frames: int = 120,
    ):
        if not onnx_path:
            raise ValueError("[FireSmoke] Missing ONNX model path")
        if not os.path.isfile(onnx_path):
            raise FileNotFoundError(f"[FireSmoke] ONNX model not found: {onnx_path}")

        self.onnx_path = onnx_path
        self.conf_threshold = float(conf_threshold)
        self.iou_threshold = float(iou_threshold)
        self.org_id = str(org_id)
        self.camera_id = str(camera_id)
        self.debug = bool(debug)
        if not labels:
            raise ValueError(
                "[FireSmoke] Detector received no model labels"
            )

        self.labels = [
            str(label).strip().lower()
            for label in labels
        ]
        self.scores_are_logits = bool(scores_are_logits)
        self.max_detections = max(1, int(max_detections))
        self.debug_interval_frames = max(1, int(debug_interval_frames))
        self.frame_counter = 0
        self.last_diagnostics: Dict[str, object] = {}

        output_format = str(output_format or "auto").strip().lower()
        if output_format not in self.SUPPORTED_FORMATS:
            raise ValueError(
                f"[FireSmoke] Unsupported output_format={output_format}. "
                f"Supported: {sorted(self.SUPPORTED_FORMATS)}"
            )
        self.output_format = output_format
        self.resolved_output_format: Optional[str] = None

        self.log_dir = Path(log_dir) / self.camera_id
        self.evidence_dir = self.log_dir / "evidence"
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        self.json_log = self.log_dir / f"incidents_{self.camera_id}.json"

        self.fps_capture = max(0.1, float(fps_capture))
        self.video_duration_sec = max(1.0, float(video_duration_sec))
        buffer_size = max(1, int(round(self.fps_capture * self.video_duration_sec)))
        self.frame_buffer: deque[np.ndarray] = deque(maxlen=buffer_size)

        available = ort.get_available_providers()
        requested = []
        if "CUDAExecutionProvider" in available:
            requested.append("CUDAExecutionProvider")
        requested.append("CPUExecutionProvider")

        self.session = ort.InferenceSession(onnx_path, providers=requested)
        input_meta = self.session.get_inputs()[0]
        self.input_name = input_meta.name
        self.output_names = [output.name for output in self.session.get_outputs()]

        # Ultralytics exports class names in ONNX metadata. Validate them when
        # present so an old two-label config cannot silently misalign the
        # current three-class fire/default/smoke model.
        metadata = self.session.get_modelmeta().custom_metadata_map or {}
        metadata_names_raw = metadata.get("names")
        if metadata_names_raw:
            try:
                parsed_names = ast.literal_eval(metadata_names_raw)
                metadata_labels = [
                    str(parsed_names[index]).strip().lower()
                    for index in sorted(parsed_names)
                ]
            except Exception as exc:
                raise RuntimeError(
                    "[FireSmoke] Could not parse ONNX class metadata: "
                    f"{metadata_names_raw!r}"
                ) from exc

            if metadata_labels != self.labels:
                raise ValueError(
                    "[FireSmoke] Runtime labels do not match ONNX metadata. "
                    f"runtime={self.labels}, model={metadata_labels}"
                )

        input_shape = input_meta.shape
        input_h = input_shape[2] if len(input_shape) >= 4 else 640
        input_w = input_shape[3] if len(input_shape) >= 4 else 640
        self.input_h = int(input_h) if isinstance(input_h, (int, np.integer)) else 640
        self.input_w = int(input_w) if isinstance(input_w, (int, np.integer)) else 640
        self.input_size = (self.input_h, self.input_w)

        self.warmup_frames = max(0, int(warmup_frames))
        self.warmup_seen = 0
        self.warmup_complete = self.warmup_frames == 0

        print(f"[FireSmoke] Loaded model: {onnx_path}")
        print(f"[FireSmoke] Input size: {self.input_size}")
        print(f"[FireSmoke] Providers: {self.session.get_providers()}")
        print(f"[FireSmoke] Labels: {self.labels}")
        print(
            f"[FireSmoke] conf={self.conf_threshold:.3f} "
            f"iou={self.iou_threshold:.3f} "
            f"warmup={self.warmup_frames} "
            f"format={self.output_format} "
            f"logits={self.scores_are_logits}"
        )

    def _preprocess(
        self,
        frame: np.ndarray,
    ) -> Tuple[np.ndarray, float, Tuple[int, int]]:
        if frame is None or frame.size == 0:
            raise ValueError("[FireSmoke] Empty frame")

        image, scale, padding = letterbox(frame, self.input_size)
        image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        blob = image.astype(np.float32) / 255.0
        blob = np.transpose(blob, (2, 0, 1))[None, ...]
        return np.ascontiguousarray(blob), scale, padding

    def _infer(
        self,
        frame: np.ndarray,
    ) -> Tuple[np.ndarray, float, Tuple[int, int]]:
        blob, scale, padding = self._preprocess(frame)
        outputs = self.session.run(self.output_names, {self.input_name: blob})
        if not outputs:
            raise RuntimeError("[FireSmoke] ONNX session returned no outputs")
        output = normalize_output_shape(outputs[0])
        return output, scale, padding

    def _resolve_output_format(self, channels: int) -> str:
        if self.output_format != "auto":
            expected = 4 + len(self.labels)
            if self.output_format == "yolo_obj":
                expected += 1
            if channels != expected:
                raise RuntimeError(
                    f"[FireSmoke] output_format={self.output_format} requires "
                    f"exactly {expected} channels for labels={self.labels}, "
                    f"got {channels}"
                )
            return self.output_format

        if channels == 4 + len(self.labels):
            return "yolo_cls"
        if channels == 5 + len(self.labels):
            return "yolo_obj"

        raise RuntimeError(
            f"[FireSmoke] Cannot infer decoder for output channels={channels}, "
            f"labels={len(self.labels)}, shape requires either "
            f"{4 + len(self.labels)} (yolo_cls) or "
            f"{5 + len(self.labels)} (yolo_obj)."
        )

    def _decode_scores(
        self,
        output: np.ndarray,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        channels = int(output.shape[1])

        if self.resolved_output_format is None:
            self.resolved_output_format = self._resolve_output_format(channels)
            print(
                f"[FireSmoke] Normalized ONNX output shape: {output.shape} | "
                f"decoder={self.resolved_output_format}"
            )

        if self.resolved_output_format == "yolo_cls":
            class_matrix = output[:, 4 : 4 + len(self.labels)]
            objectness = None
        elif self.resolved_output_format == "yolo_obj":
            objectness = output[:, 4]
            class_matrix = output[:, 5 : 5 + len(self.labels)]
        else:
            raise RuntimeError(
                f"[FireSmoke] Invalid resolved decoder: {self.resolved_output_format}"
            )

        if self.scores_are_logits:
            class_matrix = sigmoid(class_matrix)
            if objectness is not None:
                objectness = sigmoid(objectness)

        class_ids = np.argmax(class_matrix, axis=1)
        class_scores = class_matrix[
            np.arange(class_matrix.shape[0]),
            class_ids,
        ]

        if objectness is None:
            scores = class_scores
        else:
            scores = objectness * class_scores

        return scores.astype(np.float32), class_ids.astype(np.int32), class_matrix

    def detect(self, frame: np.ndarray) -> List[DetectionTuple]:
        """Run detection and return (x1, y1, x2, y2, confidence, class_name)."""
        self.frame_counter += 1
        self.frame_buffer.append(frame.copy())

        output, scale, (pad_x, pad_y) = self._infer(frame)

        if not self.warmup_complete:
            self.warmup_seen += 1
            if self.warmup_seen >= self.warmup_frames:
                # Resolve and validate the decoder during warmup.
                self._decode_scores(output)
                self.warmup_complete = True
                print(
                    f"[FireSmoke] Warmup complete after {self.warmup_seen} frames"
                )
            return []

        scores, class_ids, class_matrix = self._decode_scores(output)

        class_maxima = {
            self.labels[index]: float(np.max(class_matrix[:, index]))
            for index in range(min(len(self.labels), class_matrix.shape[1]))
        }

        candidate_indices = np.flatnonzero(scores >= self.conf_threshold)
        self.last_diagnostics = {
            "output_shape": tuple(int(v) for v in output.shape),
            "decoder": self.resolved_output_format,
            "class_maxima": class_maxima,
            "max_final_score": float(np.max(scores)) if scores.size else 0.0,
            "candidate_count": int(candidate_indices.size),
        }

        if self.debug and (
            self.frame_counter % self.debug_interval_frames == 0
            or candidate_indices.size > 0
        ):
            print(
                f"[FireSmoke][DEBUG] cam={self.camera_id} "
                f"diag={json.dumps(self.last_diagnostics, default=str)}"
            )

        if candidate_indices.size == 0:
            return []

        boxes_xywh = output[candidate_indices, :4].copy()
        candidate_scores = scores[candidate_indices]
        candidate_classes = class_ids[candidate_indices]

        # Some exports use normalized 0..1 box coordinates.
        if boxes_xywh.size and float(np.nanmax(np.abs(boxes_xywh))) <= 2.0:
            boxes_xywh[:, [0, 2]] *= float(self.input_w)
            boxes_xywh[:, [1, 3]] *= float(self.input_h)

        boxes = xywh_to_xyxy(boxes_xywh)
        boxes[:, [0, 2]] -= float(pad_x)
        boxes[:, [1, 3]] -= float(pad_y)
        boxes /= max(scale, 1e-9)

        original_h, original_w = frame.shape[:2]
        boxes = clip_boxes(boxes, original_w, original_h)

        widths = boxes[:, 2] - boxes[:, 0]
        heights = boxes[:, 3] - boxes[:, 1]
        valid = (
            np.isfinite(boxes).all(axis=1)
            & np.isfinite(candidate_scores)
            & (widths > 1.0)
            & (heights > 1.0)
        )
        boxes = boxes[valid]
        candidate_scores = candidate_scores[valid]
        candidate_classes = candidate_classes[valid]

        if len(boxes) == 0:
            return []

        # Class-aware NMS prevents a smoke box from suppressing a fire box.
        kept_global: List[int] = []
        for class_id in np.unique(candidate_classes):
            class_positions = np.flatnonzero(candidate_classes == class_id)
            class_keep_local = nms_xyxy(
                boxes[class_positions],
                candidate_scores[class_positions],
                self.iou_threshold,
            )
            kept_global.extend(
                int(class_positions[position]) for position in class_keep_local
            )

        kept_global.sort(
            key=lambda index: float(candidate_scores[index]),
            reverse=True,
        )
        kept_global = kept_global[: self.max_detections]

        detections: List[DetectionTuple] = []
        for index in kept_global:
            class_id = int(candidate_classes[index])
            class_name = (
                self.labels[class_id]
                if 0 <= class_id < len(self.labels)
                else f"cls{class_id}"
            )

            x1, y1, x2, y2 = boxes[index]
            confidence = float(candidate_scores[index])

            # This append was missing in the broken file.
            detections.append(
                (
                    float(x1),
                    float(y1),
                    float(x2),
                    float(y2),
                    confidence,
                    class_name,
                )
            )

        return detections

    def get_last_diagnostics(self) -> Dict[str, object]:
        return dict(self.last_diagnostics)

    def _draw_detections_on_frame(
        self,
        frame: np.ndarray,
        detections: Sequence[DetectionTuple],
    ) -> np.ndarray:
        image = frame.copy()

        for x1, y1, x2, y2, confidence, class_name in detections:
            left, top, right, bottom = map(
                int,
                (round(x1), round(y1), round(x2), round(y2)),
            )
            color = (0, 0, 255) if class_name == "fire" else (0, 255, 255)
            cv2.rectangle(image, (left, top), (right, bottom), color, 2)
            label = f"{class_name} {confidence:.2f}"
            cv2.putText(
                image,
                label,
                (left, max(20, top - 5)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                color,
                2,
            )

        return image

    def save_evidence_video(
        self,
        detections: Sequence[DetectionTuple],
    ) -> Optional[str]:
        """
        Save the buffered pre-event CCTV frames once each.

        Historical frames are intentionally not annotated with the current
        frame's box because that would place one box on unrelated past frames.
        """
        if not self.frame_buffer:
            return None

        timestamp_ms = int(time.time() * 1000)
        first_frame = self.frame_buffer[0]
        height, width = first_frame.shape[:2]

        candidates = [
            (
                self.evidence_dir
                / f"detection_{self.camera_id}_{timestamp_ms}.mp4",
                cv2.VideoWriter_fourcc(*"mp4v"),
            ),
            (
                self.evidence_dir
                / f"detection_{self.camera_id}_{timestamp_ms}.avi",
                cv2.VideoWriter_fourcc(*"MJPG"),
            ),
        ]

        writer = None
        video_path: Optional[Path] = None

        for candidate_path, codec in candidates:
            candidate_writer = cv2.VideoWriter(
                str(candidate_path),
                codec,
                self.fps_capture,
                (width, height),
            )
            if candidate_writer.isOpened():
                writer = candidate_writer
                video_path = candidate_path
                break
            candidate_writer.release()

        if writer is None or video_path is None:
            print("[FireSmoke] Failed to create evidence video writer")
            return None

        try:
            for buffered_frame in self.frame_buffer:
                if buffered_frame.shape[:2] != (height, width):
                    buffered_frame = cv2.resize(
                        buffered_frame,
                        (width, height),
                        interpolation=cv2.INTER_AREA,
                    )
                writer.write(np.ascontiguousarray(buffered_frame))
        finally:
            writer.release()

        if not video_path.exists() or video_path.stat().st_size <= 0:
            print(f"[FireSmoke] Evidence video was not written: {video_path}")
            return None

        print(
            f"[FireSmoke] Saved evidence video: {video_path} "
            f"({len(self.frame_buffer)} frames)"
        )
        return str(video_path)

    def save_evidence_image(
        self,
        frame: np.ndarray,
        detections: Sequence[DetectionTuple],
    ) -> Optional[str]:
        timestamp_ms = int(time.time() * 1000)
        image_path = (
            self.evidence_dir
            / f"detection_{self.camera_id}_{timestamp_ms}.jpg"
        )

        annotated = self._draw_detections_on_frame(frame, detections)
        success = cv2.imwrite(
            str(image_path),
            annotated,
            [cv2.IMWRITE_JPEG_QUALITY, 95],
        )

        if not success or not image_path.exists() or image_path.stat().st_size <= 0:
            print(f"[FireSmoke] Failed to save evidence image: {image_path}")
            return None

        print(
            f"[FireSmoke] Saved evidence image: {image_path} "
            f"({image_path.stat().st_size / 1024.0:.1f} KB)"
        )
        return str(image_path)

    def log_incident(
        self,
        detections: Sequence[DetectionTuple],
        evidence_video_path: Optional[str] = None,
        evidence_image_path: Optional[str] = None,
    ) -> None:
        timestamp = time.time()

        with self.json_log.open("a", encoding="utf-8") as handle:
            for x1, y1, x2, y2, confidence, class_name in detections:
                record = {
                    "camera_id": self.camera_id,
                    "org_id": self.org_id,
                    "type": class_name,
                    "confidence": float(confidence),
                    "bbox": [float(x1), float(y1), float(x2), float(y2)],
                    "timestamp": timestamp,
                    "evidence_video": evidence_video_path,
                    "evidence_image": evidence_image_path,
                }
                handle.write(json.dumps(record) + "\n")

                print(
                    f"[FireSmoke] {class_name.upper()} detected | "
                    f"conf={confidence:.3f} | "
                    f"bbox=[{x1:.1f},{y1:.1f},{x2:.1f},{y2:.1f}]"
                )