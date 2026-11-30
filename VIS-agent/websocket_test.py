import json
import time
import threading
from websocket import WebSocketApp
import requests
import os
import datetime

class WebSocketHandler:
    def __init__(self, ws_url, org_id, auto_reconnect=True, upload_api_url=None, auth_token=None):
        self.ws_url = ws_url
        self.org_id = org_id
        self.auto_reconnect = auto_reconnect
        self.upload_api_url = 'https://api-vai.heritageaiofficial.com/v1/incidents/video/upload/cam'
        self.auth_token = auth_token
        self.ws = None
        self.connected = False
        self.reconnect_interval = 5
        
        # Statistics tracking
        self.stats = {
            "total_messages_sent": 0,
            "send_failures": 0,
            "incidents_sent": 0,
            "attendance_sent": 0,
            "upload_attempts": 0,
            "upload_successes": 0,
            "connection_attempts": 0,
            "successful_connections": 0
        }
        
        print(f"[WEBSOCKET] Handler initialized with API upload integration")
        print(f"[WEBSOCKET]   WebSocket URL: {self.ws_url}")
        print(f"[WEBSOCKET]   Upload API URL: {self.upload_api_url}")
        print(f"[WEBSOCKET]   Org ID: {self.org_id}")
        print(f"[WEBSOCKET]   Auto reconnect: {self.auto_reconnect}")
        
        self._connect()
    
    def _connect(self):
        """Connect to WebSocket server"""
        try:
            self.stats["connection_attempts"] += 1
            print(f"[WEBSOCKET] Connecting to {self.ws_url}...")
            
            self.ws = WebSocketApp(
                self.ws_url,
                on_open=self._on_open,
                on_message=self._on_message,
                on_error=self._on_error,
                on_close=self._on_close
            )
            
            # Start WebSocket in a separate thread
            threading.Thread(target=self.ws.run_forever, daemon=True).start()
            
        except Exception as e:
            print(f"[WEBSOCKET] Connection failed: {e}")
            if self.auto_reconnect:
                print(f"[WEBSOCKET] Scheduling reconnection in {self.reconnect_interval} seconds...")
                threading.Timer(self.reconnect_interval, self._connect).start()
    
    def _on_open(self, ws):
        """WebSocket connection opened"""
        self.connected = True
        self.stats["successful_connections"] += 1
        print(f"[WEBSOCKET] Connected successfully")
    
    def _on_message(self, ws, message):
        """Handle incoming WebSocket messages"""
        try:
            data = json.loads(message)
            print(f"[WEBSOCKET] Received: {data}")
        except Exception as e:
            print(f"[WEBSOCKET] Error parsing message: {e}")
    
    def _on_error(self, ws, error):
        """Handle WebSocket errors"""
        print(f"[WEBSOCKET] Error: {error}")
        self.connected = False
    
    def _on_close(self, ws, close_status_code, close_msg):
        """Handle WebSocket connection close"""
        self.connected = False
        print(f"[WEBSOCKET] Connection closed: {close_status_code} - {close_msg}")
        
        if self.auto_reconnect:
            print(f"[WEBSOCKET] Scheduling reconnection in {self.reconnect_interval} seconds...")
            threading.Timer(self.reconnect_interval, self._connect).start()
    
    def upload_video(self, video_path):
        """Upload video/image file and return the clean URL"""
        print(f'MY_UPLOAD_URL: {self.upload_api_url}')
        if not self.upload_api_url or not os.path.exists(video_path):
            return None
        
        try:
            self.stats["upload_attempts"] += 1
            
            with open(video_path, 'rb') as file:
                files = {'upload': file}
                # headers = {"Authorization": f"Bearer {self.auth_token}"} if self.auth_token else {}
                headers = {}
                
                response = requests.post(
                    self.upload_api_url,
                    headers=headers,
                    files=files,
                    timeout=60
                )
                
                if response.status_code == 200:
                    result = response.json()
                    self.stats["upload_successes"] += 1
                    clean_url = result.get('cleanUrl')
                    print(f"[WEBSOCKET] Upload successful: {clean_url}")
                    return clean_url
                else:
                    print(f"[WEBSOCKET] Upload failed: {response.status_code} - {response.text}")
                    return None
                    
        except Exception as e:
            print(f"[WEBSOCKET] Upload error: {e}")
            return None
    
    def send_incident_data(self, camera_id, kind, score, evidence_videos, title, started_at):
        """Send incident data via WebSocket"""
        if not self.connected:
            print(f"[WEBSOCKET] Cannot send incident - not connected")
            return False
        
        try:
            self.stats["total_messages_sent"] += 1
            self.stats["incidents_sent"] += 1
            
            message = {
                "type": "incident",
                "data": {
                    "orgId": self.org_id,
                    "cameraId": camera_id,
                    "kind": kind,
                    "categoryId":"32c086a4-4a72-45e8-b1e6-b2f4d2e0f8d0",
                    "score": float(score),
                    "startedAt": int(started_at),
                    "evidenceVideos": evidence_videos,
                    "title": title,
                    
                }
            }
            
            self.ws.send(json.dumps(message))
            print(f"[WEBSOCKET] Incident sent: {kind} from {camera_id}")
            return True
            
        except Exception as e:
            print(f"[WEBSOCKET] Error sending incident: {e}")
            self.stats["send_failures"] += 1
            return False
    
    def tampering(self, camera_id, kind, categoryId,score,startedAt, logTime, title,evidenceVideos):
        """Send incident data via WebSocket"""
        if not self.connected:
            print(f"[WEBSOCKET] Cannot send incident - not connected")
            return False
        
        try:
            self.stats["total_messages_sent"] += 1
            self.stats["incidents_sent"] += 1
            
            message = {
                "type": "incident",
                "data": {
        
                    "cameraId": camera_id,
                    "kind": kind,
                    "categoryId": categoryId,
                    "score": score,
                    "logTime": logTime,
                    "title": title,
                    "startedAt": startedAt,
                    "evidenceVideos": evidenceVideos

                }
            }
            
            self.ws.send(json.dumps(message))
            print(f"[WEBSOCKET] Incident sent: {kind} from {camera_id}")
            return True
            
        except Exception as e:
            print(f"[WEBSOCKET] Error sending incident: {e}")
            self.stats["send_failures"] += 1
            return False
        
    def send_attendance_data(self, user_id, camera_id, location, log_type, log_time, evidence_image=None):
        """Send attendance data via WebSocket"""
        if not self.connected:
            print(f"[WEBSOCKET] Cannot send attendance - not connected")
            return False
        
        try:
            self.stats["total_messages_sent"] += 1
            self.stats["attendance_sent"] += 1
            
            message = {
                "type": "attendance",
                "data": {
                    "orgId": self.org_id,
                    "userId": user_id,
                    "code": user_id,
                    "cameraId": camera_id,
                    "location": location,
                    "logTime": log_time,
                    "logType": log_type,
                    "evidenceImage": evidence_image,
                }
            }
            tmp = json.dumps(message)
            self.ws.send(tmp)
            print(f"[WEBSOCKET] Attendance sent: {log_type} for {user_id} and data is [*] {tmp}")
            return True
            
        except Exception as e:
            print(f"[WEBSOCKET] Error sending attendance: {e}")
            self.stats["send_failures"] += 1
            return False
        
    def headcount(self, camera_id, count, startTime, endTime):
        """Send attendance data via WebSocket"""
        if not self.connected:
            print(f"[WEBSOCKET] Cannot send attendance - not connected")
            return False
        
        try:
            # self.stats["total_messages_sent"] += 1
            # self.stats["attendance_sent"] += 1
            
            message = {
                "type": "headcount",
                "data": {
        
                    "cameraId": camera_id,
                    "count": count,
                    "startTime": startTime,
                    "endTime": endTime
                }
            }
            tmp = json.dumps(message)
            self.ws.send(tmp)
            print(f"[WEBSOCKET] Attendance sent: {count} for camera {camera_id} and data is [*] {tmp}")
            return True
            
        except Exception as e:
            print(f"[WEBSOCKET] Error sending headcount: {e}")
            self.stats["send_failures"] += 1
            return False
        
    def access(self, camera_id, kind, categoryId,score,startedAt, logTime, title,evidenceVideos):
        """Send attendance data via WebSocket"""
        if not self.connected:
            print(f"[WEBSOCKET] Cannot send attendance - not connected")
            return False
        
        try:
            # self.stats["total_messages_sent"] += 1
            # self.stats["attendance_sent"] += 1
            
            message = {
                "type": "unauthorized-access",
                "data": {
        
                    "cameraId": camera_id,
                    "kind": kind,
                    "categoryId": categoryId,
                    "score": score,
                    "logTime": logTime,
                    "title": title,
                    "startedAt": startedAt,
                    "evidenceVideos": evidenceVideos

                }
            }
            tmp = json.dumps(message)
            self.ws.send(tmp)
            return True
            
        except Exception as e:
            print(f"[WEBSOCKET] Error sending headcount: {e}")
            self.stats["send_failures"] += 1
            return False
        
    
    def get_stats(self):
        """Get WebSocket handler statistics"""
        return self.stats.copy()
    
    def disconnect(self):
        """Disconnect from WebSocket"""
        self.auto_reconnect = False
        if self.ws:
            self.ws.close()
        self.connected = False
        print(f"[WEBSOCKET] Disconnected")


