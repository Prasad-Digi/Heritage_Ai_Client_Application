import os
import json
import time
import psutil
import threading
import redis
from pathlib import Path
from datetime import datetime
from typing import Dict, List, Optional
from collections import deque
from dataclasses import dataclass, asdict

MONITORING_DIR = Path("./monitoring")
HEARTBEAT_INTERVAL = 15  
HEALTH_CHECK_INTERVAL = 30 

@dataclass
class ServiceHeartbeat:
    service_name: str
    timestamp: float
    pid: int
    status: str
    uptime_seconds: float

@dataclass
class HealthMetric:
    timestamp: float
    metric_type: str
    severity: str  # "info", "warning", "critical"
    details: dict

class SystemMonitor:
    """Centralized system monitoring for all services"""
    
    def __init__(self, service_name: str, redis_url: str):
        self.service_name = service_name
        self.redis_url = redis_url
        self.start_time = time.time()
        self.pid = os.getpid()
        
        # Create monitoring directories
        self.monitoring_dir = MONITORING_DIR / service_name
        self.monitoring_dir.mkdir(parents=True, exist_ok=True)
        
        # Log files
        self.heartbeat_log = self.monitoring_dir / "heartbeat.json"
        self.health_log = self.monitoring_dir / "health.json"
        self.alerts_log = self.monitoring_dir / "alerts.json"
        
        # Metrics tracking
        self.frame_times = deque(maxlen=100)
        self.inference_times = deque(maxlen=100)
        self.last_frame_time = time.time()
        self.total_frames = 0
        self.crashed_count = 0
        
        # Redis connection
        try:
            self.redis_client = redis.from_url(redis_url, decode_responses=True)
            self.redis_healthy = True
        except Exception:
            self.redis_healthy = False
        
        # Start monitoring threads
        self.running = True
        threading.Thread(target=self._heartbeat_loop, daemon=True).start()
        threading.Thread(target=self._health_check_loop, daemon=True).start()
        
        print(f"[MONITOR] System monitor initialized for {service_name}")
    
    def _heartbeat_loop(self):
        while self.running:
            try:
                heartbeat = ServiceHeartbeat(
                    service_name=self.service_name,
                    timestamp=time.time(),
                    pid=self.pid,
                    status="running",
                    uptime_seconds=time.time() - self.start_time
                )
                
                self._log_json(self.heartbeat_log, asdict(heartbeat))
                
                # Also publish to Redis for cross-service monitoring
                if self.redis_healthy:
                    self.redis_client.setex(
                        f"heartbeat:{self.service_name}",
                        HEARTBEAT_INTERVAL * 3,  # TTL
                        json.dumps(asdict(heartbeat))
                    )
            except Exception as e:
                print(f"[MONITOR] Heartbeat error: {e}")
            
            time.sleep(HEARTBEAT_INTERVAL)
    
    def _health_check_loop(self):
        """Perform health checks periodically"""
        while self.running:
            try:
                self._check_system_resources()
                self._check_redis_connection()
                self._check_frame_pipeline()
                self._check_inference_performance()
            except Exception as e:
                print(f"[MONITOR] Health check error: {e}")
            
            time.sleep(HEALTH_CHECK_INTERVAL)
    
    def _check_system_resources(self):
        """Check CPU, memory, disk"""
        try:
            # CPU
            cpu_percent = psutil.cpu_percent(interval=1)
            if cpu_percent > 90:
                self._log_alert("cpu_saturation", "critical", {
                    "cpu_percent": cpu_percent,
                    "threshold": 90
                })
            
            # Memory
            mem = psutil.virtual_memory()
            if mem.percent > 90:
                self._log_alert("memory_saturation", "critical", {
                    "memory_percent": mem.percent,
                    "available_gb": mem.available / (1024**3)
                })
            
            # Disk
            disk = psutil.disk_usage('/')
            disk_free_percent = 100 - disk.percent
            if disk_free_percent < 20:
                self._log_alert("low_disk_space", "critical", {
                    "free_percent": disk_free_percent,
                    "free_gb": disk.free / (1024**3)
                })
            
            # Log health metrics
            self._log_health("system_resources", "info", {
                "cpu_percent": cpu_percent,
                "memory_percent": mem.percent,
                "disk_free_percent": disk_free_percent
            })
        
        except Exception as e:
            print(f"[MONITOR] Resource check error: {e}")
    
    def _check_redis_connection(self):
        """Check Redis connectivity"""
        try:
            self.redis_client.ping()
            if not self.redis_healthy:
                self.redis_healthy = True
                self._log_health("redis_connection", "info", {
                    "status": "restored"
                })
        except Exception as e:
            if self.redis_healthy:
                self.redis_healthy = False
                self._log_alert("redis_connection_lost", "critical", {
                    "error": str(e)
                })
    
    def _check_frame_pipeline(self):
        """Check for frame drops and pipeline health"""
        try:
            now = time.time()
            time_since_frame = now - self.last_frame_time
            
            # If no frames for 30 seconds, alert
            if time_since_frame > 30 and self.total_frames > 0:
                self._log_alert("pipeline_stalled", "critical", {
                    "seconds_since_last_frame": time_since_frame,
                    "total_frames_processed": self.total_frames
                })
            
            # Calculate frame rate
            if len(self.frame_times) >= 2:
                intervals = [self.frame_times[i] - self.frame_times[i-1] 
                           for i in range(1, len(self.frame_times))]
                avg_interval = sum(intervals) / len(intervals)
                fps = 1.0 / avg_interval if avg_interval > 0 else 0
                
                self._log_health("frame_pipeline", "info", {
                    "fps": round(fps, 2),
                    "total_frames": self.total_frames
                })
        
        except Exception as e:
            print(f"[MONITOR] Frame pipeline check error: {e}")
    
    def _check_inference_performance(self):
        """Check for inference time spikes"""
        try:
            if len(self.inference_times) < 10:
                return
            
            avg_time = sum(self.inference_times) / len(self.inference_times)
            max_time = max(self.inference_times)
            
            # Alert if max time is 3x average
            if max_time > avg_time * 3 and avg_time > 0:
                self._log_alert("inference_time_spike", "warning", {
                    "avg_ms": round(avg_time, 2),
                    "max_ms": round(max_time, 2),
                    "spike_ratio": round(max_time / avg_time, 2)
                })
            
            self._log_health("inference_performance", "info", {
                "avg_inference_ms": round(avg_time, 2),
                "max_inference_ms": round(max_time, 2)
            })
        
        except Exception as e:
            print(f"[MONITOR] Inference performance check error: {e}")
    
    def record_frame(self):
        """Record frame processing event"""
        now = time.time()
        self.frame_times.append(now)
        self.last_frame_time = now
        self.total_frames += 1
    
    def record_inference_time(self, time_ms: float):
        """Record inference time"""
        self.inference_times.append(time_ms)
    
    def record_crash(self):
        """Record service crash/restart"""
        self.crashed_count += 1
        self._log_alert("service_crash", "critical", {
            "crash_count": self.crashed_count,
            "uptime_seconds": time.time() - self.start_time
        })
    
    def _log_health(self, metric_type: str, severity: str, details: dict):
        """Log health metric"""
        metric = HealthMetric(
            timestamp=time.time(),
            metric_type=metric_type,
            severity=severity,
            details=details
        )
        self._log_json(self.health_log, asdict(metric))
    
    def _log_alert(self, alert_type: str, severity: str, details: dict):
        """Log alert"""
        alert = {
            "timestamp": time.time(),
            "datetime": datetime.now().isoformat(),
            "service": self.service_name,
            "alert_type": alert_type,
            "severity": severity,
            "details": details
        }
        self._log_json(self.alerts_log, alert)
        print(f"[MONITOR] ALERT [{severity.upper()}] {alert_type}: {details}")
    
    def _log_json(self, filepath: Path, data: dict):
        """Append JSON line to log file"""
        try:
            with open(filepath, "a") as f:
                f.write(json.dumps(data) + "\n")
        except Exception as e:
            print(f"[MONITOR] Log write error: {e}")
    
    def shutdown(self):
        """Graceful shutdown"""
        self.running = False
        self._log_health("service_shutdown", "info", {
            "total_uptime_seconds": time.time() - self.start_time,
            "total_frames_processed": self.total_frames
        })