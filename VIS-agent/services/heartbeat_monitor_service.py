import argparse
import json
import os
import signal
import time
import threading
import psutil
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional
import requests
from datetime import timezone
from visai_common.bus import Bus
from visai_common.logging_setup import setup_logger

try:
    import pynvml
    pynvml.nvmlInit()
    GPU_AVAILABLE = True
except:
    GPU_AVAILABLE = False


class HeartbeatMonitor:
    
    def __init__(self, redis_url: str, log_dir: str = "./monitoring"):
        self.bus = Bus(redis_url)
        self.log_dir = Path(log_dir)
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.logger = setup_logger("heartbeat_monitor", "monitor")
        
        self.heartbeat_logs_dir = self.log_dir / "heartbeat_logs"
        self.heartbeat_logs_dir.mkdir(parents=True, exist_ok=True)
        
        self.camera_stats_dir = self.log_dir / "camera_stats"
        self.camera_stats_dir.mkdir(parents=True, exist_ok=True)
        
        self.inference_tracking_dir = self.log_dir / "inference_tracking"
        self.inference_tracking_dir.mkdir(parents=True, exist_ok=True)
        
        self.camera_status_file = self.log_dir / "camera_status_current.json"
        self.inference_status_file = self.log_dir / "inference_status_current.json"
        
        self.stop_flag = False
        
        self.process_cache = {}
        self.monitor_base = os.getenv("HERITAGE_BASE_URL", "https://api-vai.heritageaiofficial.com")
        self.monitoring_timeout = float(os.getenv("MONITORING_TIMEOUT_SEC", "2.5"))
        self.monitoring_service_name = os.getenv("MONITORING_SERVICE_NAME", "heartbeat-monitor")

        self.http = requests.Session()
        self.http.headers.update({"Content-Type": "application/json"})

        self.inference_url = f"{self.monitor_base}/v1/monitoring/inference"
        self.heartbeat_url = f"{self.monitor_base}/v1/monitoring/heartbeat"
        self.gpu_available = GPU_AVAILABLE
        if self.gpu_available:
            try:
                self.gpu_count = pynvml.nvmlDeviceGetCount()
                self.logger.info("[HEARTBEAT] GPU monitoring enabled: {} GPUs found", self.gpu_count)
            except:
                self.gpu_available = False
                self.logger.warning("[HEARTBEAT] GPU monitoring failed to initialize")
    
    def _post_json(self, url: str, payload: Dict):
        try:
            r = self.http.post(url, json=payload, timeout=self.monitoring_timeout)
            if r.status_code != 200:
                self.logger.warning("[HEARTBEAT] Monitoring POST failed {}: {} {}", url, r.status_code, r.text)
        except Exception as e:
            self.logger.warning("[HEARTBEAT] Monitoring POST exception {}: {}", url, e)

    def _gpu_util_percent(self, gpu_utilization) -> float:
        
        if gpu_utilization is None:
            return 0.0

        if isinstance(gpu_utilization, (int, float)):
            return float(gpu_utilization)

        if isinstance(gpu_utilization, list):
            vals = []
            for item in gpu_utilization:
                if isinstance(item, dict) and "gpu_utilization_percent" in item:
                    vals.append(float(item["gpu_utilization_percent"]))
            return round(sum(vals) / len(vals), 2) if vals else 0.0

        return 0.0

    def log_heartbeat(self, tenant: str, cam_id: str, heartbeat: Dict):
        date_str = datetime.now().strftime("%Y-%m-%d")
        heartbeat_file = self.heartbeat_logs_dir / f"heartbeat_{tenant}_{cam_id}_{date_str}.jsonl"
        
        try:
            with open(heartbeat_file, "a") as f:
                record = {
                    "timestamp": heartbeat.get("timestamp"),
                    "datetime": datetime.fromtimestamp(heartbeat.get("timestamp", time.time())).isoformat(),
                    "camera_id": heartbeat.get("camera_id"),
                    "tenant": heartbeat.get("org"),
                    "frames_sent": heartbeat.get("frames_sent"),
                    "status": heartbeat.get("status"),
                    "inference_pids": heartbeat.get("inference_pids"),
                    "num_inference_workers": len(heartbeat.get("inference_pids", []))
                }
                f.write(json.dumps(record) + "\n")
                ts = record.get("timestamp") or time.time()
                ts_iso = datetime.fromtimestamp(ts, tz=timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

                payload = {
                    "orgId": record.get("tenant"),
                    "serviceName": self.monitoring_service_name,
                    "inferencePids": record.get("inference_pids") or [],
                    "status": record.get("status") or "unknown",
                    "cameraId": record.get("camera_id"),
                    "framesSent": record.get("frames_sent") or 0,
                    "timestamp": ts_iso
                }
                self._post_json(self.heartbeat_url, payload)
            
            self.logger.info("[HEARTBEAT] Logged: cam={} tenant={} frames={} pids={}", 
                           cam_id, tenant, heartbeat.get("frames_sent"), 
                           heartbeat.get("inference_pids"))
        except Exception as e:
            self.logger.error("[HEARTBEAT] Error logging heartbeat: {}", e)
        
    
    def update_camera_status_file(self, status_dict: Dict):
        try:
            with open(self.camera_status_file, "w") as f:
                json.dump(status_dict, f, indent=2)
        except Exception as e:
            self.logger.error("[HEARTBEAT] Error updating camera status file: {}", e)
    
    def _get_process_resources(self, pid: int) -> Dict:
        try:
            if pid not in self.process_cache:
                self.process_cache[pid] = psutil.Process(pid)
                self.process_cache[pid].cpu_percent()
            
            process = self.process_cache[pid]
            
            cpu_percent = process.cpu_percent()
            
            memory_info = process.memory_info()
            memory_mb = memory_info.rss / (1024 * 1024)
            
            resources = {
                "cpu_percent": round(cpu_percent, 2),
                "memory_mb": round(memory_mb, 2),
                "memory_percent": round(process.memory_percent(), 2)
            }
            
            if self.gpu_available:
                gpu_usage = self._get_gpu_usage_for_pid(pid)
                resources["gpu_utilization"] = gpu_usage
            
            return resources
        except psutil.NoSuchProcess:
            if pid in self.process_cache:
                del self.process_cache[pid]
            return {"error": "process_not_found"}
        except Exception as e:
            return {"error": str(e)}
    
    def _get_gpu_usage_for_pid(self, pid: int) -> List[Dict]:
        if not self.gpu_available:
            return [{"status": "gpu_monitoring_disabled"}]
        
        gpu_info = []
        try:
            for i in range(self.gpu_count):
                handle = pynvml.nvmlDeviceGetHandleByIndex(i)
                
                try:
                    utilization = pynvml.nvmlDeviceGetUtilizationRates(handle)
                    memory_info = pynvml.nvmlDeviceGetMemoryInfo(handle)
                    
                    processes = pynvml.nvmlDeviceGetComputeRunningProcesses(handle)
                    
                    pid_found = False
                    for proc in processes:
                        if proc.pid == pid:
                            pid_found = True
                            gpu_info.append({
                                "gpu_id": i,
                                "gpu_utilization_percent": utilization.gpu,
                                "memory_utilization_percent": utilization.memory,
                                "memory_used_mb": round(proc.usedGpuMemory / (1024 * 1024), 2),
                                "total_memory_mb": round(memory_info.total / (1024 * 1024), 2),
                                "gpu_name": pynvml.nvmlDeviceGetName(handle)
                            })
                            break
                    
                    if not pid_found and utilization.gpu > 0:
                        gpu_info.append({
                            "gpu_id": i,
                            "status": "pid_not_using_this_gpu",
                            "gpu_utilization_percent": utilization.gpu,
                            "gpu_name": pynvml.nvmlDeviceGetName(handle)
                        })
                        
                except Exception as e:
                    gpu_info.append({
                        "gpu_id": i,
                        "error": f"Failed to query GPU {i}: {str(e)}"
                    })
            
            return gpu_info if gpu_info else [{"status": "no_gpu_usage_detected"}]
            
        except Exception as e:
            self.logger.error("[HEARTBEAT] GPU monitoring error: {}", e)
            return [{"error": f"gpu_monitoring_failed: {str(e)}"}]
    
    def _get_system_disk_usage(self) -> Dict:
        try:
            disk = psutil.disk_usage('/')
            return {
                "total_gb": round(disk.total / (1024**3), 2),
                "used_gb": round(disk.used / (1024**3), 2),
                "free_gb": round(disk.free / (1024**3), 2),
                "percent_used": round(disk.percent, 2)
            }
        except:
            return {"error": "disk_check_failed"}
    
    def update_inference_tracking(self, inference_pid: int, cam_id: str, tenant: str, 
                                  frames: int, status: str = "active"):
        date_str = datetime.now().strftime("%Y-%m-%d")
        inf_file = self.inference_tracking_dir / f"inference_{inference_pid}_{date_str}.jsonl"
        
        try:
            process_resources = self._get_process_resources(inference_pid)
            disk_usage = self._get_system_disk_usage()
            
            with open(inf_file, "a") as f:
                record = {
                    "timestamp": time.time(),
                    "datetime": datetime.now().isoformat(),
                    "inference_pid": inference_pid,
                    "camera_id": cam_id,
                    "tenant": tenant,
                    "frames_processed": frames,
                    "status": status,
                    "cpu_percent": process_resources.get("cpu_percent"),
                    "memory_mb": process_resources.get("memory_mb"),
                    "memory_percent": process_resources.get("memory_percent"),
                    "gpu_utilization": process_resources.get("gpu_utilization"),
                    "disk_usage": disk_usage
                }
                f.write(json.dumps(record) + "\n")
                ts = record.get("timestamp") or time.time()
                disk = record.get("disk_usage") or {}

                payload = {
                    "timestamp": int(ts * 1000),
                    "inferencePid": record.get("inference_pid"),
                    "cameraId": record.get("camera_id"),
                    "orgId": record.get("tenant"),
                    "framesProcessed": record.get("frames_processed") or 0,
                    "status": record.get("status") or "running",
                    "cpuPercent": record.get("cpu_percent") or 0.0,
                    "memoryMb": record.get("memory_mb") or 0.0,
                    "memoryPercent": record.get("memory_percent") or 0.0,
                    "gpuUtilization": self._gpu_util_percent(record.get("gpu_utilization")),
                    "diskUsage": {
                        "totalGb": disk.get("total_gb"),
                        "usedGb": disk.get("used_gb"),
                        "freeGb": disk.get("free_gb"),
                        "percentUsed": disk.get("percent_used"),
                    },
                }
                self._post_json(self.inference_url, payload)
        except Exception as e:
            self.logger.error("[HEARTBEAT] Error updating inference tracking: {}", e)
    
    def process_heartbeat(self, stream_name: str, msg_id: str, payload: Dict):
        try:
            heartbeat = payload
            cam_id = heartbeat.get("camera_id")
            tenant = heartbeat.get("org")
            inference_pids = heartbeat.get("inference_pids", [])
            frames = heartbeat.get("frames_sent", 0)
            status = heartbeat.get("status", "unknown")
            
            self.log_heartbeat(tenant, cam_id, heartbeat)
            
            for pid in inference_pids:
                self.update_inference_tracking(pid, cam_id, tenant, frames, "active")
            
            self.bus.set_value(f"camera_heartbeat_latest:{tenant}:{cam_id}", heartbeat, ex=60)
            
            self.logger.info("[HEARTBEAT] Processed: cam={} tenant={} status={} pids={}", 
                           cam_id, tenant, status, inference_pids)
        
        except Exception as e:
            self.logger.error("[HEARTBEAT] Error processing heartbeat: {}", e)
    
    def start_monitoring(self, tenant: str):
        group = f"heartbeat_monitor_{tenant}"
        consumer = f"monitor_{int(time.time())}"
        
        self.logger.info("[HEARTBEAT] Starting monitor for tenant={} group={}", tenant, group)
        
        streams_to_monitor = []
        
        def handler(_stream, _id, payload):
            self.process_heartbeat(_stream, _id, payload)
        
        while not self.stop_flag:
            try:
                stream = f"heartbeat.{tenant}.*"
                cursor = 0
                while True:
                    cursor, keys = self.bus.r.scan(cursor, match=f"heartbeat.{tenant}.*", count=100)
                    
                    for key in keys:
                        if key.startswith("heartbeat."):
                            try:
                                self.bus.xgroup_create(key, group)
                            except:
                                pass
                    
                    if cursor == 0:
                        break
                
                available_streams = []
                cursor = 0
                while True:
                    cursor, keys = self.bus.r.scan(cursor, match=f"heartbeat.{tenant}.*", count=100)
                    available_streams.extend(keys)
                    if cursor == 0:
                        break
                
                if available_streams:
                    self.logger.info("[HEARTBEAT] Monitoring streams: {}", len(available_streams))
                    self.bus.xreadgroup_loop(group, consumer, available_streams, handler, block_ms=500)
                else:
                    self.logger.warning("[HEARTBEAT] No heartbeat streams found for tenant {}", tenant)
                    time.sleep(5)
            
            except Exception as e:
                self.logger.error("[HEARTBEAT] Monitor error: {}", e)
                time.sleep(5)
    
    def generate_summary_report(self):
        try:
            report = {
                "generated_at": datetime.now().isoformat(),
                "heartbeat_logs_dir": str(self.heartbeat_logs_dir),
                "total_heartbeat_files": len(list(self.heartbeat_logs_dir.glob("*.jsonl"))),
                "inference_tracking_files": len(list(self.inference_tracking_dir.glob("*.jsonl")))
            }
            
            summary_file = self.log_dir / "summary_report.json"
            with open(summary_file, "w") as f:
                json.dump(report, f, indent=2)
            
            self.logger.info("[HEARTBEAT] Summary report saved to {}", summary_file)
        except Exception as e:
            self.logger.error("[HEARTBEAT] Error generating summary: {}", e)


def main():
    ap = argparse.ArgumentParser(description="Heartbeat Monitor Service")
    ap.add_argument("--redis-url", required=True, help="Redis URL")
    ap.add_argument("--tenant-id", required=True, help="Tenant ID to monitor")
    ap.add_argument("--log-dir", default="./monitoring", help="Directory for monitoring logs")
    args = ap.parse_args()
    
    monitor = HeartbeatMonitor(args.redis_url, args.log_dir)
    
    def signal_handler(*_):
        print("\n[HEARTBEAT] Shutting down monitor...")
        monitor.stop_flag = True
        monitor.generate_summary_report()
    
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)
    
    monitor.logger.info("[HEARTBEAT] Monitor started for tenant={} log_dir={}", 
                       args.tenant_id, args.log_dir)
    monitor.start_monitoring(args.tenant_id)


if __name__ == "__main__":
    main()