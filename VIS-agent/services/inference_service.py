# services/inference_service.py
import argparse
import json
import random
import time

from visai_common.bus import Bus, stream_dets, stream_incidents
from visai_common.logging_setup import setup_logger
from visai_common.schemas import Detection, DetectionsMsg, FrameMeta, IncidentMsg, ModelDef
from visai_common.shm_ring import ShmRing

try:
    import onnxruntime as ort
    HAS_ORT = True
except Exception:
    HAS_ORT = False


def main():
    ap = argparse.ArgumentParser(description="Inference Service (consumer group; multi-stream)")
    ap.add_argument("--config", required=True, help='JSON {redis_url, model:{...}, streams:[...], group}')
    ap.add_argument("--consumer", default=None, help="optional consumer name")
    args = ap.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    model = ModelDef(**cfg["model"])
    logger = setup_logger("inference_service", model.id)
    logger.info("[inference] config path={}", args.config)

    bus = Bus(cfg["redis_url"])
    streams = list(cfg["streams"])
    if not streams:
        logger.error("[inference] No input streams in config; nothing to do.")
        return

    group = cfg.get("group", f"g_{model.id}")
    consumer = args.consumer or f"c_{model.id}_{int(time.time())}_{random.randint(1000,9999)}"

    # Ensure consumer group exists
    for s in streams:
        bus.xgroup_create(s, group)

    # Optional ONNX Runtime session
    sess = None
    if model.engine == "onnx":
        if not HAS_ORT:
            logger.error("[inference] engine=onnx but onnxruntime not installed")
            return
        providers = [("CUDAExecutionProvider", {"cudnn_conv_algo_search": "DEFAULT"}), "CPUExecutionProvider"]
        sess = ort.InferenceSession(model.onnx_path, providers=providers)
        logger.info("[inference] ONNX session created with providers={}", sess.get_providers())
    else:
        logger.info("[inference] Using dummy engine (synthetic detections)")

    shm_cache = {}                      # key: (name, slots, shape) -> ShmRing
    last_emit = {lbl: 0.0 for lbl in model.labels}  # per-class cooldown

    # Target FPS throttle (approximate by seq skipping; capture runs ~12 FPS)
    capture_fps = 12.0
    step = max(1, int(round(capture_fps / max(1e-6, model.target_fps))))
    logger.info("[inference] Throttle step={}, capture_fps~{}, target_fps={}", step, capture_fps, model.target_fps)

    def handler(_stream, _id, payload: dict):
        nonlocal last_emit
        meta = FrameMeta(**payload)

        # Throttle per camera by sequence number
        if (meta.seq % step) != 0:
            return

        # Attach to SHM ring (cached)
        key = (meta.shm_name, meta.slots, meta.shape)
        ring = shm_cache.get(key)
        if ring is None:
            ring = ShmRing(meta.shm_name, meta.slots, meta.shape, create=False)
            shm_cache[key] = ring
            logger.info("[inference] attached SHM {} slots={} shape={}", meta.shm_name, meta.slots, meta.shape)

        frame = ring.read(meta.slot)  # zero-copy view

        dets = []
        if model.engine == "dummy":
            # Emit a synthetic box every ~30 frames
            if (meta.seq % 30) == 0:
                H, W, _ = meta.shape
                x1 = random.randint(0, max(1, W // 2))
                y1 = random.randint(0, max(1, H // 2))
                x2 = min(W - 1, x1 + random.randint(max(1, W // 10), max(2, W // 3)))
                y2 = min(H - 1, y1 + random.randint(max(1, H // 10), max(2, H // 3)))
                dets.append(Detection(cls="fire", conf=0.9, bbox=(float(x1), float(y1), float(x2), float(y2))))
        else:
            # TODO: real preprocess -> sess.run(...) -> postprocess to produce 'dets'
            pass

        if dets:
            # Publish detections
            msg = DetectionsMsg(tenant=meta.tenant, cam_id=meta.cam_id, seq=meta.seq, model_id=model.id, dets=dets)
            bus.xadd(stream_dets(meta.tenant, meta.cam_id), msg.model_dump(), maxlen=2048)

            # Incident with per-class cooldown
            now = time.monotonic()
            for d in dets:
                if now - last_emit.get(d.cls, 0.0) >= model.cooldown_s:
                    last_emit[d.cls] = now
                    inc = IncidentMsg(
                        tenant=meta.tenant,
                        cam_id=meta.cam_id,
                        kind=d.cls,
                        score=d.conf,
                        seq=meta.seq,
                        t_event=time.time(),
                        bbox=d.bbox,
                    )
                    bus.xadd(stream_incidents(meta.tenant, meta.cam_id), inc.model_dump(), maxlen=2048)

    logger.info("[inference] model={} group={} consumer={} streams={}", model.id, group, consumer, len(streams))
    while True:
        bus.xreadgroup_loop(group, consumer, streams, handler, block_ms=200)


if __name__ == "__main__":
    main()
