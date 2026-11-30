import json, time, redis
from typing import List
import os

DEFAULT_BLOCK_MS = 1000

def stream_frames(tenant: str, cam_id: str) -> str:
    return f"frames.{tenant}.{cam_id}"

def stream_dets(tenant: str, cam_id: str) -> str:
    return f"dets.{tenant}.{cam_id}"

def stream_incidents(tenant: str, cam_id: str) -> str:
    return f"incidents.{tenant}.{cam_id}"

def stream_attendance(tenant: str, cam_id: str) -> str:
    return f"attendance.{tenant}.{cam_id}"

def stream_unauthorized_access(tenant: str, cam_id: str) -> str:
    return f"unauthorized_access.{tenant}.{cam_id}"

def stream_heartbeat(tenant: str, cam_id: str) -> str:
    return f"heartbeat.{tenant}.{cam_id}"


class Bus:
    def __init__(self, url: str):
        self.r = redis.from_url(url, decode_responses=True)

    # ---------------- Stream Methods ---------------- #
    def xadd(self, stream: str, payload: dict, maxlen: int = 2048):
        return self.r.xadd(stream, {"json": json.dumps(payload)}, maxlen=maxlen, approximate=True)

    def xgroup_create(self, stream: str, group: str):
        try:
            self.r.xgroup_create(stream, group, id="$", mkstream=True)
        except redis.exceptions.ResponseError as e:
            if "BUSYGROUP" in str(e):
                return
            raise

    def xreadgroup_loop(self, group: str, consumer: str, streams: List[str], handler, block_ms: int = DEFAULT_BLOCK_MS):
        spec = {s: ">" for s in streams}
        debug = os.getenv("DEBUG_REDIS", "0") == "1"
        strict_ack = os.getenv("REDIS_STRICT_ACK", "0") == "1"

        while True:
            try:
                msgs = self.r.xreadgroup(group, consumer, spec, count=12, block=block_ms)
                if not msgs:
                    continue
                for stream, entries in msgs:
                    for msg_id, fields in entries:
                        try:
                            payload = json.loads(fields["json"])
                            handler(stream, msg_id, payload)
                            self.r.xack(stream, group, msg_id)
                        except Exception as exc:
                            print(f"[BUS][ERR] group={group} consumer={consumer} stream={stream} msg_id={msg_id} err={exc}")
                            traceback.print_exc()
                            if not strict_ack:
                                try:
                                    self.r.xack(stream, group, msg_id)
                                except Exception:
                                    pass

                if debug:
                    print(f"[BUS][DEBUG] group={group} consumer={consumer} streams={streams} msgs={len(msgs)}")
                    pass

            except redis.ConnectionError:
                time.sleep(1.0)
                
    def set_value(self, key: str, value, ex: int = None):
        """
        Set a key-value pair in Redis.
        Args:
            key: Redis key
            value: Any serializable data
            ex: Expiry in seconds (optional)
        """
        if isinstance(value, (dict, list)):
            value = json.dumps(value)
        self.r.set(key, value, ex=ex)

    def get_value(self, key: str):
        """
        Get a value from Redis by key.
        Automatically parses JSON if applicable.
        """
        val = self.r.get(key)
        if not val:
            return None
        try:
            return json.loads(val)
        except json.JSONDecodeError:
            return val
