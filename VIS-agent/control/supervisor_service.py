import argparse, json, os, subprocess, sys, time, hashlib, random, signal
from typing import Dict, List, Optional
from control.partition import shard_cameras
from control.api_client import DesiredFetcher
from visai_common.bus import Bus
import os

PID_MAP_PATH = "./_runtime_cfg/pids.json"
CFG_DIR = "./_runtime_cfg"
LOG_DIR = "./logs"

def compute_signature(desired: Dict) -> str:
    minimal = {
        "redis_url": desired.get("redis_url"),
        "tenants": [
            {"id": t["id"],
             "cameras": [{"id": c["id"], "rtsp": c["rtsp"], "target_h": c.get("target_h",720), "slots": c.get("slots",8),
                          "models": [m["id"] for m in c.get("models",[])],
                          "unauthorized_access": c.get("unauthorized_access", {})} for c in t.get("cameras",[])]}
            for t in desired.get("tenants", [])
        ],
        "models": desired.get("models", {}),
    }
    data = json.dumps(minimal, sort_keys=True).encode("utf-8")
    return hashlib.sha256(data).hexdigest()

def build_configs(desired: Dict, out_dir: str, max_cams_per_capture: int, monitoring_dir: str):
    """Build configs - ONE unified inference per model type"""
    os.makedirs(out_dir, exist_ok=True)
    redis_url = desired["redis_url"]

    bus = Bus(redis_url)

    cams = []
    for t in desired["tenants"]:
        tid = t["id"]
        for c in t["cameras"]:
            model_ids = [m["id"] for m in c.get("models", [])]

            models = []

            for mid in model_ids:
                if mid in desired["models"]:
                    model_def = desired["models"][mid]
                    model_type = model_def.get("type", "unknown")
                    print(f"[Pranave]  build config line 43 {model_type}")
                    models.append({"id": mid, "type": model_type})

                    if model_type == "attendance":
                        cam_config_key = f"cam_config:{tid}:{c['id']}"
                        unauth_access_cfg = c.get("unauthorized_access", {})
                        cam_attendance_config = {
                            "train_dir": model_def.get("train_dir"),
                            "db_path": model_def.get("db_path"),
                            "base_db_path": model_def.get("base_db_path"),
                            "threshold": model_def.get("threshold", 0.45),
                            "log_dir": model_def.get("log_dir", "./attendance_logs"),
                            "case": c.get("case"),
                            "target_fps": model_def.get("target_fps", 6.0),
                            "exit_direction": model_def.get("exit_direction", "right_to_left"),
                            "exitZoneConfig": model_def.get("exitZoneConfig", {}),
                            "movement_threshold": model_def.get("movement_threshold", 50),
                            "tracking_frames": model_def.get("tracking_frames", 10),
                            "min_crossing_distance": model_def.get("min_crossing_distance", 70),
                            "direction_consistency_threshold": model_def.get("direction_consistency_threshold", 0.65),
                        }
                        if unauth_access_cfg:
                            cam_attendance_config["unauthorized_cfg"] = {
                                "enabled": unauth_access_cfg.get("enabled", True),
                                "blacklisted_people": unauth_access_cfg.get("blacklisted_people", []),
                                "allowed_people": unauth_access_cfg.get("allowed_people", []),
                                "zone": unauth_access_cfg.get("zone"),
                                "log_dir": unauth_access_cfg.get("log_dir", "./unauthorized_access_logs"),
                                "video_duration_sec": unauth_access_cfg.get("video_duration_sec", 10.0),
                                "fps_capture": unauth_access_cfg.get("fps_capture", 12.0),
                                "cooldown_s": unauth_access_cfg.get("cooldown_s", 60.0),
                            }
                        # if unauth_access_cfg:
                        #     blacklisted_people = unauth_access_cfg.get("blacklisted_people", [])
                        #     zone = None
                        #     allowed_people = []

                        #     for cam_unauth in unauth_access_cfg.get("cameras", []):

                        #         if cam_unauth.get("camera_id") == c['id']:
                        #             zone = cam_unauth.get("zone")
                        #             allowed_people = cam_unauth.get("allowed_people", [])
                        #             break

                        #     cam_attendance_config["unauthorized_cfg"] = {
                        #         "blacklisted_people": blacklisted_people,
                        #         "allowed_people": allowed_people,
                        #         "zone": zone,
                        #         "log_dir": "./unauthorized_access_logs",
                        #         "video_duration_sec": 10.0,
                        #         "fps_capture": 12.0,
                        #         "cooldown": 60.0
                        #     }

                        #     print(f"[SUPERVISOR] Camera {c['id']} unauthorized config:")
                        #     print(f" [SUPERVISOR] - Blacklisted: {len(blacklisted_people)} employees")
                        #     print(f" [SUPERVISOR] - Allowed in zone: {len(allowed_people)} employees")
                        #     print(f"  [SUPERVISOR]- Zone configured: {zone is not None}")

                        bus.set_value(cam_config_key, cam_attendance_config)
                        print(f"[SUPERVISOR] Stored attendance config in Redis: {cam_config_key}")

            cams.append({
                "tenant": tid,
                "cam_id": c["id"],
                "rtsp": c["rtsp"],
                "target_h": c.get("target_h", 720),
                "slots": c.get("slots", 64),
                "models": models
            })

    # Build capture shard configs
    shards = shard_cameras(cams, max_cams_per_capture)
    cap_cfgs = []
    for i, sh in enumerate(shards):
        path = os.path.join(out_dir, f"capture_shard_{i}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"redis_url": redis_url, "cams": sh, "shard_id": i}, f)
        cap_cfgs.append(path)

    # Build inference configs - ONE per model TYPE, not per camera
    model_configs = {}

    # Collect all streams by model type
    model_streams = {}  # model_type -> list of streams

    for t in desired["tenants"]:
        tid = t["id"]
        for c in t["cameras"]:
            for m in c.get("models", []):
                mid = m["id"]
                if mid not in desired["models"]:
                    continue
                model_type = desired["models"][mid].get("type", "unknown")

                if model_type not in model_streams:
                    model_streams[model_type] = []

                if model_type == "attendance":
                    stream = "frames.attendance"
                elif model_type == "firesmoke":
                    stream = "frames.firesmoke"
                else:
                    stream = f"frames.{tid}.{c['id']}.{model_type}"

                if stream not in model_streams[model_type]:
                    model_streams[model_type].append(stream)

    # Create ONE inference config per model type
    for model_type, streams in model_streams.items():
        if model_type == "attendance":
            # Find any attendance model config
            first_model = None
            for mid, mdef in desired["models"].items():
                if mdef.get("type") == "attendance":
                    first_model = mdef
                    break

            if not first_model:
                continue

            inf_cfg_path = os.path.join(out_dir, f"infer_attendance.json")
            with open(inf_cfg_path, "w", encoding="utf-8") as f:
                json.dump({
                    "redis_url": redis_url,
                    "model": {
                        "id": "attendance_unified",
                        "type": "attendance",
                        "train_dir": first_model.get("train_dir"),
                        "db_path": first_model.get("db_path"),
                        "base_db_path": first_model.get("base_db_path"),
                        "threshold": first_model.get("threshold", 0.45),
                        "log_dir": first_model.get("log_dir", "./attendance_logs"),
                        "target_fps": first_model.get("target_fps", 6.0)
                    },
                    "stream": "frames.attendance",
                    "group": "g_attendance"
                }, f)

            model_configs["attendance_unified"] = {
                "config_path": inf_cfg_path,
                "model_type": "attendance",
            }

        else:
            # For other types (headcount, fire_smoke, etc), create ONE unified inference
            first_model = None
            for mid, mdef in desired["models"].items():
                if mdef.get("type") == model_type:
                    first_model = mdef
                    break

            if not first_model:
                continue

            inf_cfg_path = os.path.join(out_dir, f"infer_{model_type}_unified.json")
            with open(inf_cfg_path, "w", encoding="utf-8") as f:
                json.dump({
                    "redis_url": redis_url,
                    "model": first_model,
                    "streams": streams,
                    "group": f"g_{model_type}_unified"
                }, f)

            model_configs[f"{model_type}_unified"] = {
                "config_path": inf_cfg_path,
                "model_type": model_type,
                "streams": streams,
            }

    # Publisher config
    pub_cfg = os.path.join(out_dir, "publisher.json")
    with open(pub_cfg, "w", encoding="utf-8") as f:
        json.dump({
            "redis_url": redis_url,
            "cams": cams,
            "fps": 12,
            "preview_out": "./_preview",
            "attendance_log_dir": "./logs/attendance"
        }, f)

    # Stream monitor config
    monitor_streams = list(set(s for streams in model_streams.values() for s in streams))

    monitor_cfg = os.path.join(out_dir, "stream_monitor.json")
    with open(monitor_cfg, "w", encoding="utf-8") as f:
        json.dump({
            "redis_url": redis_url,
            "streams": monitor_streams
        }, f)

    return cap_cfgs, model_configs, pub_cfg, monitor_cfg

def _spawn(cmd: List[str], name: str) -> subprocess.Popen:
    os.makedirs(LOG_DIR, exist_ok=True)
    out = open(os.path.join(LOG_DIR, f"{name}.out"), "a", buffering=1)
    err = open(os.path.join(LOG_DIR, f"{name}.err"), "a", buffering=1)
    return subprocess.Popen(cmd, stdout=out, stderr=err, cwd=os.getcwd())

def get_service_module(model_type: str) -> str:
    """Map model type to service module."""
    if model_type == "attendance":
        return "services.attendance_inference_service"
    elif model_type == "headcount":
        return "services.headcount_inference_service"
    elif model_type == "firesmoke":
        return "services.fire_smoke_inference_service"
    else:
        raise ValueError(f"Unknown model type: {model_type}")

def print_inference_summary(inference_children: List[Dict]):
    """Print summary of inference workers with their IDs"""

    print("\nINFERENCE WORKERS")

    by_model_type = {}
    for ch in inference_children:
        model_type = ch.get("model_type", "unknown")
        if model_type not in by_model_type:
            by_model_type[model_type] = []
        by_model_type[model_type].append(ch)

    for model_type in sorted(by_model_type.keys()):
        workers = by_model_type[model_type]
        print(f"\n[{model_type.upper()}] - Total Replicas: {len(workers)}")
        print("-" * 100)

        for i, ch in enumerate(workers, 1):
            proc = ch.get("proc")
            pid = proc.pid if proc else "N/A"
            status = "RUNNING" if proc and proc.poll() is None else "STOPPED"
            inference_id = ch.get("inference_id", "N/A")

            print(f"  Inference ID: {inference_id:<15} | PID: {pid:6d} | {status}")

    print()

def start_children(cap_cfgs: List[str], model_configs: Dict, pub_cfg: str,
                  monitor_cfg: str, replicas_per_model: int, monitoring_dir: str,
                  org_id: str, redis_url: str):
    """Start all child processes including heartbeat monitor"""
    children = []
    inference_children = []

    # 1. Start capture shards
    for i, cfg in enumerate(cap_cfgs):
        name = f"capture_shard_{i}"
        cmd = [sys.executable, "-m", "services.capture_service", "--config", cfg,
               "--monitoring-dir", monitoring_dir]
        print(f"[Pranave] start_children: 279 {cmd}")


        proc = _spawn(cmd, name)
        children.append({
            "role": "capture",
            "name": name,
            "cmd": cmd,
            "proc": proc,
            "restart_count": 0,
            "last_start_ts": time.time()
        })


    # 2. Start inference workers with unique IDs
    inference_counter = 1
    for model_key, model_info in model_configs.items():
        model_type = model_info["model_type"]
        inf_cfg = model_info["config_path"]
        service_module = get_service_module(model_type)

        for r in range(replicas_per_model):
            inference_id = f"inference{inference_counter}"
            cname = f"c_{model_key}_{inference_id}"
            name = f"{inference_id}_{model_type}"

            cmd = [
                sys.executable, "-m", service_module,
                "--config", inf_cfg,
                "--consumer", cname
            ]
            proc = _spawn(cmd, name)
            ch = {
                "role": "inference",
                "inference_id": inference_id,
                "model_id": model_key,
                "model_type": model_type,
                "name": name,
                "consumer": cname,
                "cmd": cmd,
                "proc": proc,
                "restart_count": 0,
                "last_start_ts": time.time(),
                "consumer": cname
            }
            children.append(ch)
            inference_children.append(ch)

            inference_counter += 1

    # 3. Start heartbeat monitor
    name = "heartbeat_monitor"
    cmd = [
        sys.executable, "-m", "services.heartbeat_monitor_service",
        "--redis-url", redis_url,
        "--tenant-id", org_id,
        "--log-dir", monitoring_dir
    ]
    proc = _spawn(cmd, name)
    children.append({
        "role": "monitor",
        "name": name,
        "cmd": cmd,
        "proc": proc,
        "restart_count": 0,
        "last_start_ts": time.time()
    })
    print(f"[SUPERVISOR] Started heartbeat monitor for tenant {org_id} -> {monitoring_dir}")

    # 4. Start publisher
    name = "publisher"
    cmd = [sys.executable, "-m", "services.publisher_service", "--config", pub_cfg]
    proc = _spawn(cmd, name)
    children.append({
        "role": "publisher",
        "name": name,
        "cmd": cmd,
        "proc": proc,
        "restart_count": 0,
        "last_start_ts": time.time()
    })

    _write_pid_map(children)
    print_inference_summary(inference_children)
    return children

def stop_children(children: List[Dict]):
    print("\n[SUPERVISOR] Stopping all processes...")
    for ch in children:
        try:
            proc = ch.get("proc")
            if proc:
                print(f"  Terminating PID {proc.pid} ({ch['name']})")
                proc.terminate()
        except Exception:
            pass

    deadline = time.time() + 8
    for ch in children:
        try:
            proc = ch.get("proc")
            if proc:
                rem = max(0, deadline - time.time())
                proc.wait(timeout=rem)
        except Exception:
            try:
                proc.kill()
                print(f"  Killed PID {proc.pid}")
            except Exception:
                pass

    print("[SUPERVISOR] All processes stopped.\n")
    _write_pid_map([])

def _write_pid_map(children: List[Dict]):
    os.makedirs(os.path.dirname(PID_MAP_PATH), exist_ok=True)
    pid_map = {}
    for ch in children:
        proc = ch.get("proc")
        pid = proc.pid if proc else None

        # Always write the "primary" key
        if ch.get("role") == "inference":
            primary_key = ch.get("inference_id", ch["name"])
        else:
            primary_key = ch["name"]

        pid_map[primary_key] = {
            "pid": pid,
            "role": ch.get("role"),
            "name": ch["name"],
            "model_type": ch.get("model_type"),
            "consumer": ch.get("consumer")
        }

        if ch.get("role") == "inference":
            consumer = ch.get("consumer")
            if consumer:
                pid_map[consumer] = {
                    "pid": pid,
                    "role": ch.get("role"),
                    "name": ch["name"],
                    "model_type": ch.get("model_type"),
                    "consumer": consumer
                }

    with open(PID_MAP_PATH, "w", encoding="utf-8") as f:
        json.dump(pid_map, f, indent=2)


def _health_check(children: List[Dict], min_restart_interval_s: float = 3.0, max_restarts_per_5min: int = 10):
    changed = False
    now = time.time()
    for ch in children:
        proc: subprocess.Popen = ch["proc"]
        if proc.poll() is None:
            continue

        if now - ch["last_start_ts"] < min_restart_interval_s:
            continue

        if ch["restart_count"] >= max_restarts_per_5min and (now - ch["last_start_ts"]) < 300:
            continue

        try:
            inference_id = ch.get("inference_id", "")
            if inference_id:
                print(f"[SUPERVISOR] Restarting {inference_id} (PID was {proc.pid})")
            else:
                print(f"[SUPERVISOR] Restarting {ch['name']} (PID was {proc.pid})")

            newp = _spawn(ch["cmd"], ch["name"])
            ch["proc"] = newp
            ch["restart_count"] += 1
            ch["last_start_ts"] = now

            if inference_id:
                print(f"[SUPERVISOR] Restarted {inference_id} with PID {newp.pid}")
            else:
                print(f"[SUPERVISOR] Restarted {ch['name']} with PID {newp.pid}")

            changed = True
        except Exception as e:
            print(f"[SUPERVISOR] Failed to restart {ch['name']}: {e}")

    if changed:
        _write_pid_map(children)

def _load_local_desired(path: str) -> Dict:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)

