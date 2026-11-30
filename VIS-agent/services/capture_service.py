import argparse, time, threading, signal, json, hashlib
import os
import cv2, numpy as np
from typing import List, Dict
from pathlib import Path
from visai_common.schemas import FrameMeta
from visai_common.shm_ring import ShmRing
from visai_common.bus import Bus
from visai_common.logging_setup import setup_logger
from visai_common.profiler import get_global_profiler
from monitoring.camera_heartbeat import CameraHeartbeat
from visai_common.camera_tampering_detection import CameraTamperingDetector
from monitoring.system_monitor import SystemMonitor
import av
import zlib

av.logging.set_level(av.logging.PANIC)


def open_capture(rtsp: str, logger):
    if rtsp.startswith("mock://"):
        return None, None

    opts = {
        "rtsp_transport": "tcp",
        "stimeout": "5000000",
        "max_delay": "500000",
    }

    backoff = 0.5
    while True:
        try:
            container = av.open(rtsp, options=opts)
            stream = container.streams.video[0]
            stream.thread_type = "AUTO"
            logger.info(f"[capture] opened (pyav/tcp) {rtsp}")
            return container, stream
        except Exception as e:
            logger.warning(f"[capture] open failed (pyav) for {rtsp}: {e}, retry in {backoff:.1f}s")
            time.sleep(backoff)
            backoff = min(10.0, backoff * 2.0)


def av_bgr_generator(container, stream):
    for packet in container.demux(stream):
        if packet is None:
            continue
        for frame in packet.decode():
            yield frame