def create_websocket_handler(config):
    """Create WebSocket handler from config"""
    websocket_cfg = config.get("websocket", {})
    api_cfg = config.get("api", {})
    
    if not websocket_cfg.get("enabled", False):
        return None
    
    upload_api_url = 'api-vai.heritageaiofficial.com/v1/incidents/video/upload/cam' #websocket_cfg.get("upload_api_url")
    auth_token = websocket_cfg.get("auth_token")
    
    # Fallback to API config if not specified in websocket config

    # if not upload_api_url and api_cfg:
    #     upload_api_url = f"{api_cfg.get('base_url', 'https://api-vai.heritageaiofficial.com/v1')}/incidents/video/upload/cam"
    # if not auth_token and api_cfg:
    #     auth_token = api_cfg.get("auth_token")
    
    return WebSocketHandler(
        ws_url="wss://api-vai.heritageaiofficial.com/ws/",
        org_id=websocket_cfg.get("org_id"),
        auto_reconnect=websocket_cfg.get("auto_reconnect", True),
        upload_api_url=upload_api_url,
        auth_token=auth_token
    )
    websocket_cfg = config.get("websocket", {})
    api_cfg = config.get("api", {})
    
    if not websocket_cfg.get("enabled", False):
        return None
    
    try:
        # Use API config for upload URL and auth if not specified in websocket config
        upload_api_url = websocket_cfg.get("upload_api_url")
        auth_token = websocket_cfg.get("auth_token")
        
        if not upload_api_url and api_cfg:
            upload_api_url = f"{api_cfg.get('base_url', 'https://api-vai.heritageaiofficial.com/v1')}/incidents/video/upload/cam"
        
        if not auth_token and api_cfg:
            auth_token = api_cfg.get("auth_token")
        
        return WebSocketHandler(
            ws_url=websocket_cfg.get("url", "wss://api-vai.heritageaiofficial.com/ws/"),
            #org_id=websocket_cfg.get("org_id"),
            auto_reconnect=websocket_cfg.get("auto_reconnect", True),
            upload_api_url=upload_api_url,
            auth_token=auth_token,
            timeout=websocket_cfg.get("timeout", 5)
        )
        
    except Exception as e:
        print(f"[WEBSOCKET] Failed to create WebSocket handler: {e}")
        return None
    try:
        # Use API config for upload URL and auth if not specified in websocket config
        upload_api_url = websocket_cfg.get("upload_api_url")
        auth_token = websocket_cfg.get("auth_token")
        
        if not upload_api_url and api_cfg:
            upload_api_url = f"{api_cfg.get('base_url', 'https://api-vai.heritageaiofficial.com/v1')}/incidents/video/upload/cam"
        
        if not auth_token and api_cfg:
            auth_token = api_cfg.get("auth_token")
        
        return WebSocketHandler(
            ws_url=websocket_cfg.get("url", "wss://api-vai.heritageaiofficial.com/ws/"),
            #org_id=websocket_cfg.get("org_id"),
            auto_reconnect=websocket_cfg.get("auto_reconnect", True),
            upload_api_url=upload_api_url,
            auth_token=auth_token,
            timeout=websocket_cfg.get("timeout", 5)
        )
        
    except Exception as e:
        print(f"[WEBSOCKET] Failed to create WebSocket handler: {e}")
        return None

