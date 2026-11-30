import argparse
import json
import time
import random
import threading
import cv2
import os
from pathlib import Path
from collections import defaultdict
from visai_common.bus import Bus
from visai_common.schemas import FrameMeta
from visai_common.shm_ring import ShmRing
from visai_common.logging_setup import setup_logger
from visai_common.profiler import get_global_profiler
from visai_common.headcount_detector import HeadcountDetector
from visai_common.headcount_logger import HeadcountLogger
from monitoring.system_monitor import SystemMonitor


class HeadcountInferenceService:
    
    def __init__(self, config_path: str, consumer_name: str):
        with open(config_path, "r") as f:
            cfg = json.load(f)
        
        self.cfg = cfg
        self.model_cfg = cfg["model"]
        self.consumer = consumer_name
        
        self.logger = setup_logger("headcount", self.model_cfg["id"])
        self.logger.info("[headcount] Config loaded from: {}", config_path)
        
        self.monitor = SystemMonitor("headcount_inference", cfg["redis_url"])
        self.profiler = get_global_profiler().get_profiler("headcount_inference")
        self.profiler.periodic_dump(interval_sec=30)
        
        onnx_path = r"C:\Users\Welcome\Desktop\Dev\vis-ai-agent2.0\models\count.onnx"
        conf_threshold = 0.3
        target_fps = 6.0
        
        self.logger.info("[headcount] Model: {}", onnx_path)
        self.logger.info("[headcount] Conf threshold: {}", conf_threshold)
        self.logger.info("[headcount] Target FPS: {}", target_fps)
        
        self.detector = HeadcountDetector(
            onnx_path=onnx_path,
            conf_threshold=conf_threshold
        )
        
        # Logger handles both file writing AND WebSocket events
        self.headcount_logger = HeadcountLogger(
            raw_log_dir="./headcount_logs",
            agg_log_dir="./headcount_logs/headcount_aggregation"
        )
        
        self.bus = Bus(cfg["redis_url"])
        self.streams = cfg["streams"]
        self.group = cfg.get("group", f"g_{self.model_cfg['id']}")
        
        for s in self.streams:
            self.bus.xgroup_create(s, self.group)
        
        self.shm_cache = {}
        self.step = max(1, int(12.0 / target_fps))
        
        # In-memory window tracking
        self.window_aggregator = {}
        self.aggregation_interval = 60
        self.agg_lock = threading.Lock()
        
        # Start background aggregation thread
        aggregation_thread = threading.Thread(target=self._aggregation_loop, daemon=True)
        aggregation_thread.start()
        
        self.logger.info("[headcount] Throttle step={}, target_fps={}", self.step, target_fps)
        self.logger.info("[headcount] 60-second aggregation enabled")
        self.logger.info("[headcount] Image evidence saving enabled")
    
    def _get_window_key(self, timestamp: float) -> tuple:
        """Get window (start, end) for timestamp"""
        window_start = int(timestamp // self.aggregation_interval) * self.aggregation_interval
        window_end = window_start + self.aggregation_interval
        return (window_start, window_end)
    
    def _add_to_window(self, camera_id: str, org_id: str, timestamp: float, headcount: int):
        """Add headcount to current window"""
        window_key = self._get_window_key(timestamp)
        
        with self.agg_lock:
            if camera_id not in self.window_aggregator:
                self.window_aggregator[camera_id] = {
                    "org_id": org_id,
                    "windows": defaultdict(int)
                }
            
            self.window_aggregator[camera_id]["windows"][window_key] += headcount
    
    def _aggregation_loop(self):
        """Background thread that writes completed windows every 10 seconds"""
        self.logger.info("[headcount] Aggregation loop started")
        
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
                                # Logger handles both file writing AND WebSocket sending
                                self.headcount_logger.log_aggregated_window(
                                    camera_id=camera_id,
                                    org_id=org_id,
                                    window_start=window_start,
                                    window_end=window_end,
                                    total_headcount=total_count
                                )
                                
                                # Remove completed window
                                del data["windows"][(window_start, window_end)]
                
            except Exception as e:
                self.logger.error("[headcount] Aggregation loop error: {}", e)
    
    def _draw_detections_on_frame(self, frame, detections):
        """Draw bounding boxes on frame for evidence image"""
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
        
        return img
    
    def handle_frame(self, _stream, _id, payload: dict):
        """Process frame and detect headcount"""
        try:
            meta = FrameMeta(**payload)
            if (meta.seq % self.step) != 0:
                return
            
            key = (meta.shm_name, meta.shape)
            if key not in self.shm_cache:
                self.shm_cache[key] = ShmRing(meta.shm_name, meta.slots, meta.shape, create=False)
                # self.logger.info("[headcount] Attached SHM {} shape={}", meta.shm_name, meta.shape)
            
            frame = self.shm_cache[key].read(meta.slot)
            if frame is None:
                return
            frame = frame.copy()
            
            inference_start = time.time()
            headcount, detections = self.detector.detect(frame)
            inference_time = (time.time() - inference_start) * 1000.0
            self.monitor.record_frame()
            self.monitor.record_inference_time(inference_time)
            
            timestamp = time.time()
            
            # Save evidence image with bounding boxes
            evidence_image_path = None
            # if headcount > 0 and detections:
            #     annotated_frame = self._draw_detections_on_frame(frame, detections)
            #     evidence_image_path = self.headcount_logger.save_evidence_image(
            #         camera_id=meta.cam_id,
            #         org_id=meta.tenant,
            #         frame=annotated_frame,
            #         timestamp=timestamp,
            #         headcount=headcount
            #     )
            
            # Write raw log with evidence image path
            self.headcount_logger.log_frame(
                camera_id=meta.cam_id,
                org_id=meta.tenant,
                seq=meta.seq,
                timestamp=timestamp,
                headcount=headcount,
                detections=detections,
                evidence_image=evidence_image_path
            )
            
            # Add to window buffer
            self._add_to_window(
                camera_id=meta.cam_id,
                org_id=meta.tenant,
                timestamp=timestamp,
                headcount=headcount
            )
            
            # Publish detections to Redis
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
                        "ts": timestamp,
                        "model": self.model_cfg["id"],
                        "kind": "headcount",
                        "dets": json.dumps(dets_payload),
                    }
                )
            except Exception as pub_err:
                self.logger.error("[headcount] Dets publish error: {}", pub_err)
            
            self.profiler.record(
                inference_time_ms=inference_time,
                event_type=f"headcount_detection_{headcount}"
            )
            
            # log_msg = "[headcount] {}/{} seq={} count={} dets={} infer={:.1f}ms"
            if evidence_image_path:
                log_msg += f" evidence={evidence_image_path}"
            
            self.logger.info(log_msg, meta.tenant, meta.cam_id, meta.seq, 
                           headcount, len(detections), inference_time)
        
        except Exception as e:
            self.logger.error("[headcount] Handler error: {}", e, exc_info=True)
    
    def run(self):
        """Main loop"""
        try:
            # self.logger.info("[headcount] Starting | group={} consumer={} streams={}",
                        #    self.group, self.consumer, len(self.streams))
            
            while True:
                self.bus.xreadgroup_loop(self.group, self.consumer, self.streams, 
                                        self.handle_frame, block_ms=200)
        except KeyboardInterrupt:
            self.logger.info("[headcount] Shutting down...")
        except Exception as e:
            self.logger.error("[headcount] Fatal error: {}", e, exc_info=True)
        finally:
            self.headcount_logger.close()
            self.profiler.dump_stats()
            self.logger.info("[headcount] Shutdown complete")


def main():
    ap = argparse.ArgumentParser(description="Headcount Inference Service")
    ap.add_argument("--config", required=True, help='JSON config file')
    ap.add_argument("--consumer", default=None, help="Consumer name")
    args = ap.parse_args()
    
    consumer = args.consumer or f"c_headcount_{int(time.time())}_{random.randint(1000,9999)}"
    
    service = HeadcountInferenceService(args.config, consumer)
    service.run()


if __name__ == "__main__":
    main()