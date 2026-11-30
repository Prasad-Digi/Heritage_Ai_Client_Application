import os
import json
import time
import threading
import requests
from pathlib import Path
from typing import Dict, List, Optional
from datetime import datetime
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

SERVICES = [
    "attendance_inference",
    "capture_service",
    "firesmoke_inference",
    "headcount_inference",
    "publisher_service",
    "stream_monitor"
]

class LogWatcher(FileSystemEventHandler):
    def __init__(self, monitoring_service):
        self.monitoring_service = monitoring_service
        self.last_processed = {}  # Track last processed position in files

    def on_modified(self, event):
        if event.is_directory:
            return
        
        file_path = event.src_path
        if not any(file_path.endswith(ext) for ext in ['.json']):
            return

        # Get service name and log type from path
        try:
            parts = Path(file_path).parts
            service_name = parts[-2]  # Parent directory name is service name
            file_name = parts[-1]     # File name indicates log type
            
            # Determine log type
            if 'heartbeat' in file_name:
                log_type = 'heartbeat'
            elif 'health' in file_name:
                log_type = 'health'
            elif 'alerts' in file_name:
                log_type = 'alert'
            else:
                return

            # Process new log entries
            self.process_log_file(file_path, service_name, log_type)

        except Exception as e:
            print(f"Error processing log file {file_path}: {e}")

    def process_log_file(self, file_path: str, service_name: str, log_type: str):
        """Process new lines in log file and send via websocket"""
        try:
            # Get last processed position
            last_pos = self.last_processed.get(file_path, 0)
            
            with open(file_path, 'r') as f:
                f.seek(last_pos)
                new_lines = f.readlines()
                current_pos = f.tell()
                
            # Update last processed position
            self.last_processed[file_path] = current_pos
            
            # Process each new line
            for line in new_lines:
                try:
                    data = json.loads(line.strip())
                    # Add service name if not present
                    if log_type == 'health' and 'metricType' not in data:
                        data['metricType'] = service_name
                    if log_type == 'alert' and 'service' not in data:
                        data['service'] = service_name
                        
                    # Send via websocket
                    self.monitoring_service.send_monitoring_data(service_name, log_type, data)
                except json.JSONDecodeError:
                    continue

        except Exception as e:
            print(f"Error reading log file {file_path}: {e}")

class MonitoringService:
    def __init__(self):
        self.monitoring_endpoint = "http://localhost:4000/v1/monitoring"
        self.session = requests.Session()
        self.session.headers.update({
            'Content-Type': 'application/json'
        })

        # Setup monitoring directories
        self.base_dir = Path("./monitoring")
        self.base_dir.mkdir(exist_ok=True)
        
        # Create service directories if they don't exist
        for service in SERVICES:
            service_dir = self.base_dir / service
            service_dir.mkdir(exist_ok=True)
            
            # Ensure log files exist
            (service_dir / "heartbeat.json").touch()
            (service_dir / "health.json").touch()
            (service_dir / "alerts.json").touch()

        # Setup file watcher
        self.observer = Observer()
        self.log_watcher = LogWatcher(self)
        self.observer.schedule(self.log_watcher, str(self.base_dir), recursive=True)
        self.observer.start()

        print(f"[MONITOR] Monitoring service initialized")
        print(f"[MONITOR] Watching directory: {self.base_dir}")
        print(f"[MONITOR] Services: {', '.join(SERVICES)}")

    def send_monitoring_data(self, service_name: str, log_type: str, data: dict):
        """Send monitoring data to HTTP endpoint"""
        try:
            start_time = time.time()
            
            if log_type == "heartbeat":
                monitoring_data = {
                    "heartbeat": {
                        "serviceName": service_name,
                        "pid": data.get("pid", os.getpid()),
                        "status": "running",
                        "uptimeSeconds": start_time - data.get("timestamp", start_time),
                        "timestamp": start_time
                    }
                }
            elif log_type == "health":
                monitoring_data = {
                    "health": {
                        "serviceName": service_name,
                        "metricType": service_name,
                        "severity": data.get("severity", "info"),
                        "details": data.get("details", {}),
                        "timestamp": data.get("timestamp", start_time)
                    }
                }
            elif log_type == "alert":
                monitoring_data = {
                    "alert": {
                        "serviceName": service_name,
                        "datetime": datetime.fromtimestamp(data.get("timestamp", start_time)).isoformat() + "Z",
                        "service": service_name,
                        "alertType": data.get("alert_type", "unknown"),
                        "severity": data.get("severity", "critical"),
                        "details": data.get("details", {}),
                        "timestamp": data.get("timestamp", start_time)
                    }
                }
            
            # Send POST request to monitoring endpoint
            response = self.session.post(
                self.monitoring_endpoint,
                json=monitoring_data
            )
            
            if response.status_code == 200:
                print(f"[MONITOR] Sent {log_type} data for {service_name}")
            else:
                print(f"[MONITOR] Failed to send {log_type} data for {service_name}. Status: {response.status_code}")
                print(f"[MONITOR] Response: {response.text}")

        except Exception as e:
            print(f"[MONITOR] Error sending monitoring data: {e}")

    def shutdown(self):
        """Graceful shutdown"""
        print("[MONITOR] Shutting down monitoring service...")
        self.observer.stop()
        self.observer.join()
        self.session.close()
        print("[MONITOR] Monitoring service stopped")

def main():
    try:
        monitoring_service = MonitoringService()
        print("[MONITOR] Press Ctrl+C to stop...")
        
        while True:
            time.sleep(1)
            
    except KeyboardInterrupt:
        print("\n[MONITOR] Received shutdown signal")
        monitoring_service.shutdown()
    except Exception as e:
        print(f"[MONITOR] Fatal error: {e}")
        if 'monitoring_service' in locals():
            monitoring_service.shutdown()

if __name__ == "__main__":
    main()