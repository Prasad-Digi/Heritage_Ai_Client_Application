import subprocess, sys, time, json, os, signal, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]

def test_supervisor_file_reload():
    desired_path = ROOT / "config" / "desired_state.json"
    # ensure preview dir clean
    prev = ROOT / "_preview"
    if prev.exists():
        for p in prev.glob("*.mp4"):
            try: p.unlink()
            except: pass
    sup = subprocess.Popen([sys.executable, "-m", "control.supervisor_service",
                            "--desired", str(desired_path),
                            "--max-cams-per-capture", "2",
                            "--model-id", "firesmoke",
                            "--replicas", "1",
                            "--poll-sec", "3"], cwd=str(ROOT))
    try:
        # wait for initial preview file
        t0 = time.time()
        first_ok = False
        while time.time() - t0 < 40:
            files = list(prev.glob("HOSP_A_C-101_preview.mp4"))
            if files:
                sz = files[0].stat().st_size
                time.sleep(2)
                if files[0].stat().st_size > sz:
                    first_ok = True
                    break
            time.sleep(1)
        assert first_ok, "Initial preview not created"

        # now modify desired to add another camera C-103 and update file mtime
        desired = json.load(open(desired_path,"r"))
        desired["tenants"][0]["cameras"].append({
            "id": "C-103", "rtsp": "mock://C-103", "target_h": 720, "slots": 8, "models": [{"id":"firesmoke"}]
        })
        with open(desired_path,"w") as f: json.dump(desired, f)
        os.utime(desired_path, None)

        # wait for C-103 preview to appear after supervisor restarts services
        t1 = time.time()
        ok = False
        while time.time() - t1 < 60:
            files = list(prev.glob("HOSP_A_C-103_preview.mp4"))
            if files:
                sz = files[0].stat().st_size
                time.sleep(2)
                if files[0].stat().st_size > sz:
                    ok = True; break
            time.sleep(1)
        assert ok, "Reload did not produce preview for new camera"
    finally:
        if os.name == "nt":
            sup.send_signal(signal.CTRL_C_EVENT)
        else:
            sup.send_signal(signal.SIGINT)
        try: sup.wait(timeout=5)
        except: sup.kill()
