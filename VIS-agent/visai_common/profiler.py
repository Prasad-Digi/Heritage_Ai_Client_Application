import os
import json
import time
import threading
import psutil
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, Optional, List
from dataclasses import dataclass, field, asdict
from collections import deque
import subprocess
import re
import requests

STATS_DIR = "./_runtime_cfg/performance_stats"

@dataclass
class PerformanceSnapshot:
    """Single performance measurement"""
    timestamp: float
    cpu_percent: float
    ram_mb: float
    latency_ms: Optional[float] = None
    event_type: Optional[str] = None
    gpu_percent: float = 0.0
    gpu_memory_mb: float = 0.0
    gpu_memory_percent: float = 0.0
    inference_time_ms: Optional[float] = None  
    preprocess_time_ms: Optional[float] = None 
    postprocess_time_ms: Optional[float] = None  

@dataclass
class PerformanceStats:
    """Aggregated performance statistics"""
    service_name: str
    window_start: float
    window_end: float
    snapshots: List[Dict] = field(default_factory=list)
    cpu_avg: float = 0.0
    cpu_peak: float = 0.0
    ram_avg_mb: float = 0.0
    ram_peak_mb: float = 0.0
    latency_avg_ms: float = 0.0
    latency_p99_ms: float = 0.0
    gpu_avg_percent: float = 0.0
    gpu_peak_percent: float = 0.0
    gpu_memory_avg_mb: float = 0.0
    gpu_memory_peak_mb: float = 0.0
    gpu_memory_peak_percent: float = 0.0
    inference_time_avg_ms: float = 0.0
    inference_time_p99_ms: float = 0.0
    preprocess_time_avg_ms: float = 0.0
    postprocess_time_avg_ms: float = 0.0
    model_activation_count: int = 0
    model_no_activation_count: int = 0
    total_frames_processed: int = 0

