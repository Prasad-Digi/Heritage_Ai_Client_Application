import json
import os
import time
import threading
from typing import Optional, List

import requests
from websocket import WebSocketApp


def _bool(val: Optional[str], default: bool = False) -> bool:
    if val is None:
        return default
    return str(val).strip().lower() in ("1", "true", "yes", "on")


class WebSocketHandler:

    def __init__(self):
        self.enabled = _bool(os.getenv("WS_ENABLED"), True)
        self.ws_url = os.getenv("WS_URL", "wss://api-vai.heritageaiofficial.com/ws/")
        self.org_id = os.getenv("ORG_ID", "")
        self.timeout = int(os.getenv("UPLOAD_TIMEOUT_SEC", "900"))
        base = os.getenv("HERITAGE_BASE_URL", "https://api-vai.heritageaiofficial.com").rstrip("/")
        # video_path = os.getenv("HERITAGE_UPLOAD_PATH", "/v1/incidents/video/upload/cam")
        # self.upload_video_url = f"{base}{video_path}"
        # image_path = os.getenv("HERITAGE_IMAGE_UPLOAD_PATH", "/v1/attendance/image/upload")
        # self.upload_image_url = f"{base}{image_path}"
        # self.api_key = os.getenv("HERITAGE_API_KEY") or ""
        video_path = os.getenv("HERITAGE_UPLOAD_PATH", "/v1/incidents/video/upload/cam")
        self.upload_video_url = f"{base}{video_path}"

        image_path = os.getenv("HERITAGE_IMAGE_UPLOAD_PATH", "/v1/attendance/image/upload")
        self.upload_image_url = f"{base}{image_path}"

        self.api_key = os.getenv("HERITAGE_API_KEY") or ""
        self.auto_reconnect = True
        self.reconnect_interval = 5
        self.ws: Optional[WebSocketApp] = None
        self.connected = False
        self.stats = {
            "total_messages_sent": 0,
            "send_failures": 0,
            "incidents_sent": 0,
            "attendance_sent": 0,
            "connection_attempts": 0,
            "successful_connections": 0,
        }

        print(f"[WEBSOCKET] Enabled={self.enabled} URL={self.ws_url} Org={self.org_id}")
        print(f"[WEBSOCKET] Video Upload URL={self.upload_video_url}")
        print(f"[WEBSOCKET] Image Upload URL={self.upload_image_url}")
        if self.enabled:
            self._connect()
        else:
            print("[WEBSOCKET] Disabled by WS_ENABLED")

    def _connect(self):
        if not self.enabled:
            return
        try:
            self.stats["connection_attempts"] += 1
            print(f"[WEBSOCKET] Connecting to {self.ws_url} ...")
            self.ws = WebSocketApp(
                self.ws_url,
                on_open=self._on_open,
                on_message=self._on_message,
                on_error=self._on_error,
                on_close=self._on_close,
            )
            threading.Thread(target=self.ws.run_forever, daemon=True).start()
        except Exception as e:
            print(f"[WEBSOCKET] Connection failed: {e}")
            self._schedule_reconnect()

    def _schedule_reconnect(self):
        if self.auto_reconnect:
            print(f"[WEBSOCKET] Reconnecting in {self.reconnect_interval}s...")
            threading.Timer(self.reconnect_interval, self._connect).start()

    def _on_open(self, _ws):
        self.connected = True
        self.stats["successful_connections"] += 1
        print("[WEBSOCKET] Connected")

    def _on_message(self, _ws, message):
        try:
            data = json.loads(message)
            print(f"[WEBSOCKET] Server message: {data}")
        except Exception as e:
            print(f"[WEBSOCKET] Message parse error: {e}")

    def _on_error(self, _ws, error):
        print(f"[WEBSOCKET] Error: {error}")
        self.connected = False

    def _on_close(self, _ws, code, _msg):
        print(f"[WEBSOCKET] Closed: {code}")
        self.connected = False
        self._schedule_reconnect()

    
    def wait_until_connected(self, timeout_sec: float = 15.0) -> bool:
        """Wait for WebSocket connection before sending any Mongo/UI event."""
        start = time.time()
        while time.time() - start < timeout_sec:
            if self.connected:
                return True
            time.sleep(0.2)
        print(f"[WEBSOCKET] ERROR: Not connected after {timeout_sec}s")
        return False

    def upload_evidence_image(self, image_path: str) -> Optional[str]:
        """
        Upload JPG/PNG evidence and return a public URL.

        Tries image upload URL first.
        If that fails, falls back to the same incident upload endpoint that video uses.
        This makes image evidence behave like video evidence in the UI.
        """
        if not image_path or not os.path.exists(image_path):
            print(f"[WEBSOCKET] upload_evidence_image: missing file {image_path}")
            return None

        upload_urls = []

        if hasattr(self, "upload_image_url") and self.upload_image_url:
            upload_urls.append(("image", self.upload_image_url))

        # Fallback: video endpoint is already proven to work for incident evidence.
        upload_urls.append(("incident-media-fallback", self.upload_video_url))

        for label, url in upload_urls:
            try:
                print(f"[WEBSOCKET] IMAGE UPLOAD START via {label}")
                print(f"[WEBSOCKET] Image path: {image_path}")
                print(f"[WEBSOCKET] Upload URL: {url}")

                with open(image_path, "rb") as f:
                    resp = requests.post(
                        url,
                        files={
                            "upload": (
                                os.path.basename(image_path),
                                f,
                                "image/jpeg",
                            )
                        },
                        headers=self._auth_headers(),
                        timeout=self.timeout,
                    )

                print(f"[WEBSOCKET] Image upload status: {resp.status_code}")

                if not resp.ok:
                    print(f"[WEBSOCKET] Image upload failed body: {resp.text[:500]}")
                    continue

                try:
                    response_data = resp.json()
                    print(f"[WEBSOCKET] Image upload response: {response_data}")

                    clean_url = (
                        response_data.get("cleanUrl")
                        or response_data.get("url")
                        or response_data.get("fileUrl")
                        or response_data.get("path")
                    )
                except Exception:
                    clean_url = resp.text.strip()

                if clean_url and clean_url.startswith(("http://", "https://", "s3://")):
                    print(f"[WEBSOCKET] Image upload successful -> {clean_url}")
                    return clean_url

                print(f"[WEBSOCKET] Image upload returned invalid URL: {clean_url}")

            except requests.exceptions.Timeout:
                print(f"[WEBSOCKET] Image upload timeout after {self.timeout}s via {label}")
            except requests.exceptions.RequestException as e:
                print(f"[WEBSOCKET] Image upload request failed via {label}: {e}")
            except Exception as e:
                print(f"[WEBSOCKET] Image upload error via {label}: {e}")

        print("[WEBSOCKET] ERROR: All image upload attempts failed")
        return None

    def send_headcount_data(
        self,
        camera_id: str,
        count: int,
        start_time: int,
        end_time: int,
    ) -> bool:

        if not self.connected:
            print("[WEBSOCKET] Not connected - headcount not sent")
            return False
        try:
            payload = {
                "type": "headcount",
                "data": {
                    "cameraId": camera_id,
                    "count": count,
                    "startTime": start_time,
                    "endTime": end_time,
                },
            }
            self.ws.send(json.dumps(payload))
            self.stats["total_messages_sent"] += 1
            if "headcount_sent" not in self.stats:
                self.stats["headcount_sent"] = 0
            self.stats["headcount_sent"] += 1
            print(f"[WEBSOCKET] Headcount sent: camera={camera_id} count={count} window=[{start_time}, {end_time}]")
            return True
        except Exception as e:
            print(f"[WEBSOCKET] Headcount send error: {e}")
            self.stats["send_failures"] += 1
            return False

    def send_attendance_data(
        self,
        user_id: str,
        camera_id: str,
        location: str,
        log_type: str,
        log_time: int,
        evidence_image: Optional[str] = None,
        upload_image: bool = True,
    ) -> bool:
        if not self.connected:
            print("[WEBSOCKET] Not connected - attendance not sent")
            return False
        
        evidence_handle = evidence_image
        if upload_image and evidence_image and os.path.exists(evidence_image):
            uploaded = self.upload_evidence_image(evidence_image)
            if uploaded:
                evidence_handle = uploaded
                print(f"[WEBSOCKET] Using uploaded image handle: {uploaded}")
            else:
                print(f"[WEBSOCKET] Image upload failed, using local path as fallback")
                evidence_handle = f"local://{os.path.basename(evidence_image)}"
        
        try:
            payload = {
                "type": "attendance",
                "data": {
                    "orgId": self.org_id,
                    "userId": user_id,
                    "code": user_id,
                    "cameraId": camera_id,
                    "location": location,
                    "logTime": log_time,
                    "logType": log_type,
                    "evidenceImage": evidence_handle,
                },
            }
            self.ws.send(json.dumps(payload))
            self.stats["total_messages_sent"] += 1
            self.stats["attendance_sent"] += 1
            print(f"[WEBSOCKET] Attendance sent: {user_id} ({log_type}) with evidence: {evidence_handle}")
            return True
        except Exception as e:
            print(f"[WEBSOCKET] Attendance send error: {e}")
            self.stats["send_failures"] += 1
            return False

    def upload_evidence_video(self, video_path: str) -> Optional[str]:

        if not video_path or not os.path.exists(video_path):
            print(f"[WEBSOCKET] upload_evidence_video: missing file {video_path}")
            return None

        print(f"[WEBSOCKET] VIDEO UPLOAD START ")
        print(f"[WEBSOCKET] Timestamp: {time.time()}")
        print(f"[WEBSOCKET] Video path: {video_path}")
        
        try:
            print(f"[WEBSOCKET] Uploading evidence video: {video_path}")
            
            with open(video_path, "rb") as f:
                resp = requests.post(
                    self.upload_video_url,
                    files={"upload": f}, 
                    headers=self._auth_headers(),
                    timeout=self.timeout,
                )
            
            resp.raise_for_status()
            response_data = resp.json()
            video_url = response_data.get("cleanUrl")
            
            if not video_url:
                print(f"[WEBSOCKET] Upload response missing cleanUrl: {response_data}")
                return None
            
            print(f"[WEBSOCKET] Video upload successful -> {video_url}")
            return video_url
            
        except requests.exceptions.Timeout:
            print(f"[WEBSOCKET] Video upload timeout after {self.timeout}s")
            return None
        except requests.exceptions.RequestException as e:
            print(f"[WEBSOCKET] Video upload request failed: {e}")
            return None
        except Exception as e:
            print(f"[WEBSOCKET] Video upload error: {e}")
            return None

    def send_incident_evidence(self, event_id: str, evidence_urls: List[str]) -> bool:
        if not self.wait_until_connected(15):
            print("[WEBSOCKET] Not connected - evidence not sent")
            return False

        valid_urls = [u for u in (evidence_urls or []) if isinstance(u, str) and u.startswith(("http://", "https://", "s3://"))]
        invalid_urls = [u for u in (evidence_urls or []) if u not in valid_urls]
        for evidence_url in invalid_urls:
            print(f"[WEBSOCKET] ERROR: Skipping invalid evidence URL: {evidence_url}")

        print(f"[WEBSOCKET] SENDING EVIDENCE")
        print(f"[WEBSOCKET] Event ID: {event_id}")
        print(f"[WEBSOCKET] Valid evidence count: {len(valid_urls)}")

        if not valid_urls:
            print("[WEBSOCKET] ERROR: No valid evidence URL to send")
            self.stats["send_failures"] += 1
            return False

        success = True
        for evidence_url in valid_urls:
            try:
                message = {
                    "type": "incident-evidence",
                    "data": {
                        "eventId": event_id,
                        "evidence": evidence_url,
                    },
                }
                print(f"[WEBSOCKET] Sending incident-evidence: {evidence_url}")
                self.ws.send(json.dumps(message))
                self.stats["total_messages_sent"] += 1
                print(f"[WEBSOCKET] SUCCESS: Evidence sent for event {event_id}")
            except Exception as e:
                print(f"[WEBSOCKET] ERROR: Failed to send evidence: {e}")
                self.stats["send_failures"] += 1
                success = False

        return success

    def send_tampering_alert(self, camera_id: str, alert_type: str, 
                            event_id: str, started_at: int,
                            category_id: str) -> bool:

        if not self.connected:
            print("[WEBSOCKET] Not connected - tampering alert not sent")
            return False
        
        try:
            message = {
                "type": "incident",
                "data": {
                    "orgId": self.org_id,
                    "cameraId": camera_id,
                    "kind": alert_type,
                    "categoryId": category_id,
                    "score": None,
                    "startedAt": started_at,
                    "logTime": int(time.time()),
                    "title": f"Camera {alert_type}",
                    "eventId": event_id,
                }
            }
            
            print(f"[WEBSOCKET] Sending tampering alert: {alert_type}")
            self.ws.send(json.dumps(message))
            self.stats["total_messages_sent"] += 1
            self.stats["incidents_sent"] += 1
            print(f"[WEBSOCKET] SUCCESS: Tampering alert sent for event {event_id}")
            return True
            
        except Exception as e:
            print(f"[WEBSOCKET] ERROR: Failed to send tampering alert: {e}")
            self.stats["send_failures"] += 1
            return False
    def send_fire_smoke_alert(self, camera_id: str, detection_type: str,
                             event_id: str, started_at: int,
                             category_id: str, confidence: float) -> bool:
        if not self.wait_until_connected(15):
            print("[WEBSOCKET] Not connected - fire/smoke alert not sent")
            return False

        detection_type = str(detection_type).strip().lower()
        if detection_type not in ("fire", "smoke"):
            print(
                f"[WEBSOCKET] Invalid fire/smoke detection type: "
                f"{detection_type}"
            )
            self.stats["send_failures"] += 1
            return False

        try:
            message = {
                "type": "incident",
                "data": {
                    "orgId": self.org_id,
                    "cameraId": camera_id,
                    "kind": detection_type,
                    "categoryId": category_id or None,
                    "score": float(confidence),
                    "startedAt": int(started_at),
                    "logTime": int(time.time()),
                    "title": f"{detection_type.capitalize()} Detection",
                    "eventId": event_id,
                }
            }

            print(
                f"[WEBSOCKET] Sending fire/smoke alert: "
                f"{detection_type} event={event_id}"
            )
            self.ws.send(json.dumps(message))
            self.stats["total_messages_sent"] += 1
            self.stats["incidents_sent"] += 1
            print(
                f"[WEBSOCKET] SUCCESS: Fire/smoke alert sent "
                f"for event {event_id}"
            )
            return True

        except Exception as e:
            print(f"[WEBSOCKET] ERROR: Failed to send fire/smoke alert: {e}")
            self.stats["send_failures"] += 1
            return False

    def send_unauthorized_access_alert(self, camera_id: str, event_id: str,
                                      started_at: int, category_id: str, title: str,
                                      score: Optional[float] = None,
                                      evidence_videos: Optional[List[str]] = None) -> bool:

        if not self.wait_until_connected(15):
            print("[WEBSOCKET] Not connected - unauthorized access alert not sent")
            return False

        try:
            evidence_videos = evidence_videos or []
            message = {
                "type": "unauthorized-access",
                "data": {
                    "orgId": self.org_id,
                    "cameraId": camera_id,
                    "categoryId": category_id,
                    "score": score,
                    "startedAt": started_at,
                    "logTime": int(time.time()),
                    "title": title or "Unauthorized Access",
                    "eventId": event_id,
                    "evidenceVideos": evidence_videos,
                },
            }

            print(f"[WEBSOCKET] Sending unauthorized access alert")
            print(f"[WEBSOCKET] Payload cameraId={camera_id} categoryId={category_id} eventId={event_id} evidenceCount={len(evidence_videos)}")
            self.ws.send(json.dumps(message))
            self.stats["total_messages_sent"] += 1
            self.stats["incidents_sent"] += 1
            print("###Sent websocket unauthorized access at:", int(time.time()))
            print(f"[WEBSOCKET] SUCCESS: Unauthorized access alert sent for event {event_id}")
            return True

        except Exception as e:
            print(f"[WEBSOCKET] ERROR: Failed to send unauthorized access alert: {e}")
            self.stats["send_failures"] += 1
            return False

    def upload_and_send_image_evidence(self, event_id: str, image_path: Optional[str]) -> bool:
        """
        Upload image evidence and attach it to Unauthorized Access / Incident.

        Important:
        Image upload is faster than video upload.
        So we wait a little before sending image evidence to backend.
        This avoids the race where evidence reaches backend before UA/Incident record exists.
        """
        if not image_path or not os.path.exists(image_path):
            print(f"[WEBSOCKET] No valid image path provided: {image_path}")
            return False

        print(f"[WEBSOCKET] ===== IMAGE EVIDENCE FLOW =====")
        print(f"[WEBSOCKET] Event ID: {event_id}")
        print(f"[WEBSOCKET] Local path: {image_path}")

        clean_url = self.upload_evidence_image(image_path)
        if not clean_url:
            print("[WEBSOCKET] ERROR: Failed to upload image")
            return False

        # Give backend time to create UA + Incident first.
        time.sleep(2.0)

        for attempt in range(1, 4):
            print(f"[WEBSOCKET] Sending image evidence attempt {attempt}/3")
            success = self.send_incident_evidence(event_id, [clean_url])

            if success:
                print(f"[WEBSOCKET] SUCCESS: Image evidence flow complete -> {clean_url}")
                return True

            time.sleep(2.0)

        print("[WEBSOCKET] ERROR: Image uploaded but evidence message failed")
        return False

    def upload_and_send_video_evidence_async(self, event_id: str, 
                                            video_path: str):

        def upload_task():
            try:
                print(f"[WEBSOCKET] [BACKGROUND] Starting video upload for event {event_id}")
                uploaded_url = self.upload_evidence_video(video_path)
                
                if uploaded_url:
                    print("###Sent websocket video at:",int(time.time()))
                    print(f"[WEBSOCKET] [BACKGROUND] Upload successful, sending evidence...")
                    self.send_incident_evidence(event_id, [uploaded_url])
                    print(f"[WEBSOCKET] [BACKGROUND] Evidence sent for event {event_id}")
                else:
                    print(f"[WEBSOCKET] [BACKGROUND] Upload failed for event {event_id}")
                    
            except Exception as e:
                print(f"[WEBSOCKET] [BACKGROUND] Error in upload task: {e}")
        
        import threading
        thread = threading.Thread(target=upload_task, daemon=True)
        thread.start()
        print(f"[WEBSOCKET] Started background video upload thread for event {event_id}")

    def _auth_headers(self) -> dict:
        """Get authentication headers for API requests"""
        headers = {}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

        
    def send_incident_data(
        self,
        camera_id: str,
        kind: str,
        score: Optional[float],
        evidence_videos: Optional[List[str]],
        title: str,
        started_at: int,
        category_id: str,
        event_id: str,
        log_time: Optional[int] = None,
    ) -> bool:
        if not self.wait_until_connected(15):
            print("[WEBSOCKET] Not connected - incident not sent")
            return False
        try:
            payload = {
                "type": "incident",
                "data": {
                    "orgId": self.org_id,
                    "cameraId": camera_id,
                    "kind": kind,
                    "categoryId": category_id,
                    "score": score,
                    "startedAt": started_at,
                    "logTime": int(log_time or time.time()),
                    "title": title,
                    "evidenceVideos": evidence_videos or [],
                    "eventId": event_id,
                },
            }
            self.ws.send(json.dumps(payload))
            self.stats["total_messages_sent"] += 1
            self.stats["incidents_sent"] += 1
            print(f"[WEBSOCKET] Incident sent: {kind}")
            return True
        except Exception as e:
            print(f"[WEBSOCKET] Incident send error: {e}")
            self.stats["send_failures"] += 1
            return False

    def send_unauthorized_access(
        self,
        camera_id: str,
        category_id: str,
        started_at: int,
        event_id: str,
        evidence_video_path: Optional[str] = None,
        score: Optional[float] = None,
        title: str = "unauthorized-access",
    ) -> bool:
        evidence_list: List[str] = []
        if evidence_video_path:
            uploaded = self.upload_evidence_video(evidence_video_path)
            if uploaded:
                evidence_list = [uploaded]
        return self.send_incident_data(
            camera_id=camera_id,
            kind="unauthorized-access",
            score=score,
            evidence_videos=evidence_list,
            title=title,
            started_at=started_at,
            category_id=category_id,
            event_id=event_id,
        )

    def get_stats(self) -> dict:
        return dict(self.stats)

    def disconnect(self):
        self.auto_reconnect = False
        if self.ws:
            self.ws.close()
        self.connected = False
        print("[WEBSOCKET] Disconnected")


def create_websocket_handler() -> Optional[WebSocketHandler]:
    try:
        handler = WebSocketHandler()
        return handler if handler.enabled else None
    except Exception as e:
        print(f"[WEBSOCKET] Failed to create handler: {e}")
        return None