def main():
    ap = argparse.ArgumentParser(description="Supervisor - Unified Inference Per Model Type")
    ap.add_argument("--api-base", help="e.g., https://api.yourdomain.com")
    ap.add_argument("--agent-id", help="unique id for this node")
    ap.add_argument("--desired", help="(dev) path to local desired_state.json")
    ap.add_argument("--poll-sec", type=int, default=20)
    ap.add_argument("--max-cams-per-capture", type=int, default=64)
    ap.add_argument("--replicas", type=int, default=1, help="Replicas per model type")
    ap.add_argument("--monitoring-dir", default="./monitoring", help="Directory for monitoring logs")
    args = ap.parse_args()

    if not args.api_base and not args.desired:
        raise SystemExit("Provide either --api-base/--agent-id (API mode) or --desired (file mode)")

    os.makedirs(CFG_DIR, exist_ok=True)
    os.makedirs(args.monitoring_dir, exist_ok=True)

    org_id = os.getenv("ORG_ID")

    fetcher = DesiredFetcher(args.api_base, args.agent_id, org_id) if args.api_base else None
    print ("[Pranave] fetcher", fetcher)
    current_sig: Optional[str] = None
    children: List[Dict] = []

    stop_flag = {"v": False}
    def _sig(*_):
        stop_flag["v"] = True
    signal.signal(signal.SIGINT, _sig)
    signal.signal(signal.SIGTERM, _sig)

    print(f"\n[SUPERVISOR] Starting with replicas={args.replicas} monitoring_dir={args.monitoring_dir}")

    while not stop_flag["v"]:
        try:
            desired = None

            if fetcher:
                got = fetcher.fetch()
                if got is not None:
                    desired = got
                print ("[Pranave] desired", fetcher)
            else:
                desired = _load_local_desired(args.desired)

            if desired is not None:
                sig = compute_signature(desired)
                if sig != current_sig:
                    print(f"[SUPERVISOR] Configuration changed, restarting services...")
                    stop_children(children)

                    cap_cfgs, model_configs, pub_cfg, monitor_cfg = build_configs(
                        desired, CFG_DIR, args.max_cams_per_capture, args.monitoring_dir
                    )
                    children = start_children(
                        cap_cfgs, model_configs, pub_cfg, monitor_cfg, args.replicas,
                        args.monitoring_dir, org_id, desired["redis_url"]
                    )
                    current_sig = sig
                    print(f"[SUPERVISOR] Started {len(children)} total services")

            if children:
                _health_check(children)

            time.sleep(max(1, args.poll_sec if fetcher else 3))

        except KeyboardInterrupt:
            break
        except Exception as e:
            print(f"[SUPERVISOR] Error: {e}")

            # In file mode, fall back only to the file the operator selected.
            # Falling back to config/desired_state.json here can silently start
            # unrelated cameras when the local Redis service is unavailable.
            local_desired_path = args.desired
            if local_desired_path and os.path.exists(local_desired_path):
                try:
                    print(f"[SUPERVISOR] Attempting to load from local file: {local_desired_path}")
                    with open(local_desired_path, "r", encoding="utf-8") as f:
                        cached = json.load(f)
                    print(f"[SUPERVISOR] Successfully loaded from local file")
                except Exception as load_err:
                    print(f"[SUPERVISOR] Failed to load local file: {load_err}")
                    cached = None
            elif fetcher:
                cached = fetcher.load_cached()
            else:
                cached = None

            if cached:
                print(f"[SUPERVISOR] Fallback: Using cached desired state")
                sig = compute_signature(cached)
                needs_rebuild = False
                if sig != current_sig:
                    needs_rebuild = True
                    print(f"[SUPERVISOR] Signature changed: rebuilding")
                elif children and any(ch.get("proc") and ch["proc"].poll() is not None for ch in children):
                    needs_rebuild = True
                    print(f"[SUPERVISOR] Detected crashed child process: fallback rebuild initiated")

                if needs_rebuild:
                    print(f"[SUPERVISOR] Stopping existing children for fallback recovery...")
                    stop_children(children)

                    try:
                        cap_cfgs, model_configs, pub_cfg, monitor_cfg = build_configs(
                            cached, CFG_DIR, args.max_cams_per_capture, args.monitoring_dir
                        )
                        children = start_children(
                            cap_cfgs, model_configs, pub_cfg, monitor_cfg, args.replicas,
                            args.monitoring_dir, org_id, cached["redis_url"]
                        )
                        current_sig = sig
                        print(f"[SUPERVISOR] Fallback recovery complete: {len(children)} services restarted")
                    except Exception as rebuild_err:
                        print(f"[SUPERVISOR] Fallback rebuild failed: {rebuild_err}")
            else:
                print(f"[SUPERVISOR] WARNING: No cached desired state available for fallback")
            time.sleep(3)

    print("[SUPERVISOR] Shutting down all services...")
    stop_children(children)
    print("[SUPERVISOR] Shutdown complete")

if __name__ == "__main__":
    main()