# Testing purpose


import time
from websocket_test import WebSocketHandler  
from datetime import datetime, timezone
log_time = time.time()

def wait_for_connection(handler, timeout=5):
    """Wait until handler.connected is True or timeout expires."""
    start = time.time()
    while not handler.connected and (time.time() - start) < timeout:
        time.sleep(0.2)
    return handler.connected

def test_attendance_message():
    handler = WebSocketHandler(ws_url="wss://api-vai.heritageaiofficial.com/ws/", org_id="c31bd826-c37f-4304-966d-63d314dbcdcc")

    if not wait_for_connection(handler):
        print("[TEST] Could not connect to WebSocket server")
    else:
        success = handler.send_attendance_data(
            user_id="40375d72-191e-4bb2-b817-8ab84c5831b0",
            camera_id="3280a5a9-f1e6-46b5-94dd-0de7b60997f0",
            location="loc_1",
            log_type="ENTRY",
            log_time=int(time.time()),
            evidence_image=None
        )
        print(f"[TEST] Dummy attendance message sent: {success}")
    handler.disconnect()

def test_headcount():
    handler = WebSocketHandler(ws_url="wss://api-vai.heritageaiofficial.com/ws/", org_id="c31bd826-c37f-4304-966d-63d314dbcdcc")
 
    if not wait_for_connection(handler):
        print("[TEST] Could not connect to WebSocket server")
    else:
        success = handler.headcount(
            
            camera_id="3280a5a9-f1e6-46b5-94dd-0de7b60997f0",
            count= 5,
            startTime= int(time.time()+ 30 * 60),
            endTime= (int(time.time()) + 45 * 60)

        )
        print(f"[TEST] Dummy attendance message sent: {success}")
    handler.disconnect()

