# services/stream_monitor_service.py
import argparse
import json
import os
import time
import threading
from collections import defaultdict
from datetime import datetime
from typing import Dict, List
from visai_common.bus import Bus, stream_frames
from visai_common.schemas import FrameMeta
from visai_common.logging_setup import setup_logger

MONITOR_LOG_DIR = r"C:\Users\Welcome\Desktop\Dev\vis-ai-agent2.0\monitoring\stream_status"
OFFLINE_THRESHOLD_SECONDS = 10  # Consider offline if no frames for 10 seconds


class StreamMonitor:
    """Monitors frame streams and tracks online/offline status"""
    
    def __init__(self, log_dir: str, offline_threshold: float = OFFLINE_THRESHOLD_SECONDS):
        self.log_dir = log_dir
        self.offline_threshold = offline_threshold
        os.makedirs(log_dir, exist_ok=True)
        
        # Track last frame time and count per camera
        self.last_frame_time: Dict[tuple, float] = {}  # (tenant, cam_id) -> timestamp
        self.frame_counts: Dict[tuple, int] = defaultdict(int)  # (tenant, cam_id) -> count
        self.current_status: Dict[tuple, str] = {}  # (tenant, cam_id) -> "online" or "offline"
        
        self.lock = threading.Lock()
        self.logger = None
    
    def set_logger(self, logger):
        """Set logger instance"""
        self.logger = logger
    
    def record_frame(self, tenant: str, cam_id: str):
        """Record that a frame was received"""
        key = (tenant, cam_id)
        now = time.time()
        
        with self.lock:
            self.last_frame_time[key] = now
            self.frame_counts[key] += 1
            
            # Update status if it changed
            previous_status = self.current_status.get(key)
            if previous_status != "online":
                self.current_status[key] = "online"
                self._log_status_change(tenant, cam_id, "online", self.frame_counts[key])
    
    def check_statuses(self):
        """Check all cameras for offline status"""
        now = time.time()
        
        with self.lock:
            for key, last_time in list(self.last_frame_time.items()):
                tenant, cam_id = key
                time_since_last = now - last_time
                
                # Check if stream went offline
                if time_since_last > self.offline_threshold:
                    if self.current_status.get(key) != "offline":
                        self.current_status[key] = "offline"
                        self._log_status_change(tenant, cam_id, "offline", self.frame_counts[key])
    
    def _log_status_change(self, tenant: str, cam_id: str, status: str, frame_count: int):
        """Log status change to JSON file"""
        log_file = os.path.join(self.log_dir, f"{tenant}_{cam_id}_status.json")
        
        entry = {
            "timestamp": time.time(),
            "datetime": datetime.now().isoformat(),
            "tenant": tenant,
            "camera_id": cam_id,
            "status": status,
            "frames_received": frame_count
        }
        
        # Append to existing log
        try:
            if os.path.exists(log_file):
                with open(log_file, "r") as f:
                    logs = json.load(f)
            else:
                logs = []
            
            logs.append(entry)
            
            # Keep only last 1000 entries to prevent file bloat
            if len(logs) > 1000:
                logs = logs[-1000:]
            
            with open(log_file, "w") as f:
                json.dump(logs, f, indent=2)
            
            if self.logger:
                self.logger.info(
                    "[stream_monitor] {}/{} status changed to {} (frames: {})",
                    tenant, cam_id, status, frame_count
                )
        
        except Exception as e:
            if self.logger:
                self.logger.error("[stream_monitor] Error logging status: {}", e)
    
    def get_status_summary(self) -> Dict:
        """Get current status of all streams"""
        with self.lock:
            summary = {
                "timestamp": time.time(),
                "datetime": datetime.now().isoformat(),
                "cameras": []
            }
            
            for key, status in self.current_status.items():
                tenant, cam_id = key
                last_time = self.last_frame_time.get(key, 0)
                frame_count = self.frame_counts.get(key, 0)
                
                summary["cameras"].append({
                    "tenant": tenant,
                    "camera_id": cam_id,
                    "status": status,
                    "frames_received": frame_count,
                    "last_frame_time": last_time,
                    "last_frame_datetime": datetime.fromtimestamp(last_time).isoformat() if last_time > 0 else None,
                    "seconds_since_last_frame": time.time() - last_time if last_time > 0 else None
                })
            
            return summary
    
    def dump_summary(self):
        """Write summary to file"""
        summary_file = os.path.join(self.log_dir, "stream_status_summary.json")
        summary = self.get_status_summary()
        
        try:
            with open(summary_file, "w") as f:
                json.dump(summary, f, indent=2)
        except Exception as e:
            if self.logger:
                self.logger.error("[stream_monitor] Error writing summary: {}", e)


def main():
    ap = argparse.ArgumentParser(description="Stream Monitoring Service")
    ap.add_argument("--config", required=True, help='JSON {redis_url, streams:[...]}')
    ap.add_argument("--offline-threshold", type=int, default=OFFLINE_THRESHOLD_SECONDS,
                    help="Seconds without frames before marking offline")
    ap.add_argument("--check-interval", type=int, default=5,
                    help="Seconds between status checks")
    ap.add_argument("--summary-interval", type=int, default=30,
                    help="Seconds between summary dumps")
    args = ap.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    logger = setup_logger("stream_monitor", "service")
    logger.info("[stream_monitor] Starting monitoring service")
    
    monitor = StreamMonitor(
        log_dir=MONITOR_LOG_DIR,
        offline_threshold=args.offline_threshold
    )
    monitor.set_logger(logger)

    bus = Bus(cfg["redis_url"])
    streams = cfg["streams"]
    group = "g_stream_monitor"
    consumer = f"c_monitor_{int(time.time())}"

    # Create consumer groups
    for s in streams:
        bus.xgroup_create(s, group)

    logger.info("[stream_monitor] Monitoring {} streams", len(streams))
    logger.info("[stream_monitor] Offline threshold: {}s", args.offline_threshold)

    # Handler for frame messages
    def handler(_stream, _id, payload: dict):
        try:
            meta = FrameMeta(**payload)
            monitor.record_frame(meta.tenant, meta.cam_id)
        except Exception as e:
            logger.error("[stream_monitor] handler error: {}", e)

    # Background thread for status checking
    def status_checker():
        while True:
            time.sleep(args.check_interval)
            monitor.check_statuses()

    # Background thread for summary dumping
    def summary_dumper():
        while True:
            time.sleep(args.summary_interval)
            monitor.dump_summary()
            
            # Log summary to console
            summary = monitor.get_status_summary()
            online = sum(1 for c in summary["cameras"] if c["status"] == "online")
            offline = sum(1 for c in summary["cameras"] if c["status"] == "offline")
            logger.info("[stream_monitor] Summary: {} online, {} offline", online, offline)

    # Start background threads
    threading.Thread(target=status_checker, daemon=True).start()
    threading.Thread(target=summary_dumper, daemon=True).start()

    logger.info("[stream_monitor] Background threads started")

    # Main consumption loop
    try:
        while True:
            bus.xreadgroup_loop(group, consumer, streams, handler, block_ms=200)
    except KeyboardInterrupt:
        logger.info("[stream_monitor] Shutting down...")
        monitor.dump_summary()
    except Exception as e:
        logger.error("[stream_monitor] Fatal error: {}", e)
        monitor.dump_summary()


if __name__ == "__main__":
    main()