class ServiceProfiler:
    """Tracks performance metrics for a single service"""
    
    def __init__(self, service_name: str, window_size: int = 100):
        self.service_name = service_name
        self.process = psutil.Process()
        self.window_size = window_size
        self.snapshots: deque = deque(maxlen=window_size)
        self.stats_file = Path(STATS_DIR) / f"{service_name}_stats.json"
        self.lock = threading.Lock()
        self.monitor_base = os.getenv("HERITAGE_BASE_URL", "https://api-vai.heritageaiofficial.com")
        self.stats_url = f"{self.monitor_base}/v1/monitoring/stats"
        self.org_id = os.getenv("ORG_ID")
        self.http = requests.Session()
        self.http.headers.update({"Content-Type": "application/json"})
        
        os.makedirs(STATS_DIR, exist_ok=True)
    def _get_gpu_metrics(self) -> tuple[float, float, float]:

        try:
            # Query all GPUs, take average
            cmd = [
                'nvidia-smi',
                '--query-gpu=utilization.gpu,memory.used,memory.total',
                '--format=csv,noheader,nounits'
            ]
            output = subprocess.check_output(cmd, universal_newlines=True)
            
            lines = output.strip().split('\n')
            gpu_percents = []
            memory_mbs = []
            memory_percents = []
            
            for line in lines:
                parts = [p.strip() for p in line.split(',')]
                if len(parts) >= 3:
                    gpu_percents.append(float(parts[0]))
                    used_mb = float(parts[1])
                    total_mb = float(parts[2])
                    memory_mbs.append(used_mb)
                    pct = (used_mb / total_mb * 100.0) if total_mb > 0 else 0.0
                    memory_percents.append(pct)
            
            # Average across all GPUs
            avg_gpu = sum(gpu_percents) / len(gpu_percents) if gpu_percents else 0.0
            avg_mem_mb = sum(memory_mbs) / len(memory_mbs) if memory_mbs else 0.0
            avg_mem_pct = sum(memory_percents) / len(memory_percents) if memory_percents else 0.0
            
            return avg_gpu, avg_mem_mb, avg_mem_pct
        except (subprocess.CalledProcessError, FileNotFoundError):
            # nvidia-smi not available or no NVIDIA GPU
            return 0.0, 0.0, 0.0
        
    def record(self, latency_ms: Optional[float] = None, 
           event_type: Optional[str] = None,
           inference_time_ms: Optional[float] = None,
           preprocess_time_ms: Optional[float] = None,
           postprocess_time_ms: Optional[float] = None):
        """Record a single measurement"""
        try:
            cpu_percent = self.process.cpu_percent(interval=0.01)
            ram_mb = self.process.memory_info().rss / (1024 * 1024)
            gpu_percent, gpu_memory_mb, gpu_memory_percent = self._get_gpu_metrics()
            snapshot = PerformanceSnapshot(
                timestamp=time.time(),
                cpu_percent=cpu_percent,
                ram_mb=ram_mb,
                gpu_percent=gpu_percent,
                gpu_memory_mb=gpu_memory_mb,
                gpu_memory_percent=gpu_memory_percent,
                latency_ms=latency_ms,
                event_type=event_type,
                inference_time_ms=inference_time_ms,
                preprocess_time_ms=preprocess_time_ms,
                postprocess_time_ms=postprocess_time_ms
            )
            
            with self.lock:
                self.snapshots.append(snapshot)
        except Exception as e:
            print(f"[PROFILER] Error recording metrics for {self.service_name}: {e}")

    def get_stats(self) -> Dict[str, Any]:
        """Compute current statistics"""
        with self.lock:
            if not self.snapshots:
                return {}
            
            snapshots_list = list(self.snapshots)
        
        cpu_values = [s.cpu_percent for s in snapshots_list]
        ram_values = [s.ram_mb for s in snapshots_list]
        latency_values = [s.latency_ms for s in snapshots_list if s.latency_ms is not None]
        gpu_values = [s.gpu_percent for s in snapshots_list]
        gpu_memory_values = [s.gpu_memory_mb for s in snapshots_list]
        gpu_memory_pct_values = [s.gpu_memory_percent for s in snapshots_list]
        inference_time_values = [s.inference_time_ms for s in snapshots_list if s.inference_time_ms is not None]
        preprocess_time_values = [s.preprocess_time_ms for s in snapshots_list if s.preprocess_time_ms is not None]
        postprocess_time_values = [s.postprocess_time_ms for s in snapshots_list if s.postprocess_time_ms is not None]

        # Event counts
        model_activated = sum(1 for s in snapshots_list if s.event_type == 'face_recognized')
        model_not_activated = sum(1 for s in snapshots_list if s.event_type == 'face_not_recognized')
        frames_processed = sum(1 for s in snapshots_list if s.event_type == 'frame_processed')
        gpu_p99 = 0.0
        if gpu_values:
            gpu_sorted = sorted(gpu_values)
            idx = int(0.99 * len(gpu_sorted))
            gpu_p99 = gpu_sorted[idx]

        inference_p99 = 0.0
        if inference_time_values:
            inf_sorted = sorted(inference_time_values)
            idx = int(0.99 * len(inf_sorted))
            inference_p99 = inf_sorted[idx]
        # Latency percentiles
        latency_p99 = 0.0
        if latency_values:
            latency_values.sort()
            idx = int(0.99 * len(latency_values))
            latency_p99 = latency_values[idx]
        
        return {
            "service_name": self.service_name,
            "window_start": snapshots_list[0].timestamp,
            "window_end": snapshots_list[-1].timestamp,
            "cpu_avg_percent": round(sum(cpu_values) / len(cpu_values), 2),
            "cpu_peak_percent": round(max(cpu_values), 2),
            "ram_avg_mb": round(sum(ram_values) / len(ram_values), 2),
            "ram_peak_mb": round(max(ram_values), 2),
            "latency_avg_ms": round(sum(latency_values) / len(latency_values), 2) if latency_values else 0.0,
            "latency_p99_ms": round(latency_p99, 2),
            "gpu_avg_percent": round(sum(gpu_values) / len(gpu_values), 2) if gpu_values else 0.0,
            "gpu_peak_percent": round(max(gpu_values), 2) if gpu_values else 0.0,
            "gpu_memory_avg_mb": round(sum(gpu_memory_values) / len(gpu_memory_values), 2) if gpu_memory_values else 0.0,
            "gpu_memory_peak_mb": round(max(gpu_memory_values), 2) if gpu_memory_values else 0.0,
            "gpu_memory_peak_percent": round(max(gpu_memory_pct_values), 2) if gpu_memory_pct_values else 0.0,
            "inference_time_avg_ms": round(sum(inference_time_values) / len(inference_time_values), 2) if inference_time_values else 0.0,
            "inference_time_p99_ms": round(inference_p99, 2),
            "preprocess_time_avg_ms": round(sum(preprocess_time_values) / len(preprocess_time_values), 2) if preprocess_time_values else 0.0,
            "postprocess_time_avg_ms": round(sum(postprocess_time_values) / len(postprocess_time_values), 2) if postprocess_time_values else 0.0,
            "model_activation_count": model_activated,
            "model_no_activation_count": model_not_activated,
            "total_frames_processed": frames_processed,
            "snapshot_count": len(snapshots_list)
        }

    def dump_stats(self):
        """Write statistics to JSON file"""
        try:
            stats = self.get_stats()
            if not stats or not self.org_id:
                return
            payload = {
                "serviceName": stats["service_name"],
                "orgId": self.org_id,
                "windowStart": int(stats["window_start"] * 1000),
                "windowEnd": int(stats["window_end"] * 1000),
                "cpuAvgPercent": stats["cpu_avg_percent"],
                "cpuPeakPercent": stats["cpu_peak_percent"],
                "ramAvgMb": stats["ram_avg_mb"],
                "ramPeakMb": stats["ram_peak_mb"],
                "latencyAvgMs": stats["latency_avg_ms"],
                "latencyP99Ms": stats["latency_p99_ms"],
                "gpuAvgPercent": stats["gpu_avg_percent"],
                "gpuPeakPercent": stats["gpu_peak_percent"],
                "gpuMemoryAvgMb": stats["gpu_memory_avg_mb"],
                "gpuMemoryPeakMb": stats["gpu_memory_peak_mb"],
                "gpuMemoryPeakPercent": stats["gpu_memory_peak_percent"],
                "inferenceTimeAvgMs": stats["inference_time_avg_ms"],
                "inferenceTimeP99Ms": stats["inference_time_p99_ms"],
                "preprocessTimeAvgMs": stats["preprocess_time_avg_ms"],
                "postprocessTimeAvgMs": stats["postprocess_time_avg_ms"],
                "modelActivationCount": stats["model_activation_count"],
                "modelNoActivationCount": stats["model_no_activation_count"],
                "totalFramesProcessed": stats["total_frames_processed"],
                "snapshotCount": stats["snapshot_count"],
            }

            try:
                r = self.http.post(self.stats_url, json=payload, timeout=2.5)
                if r.status_code != 200:
                    print(f"[PROFILER] stats POST failed {r.status_code}: {r.text}")
            except Exception as e:
                print(f"[PROFILER] stats POST exception: {e}")
            with self.lock:
                snapshots_data = [asdict(s) for s in self.snapshots]
            
            output = {
                "stats": stats,
                "snapshots": snapshots_data,
                "dumped_at": datetime.now().isoformat()
            }
            
            with open(self.stats_file, "w") as f:
                json.dump(output, f, indent=2)
            
            print(f"[PROFILER] Dumped stats for {self.service_name} to {self.stats_file}")
        except Exception as e:
            print(f"[PROFILER] Error dumping stats for {self.service_name}: {e}")

    def periodic_dump(self, interval_sec: int = 30):
        """Periodically dump stats in background thread"""
        def _loop():
            while True:
                time.sleep(interval_sec)
                self.dump_stats()
        
        t = threading.Thread(target=_loop, daemon=True)
        t.start()


class GlobalProfiler:
    """Manages profilers for multiple services"""
    
    _instance = None
    _lock = threading.Lock()
    
    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance.profilers = {}
        return cls._instance
    
    def get_profiler(self, service_name: str) -> ServiceProfiler:
        """Get or create profiler for service"""
        if service_name not in self.profilers:
            self.profilers[service_name] = ServiceProfiler(service_name)
        return self.profilers[service_name]
    
    def dump_all(self):
        """Dump all service stats"""
        for profiler in self.profilers.values():
            profiler.dump_stats()


def get_global_profiler() -> GlobalProfiler:
    """Get singleton global profiler"""
    return GlobalProfiler()