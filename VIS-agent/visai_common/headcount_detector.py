import cv2
import numpy as np
import onnxruntime as ort
from typing import Tuple, List


class HeadcountDetector:    
    def __init__(self, onnx_path: str, conf_threshold: float = 0.25, nms_threshold: float = 0.45):

        self.onnx_path = onnx_path
        self.conf_threshold = conf_threshold
        self.nms_threshold = nms_threshold  
        
        providers = [
            ('CUDAExecutionProvider', {
                'device_id': 0,
                'arena_extend_strategy': 'kNextPowerOfTwo',
                'gpu_mem_limit': 2 * 1024 * 1024 * 1024,  # 2GB
                'cudnn_conv_algo_search': 'EXHAUSTIVE',
                'do_copy_in_default_stream': True,
            }),
            'CPUExecutionProvider'
        ]
        
        self.session = ort.InferenceSession(onnx_path, providers=providers)
        
        available_providers = self.session.get_providers()
        if 'CUDAExecutionProvider' in available_providers:
            print(f"@@[HeadcountDetector] Using GPU (CUDA)*****")
        else:
            print(f"[HeadcountDetector] WARNING: GPU not available, falling back to CPU*******")
            print(f"[HeadcountDetector] Available providers: {available_providers}")
        
        input_shape = self.session.get_inputs()[0].shape
        self.input_size = self._parse_input_shape(input_shape)
        
        print(f"[HeadcountDetector] Loaded model: {onnx_path}")
        print(f"[HeadcountDetector] Input size: {self.input_size}")
        print(f"[HeadcountDetector] Conf threshold: {conf_threshold}")
        print(f"[HeadcountDetector] NMS threshold: {nms_threshold}")
        print(f"[HeadcountDetector] Active providers: {self.session.get_providers()}")
    
    def _parse_input_shape(self, input_shape) -> tuple:

        default_size = (640, 640)
        
        try:
            dims = []
            for dim in input_shape:
                if isinstance(dim, int) and dim > 0:
                    dims.append(dim)
            
            if len(dims) >= 2:
                h, w = dims[-2], dims[-1]
                return (int(h), int(w))
            
            print(f"[HeadcountDetector] Warning: Could not parse input shape {input_shape}, using default {default_size}")
            return default_size
        
        except Exception as e:
            print(f"[HeadcountDetector] Error parsing input shape: {e}, using default {default_size}")
            return default_size
    
    def detect(self, frame: np.ndarray) -> Tuple[int, List[dict]]:
        orig_h, orig_w = frame.shape[:2]
        
        input_tensor = self._preprocess(frame)
        input_name = self.session.get_inputs()[0].name
        outputs = self.session.run(None, {input_name: input_tensor})
        
        headcount, detections = self._postprocess(outputs[0], orig_h, orig_w)
        
        return headcount, detections
    
    def _preprocess(self, frame: np.ndarray) -> np.ndarray:

        h, w = int(self.input_size[0]), int(self.input_size[1])

        # OpenCV frames are BGR, but YOLO exports normally expect RGB.
        # Without this conversion, person confidence can drop badly.
        frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        resized = cv2.resize(frame_rgb, (w, h))

        # Normalize to [0, 1] and convert to CHW format
        img = resized.astype(np.float32) / 255.0
        img = np.transpose(img, (2, 0, 1))  # HWC -> CHW
        img = np.expand_dims(img, 0)  # Add batch dimension
        
        return img
    
    def _nms(self, boxes: np.ndarray, scores: np.ndarray, threshold: float = 0.4) -> np.ndarray:

        if len(boxes) == 0:
            return np.array([], dtype=int)
        
        boxes = boxes.astype(np.float32)
        scores = scores.astype(np.float32)
        
        x1 = boxes[:, 0]
        y1 = boxes[:, 1]
        x2 = boxes[:, 2]
        y2 = boxes[:, 3]
        
        areas = (x2 - x1 + 1) * (y2 - y1 + 1)
        
        order = scores.argsort()[::-1]
        
        keep = []
        while order.size > 0:
            i = order[0]
            keep.append(i)
            
            if order.size == 1:
                break
            
            xx1 = np.maximum(x1[i], x1[order[1:]])
            yy1 = np.maximum(y1[i], y1[order[1:]])
            xx2 = np.minimum(x2[i], x2[order[1:]])
            yy2 = np.minimum(y2[i], y2[order[1:]])
            
            w = np.maximum(0, xx2 - xx1 + 1)
            h = np.maximum(0, yy2 - yy1 + 1)
            
            intersection = w * h
            iou = intersection / (areas[i] + areas[order[1:]] - intersection)
            
            inds = np.where(iou <= threshold)[0]
            order = order[inds + 1]
        
        return np.array(keep, dtype=int)
    
    def _postprocess(self, raw_output: np.ndarray, orig_h: int, orig_w: int) -> Tuple[int, List[dict]]:
        """Process YOLOv8 output to get person detections"""
        detections = []
        
        if len(raw_output.shape) == 3:
            raw_output = np.squeeze(raw_output, axis=0)
        
        if raw_output.shape[0] < raw_output.shape[1]:
            raw_output = raw_output.T
        
        boxes = raw_output[:, :4]
        scores = raw_output[:, 4:]
        
        class_ids = np.argmax(scores, axis=1)
        confidences = np.max(scores, axis=1)
        
        scale_x = orig_w / self.input_size[1]
        scale_y = orig_h / self.input_size[0]
        
        valid_indices = []
        valid_boxes = []
        valid_confidences = []
        
        for i, conf in enumerate(confidences):
            if conf < self.conf_threshold:
                continue
            
            # Class 0 = person (COCO DATASET)
            if class_ids[i] != 0:
                continue
            
            x_center, y_center, w, h = boxes[i]
            x_center *= scale_x
            y_center *= scale_y
            w *= scale_x
            h *= scale_y
            
            x1 = max(0, x_center - w / 2)
            y1 = max(0, y_center - h / 2)
            x2 = min(orig_w, x_center + w / 2)
            y2 = min(orig_h, y_center + h / 2)
            
            valid_indices.append(i)
            valid_boxes.append([x1, y1, x2, y2])
            valid_confidences.append(conf)
        
        if len(valid_boxes) == 0:
            headcount = 0
            return headcount, detections
        
        valid_boxes = np.array(valid_boxes)
        valid_confidences = np.array(valid_confidences)
        
        keep_indices = self._nms(valid_boxes, valid_confidences, self.nms_threshold)
        
        for idx in keep_indices:
            bbox = valid_boxes[idx]
            conf = valid_confidences[idx]
            
            detections.append({
                "bbox": [float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3])],
                "confidence": float(conf)
            })
        
        headcount = len(detections)
        return headcount, detections