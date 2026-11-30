import json
import time
import threading
from pathlib import Path
from typing import Dict
from collections import defaultdict

MONITORING_DIR = Path("./monitoring/streams")
MONITORING_DIR.mkdir(parents=True, exist_ok=True)

class StreamLagMonitor:
    """Monitor Redis stream consumer lag"""
    
    def __init__(self, redis_client, check_interval: int = 30):
        self.redis_client = redis_client
        self.check_interval = check_interval
        self.lag_log = MONITORING_DIR / "consumer_lag.json"
        self.running = True
        
        threading.Thread(target=self._monitor_loop, daemon=True).start()
    
    def _monitor_loop(self):
        """Monitor stream lag periodically"""
        while self.running:
            try:
                self._check_all_streams()
            except Exception as e:
                print(f"[STREAM_MONITOR] Error: {e}")
            
            time.sleep(self.check_interval)
    
    def _check_all_streams(self):
        """Check lag for all streams"""
        try:
            # Get all streams matching pattern
            stream_keys = self.redis_client.keys("frames.*")
            
            for stream_key in stream_keys:
                try:
                    # Get stream info
                    info = self.redis_client.xinfo_stream(stream_key)
                    
                    # Get consumer groups
                    groups = self.redis_client.xinfo_groups(stream_key)
                    
                    for group in groups:
                        group_name = group['name']
                        pending = group['pending']
                        
                        # Alert if lag > 100 messages
                        if pending > 100:
                            self._log_lag_alert(stream_key, group_name, pending)
                        
                        self._log_lag_metric(stream_key, group_name, pending)
                
                except Exception as e:
                    print(f"[STREAM_MONITOR] Error checking {stream_key}: {e}")
        
        except Exception as e:
            print(f"[STREAM_MONITOR] Error getting streams: {e}")
    
    def _log_lag_alert(self, stream: str, group: str, lag: int):
        """Log lag alert"""
        alert = {
            "timestamp": time.time(),
            "stream": stream,
            "consumer_group": group,
            "lag_messages": lag,
            "severity": "warning" if lag < 500 else "critical"
        }
        
        with open(self.lag_log, "a") as f:
            f.write(json.dumps(alert) + "\n")
        
        print(f"[STREAM_MONITOR] LAG ALERT: {stream}/{group} = {lag} messages")
    
    def _log_lag_metric(self, stream: str, group: str, lag: int):
        """Log lag metric"""
        metric = {
            "timestamp": time.time(),
            "stream": stream,
            "consumer_group": group,
            "lag_messages": lag
        }
        
        log_file = MONITORING_DIR / "lag_metrics.json"
        with open(log_file, "a") as f:
            f.write(json.dumps(metric) + "\n")