import json
import cv2
import threading
import numpy as np
from pathlib import Path
from typing import List, Optional, Deque, Dict, Any
from datetime import datetime
from collections import deque
import time 
from visai_common.websocket_handler import create_websocket_handler
from visai_common.evidence_utils import create_frame_buffer


class HeadcountLogger:


    def __init__(
        self,
        raw_log_dir: str = "./headcount_logs",
        agg_log_dir: str = "./headcount_logs/headcount_aggregation",
        persist_raw_json: bool = False,
        persist_agg_json: bool = True,
        save_evidence_images: bool = True,
        raw_buffer_max: int = 5000,
        agg_buffer_max: int = 2000
    ):
        self.raw_log_dir = Path(raw_log_dir)
        self.agg_log_dir = Path(agg_log_dir)
        self.evidence_dir = Path(raw_log_dir) / "evidence_images"

        self.persist_raw_json = persist_raw_json
        self.persist_agg_json = persist_agg_json
        self.save_evidence_images = save_evidence_images

        self.raw_buffer: Deque[Dict[str, Any]] = deque(maxlen=raw_buffer_max)
        self.agg_buffer: Deque[Dict[str, Any]] = deque(maxlen=agg_buffer_max)
        self.buf_lock = threading.Lock()

        self.frame_buffer = create_frame_buffer(duration_sec=10.0, fps=20.0)

        if self.persist_raw_json or self.save_evidence_images:
            self.raw_log_dir.mkdir(parents=True, exist_ok=True)
        if self.persist_agg_json:
            self.agg_log_dir.mkdir(parents=True, exist_ok=True)
        if self.save_evidence_images:
            self.evidence_dir.mkdir(parents=True, exist_ok=True)

        self.ws_handler = create_websocket_handler()
        self.ws_lock = threading.Lock()

        print(f"[HeadcountLogger] persist_raw_json={self.persist_raw_json} persist_agg_json={self.persist_agg_json} save_evidence_images={self.save_evidence_images}")
        if self.ws_handler:
            print(f"[HeadcountLogger] WebSocket handler initialized")
        else:
            print(f"[HeadcountLogger] No WebSocket handler available")

    def save_evidence_image(
        self,
        camera_id: str,
        org_id: str,
        frame: np.ndarray,
        timestamp: float,
        headcount: int
    ) -> Optional[str]:
        if not self.save_evidence_images:
            return None

        try:
            cam_evidence_dir = self.evidence_dir / camera_id
            cam_evidence_dir.mkdir(parents=True, exist_ok=True)

            ts_ms = int(timestamp * 1000)
            date_str = datetime.fromtimestamp(timestamp).strftime("%Y%m%d")
            time_str = datetime.fromtimestamp(timestamp).strftime("%H%M%S")
            filename = f"headcount_{camera_id}_{date_str}_{time_str}_{ts_ms}_count{headcount}.jpg"

            image_path = cam_evidence_dir / filename
            cv2.imwrite(str(image_path), frame, [cv2.IMWRITE_JPEG_QUALITY, 95])
            try:
                existing_files = sorted(cam_evidence_dir.glob("headcount_*.jpg"))
                if len(existing_files) > 10:
                    files_to_delete = existing_files[:-10]  # Keep last 10, delete rest
                    for old_file in files_to_delete:
                        old_file.unlink()
                        print(f"[HeadcountLogger] Deleted old evidence: {old_file.name}")
            except Exception as cleanup_err:
                print(f"[HeadcountLogger] Error during evidence cleanup: {cleanup_err}")
            return str(image_path)

        except Exception as e:
            print(f"[HeadcountLogger] Error saving evidence image: {e}")
            return None

    def log_frame(
        self,
        camera_id: str,
        org_id: str,
        seq: int,
        timestamp: float,
        raw_count: int,
        unique_incr: int,
        detections: List[dict],
        evidence_image: Optional[str] = None,
        bucket_start: Optional[int] = None,
        bucket_end: Optional[int] = None
    ):

        record = {
            "camera_id": camera_id,
            "org_id": org_id,
            "timestamp": timestamp,
            "datetime": datetime.fromtimestamp(timestamp).isoformat(),
            "seq": seq,
            "raw_count": int(raw_count),
            "unique_incr": int(unique_incr),
            "bucket_start": bucket_start,
            "bucket_end": bucket_end,
            "detections": detections,
            "evidence_image": evidence_image
        }

        with self.buf_lock:
            self.raw_buffer.append(record)

        if not self.persist_raw_json:
            return

        try:
            cam_log_dir = self.raw_log_dir / camera_id
            cam_log_dir.mkdir(parents=True, exist_ok=True)
            log_file = cam_log_dir / f"headcount_{camera_id}.json"
            with open(log_file, "a") as f:
                f.write(json.dumps(record) + "\n")
        except Exception as e:
            print(f"[HeadcountLogger] Error logging frame to disk: {e}")

    def log_aggregated_window(
        self,
        camera_id: str,
        org_id: str,
        window_start: float,
        window_end: float,
        total_headcount: int
    ):

        record = {
            "camera_id": camera_id,
            "org_id": org_id,
            "window_start": window_start,
            "window_end": window_end,
            "window_start_iso": datetime.fromtimestamp(window_start).isoformat(),
            "window_end_iso": datetime.fromtimestamp(window_end).isoformat(),
            "total_unique": int(total_headcount)
        }
        # Compute average occupancy from raw frame counts
        with self.buf_lock:
            window_records = [
                r for r in self.raw_buffer
                if window_start <= r["timestamp"] <= window_end
            ]

        raw_counts = [r["raw_count"] for r in window_records]

        avg_occupancy = round(sum(raw_counts) / len(raw_counts), 2) if raw_counts else 0
        peak_occupancy = max(raw_counts) if raw_counts else 0

        record = {
            "camera_id": camera_id,
            "org_id": org_id,
            "window_start": window_start,
            "window_end": window_end,
            "window_start_iso": datetime.fromtimestamp(window_start).isoformat(),
            "window_end_iso": datetime.fromtimestamp(window_end).isoformat(),

            # NEW STABLE METRICS
            "average_occupancy": avg_occupancy,
            "peak_occupancy": peak_occupancy,

            # Backward compatibility: existing DB/websocket pipeline only has one `count` field.
            # For dashboard headcount, use peak occupancy in the window, not total unique footfall
            # and not a long-window average that gets pulled down by empty frames.
            "total_unique": int(peak_occupancy)
        }

        with self.buf_lock:
            self.agg_buffer.append(record)

        if self.persist_agg_json:
            try:
                self.agg_log_dir.mkdir(parents=True, exist_ok=True)
                log_file = self.agg_log_dir / f"headcount_aggregated_{camera_id}.json"
                with open(log_file, "a") as f:
                    f.write(json.dumps(record) + "\n")
            except Exception as e:
                print(f"[HeadcountLogger] Error logging aggregated window to disk: {e}")

        # Send peak occupancy to the UI/DB writer.
        # Old code sent total_headcount, which is the sum of unique_incr and caused 200-400 spikes.
        # CTO's average fix can show 1-2 because empty/low frames pull the average down.
        self._send_websocket_event(camera_id, window_start, window_end, int(peak_occupancy))

    def _send_websocket_event(self, camera_id: str, window_start: float, window_end: float, total_unique: int):
        if not self.ws_handler:
            return

        try:
            with self.ws_lock:
                print("\n" + "="*80)
                print("!!! WEBSOCKET HEADCOUNT PAYLOAD BEING SENT ###")
                print("="*80)
                print(f"[HeadcountLogger] Timestamp: {int(time.time())}")
                print(f"[HeadcountLogger] Camera ID: {camera_id}")
                print(f"[HeadcountLogger] Total Unique Count: {total_unique}")
                print(f"[HeadcountLogger] Window Start: {int(window_start)}")
                print(f"[HeadcountLogger] Window End: {int(window_end)}")
                print(f"[HeadcountLogger] Window Duration: {int(window_end - window_start)} seconds")
                print(f"[HeadcountLogger] Full JSON Payload:")
                
                payload = {
                    "type": "headcount",
                    "data": {
                        "cameraId": camera_id,
                        "count": total_unique,
                        "startTime": int(window_start),
                        "endTime": int(window_end),
                    },
                }
                print(json.dumps(payload, indent=2))
                print("="*80 + "\n")

                success = self.ws_handler.send_headcount_data(
                    camera_id=camera_id,
                    count=total_unique,
                    start_time=int(window_start),
                    end_time=int(window_end)
                )
                if not success:
                    print(f"[HeadcountLogger] WebSocket send failed for camera {camera_id}")
        except Exception as e:
            print(f"[HeadcountLogger] WebSocket error: {e}")

    def get_recent_raw(self, n: int = 200) -> List[dict]:
        with self.buf_lock:
            return list(self.raw_buffer)[-n:]

    def get_recent_aggregates(self, n: int = 200) -> List[dict]:
        with self.buf_lock:
            return list(self.agg_buffer)[-n:]

    def close(self):
        if self.ws_handler:
            try:
                self.ws_handler.disconnect()
                print(f"[HeadcountLogger] WebSocket connection closed")
            except Exception as e:
                print(f"[HeadcountLogger] Error closing WebSocket: {e}")