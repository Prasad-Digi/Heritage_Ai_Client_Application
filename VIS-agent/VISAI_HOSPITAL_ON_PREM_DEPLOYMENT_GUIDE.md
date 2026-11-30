# VIS AI Hospital On-Premises Deployment Guide

**Audience:** Hospital IT, backend administrators, and VIS AI deployment engineers  
**Scope:** Deploying the VIS AI agent on a hospital server connected to hospital cameras

## 12. Deploy the agent on a hospital server

This section describes an on-premises deployment where the cameras and agent server are on the hospital network. The same agent can send events to a cloud backend if the hospital network permits secure outbound access. Use the hospital's approved network, data-handling, and security procedures.

### 12.1 Choose the application and API addresses

The hospital may provide an application address such as `https://visai.hospital.example` and a separate API address such as `https://api.hospital.example`. These addresses require hospital DNS, HTTPS certificates, and routing to the backend. The agent needs the backend API and WebSocket addresses; it does not need its own public website address. The agent server must be able to reach each camera's RTSP stream over the hospital network.

Ask hospital IT or the backend owner for:

- The production API base URL and WebSocket URL.
- The organization ID and an agent API key provisioned for that organization.
- The Redis address reachable from the agent server.
- The category IDs required by the enabled models.
- The camera records and model configuration that the backend will return to the agent.
- The production upload route and evidence storage method.

Do not reuse the local test organization, API key, camera IDs, sample videos, or local URLs. Store production secrets in a protected server-side `.env` or approved secrets manager; do not commit them to Git or include them in screenshots.

### 12.2 Prepare the hospital server and network

1. Provision a supported Linux server or VM on the hospital network, with CPU/GPU, memory, and disk capacity sized for the selected number of camera streams and models.
2. Install the operating-system libraries and Python dependencies required by this agent version. Create its virtual environment and install the pinned packages from `requirements.txt`.
3. Arrange a persistent Redis service and set `REDIS_URL` to the address the agent can reach.
4. Confirm that the server can reach the backend API, WebSocket, Redis, and each camera RTSP stream. Test RTSP access from this server, not from a developer laptop.
5. Ask hospital IT to configure firewall rules, DNS, HTTPS, monitoring, backups, log retention, and a service manager such as `systemd` or the hospital's container platform.

If the agent runs in a cloud network while the cameras remain inside the hospital, a secured route such as a site-to-site VPN is required. Private RTSP addresses are not reachable from cloud servers by default.

### 12.3 Install only the approved model assets and enrollments

Copy the version-approved model weights required by the hospital's enabled use cases to the agent server. Examples in this repository include `models/fire_smoke.onnx`, `models/count.onnx`, and `models/osnet_ain_ms_d_m.pth.tar`; use only the files required by the provisioned camera configuration. The attendance implementation also needs its InsightFace `buffalo_l` weights/cache available on the server. For an offline server, arrange an approved way to provision those weights before startup.

For face attendance, create protected folders on persistent storage using the exact employee codes and place only approved enrollment photos in them, for example:

```text
models/train/
  HOSPITAL_EMPLOYEE_CODE/
    approved_face.jpg
```

The folder and database paths configured for attendance must exist on the agent server and be writable where the generated database is stored. Employee photos and face embeddings are sensitive personal data; restrict access and follow the hospital's retention and deletion policy. The current user UI has no face-photo enrollment control, so the deployment owner must define and authorize the process for adding, updating, and removing these files.

Do not copy the entire developer `models` directory blindly. It contains local sample images and multiple employee database pickle files. Copy only approved model weights and the hospital's authorized enrollment data. Review every existing `.pkl` with the project owner before using or deleting it.

### 12.4 Understand which pickle database is created

The attendance worker reads the database path configured for that camera. If that configured file already exists, it loads it and merges employees found in the configured training folders. If the configured file does not exist, it starts with an empty database (or with a base database only when `base_db_path` is explicitly configured), processes readable face photos in the training folders, and writes a pickle database at the configured writable `db_path`.

Therefore, deleting every `.pkl` file does **not** recreate every pickle or restore any employees that existed only in those files. At most, the attendance worker creates the one configured output database from the available training photos, plus a configured base database if present. Any employee absent from both sources will not be enrolled. Preserve a backup and confirm the configured paths before removing a database. The local test configuration has a separate local output database; production must use its own explicitly configured persistent path.

### 12.5 Configure API mode and evidence storage

For API mode, create the server's production `.env` with the hospital-provided values. Variable names used by this agent include `HERITAGE_API_BASE`, `HERITAGE_BASE_URL`, `WS_ENABLED`, `WS_URL`, `ORG_ID`, `HERITAGE_API_KEY`, `REDIS_URL`, and the category IDs for enabled use cases. The API base URL and evidence/WebSocket URLs may be different; obtain each from the backend owner. Do not use `127.0.0.1` unless the corresponding service runs on the agent server.

The local test agent currently uploads evidence through the backend's local-upload route. Evidence is saved on the backend server's disk and is not automatically sent to S3. The backend may also have a separate S3 upload route configured, but using S3 in production requires the agent's selected upload route, backend authentication, bucket configuration, and returned evidence URL to work together.

Choose one approved evidence destination with the backend owner:

- **Backend local disk:** configure persistent storage on the backend and a browser-accessible evidence URL. Back up the files and ensure backend redeployments do not erase them.
- **S3:** obtain the bucket name, region, and an IAM role or credentials through the approved secret process. The backend must configure the upload route and permissions, and the evidence URL or signed-URL flow must be accessible to the UI. Validate that the agent's authentication is accepted by that route.

S3 is not required for video inference itself. It is required only if the hospital's approved evidence-storage design uses S3.

### 12.6 Start and verify the deployed agent

1. Ask the backend owner to confirm that the hospital cameras are online under the correct organization and that their RTSP paths and model settings are populated in the camera data returned to the agent.
2. Confirm the model paths, attendance training directory, writable database path, Redis URL, API URL, and WebSocket URL on the server.
3. From the agent repository root, start API mode with:

```bash
./restart.sh
```

`restart.sh` uses `HERITAGE_API_BASE` and obtains camera configuration from the backend. `run_local_test.sh` instead loads `config/local_test_state.json` and is for local testing only.

4. Check logs for successful API camera sync, Redis connection, RTSP frame reads, model initialization, WebSocket connection, and event/evidence upload results.
5. Begin with one camera and one model. Confirm the event and its evidence are visible in the UI before adding the remaining cameras and models.
6. Configure the agent to run as a managed service, then verify that it restarts after a planned server reboot.

---

## Workflow at a glance

**Admin setup:** create role → create department → create employee/user → create shift and assign it → add camera metadata → configure camera stream/model on the agent → add face photo under the employee-code folder → restart agent.

**Attendance:** camera frame → face match → ENTRY or EXIT event → People Tracking logs → shift closes → one-hour wait → daily report → People Tracking Summary and reports.

**Incident:** detection → incident created under camera organization/category → Stage 1 owner acknowledges → Stage 2 investigates → Stage 3 resolves → Stage 4 closes → evidence and comments remain with incident when uploads succeeded.