def mock_frames(cam_id: str, shape: tuple[int, int, int]):
    H, W, _ = shape
    t = 0
    while True:
        img = np.zeros(shape, dtype=np.uint8)
        color = (int((t * 3) % 255), int((t * 5) % 255), int((t * 7) % 255))
        cv2.rectangle(img, (30, 30), (W - 30, H - 30), color, 6)
        cv2.putText(img, f"{cam_id} t={t}", (40, H // 2), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)
        yield img
        t += 1
        time.sleep(1 / 12.0)


def cam_thread(tenant: str, cam_id: str, rtsp: str, target_h: int, slots: int,
               redis_url: str, models: List[Dict],
               logger, monitor, monitoring_dir: str):
    profiler = get_global_profiler().get_profiler("capture_service")
    bus = Bus(redis_url)
    heartbeat_manager = CameraHeartbeat(redis_url)

    frames_sent_since_heartbeat = 0
    last_heartbeat_time = time.time()

    capture_fps = float(os.getenv("CAPTURE_FPS", "12"))
    target_frame_time = 1.0 / max(1.0, capture_fps)

    # -------------------- FIX: stable replay + stop Redis trimming --------------------
    deterministic_capture = os.getenv("DETERMINISTIC_CAPTURE", "0") == "1"
    attendance_stream_maxlen = int(os.getenv("ATTENDANCE_STREAM_MAXLEN", "50000"))
    default_stream_maxlen = int(os.getenv("STREAM_MAXLEN", "2048"))

    # Deterministic mode uses decoded-frame sequence and a stride
    stride = 1
    dec_seq = 0
    # -------------------------------------------------------------------------------

    debug_capture = os.getenv("DEBUG_CAPTURE", "0") == "1"
    debug_every = int(os.getenv("DEBUG_EVERY", "60"))
    debug_save_dir = os.getenv("DEBUG_SAVE_DIR", "./_runtime_cfg/debug_frames")
    if debug_capture:
        Path(debug_save_dir).mkdir(parents=True, exist_ok=True)

    monitoring_path = Path(monitoring_dir) / "capture_service"
    monitoring_path.mkdir(parents=True, exist_ok=True)
    heartbeat_file = monitoring_path / f"heartbeat_{tenant}_{cam_id}.jsonl"

    def get_inference_pids_for_camera() -> List[int]:
        try:
            pid_map_path = "./_runtime_cfg/pids.json"
            if os.path.exists(pid_map_path):
                with open(pid_map_path, "r") as f:
                    pid_map = json.load(f)
                pids = []
                for _, info in pid_map.items():
                    if info.get("role") == "inference":
                        pid = info.get("pid")
                        if pid:
                            pids.append(pid)
                return pids
        except Exception as e:
            logger.warning(f"[capture] Could not read inference PIDs: {e}")
        return []

    has_attendance = any(m.get("type") == "attendance" for m in models)
    has_firesmoke = any(m.get("type") == "firesmoke" for m in models)
    model_type=[m.get("type") for m in models]
    logger.info(f"[Pranave] Has attendance: {has_attendance} model_type={model_type}")
    # UUID tenant/camera identifiers can exceed the POSIX shared-memory name
    # limit on macOS. Keep the IPC name short while retaining stable identity.
    shm_key = hashlib.sha256(f"{tenant}:{cam_id}".encode("utf-8")).hexdigest()[:16]
    shm_name = f"shm_{shm_key}"

    location = "Unknown"
    if has_attendance or has_firesmoke:
        try:
            config_key = f"cam_config:{tenant}:{cam_id}"
            cam_config = bus.get_value(config_key)
            if cam_config:
                location = cam_config.get("location", "Unknown")
            logger.info(f"[Pranave] cam_config: {cam_config}")
        except Exception as e:
            logger.warning(f"[capture] Could not fetch location from Redis: {e}")

    tampering_detector = CameraTamperingDetector(
        camera_id=cam_id,
        camera_name=f"{tenant}_{cam_id}",
        org_id=tenant,
        location=location,
        log_dir="./tampering_logs/logs",
        video_duration_sec=10.0,
        fps_capture=capture_fps,
    )

    decode_err_total = 0
    decode_err_streak = 0
    last_keyframe_seq = None

    if rtsp.startswith("mock://"):
        target_w = int(round(target_h * 16 / 9))
        shape = (target_h, target_w, 3)
        gen_img = mock_frames(cam_id, shape)
        container = None
        stream = None
        gen_av = None
        f0 = next(gen_img)
    else:
        container, stream = open_capture(rtsp, logger)
        gen_av = av_bgr_generator(container, stream)
        while True:
            try:
                f0_av = next(gen_av)
                f0 = f0_av.to_ndarray(format="bgr24")
                break
            except Exception as e:
                decode_err_total += 1
                decode_err_streak += 1
                logger.warning(f"[capture] initial decode failed: {e} (streak={decode_err_streak})")
                try:
                    container.close()
                except Exception:
                    pass
                container, stream = open_capture(rtsp, logger)
                gen_av = av_bgr_generator(container, stream)

        h0, w0 = f0.shape[:2]
        target_w = max(2, int(round(w0 * (target_h / float(h0)))))
        shape = (target_h, target_w, 3)

        # -------------------- FIX: deterministic stride from source fps --------------------
        if deterministic_capture:
            try:
                src_fps = float(stream.average_rate) if (stream is not None and stream.average_rate) else 0.0
            except Exception:
                src_fps = 0.0
            if src_fps and src_fps > 0:
                stride = max(1, int(round(src_fps / max(1.0, capture_fps))))
            logger.info(f"[capture] deterministic_capture=1 src_fps={src_fps:.3f} capture_fps={capture_fps:.3f} stride={stride}")
        # -------------------------------------------------------------------------------

    ring = ShmRing(shm_name, slots, shape, create=True)

    fr0 = cv2.resize(f0, (shape[1], shape[0]), interpolation=cv2.INTER_AREA)
    fr0 = np.ascontiguousarray(fr0)
    ring.write(0, fr0)

    seq = 1
    slot = 1
    logger.info(f"[capture] start {tenant}/{cam_id} -> shm={shm_name} shape={shape} has_attendance={has_attendance}")

    def _check_disconnection():
        while True:
            time.sleep(2)
            alert = tampering_detector.check_disconnection()
            if alert:
                logger.error(f"[TAMPERING] DISCONNECTION: {alert['details']}")

    threading.Thread(target=_check_disconnection, daemon=True).start()

    next_tick = time.monotonic()

    while True:
        loop_t0 = time.perf_counter()

        decode_ms = 0.0
        resize_ms = 0.0
        write_ms = 0.0

        if rtsp.startswith("mock://"):
            # Mock source: throttle here (no need to "drain")
            now_m = time.monotonic()
            sleep_s = next_tick - now_m
            if sleep_s > 0:
                time.sleep(sleep_s)
            next_tick = time.monotonic() + target_frame_time
            fr = next(gen_img)
        else:
            while True:
                try:
                    d0 = time.perf_counter()
                    av_frame = next(gen_av)
                    dec_seq += 1
                    decode_ms = (time.perf_counter() - d0) * 1000.0

                    # -------------------- FIX: deterministic vs realtime gating --------------------
                    if deterministic_capture:
                        # Stable subset of decoded frames -> repeatable runs
                        if stride > 1 and (dec_seq % stride) != 0:
                            continue
                    else:
                        # Original wall-clock sampling
                        now_m = time.monotonic()
                        if now_m < next_tick:
                            continue
                        next_tick = now_m + target_frame_time
                    # -------------------------------------------------------------------------------

                    if getattr(av_frame, "key_frame", False):
                        last_keyframe_seq = seq
                    fr_raw = av_frame.to_ndarray(format="bgr24")

                    decode_err_streak = 0
                    r0 = time.perf_counter()
                    fr = cv2.resize(fr_raw, (shape[1], shape[0]), interpolation=cv2.INTER_AREA)
                    resize_ms = (time.perf_counter() - r0) * 1000.0
                    break
                except StopIteration:
                    decode_err_total += 1
                    decode_err_streak += 1
                    logger.warning(f"[capture] decode StopIteration -> reconnect (streak={decode_err_streak})")
                except Exception as e:
                    decode_err_total += 1
                    decode_err_streak += 1
                    logger.warning(f"[capture] decode error: {e} (streak={decode_err_streak})")

                try:
                    container.close()
                except Exception:
                    pass
                container, stream = open_capture(rtsp, logger)
                gen_av = av_bgr_generator(container, stream)

                if decode_err_streak >= 20:
                    logger.error(f"[capture] too many decode errors (total={decode_err_total}), cooling down 1s")
                    time.sleep(1.0)
                    decode_err_streak = 0

        fr = np.ascontiguousarray(fr)

        w0 = time.perf_counter()
        verify_shm = os.getenv("DEBUG_SHM_VERIFY", "0") == "1"
        ring.write(slot, fr)
        DEBUG_SHM_VERIFY = os.getenv("DEBUG_SHM_VERIFY", "0") == "1"
        if DEBUG_SHM_VERIFY and debug_capture and (seq % debug_every == 0):
            try:
                rb = ring.read(slot).copy()
                crc_pre = zlib.crc32(fr.tobytes()) & 0xFFFFFFFF
                crc_rb  = zlib.crc32(rb.tobytes()) & 0xFFFFFFFF
                if crc_pre != crc_rb:
                    logger.error(
                        f"[DBG_SHM_CORRUPT] tenant={tenant} cam={cam_id} seq={seq} slot={slot} "
                        f"crc_pre={crc_pre:08x} crc_rb={crc_rb:08x}"
                    )
                    outdir = Path(debug_save_dir)
                    outdir.mkdir(parents=True, exist_ok=True)
                    cv2.imwrite(str(outdir / f"cap_pre_{tenant}_{cam_id}_{seq}.jpg"), fr)
                    cv2.imwrite(str(outdir / f"cap_rb_{tenant}_{cam_id}_{seq}.jpg"), rb)
            except Exception as e:
                logger.error(f"[DBG_SHM_CORRUPT] verify error: {e}")
        if verify_shm and (seq % debug_every == 0):
            rb = ring.read(slot)
            crc_w = zlib.crc32(fr.tobytes()) & 0xFFFFFFFF
            crc_rb = zlib.crc32(rb.tobytes()) & 0xFFFFFFFF
            if crc_w != crc_rb:
                logger.error(f"[DBG_SHM] MISMATCH seq={seq} slot={slot} crc_write={crc_w:08x} crc_readback={crc_rb:08x} "
                            f"shape={rb.shape} dtype={rb.dtype} contig={rb.flags['C_CONTIGUOUS']}")
        write_ms = (time.perf_counter() - w0) * 1000.0

        monitor.record_frame()
        frames_sent_since_heartbeat += 1

        tampering_alerts = tampering_detector.check_frame(fr)
        if tampering_alerts:
            for alert in tampering_alerts:
                logger.warning(f"[TAMPERING] OBSTRUCTION: {alert['details']}")

        meta = FrameMeta(
            tenant=tenant,
            cam_id=cam_id,
            seq=seq,
            shm_name=shm_name,
            slots=slots,
            slot=slot,
            shape=shape,
            dtype=str(fr.dtype),
            t_monotonic=time.monotonic(),
            t_utc=time.time(),
        ).model_dump()

        for model in models:
            model_type = model.get("type", "unknown")
            # -------------------- FIX: stop dropping attendance frames --------------------
            if model_type == "attendance":
                bus.xadd("frames.attendance", meta, maxlen=attendance_stream_maxlen)
            elif model_type == "firesmoke":
                bus.xadd("frames.firesmoke", meta, maxlen=default_stream_maxlen)
            else:
                stream_name = f"frames.{tenant}.{cam_id}.{model_type}"
                bus.xadd(stream_name, meta, maxlen=default_stream_maxlen)
            # ---------------------------------------------------------------------------

        now = time.time()
        if now - last_heartbeat_time >= heartbeat_manager.heartbeat_interval:
            inference_pids = get_inference_pids_for_camera()
            heartbeat = heartbeat_manager.send_heartbeat(
                tenant=tenant,
                cam_id=cam_id,
                frames_sent=frames_sent_since_heartbeat,
                status="running",
                inference_pids=inference_pids,
            )
            logger.info(f"[Pranave] heartbeat: {heartbeat}")
            heartbeat_manager.store_heartbeat_status(tenant, cam_id, heartbeat)

            try:
                log_record = {
                    "timestamp": now,
                    "camera_id": cam_id,
                    "tenant": tenant,
                    "frames_sent": frames_sent_since_heartbeat,
                    "status": "running",
                    "inference_pids": inference_pids,
                    "num_inference_workers": len(inference_pids),
                }
                with open(heartbeat_file, "a") as f:
                    f.write(json.dumps(log_record) + "\n")
            except Exception as e:
                logger.error(f"[capture] Error writing heartbeat log: {e}")

            logger.info(
                f"[capture] Heartbeat: {cam_id} sent {frames_sent_since_heartbeat} frames to {len(inference_pids)} inference workers | PIDs: {inference_pids}"
            )
            frames_sent_since_heartbeat = 0
            last_heartbeat_time = now

        if debug_capture and (seq % debug_every == 0):
            crc = zlib.crc32(fr.tobytes()) & 0xFFFFFFFF
            kfd = None if last_keyframe_seq is None else (seq - last_keyframe_seq)
            loop_ms = (time.perf_counter() - loop_t0) * 1000.0
            logger.warning(
                f"[DBG_CAP] seq={seq} slot={slot} shape={shape} dtype={fr.dtype} contig={fr.flags['C_CONTIGUOUS']} "
                f"crc32={crc:08x} decode_ms={decode_ms:.2f} resize_ms={resize_ms:.2f} write_ms={write_ms:.2f} "
                f"loop_ms={loop_ms:.2f} dec_err_total={decode_err_total} keyframe_dist={kfd}"
            )
            try:
                outp = Path(debug_save_dir) / f"cap_pre_{tenant}_{cam_id}_{seq}.jpg"
                cv2.imwrite(str(outp), fr)
            except Exception as e:
                logger.warning(f"[DBG_CAP] failed to write debug frame: {e}")

        profiler.record(latency_ms=(time.perf_counter() - loop_t0) * 1000.0, event_type="frame_processed")

        seq += 1
        slot = (slot + 1) % slots


def main():
    ap = argparse.ArgumentParser(description="Capture Service")
    ap.add_argument(
        "--config",
        required=True,
        help="JSON {redis_url, cams:[{tenant,cam_id,rtsp,target_h,slots,models:[]}], shard_id}",
    )
    ap.add_argument("--monitoring-dir", default="./monitoring", help="Directory for monitoring logs")
    args = ap.parse_args()

    with open(args.config, "r") as f:
        cfg = json.load(f)

    logger = setup_logger("capture_service", f"shard_{cfg.get('shard_id','0')}")
    monitor = SystemMonitor("capture_service", cfg["redis_url"])
    profiler = get_global_profiler().get_profiler("capture_service")
    profiler.periodic_dump(interval_sec=30)

    threads: List[threading.Thread] = []
    stop = {"flag": False}

    def _sig(*_):
        stop["flag"] = True
        get_global_profiler().dump_all()

    signal.signal(signal.SIGINT, _sig)
    signal.signal(signal.SIGTERM, _sig)

    for c in cfg["cams"]:
        t = threading.Thread(
            target=cam_thread,
            kwargs=dict(
                tenant=c["tenant"],
                cam_id=c["cam_id"],
                rtsp=c["rtsp"],
                target_h=c.get("target_h", 720),
                slots=c.get("slots", 8),
                redis_url=cfg["redis_url"],
                models=c.get("models", []),
                logger=logger,
                monitor=monitor,
                monitoring_dir=args.monitoring_dir,
            ),
            daemon=True,
        )
        t.start()
        threads.append(t)

    logger.info(f"[capture_service] started {len(threads)} cameras on this shard")

    while not stop["flag"]:
        time.sleep(1)


if __name__ == "__main__":
    main()