def test_incident_message():
    handler = WebSocketHandler(ws_url="wss://api-vai.heritageaiofficial.com/ws/", org_id="org1")

    if not wait_for_connection(handler):
        print("[TEST] Could not connect to WebSocket server")
    else:
        success = handler.send_incident_data(
            camera_id="3280a5a9-f1e6-46b5-94dd-0de7b60997f0",
            kind="fire",
            score=0.42,
            categoryId= "32c086a4-4a72-45e8-b1e6-b2f4d2e0f8d0",
            evidence_videos=["dummy_video.mp4"],
            title="Dummy fire incident",
            started_at=int(time.time())
        )
        print(f"[TEST] Dummy incident message sent: {success}")
    handler.disconnect()

def test_tampering():
    handler = WebSocketHandler(ws_url="wss://api-vai.heritageaiofficial.com/ws/", org_id="c31bd826-c37f-4304-966d-63d314dbcdcc")

    if not wait_for_connection(handler):
        print("[TEST] Could not connect to WebSocket server")
    else:
        success = handler.tampering(
            camera_id="3280a5a9-f1e6-46b5-94dd-0de7b60997f0",
            kind="obstruction",
            categoryId="a19440f7-fc1e-486c-911d-7af2aa44caaa",
            score=None,
            startedAt=int(time.time()),
            logTime=int(time.time()),
            title="obstruction",
            evidenceVideos=["video.mp4"]
        )
        print(f"[TEST] Dummy incident message sent: {success}")
    handler.disconnect()

def test_access():
    handler = WebSocketHandler(ws_url="wss://api-vai.heritageaiofficial.com/ws/", org_id="c31bd826-c37f-4304-966d-63d314dbcdcc")

    if not wait_for_connection(handler):
        print("[TEST] Could not connect to WebSocket server")
    else:
        success = handler.access(
            camera_id="3280a5a9-f1e6-46b5-94dd-0de7b60997f0",
            kind="unauthorized-access",
            categoryId="17a4a04e-ebc6-4862-ab8e-647e6963c8d3",
            score=None,
            startedAt=int(time.time()),
            logTime=int(time.time()),
            title="unauthorized-access",
            evidenceVideos=["video.mp4"]
        )
        print(f"[TEST] Dummy incident message sent: {success}")
    handler.disconnect()

if __name__ == "__main__":
    print("Testing WebSocket handler with dummy data...")
    print("time",log_time)
    # test_headcount()
    # test_attendance_message()
    # test_incident_message()
    # test_tampering()
    test_access()