# VIS-AI Hospital Setup & Configuration Guide

**Engineering runbook · Version 1.0 · Generated 22 October 2026**

This guide describes the setup supported by the checked out VIS-agent, VIS-backend, and VIS-UI source on 22 October 2026. It is a code-based guide, not a statement that every use case is production-ready. Read the **Current gaps** and **Go-live checks** before enabling a camera.

> **Configuration warning**  The repository contains local test and developer configuration. Do not copy `.env`, `config/local_test_state.json`, `_runtime_cfg`, local database files, evidence, or credentials into a hospital deployment. Use hospital-approved service settings and the exact model artifacts approved for release.

## Contents

1. [Purpose and current scope](#1-purpose-and-current-scope)
2. [How the system is wired](#2-how-the-system-is-wired)
3. [Prerequisites and environment](#3-prerequisites-and-environment)
4. [Set up the backend database](#4-set-up-the-backend-database)
5. [Create the hospital organization and admin](#5-create-the-hospital-organization-and-admin)
6. [Roles, users, and branch setup](#6-roles-users-and-branch-setup)
7. [Create and configure cameras](#7-create-and-configure-cameras)
8. [Configure Fire and Smoke](#8-configure-fire-and-smoke)
9. [Configure Headcount in MongoDB](#9-configure-headcount-in-mongodb)
10. [Camera tampering, disconnection, and recovery](#10-camera-tampering-disconnection-and-recovery)
11. [Configuration inventory](#11-configuration-inventory)
12. [End-to-end validation](#12-end-to-end-validation)
13. [Troubleshooting](#13-troubleshooting)
14. [Security, backup, and rollback](#14-security-backup-and-rollback)
15. [Known gaps and implementation work](#15-known-gaps-and-implementation-work)
16. [Source reference index](#16-source-reference-index)
17. [Hospital go-live checklist](#17-hospital-go-live-checklist)

## 1. Purpose and current scope

Use this runbook to prepare an organization, branch, and camera for these agent features:

- **Fire and Smoke Detection** — ONNX model and camera-level settings.
- **Headcount Detection** — ONNX detector, optional OSNet ReID weights, and a MongoDB camera configuration.
- **Camera Tampering** — agent-side checks for a missing frame stream and a sustained near-black image. It does not load a separate tampering model.

The review covered the current VIS-agent checkout plus the sibling `VIS-backend` and `VIS-UI` folders available on this machine. This guide is organized around the operator workflow: use the UI where it has a setting, use Postman for camera settings the UI omits, and use MongoDB for Headcount because the current camera API validator does not accept it. The UI currently points to `http://localhost:4000` in `VIS-UI/src/utils/endpoints.js`; change that deployment setting and rebuild the UI before serving it to a hospital. The agent and backend must be configured for the same hospital organization and reachable services.

### Operator workflow at a glance

| Setup task | Where to do it today | What is missing from the UI |
|---|---|---|
| Create hospital and first admin | Postman onboarding request, then Postman login | No verified end-to-end organization provisioning screen in the inspected UI. |
| Create branch | UI: Administration → Branch; Postman is also supported | Nothing essential for basic branch creation. |
| Create camera and assign branch | UI: Cameras → Add Camera; select the existing branch name | UI does not build or save the RTSP `cameraPath`. |
| Add RTSP path and Fire/Smoke options | Postman camera update | UI has no camera stream-path or model-settings controls. |
| Add Headcount settings | Direct MongoDB update to the camera document | No UI control and current camera API validation rejects/strips `headCount`. |
| Change Fire/Smoke hardcoded worker behavior | Agent code change in `control/api_client.py`, then deploy/restart the agent | These detection/filter controls are not exposed in UI; some are not accepted by Postman. |
| Change tampering timers | Agent code change in `visai_common/camera_tampering_detection.py` / capture code, then deploy/restart | No camera-specific UI, Postman, or environment setting for these timers. |

### Key implementation facts

| Area | Verified behavior |
|---|---|
| Organization onboarding | `POST /v1/auth/new-org` creates the organization, Admin role, SECURITY department, initial user, and default categories in one transaction. |
| Branch | Created using `POST /v1/branches`; camera records store the branch **name**, resolved against the authenticated user’s organization. |
| Camera UI | Add/Edit forms expose branch, metadata, IP, RTSP port, credentials, and tags. They do not expose `cameraPath`, Fire/Smoke, Headcount, or camera access policy. |
| Fire/Smoke | Camera API create/update validators accept `fireSmoke`, including labels `fire`, `default`, `smoke`. Agent inference requires `fire` and `smoke`; `default` is an alignment class and is not emitted as an incident. |
| Headcount | Camera Mongoose schema contains `headCount`; camera create/update Joi validators do not. Configure it directly in the camera document in MongoDB, then restart/reload the agent. There is also an agent field-name mismatch described in Section 9. |
| Tampering | Thresholds are hard-coded in the agent. Current values: no frames for over 5 seconds; sustained black-screen test uses a 2-second target with a minimum 24-frame window. |
| Camera discovery | Agent API mode calls `GET /v1/cameras/cam-info` with the `apikey` header, selects online cameras matching `ORG_ID`, then writes model/camera configuration into its runtime files and Redis streams. |

## 2. How the system is wired

```text
VIS-UI ── authenticated REST ──> VIS-backend ──> MongoDB
                                   │
                                   ├── camera config API (apikey) <── VIS-agent supervisor
                                   └── WebSocket events/evidence <── capture and inference workers

VIS-agent camera capture ──frames──> Redis ──> inference workers ──events──> backend
```

The backend uses `MONGODB_URL` for its MongoDB connection. The agent does **not** connect to MongoDB: it polls the backend camera-info endpoint, and uses Redis for frame/event transport. `HERITAGE_API_BASE`, `HERITAGE_API_KEY`, and `ORG_ID` identify the backend and organization; `REDIS_URL` identifies the agent’s Redis service. `WS_URL` is a separate event/evidence WebSocket address.

Production/API mode is started by `restart.sh`, which launches `control.supervisor_service` with `--api-base`. Local-file mode is started by `run_local_test.sh`, which passes `config/local_test_state.json` as `--desired`; it is not the hospital camera source. Do not use the local launcher for hospital cameras.

The agent polls every 20 seconds when launched by the checked-in `restart.sh`. A changed desired configuration causes the supervisor to regenerate runtime configuration and restart managed child services. Camera discovery only includes records whose `status` is `online`.

## 3. Prerequisites and environment

Collect these values from the customer/platform owners before setup:

| Required input | Used by |
|---|---|
| Hospital organization name and prefix; admin name, email, initial password, employee code | Backend onboarding request |
| Backend service URL, WebSocket URL, hospital organization API key and organization ID | Agent `.env` / secret store |
| MongoDB connection string and database backup/restore procedure | Backend `.env` |
| Redis endpoint reachable from the agent | Agent `.env` |
| Camera IP, RTSP port, stream path, username/password, branch, floor/block/location | Camera record and agent capture |
| Category IDs for Fire, Smoke, Obstruction, and Disconnection | Agent environment; confirm IDs belong to this hospital |
| Approved model files and release/version manifest | Agent host |
| Agent CPU/GPU, OS, disk, and network access to each camera | Customer IT/deployment owner |

### Files needed by the current agent

The checked out `models/` directory contains `count.onnx`, `fire_smoke.onnx`, and `osnet_ain_ms_d_m.pth.tar`, among other files. For the reviewed implementation:

- Headcount detector: `models/count.onnx` (or another path, subject to the API-to-agent key mismatch in Section 9).
- Headcount appearance ReID: `models/osnet_ain_ms_d_m.pth.tar`; if absent or unavailable the service falls back to tracking/other configured ID generation.
- Fire/Smoke: `models/fire_smoke.onnx`.
- Camera tampering: no model file; implemented by `visai_common/camera_tampering_detection.py`.

Copy approved artifacts to the agent host and configure absolute paths that exist **on that agent host**. A path on the developer’s Mac is not valid on a Linux server. Attendance, if separately enabled, uses InsightFace/ONNX model dependencies plus the configured face database and enrollment directory; it is not one of the three use cases covered here.

### Service and network prerequisites

- Backend: Node.js 20 or newer according to `VIS-backend/package.json`.
- Agent: install the pinned/approved Python dependencies from `requirements.txt` in a supported virtual environment.
- MongoDB: reachable from backend; Redis: reachable from agent processes.
- Cameras: RTSP reachable from the agent host, including routing/VPN/firewall rules and authorized credentials.
- Frontend: set its API host to the deployed backend URL and rebuild. Current `HOSTNAME` is a source constant (`VIS-UI/src/utils/endpoints.js:72`).
- WebSocket: supply the backend/proxy WebSocket URL separately; use `wss://` behind TLS in deployment.

## 4. Set up the backend database

1. Provision the hospital’s intended MongoDB database, account, network ACLs, and backup policy.
2. Set `MONGODB_URL` in the **backend service environment** to that database connection string. Backend `src/config/config.js:14-16` reads `MONGODB_URL`; if absent it falls back to `mongodb://127.0.0.1:27017/ai-vision`, which is a development fallback and must not be used accidentally in deployment.
3. Set a strong `JWT_SECRET`, production `NODE_ENV`, and `PORT` through the backend service manager. The inspected backend configuration does not read a separate database-name variable; the database name is part of the MongoDB URL.
4. Start the backend using the organization’s approved process manager/container. `src/index.js:11-24` connects to MongoDB before opening the HTTP/WebSocket server and exits on connection failure.
5. Check the backend startup log for MongoDB connection success and the expected listening port. Confirm the active database through the deployed service environment and a read-only MongoDB check before creating customer data.
6. Back up the target database before manual configuration changes.

Example only:

```dotenv
NODE_ENV=production
PORT=<BACKEND_PORT>
MONGODB_URL=<HOSPITAL_MONGODB_URI_WITH_DATABASE_NAME>
JWT_SECRET=<SECRET_FROM_SECRET_MANAGER>
```

The backend also reads AWS/S3 and Pusher settings in `src/config/config.js:39-50`; configure these only according to the deployment’s evidence-storage and realtime design. Do not put secrets in Git or this document. Agent Redis configuration is independent and is covered in Section 3.

## 5. Create the hospital organization and admin (Postman)

The inspected UI does not provide a complete, verified hospital-organization onboarding flow. Use the Postman collection’s first two requests to provision the organization/admin and then log in. This is the only setup area below that starts with Postman rather than an operator UI screen.

### Supported onboarding request

The verified onboarding route is `POST {{baseUrl}}/v1/auth/new-org` (`VIS-backend/src/routes/v1/auth.route.js:8`). It is mounted under `/v1` by `src/routes/v1/index.js:25`. It does not require a bearer token in the current route. Restrict onboarding operationally to trusted administrators; review public endpoint protection before exposing production services.

Headers:

```http
Content-Type: application/json
```

Body (all fields required by `auth.validation.js:23-32`):

```json
{
  "name": "<Hospital Name>",
  "prefix": "<SHORT_UNIQUE_PREFIX>",
  "userName": "<Initial Admin Name>",
  "email": "<Admin Email>",
  "password": "<Strong Initial Password>",
  "code": "<Initial Admin Employee Code>"
}
```

The controller creates an organization and random API key, Admin role, SECURITY department, initial admin user, and default categories in a database transaction (`auth.controller.js:40-101`, categories `:103-205`). It returns the created **user** (`:207-211`), not the API key or a token. The user response includes `orgId` and user ID. Save the organization ID, then call `POST {{baseUrl}}/v1/auth/login` with `email` and `password`; login returns `tokens.access.token` and `tokens.refresh.token` (`auth.controller.js:26-33`, `token.service.js:7-43`).

```json
{ "email": "<Admin Email>", "password": "<Initial Password>" }
```

Use the access token as `Authorization: Bearer <accessToken>` for protected API requests. Obtain the hospital-specific `apiKey` for the agent from the authorized backend/database administrator through the approved secret-provisioning process. The onboarding response does not return it. Do not paste it into chat or source control.

**Do not use `POST /v1/organisation` as a substitute for this workflow.** That endpoint creates only a raw organization record and does not create the admin, role, department, or category records. The route/controller are separately present at `organisation.route.js:7` and `organisation.controller.js:5-7`.

## 6. Roles, users, and branch setup (mostly UI)

### Roles and users in Administration

- Organization setup creates the first `Admin` role and admin user. Log in with that account first.
- In the UI, open **Administration → Roles** to view or create roles and **Administration → Users** to manage users. The default Admin role has broad permissions; assign only the permissions each hospital user needs.
- The current additional-user flow has a backend security/validation gap: its route lacks the usual authentication and request-validation middleware (`auth.route.js:10`; UI `UsersTab.jsx:95-100`). Before using it for hospital staff, have the backend owner review and secure the deployed endpoint. Do not assume the screen alone provides safe organization isolation.

### Create a branch in the UI

In the application, open **Administration → Branch**, create the hospital branch, and confirm it appears in the branch list. The Postman collection includes an equivalent request if you need to repeat this step without the UI. Camera records use the branch **name**, not its ID; save the exact name and select it when creating each camera. Branches are associated with the signed-in user's organization.

## 7. Create and configure cameras (UI first, then Postman for missing fields)

### What the camera UI does

The Add Camera modal collects branch, site, camera name, location, floor, block, camera type, resolution, IP address, RTSP port, status, username/password, and tags (`VIS-UI/src/components/modals/AddCameraModal.jsx:27-143`). The Edit Camera modal has similar fields (`EditCameraModal.jsx:110-210`). The UI submits to `POST /v1/cameras` or `PUT /v1/cameras/:id` (`CamerasModule.jsx:111-151`). **Neither modal has a field for the RTSP stream path (`cameraPath`) or model-specific settings.** Entering an IP and credentials alone does not create the stream path used by the agent.

### Step 1 — Create the camera in the UI

In **Cameras → Add Camera**, enter the camera name, location, branch name, floor, block, site, camera type, resolution, IP address, RTSP port, status, camera credentials, and descriptive tags. Save the camera and note its camera ID. Use the UI for normal camera creation; the collection has an optional basic-camera request for scripted setups.

### Step 2 — Add fields the UI does not provide

The UI does **not** build or save the RTSP stream path and does not expose model settings. After creating the camera in the UI, use the collection’s **Set camera RTSP path and Fire/Smoke configuration** request in Postman. That request updates `cameraPath` and the supported Fire/Smoke settings. The JSON example is shown below so the operator can see the fields being sent:

The UI’s separate IP, port, and username/password fields do not automatically build `cameraPath`. Confirm the exact vendor-specific RTSP stream path with the camera administrator, URL-encode reserved credential characters, and test the complete URL from the agent host. Do not use a camera URL copied from another hospital.

The UI only creates the basic camera record. For RTSP path and Fire/Smoke configuration, use the camera update request in Postman. The collection includes the login and access-token flow. Fields not accepted by the current request validation are stripped, so do not add Headcount there; Section 9 shows the MongoDB step.

### Postman camera update example

```json
{
  "cameraPath": "rtsp://<URL_ENCODED_USER>:<URL_ENCODED_PASSWORD>@<CAMERA_IP>:554/<STREAM_PATH>",
  "fireSmoke": {
    "onnx": "/opt/visai/models/fire_smoke.onnx",
    "inputSize": [800, 800],
    "conf": 0.25,
    "iou": 0.45,
    "labels": ["fire", "default", "smoke"],
    "targetFps": 8,
    "coolDown": 30
  }
}
```

The collection’s read-back request checks the saved record. The `tags` field is descriptive; it does not itself enable a model.

### Camera-to-branch assignment

Create the branch first, then select that branch name in the camera UI. If using Postman to create/update a camera, send the same branch name. The branch ID is useful for branch administration, but the camera form expects the name.

## 8. Configure Fire and Smoke

### Model and runtime flow

1. Place the approved `fire_smoke.onnx` file on the agent host.
2. Set that host’s actual path in the camera `fireSmoke.onnx` field.
3. Save Fire/Smoke settings using the Postman camera update request in Section 7. The current validation accepts labels `fire`, `smoke`, and `default`; unrecognized keys are removed.
4. The agent calls `GET /v1/cameras/cam-info`, maps `fireSmoke` into a `firesmoke` worker config, and publishes frames through Redis (`control/api_client.py:36-59, 93-154`; supervisor `:190-214`).
5. Fire/Smoke inference checks the configured ONNX file and label list, decodes frames, confirms consecutive/spatially consistent detections, then the publisher sends one UI incident per class (`services/fire_smoke_inference_service.py:97-135, 144-178, 510-533`; `publisher_service.py:412-479`).

### Labels and accepted defaults

For the current checked-in agent model, preserve output order:

```json
["fire", "default", "smoke"]
```

The agent requires both `fire` and `smoke`. `default` is an output-channel alignment class; the inference service only marks `fire` and `smoke` as valid incident classes (`fire_smoke_inference_service.py:70-72, 108-135`). Do not label the default channel as a customer event category.

The agent supplies fallbacks when fields are omitted: `inputSize` `[800,800]`, `conf` `0.25`, `iou` `0.45`, labels `fire/default/smoke`, and target FPS `8` (`api_client.py:106-120`). The worker’s own fallback values are confidence `0.30`, IOU `0.45`, and cooldown `30s` (`fire_smoke_inference_service.py:144-178`). In production/API mode, the adapter creates the worker configuration and supplies many settings itself. That means the adapter values below take precedence over the worker’s fallback for those settings.

### Fire/Smoke settings: what to change and where

The operator UI has **no Fire/Smoke settings screen**. For supported camera fields, use the Postman camera update in Section 7. The following are accepted/stored camera values and mapped by the agent: `onnx`, `inputSize`, `conf`, `iou`, `labels`, and `targetFps`. Preserve labels in the model’s order: `fire`, `default`, `smoke`. The camera `coolDown` field is accepted and saved but the agent adapter currently ignores it.

The production agent also has behavior settings hardcoded in its adapter. To change those, edit the corresponding values in `control/api_client.py` inside the Fire/Smoke model dictionary, deploy the updated agent code, and restart/reload the agent. Changing only the worker fallback in `services/fire_smoke_inference_service.py` will **not** affect a value that the API adapter already supplies.

| Setting | Current API-mode value | Where to change it | What it affects |
|---|---:|---|---|
| Shared confidence fallback (`conf`) | `0.25` in adapter; worker fallback `0.30` | `control/api_client.py:114`; generic worker fallback `services/fire_smoke_inference_service.py:144` | Minimum score threshold when the camera config omits `conf`. A camera-supplied `conf` overrides adapter fallback. |
| Fire confidence | Defaults to the camera `conf`, otherwise `0.25` | `control/api_client.py:121-124` | Fire-specific score threshold. `fireConfThreshold` is read by the adapter but is not accepted by current camera API validation, so do not rely on sending it through Postman. |
| Smoke confidence | `0.45` | `control/api_client.py:125-128` | Smoke-specific score threshold. `smokeConfThreshold` is not accepted by current camera API validation. |
| Fire confirmation | `3` consecutive detections | `control/api_client.py:129-133` | Number of detections required before a fire event can be emitted. Per-camera override is not accepted by current camera API validation. |
| Smoke confirmation | `5` consecutive detections | `control/api_client.py:134-137` | Number of detections required before a smoke event can be emitted. Per-camera override is not accepted by current camera API validation. |
| Alert cooldown | `30` seconds | `control/api_client.py:138`; worker fallback `services/fire_smoke_inference_service.py:178` | Minimum delay before another alert for the same camera and class. The camera `coolDown` field does not currently override it. |
| Warm-up frames | `3` | `control/api_client.py:139` | Initial frames ignored while the worker warms up. |
| Evidence clip duration | `10` seconds | `control/api_client.py:140` | Requested incident video duration. |
| Minimum detection box | `12 × 12` pixels | `control/api_client.py:142-143` | Filters very small boxes. |
| Detection box area range | `0.00005` to `0.85` of frame area | `control/api_client.py:144-145` | Rejects boxes outside configured relative size bounds. |
| Max detections per class | `3` | `control/api_client.py:146` | Caps accepted boxes per class. |
| Fire/smoke tracking IoU | Fire `0.08`; smoke `0.02` | `control/api_client.py:147-148` | Matching detections across frames for consistency checks. |
| Maximum center movement | Fire `0.15`; smoke `0.25` of frame | `control/api_client.py:149-150` | Spatial-consistency filtering across frames. |
| Output decoding | `yolo_cls`; logits disabled | `control/api_client.py:151-152` | How the worker interprets ONNX output scores/classes. Change only with model-owner confirmation. |
| Debug log cadence | Every `120` frames | `control/api_client.py:153` | Frequency of periodic inference diagnostics. |

After a source change, restart the agent and verify the **generated worker configuration/startup logs** show the new value. Also verify that the model still initializes and a controlled sample behaves as expected. Do not tune a confidence threshold based only on one saved image; validate against representative day/night footage to avoid missed detections or false alerts.

After update, verify the camera API response, then agent logs for the intended `onnx`, labels, model initialization, successful frame processing, and Fire/Smoke event. Backend category IDs for Fire and Smoke are supplied to the publisher through `FIRE_CATEGORY_ID` and `SMOKE_CATEGORY_ID`; set hospital-specific category IDs in the agent environment. A correct inference without matching category IDs may fail to appear as the expected backend incident.

## 9. Configure Headcount in MongoDB

### Headcount Configuration Through MongoDB — No Camera API/UI Currently Available

The backend `Camera` model defines `headCount` with `onnx`, `confThreshold`, `logDir`, `aggLogDir`, and `targetFps` (`VIS-backend/src/models/camera.model.js:225-241`). The camera create/update validators do not define `headCount` (`camera.validation.js:27-54, 78-148`); with unknown-field stripping enabled, sending it through Postman is not a supported way to save the setting. The UI has no headcount configuration controls. Current operator workaround: update the camera document in the correct MongoDB database.

First select the correct DB and inspect the record:

```javascript
use("<HOSPITAL_DATABASE>");
db.cameras.findOne(
  { _id: "<CAMERA_ID>", orgId: "<ORG_ID>" },
  { _id: 1, orgId: 1, name: 1, branch: 1, status: 1, headCount: 1 }
);
```

Back up the existing document before changing it. Use an exact `_id` **and** `orgId` filter; IDs are strings in the backend camera schema, not Mongo ObjectIds. Then apply the schema-supported shape:

```javascript
db.cameras.updateOne(
  { _id: "<CAMERA_ID>", orgId: "<ORG_ID>" },
  {
    $set: {
      headCount: {
        onnx: "/opt/visai/models/count.onnx",
        confThreshold: 0.3,
        logDir: "/var/log/visai/headcount",
        aggLogDir: "/var/log/visai/headcount/aggregate",
        targetFps: 6
      }
    }
  }
);
```

Verify `matchedCount: 1`, `modifiedCount: 1`, and read the document back. The specified model and log paths must exist and be writable on the agent host (not backend host). Agent API discovery includes a camera if online; `api_client.py:93-95, 195-205` reads `headCount` from the returned camera document and marks it as a headcount model.

### Important current API-to-agent mismatch

The code path is not fully aligned. The adapter emits keys `onnx`, `confThreshold`, `logDir`, and `targetFps` (`api_client.py:198-205`), while `HeadcountInferenceService` reads `onnx_path`, `conf_threshold`, `log_dir` is not consumed there, and `target_fps` (`services/headcount_inference_service.py:263-275`). Consequently:

- `onnx` from Mongo is not used by this service as currently mapped; it falls back to `models/count.onnx` relative to the agent working directory. Place the approved model at that path for the current adapter, or align the adapter/service field names in a code change before relying on another path.
- Confidence and FPS currently fall back to 0.3 and 6.0 if the service does not receive the snake_case names it reads. These happen to match common camera examples, but the API values do not reliably override them.
- Aggregation interval is not passed in the adapter model definition. The service default is 900 seconds (15 minutes) (`headcount_inference_service.py:309`). Mongo’s `aggLogDir` field is not propagated to the current headcount logger, which uses `./headcount_logs/headcount_aggregation` (`:290-296`).
- The ONNX ReID file is looked up at `models/osnet_ain_ms_d_m.pth.tar` relative to the agent’s current working directory (`:319-343`).

Because the supervisor uses one unified inference configuration per model type and takes the first model definition for that type (`control/supervisor_service.py:190-208`), use a consistent headcount configuration for cameras sharing that worker. A Mongo write is a storage workaround; it does not repair these mapping mismatches. After the Mongo update, restart the production-mode agent using the deployment’s approved service manager so it refetches camera state; confirm worker logs show model path, confidence, FPS, and aggregation interval.

Headcount flow in this checkout: detector finds people, tracking/ReID assigns IDs, Redis deduplicates a person within a 15-minute bucket by default, and unique increments are aggregated by configured window. On window completion, evidence/logger computes average and peak occupancy from raw sampled detections and currently sends **peak occupancy** in the backend `count` field (`headcount_logger.py:155-200`). Each camera’s Mongo headcount record is then written by the backend WebSocket handler (`VIS-backend/src/services/websocket.js:429-445`). Do not describe the backend `count` as total arrivals; it represents the agent’s window metric currently selected by the logger.

## 10. Camera tampering, disconnection, and recovery

Tampering is created by `CameraTamperingDetector` inside the agent capture process for each camera (`services/capture_service.py:135-143`). It does not need a separate ONNX file or a per-camera model object. The current source settings are global hard-coded Python attributes, not camera Mongo fields, Postman values, or environment settings.

### A. Feed disconnection

- Trigger: no frame updates for more than **5 seconds** (`camera_tampering_detection.py:84-88, 767-782`).
- Polling: capture thread checks the condition every **2 seconds** (`capture_service.py:201-208`). Detection is therefore evaluated on that periodic check, not exactly at the 5.000-second instant.
- Event rearming: after frames resume, the check resets `is_connected` to true (`camera_tampering_detection.py:838-843`). A later outage can trigger another event. The regular disconnection path does not call `_should_alert`; the 60-second cooldown is not its timer.
- Recovery event: code resets local connection state but does not emit a distinct “recovered” incident in this detector. The capture loop attempts to reopen the RTSP connection with exponential retry delay starting at 0.5 seconds and capped at 10 seconds (`capture_service.py:20-42, 257-275`).

### B. Black-screen obstruction

- Target duration: `sustain_threshold_seconds = 2.0` (`camera_tampering_detection.py:96-98`).
- Minimum observation sample: `required_black_frames = max(24, int(2 * fps_capture))`; at the default capture FPS of 12, that is 24 frames, approximately 2 seconds. At lower FPS the 24-frame minimum makes the effective observation period longer.
- A frame counts as black when mean brightness is below 30 and at least 95% of pixels have grayscale value below 120 (`:721-735`). At least 85% of the latest required sample must be black (`:749-765`). This detects a near-black frame sequence; it is not a general image-blur, camera-movement, or all-purpose lens-obstruction detector.
- Cooldown: `cooldown = 60` seconds (`:86-98`) is consulted through `_should_alert("obstruction")` before emitting an obstruction event (`:651-654, 845-853`). It limits repeat obstruction alerts; it does not change the 2-second black sample test.

The detector saves local evidence under `tampering_logs/logs/<camera_id>/evidence` and sends event/evidence messages through the agent’s WebSocket handler. Category IDs have environment overrides `TAMPERING_DISCONNECTION_CATEGORY_ID` and `TAMPERING_OBSTRUCTION_CATEGORY_ID`; source also has fallback IDs in `camera_tampering_detection.py:58-79`. Use IDs belonging to the hospital organization. Restart the agent after source/environment changes; camera-specific timeout configuration is not supported today. To change a timer, change the relevant Python attribute in a reviewed release, deploy that agent version, restart the agent, and verify its startup/runtime logs.

## 11. Configuration inventory

Important settings in the inspected working tree. The source line references below are the current checkout at the document generation date; repeat line lookup after future code changes.

| Feature | Parameter | Current value | Unit | Method / precedence | Source and location | Restart? | Notes |
|---|---|---:|---|---|---|---|---|
| Backend DB | `MONGODB_URL` | local fallback `mongodb://127.0.0.1:27017/ai-vision` | URI | Environment overrides fallback | backend `src/config/config.js:14-16` | Backend restart | No separate DB name variable read here. |
| Backend HTTP | `PORT` | `3000` | port | Environment overrides fallback | backend `src/config/config.js:11-16` | Backend restart | Local UI hardcodes port 4000 as API host; update UI deployment build. |
| Agent camera fetch | `HERITAGE_API_BASE` | fallback in `restart.sh`: `http://127.0.0.1:3000` | URL | Environment, then script fallback | `restart.sh:32-45` | Agent restart | Must be reachable from agent. |
| Agent organization | `ORG_ID` | required | string UUID | Environment | `restart.sh:19-29`; `api_client.py:68-90` | Agent restart | Filters API cameras by org ID. |
| Agent API credential | `HERITAGE_API_KEY` | required by fetcher | secret | Environment | `control/api_client.py:16-20, 36-45` | Agent restart | Sent as `apikey` header. |
| Agent WebSocket | `WS_URL` | source default exists | URL | Environment overrides code fallback | `visai_common/websocket_handler.py:19-25` | Agent restart | Separate from REST URL; use deployed secure endpoint. |
| Agent Redis | `REDIS_URL` | `redis://localhost:7001/0` | URI | Environment overrides fallback | `control/api_client.py:232-235` | Agent restart | Must be reachable by all worker processes. |
| Fire/Smoke | `conf` | adapter fallback `0.25`; worker fallback `0.30` | score | Camera API, then adapter fallback; generic worker fallback if absent | `api_client.py:114-120`; `fire_smoke_inference_service.py:144-150` | Agent config reload | API mode passes adapter setting. |
| Fire/Smoke | `iou` | `0.45` | IoU | Camera API then fallback | `api_client.py:115`; worker `:145` | Agent config reload | Confidence and IOU are different thresholds. |
| Fire/Smoke | labels | `fire, default, smoke` | ordered classes | Camera API or adapter fallback | `api_client.py:116-120`; worker `:108-135` | Agent config reload | Preserve model class order. |
| Fire/Smoke | target FPS | API fallback `8`; worker generic fallback `6` | frames/s | Camera API then adapter fallback | `api_client.py:120`; worker `:224-234` | Agent config reload | Unified worker uses first model config of its type. |
| Fire/Smoke | `cooldown_s` | `30` | seconds | Hard-coded in API adapter; worker fallback 30 | `api_client.py:138`; worker `:178-180, 524-529` | Agent restart/reload | Camera API `coolDown` currently ignored by adapter. |
| Headcount | detector model | worker fallback `models/count.onnx` | path | Worker config `onnx_path`; current API mapper mismatch | `headcount_inference_service.py:263-275`; `api_client.py:198-205` | Agent restart | Current mapped `onnx` key is not read as `onnx_path`. |
| Headcount | confidence | `0.3` | score | Worker config `conf_threshold`; current API mapper uses `confThreshold` | `headcount_inference_service.py:263-275`; `api_client.py:201-204` | Agent restart | Value usually falls back to 0.3 in current API flow. |
| Headcount | worker FPS | `6.0` | frames/s | Worker config `target_fps`; adapter emits `targetFps` | `headcount_inference_service.py:263-275`; `api_client.py:201-204` | Agent restart | Falls back to 6.0 if not mapped to expected key. |
| Headcount | unique-person bucket | `900` | seconds | Worker hard-coded default; no camera field mapped | `headcount_inference_service.py:277-280`; `api_client.py:195-205` | Agent restart | Redis dedupe bucket, separate from aggregation window. |
| Headcount | aggregate window | `900` | seconds | Worker hard-coded default `aggregation_interval`; not mapped from camera | `headcount_inference_service.py:309-317`; `api_client.py:195-205` | Agent restart | 15-minute window in current API flow. |
| Headcount | ReID file | `models/osnet_ain_ms_d_m.pth.tar` | path | Relative to agent working directory | `headcount_inference_service.py:319-343` | Agent restart | Missing weights cause tracking fallback. |
| Tampering | disconnection threshold | `5.0` | seconds | Hard-coded agent value | `camera_tampering_detection.py:84-88, 767-782` | Agent restart after code edit | Not camera-specific. |
| Tampering | disconnection poll | `2` | seconds | Hard-coded capture thread sleep | `capture_service.py:201-208` | Agent restart after code edit | Actual event evaluation occurs on polling ticks. |
| Tampering | black-screen duration target | `2.0` | seconds | Hard-coded agent value plus 24-frame floor | `camera_tampering_detection.py:96-98, 749-765` | Agent restart after code edit | Effective duration depends on capture FPS. |
| Tampering | black image brightness | `<30`, 95% pixels `<120` | grayscale / ratio | Hard-coded agent values | `camera_tampering_detection.py:88-90, 721-735` | Agent restart after code edit | Near-black classification only. |
| Tampering | repeat obstruction cooldown | `60` | seconds | Hard-coded agent value and `_should_alert` | `camera_tampering_detection.py:86-88, 651-654, 845-853` | Agent restart after code edit | The normal disconnection path rearms on recovery instead. |
| RTSP reconnect | retry backoff | `0.5s`, doubles, max `10s` | seconds | Hard-coded capture logic | `services/capture_service.py:20-42` | Agent restart after code edit | Applies while opening/reopening a stream. |

There is no single central configuration object for these settings. Backend camera fields, API validation, agent adapter, supervisor-generated runtime JSON, service defaults, and `.env` variables are separate layers. Keep the API schema, camera model, agent adapter, and worker consumer aligned whenever a field changes.

## 12. End-to-end validation

Use a test camera/approved test window first. Save screenshots/log excerpts without RTSP passwords or API keys.

### Ordered hospital setup checklist

| Step | Action | Tool / method | IDs needed | Expected result and validation | Source |
|---:|---|---|---|---|---|
| 1 | Confirm approved model artifacts and agent host/network prerequisites. | Deployment inventory | — | Model files exist on the agent host; RTSP and Redis routes are reachable. | `models/`; `requirements.txt`; `restart.sh` |
| 2 | Set the backend MongoDB connection and secure environment values. | Backend service environment | DB name/URI | Backend connects to the intended hospital database; verify startup and DB target. | `../VIS-backend/src/config/config.js:11-50`; `src/index.js:11-24` |
| 3 | Start backend and verify it is healthy before creating records. | Approved process manager | — | HTTP API is listening and MongoDB is connected. | `../VIS-backend/src/index.js:11-24` |
| 4 | Create the hospital organization and initial admin. | Postman `POST /v1/auth/new-org` | Returned `orgId` | Response contains user with `orgId`; note the API key is not returned. | `auth.route.js:8`; `auth.controller.js:40-211` |
| 5 | Log in as the initial admin and retain access token securely. | Postman login request | Admin credentials | Response contains an access token for the protected Postman requests. | `auth.route.js:11`; `auth.controller.js:26-33` |
| 6 | Verify roles and review the additional-user workflow. | UI: Administration → Roles / Users | `orgId`, role/department IDs | Admin can log in. Review the user-creation security gap in Section 15 before adding hospital staff. | `auth.route.js:10`; UI `UsersTab.jsx:95-100` |
| 7 | Create the hospital branch. | UI: Administration → Branch | `orgId`; save branch name | Branch appears in the list; camera form uses its name. | `branch.route.js:10-21`; `branch.controller.js:8-12` |
| 8 | Create the basic camera record. | UI: Cameras → Add Camera | `orgId`, branch name | Camera is saved with metadata and credentials; the UI does not build the RTSP path. | `camera.route.js:10-21`; `camera.validation.js:27-54` |
| 9 | Set the vendor-specific RTSP `cameraPath`. | Postman camera update request | `cameraId`, access token | Read camera back and test the URL from the agent host. | `camera.validation.js:78-148`; `api_client.py:84-90` |
| 10 | Add Fire/Smoke settings and accepted labels. | Postman camera update request | `cameraId`, agent model path | Saved labels are ordered `fire`, `default`, `smoke`; agent loads model and processes frames. | `camera.validation.js:16-25`; `api_client.py:98-154` |
| 11 | Add Headcount camera settings. | Scoped MongoDB `updateOne` | `cameraId`, `orgId`, DB name | `matchedCount: 1`; read back `headCount`; be aware mapper/worker mismatch in Section 9. | `camera.model.js:225-241`; `camera.validation.js`; `api_client.py:195-205` |
| 12 | Configure organization category IDs and service endpoints for the agent. | Protected environment/secret store | `orgId`, API key, category IDs | Agent uses correct hospital `ORG_ID`, API key, REST/WS URLs and category IDs. | `restart.sh:13-46`; `publisher_service.py:251-257` |
| 13 | Start/restart production API-mode agent and verify camera discovery. | `restart.sh` / approved service manager | `orgId`, camera IDs | `cam-info` returns expected online camera; supervisor launches required services. | `api_client.py:36-90`; `supervisor_service.py:475-565` |
| 14 | Verify Fire/Smoke and Headcount behavior. | Logs, event API/UI, test stream | Camera and category IDs | Confirm frames, model startup, resulting events, and completed headcount window. | Sections 8-9; `publisher_service.py:412-479` |
| 15 | Test disconnect/reconnect and near-black obstruction on an approved test stream. | Controlled test | Camera and category IDs | Disconnect after >5 seconds; observe near-black test and 60-second repeat cooldown; no separate recovery incident exists. | `camera_tampering_detection.py:84-98,767-853`; `capture_service.py:201-208` |
| 16 | Verify organization isolation, evidence reachability, retention, and rollback plan. | UI/API and deployment review | `orgId`, camera IDs | Events belong to the hospital; browser can access evidence; backup and rollback are ready. | Sections 14-15; `camera.controller.js:82-103` |

1. **Database target:** confirm backend startup reports MongoDB connected; verify the database URI from the service secret/config source (never print its password).
2. **Organization:** create through `/v1/auth/new-org`; verify returned user `orgId`; login and verify the admin role.
3. **Branch:** create a branch under the admin session; verify it appears in branch listing/UI.
4. **Camera record:** create camera with correct organization context and branch name; read it back. Verify `_id`, `orgId`, status, branch, camera path, and settings.
5. **RTSP reachability:** from the agent host, test the URL with an approved RTSP client. Verify video frames and correct field of view. Do not test only from a developer laptop on a different network.
6. **Agent API discovery:** request `GET <backend>/v1/cameras/cam-info` with `apikey: <hospital-api-key>` from an approved secure shell. Confirm only expected online hospital camera records and config fields are returned. Avoid saving credentials to logs.
7. **Agent service:** start API mode using `restart.sh` (or service manager launching the same arguments). Confirm supervisor fetch, Redis connection, capture process, and model worker startup. Confirm model files exist on agent.
8. **Fire/Smoke:** use approved safe sample/video or authorized controlled demonstration. Verify model label order, accepted detections, publisher event, backend incident category, and evidence URL. Do not create a real fire hazard for testing.
9. **Headcount:** verify MongoDB `headCount` survived read-back; inspect agent logs to confirm actual `models/count.onnx`, ReID availability, target FPS and 900-second aggregation interval. Verify a window record/event after the aggregation window closes; do not expect a completed aggregate immediately.
10. **Disconnection:** under an approved test, interrupt only the test stream. Verify the capture read stops, the 2-second checker reports after the >5-second no-frame threshold, one incident is generated, and frames resume after reconnect. This implementation logs local recovery but does not emit a separate recovery incident.
11. **Obstruction:** use a safe test image/video that produces a near-black stream for longer than the effective sample period. Verify the black-frame count and obstruction event. Confirm cooldown prevents repeated obstruction events for 60 seconds.
12. **UI:** verify incidents are under the right organization/branch and evidence URL is reachable through the deployed UI/network. Agent-local file paths alone are not browser-accessible.
13. **Organization isolation:** verify camera API key, `orgId`, user, branch, categories, and agent `.env` all refer to the same hospital.

## 13. Troubleshooting

| Symptom | Check | Corrective action |
|---|---|---|
| Backend starts against wrong/empty DB | Backend `MONGODB_URL`; startup connection log; database name suffix | Set correct hospital URI in backend secret environment, restart backend, verify before writes. |
| Admin cannot log in | `/v1/auth/new-org` response; admin email; password; JWT secret; login response | Confirm onboarding transaction succeeded; use `/v1/auth/login`; inspect backend auth logs without exposing passwords. |
| Camera create fails with branch error | Branch exists under the same org; submitted value is branch name | Create branch first; use exact registered branch name. |
| Camera is in UI but agent has no frames | Camera status is `online`; `cameraPath` present; API base/key/org match; RTSP reachability from agent | Correct stream URI/credentials/network; read camera API response; check capture logs. |
| UI camera has IP and credentials but no live processing | UI does not construct `cameraPath` | Add `cameraPath` through supported camera update API; verify the saved record. |
| Fire/Smoke worker fails at startup | ONNX file path exists on agent; labels include required `fire` and `smoke`; Redis reachable | Correct path, class order, backend validation fields, then let agent refetch/restart. |
| Fire/Smoke is detected but no UI incident | Publisher logs; `FIRE_CATEGORY_ID` / `SMOKE_CATEGORY_ID`; WebSocket connection | Use category IDs from this hospital and verify backend WebSocket accepts event. |
| `coolDown` change has no effect | API camera response vs generated worker config | Current adapter hard-codes `cooldown_s=30`; requires adapter/schema mapping change to make camera field effective. |
| Headcount object missing after Postman update | Joi validator strips unknown `headCount` | Apply exact org-scoped Mongo update from Section 9, read back, then refetch/restart agent. |
| Headcount uses unexpected ONNX path/threshold/FPS | Agent service expects snake_case keys; adapter emits camelCase | Put approved model at current fallback path or fix mapping; verify worker startup values. |
| Headcount event does not appear immediately | Aggregate windows close after interval; current default is 900s | Wait for a full test window or run an approved test configuration/code change; verify aggregation logs. |
| Headcount path works but identities are unstable | OSNet file location and ReID initialization log | Ensure `models/osnet_ain_ms_d_m.pth.tar` exists relative to agent working directory; otherwise service falls back. |
| No disconnection incident | Agent still receives frames, or checker/capture worker not running; category ID invalid | Check capture seq/frame logs, process status, 2s check loop, >5s threshold, and category ID. |
| No obstruction incident | Feed is not near-black for enough frames; current check is black-screen specific | Verify computed black frame sample and threshold; do not expect general blur/occlusion detection from this check. |
| Camera resumes but no recovery incident | Recovery event is not emitted in current detector | Confirm frames resume and local `is_connected` state resets; a distinct recovery event requires implementation work. |
| Duplicate obstruction alert | Last alert time and 60-second cooldown | Verify same camera/type cooldown logic and worker restart state; detector process restart resets its in-memory alert time. |
| Repeated disconnect incident | Outage/recovery toggles `is_connected`; cooldown does not guard normal disconnect check | Verify actual frame interruption/recovery cycle; separate dedupe is not implemented for that path. |

## 14. Security, backup, and rollback

- Store MongoDB credentials, JWT secret, API key, WebSocket credentials, and camera RTSP passwords in the hospital-approved secret manager/service environment. Keep `.env` untracked and permission-restricted.
- Encode RTSP URL credentials correctly, but avoid printing full camera URLs in logs or screenshots. Prefer a restricted service account per camera and rotate credentials after testing if they were shared outside the approved channel.
- Confirm `orgId` and camera ID as strings and include both in Mongo update filters. Take an export/snapshot or preserve the pre-change field before any direct Mongo update.
- After direct Mongo edits, verify `matchedCount`, inspect the stored document, confirm the backend/agent sees the config, and keep the original value for rollback.
- Use TLS for external UI/API/WebSocket access. Restrict camera RTSP access to the agent network; a private camera IP requires approved routing/VPN/peering, not just a syntactically valid RTSP URL.
- Model paths must be mounted on the agent server and readable by the worker. Logs/evidence directories need sufficient space and a retention policy.
- To roll back a camera change, restore the saved camera fields or previous DB snapshot, then restart/reload the agent and verify its desired-state cache. Do not delete incident or attendance records as a configuration rollback.

## 15. Known gaps and implementation work

These limitations are present in the reviewed code and should be tracked before calling the workflow fully supported for production:

1. **Headcount camera API:** `headCount` exists in the Mongoose schema, but create/update validators omit it. Current process requires direct MongoDB configuration. Add validation/UI/admin configuration before operating this as customer self-service.
2. **Headcount adapter mismatch:** agent API adapter uses `onnx`, `confThreshold`, and `targetFps`; service reads `onnx_path`, `conf_threshold`, and `target_fps`. The aggregate directory and `aggregation_interval` are not mapped either. Align naming and test the complete config before relying on overrides.
3. **Camera UI stream path:** UI asks for IP/port/credentials but does not provide or compose `cameraPath`. Add a supported stream path field or vendor-aware builder with secure credential handling.
4. **Attendance camera settings:** backend create validator allows a limited attendance object; update validator omits `type`, `name`, `onnx`, and `exitZoneConfig`. Agent reads `attendance.type` to select case. Do not assume full entry/exit behavior can be configured through the present camera update API.
5. **Fire/Smoke optional values:** backend validators accept the base schema but do not expose all worker-specific controls. Agent adapter currently ignores API `coolDown` and sets cooldown in its own mapping. Align these fields if customer tuning is required.
6. **Per-camera unauthorized access policy:** Mongo schema defines `unauthorizedAccess`, but camera validators omit it and API-to-agent field shapes/mapping are incomplete. No complete UI/API end-to-end camera policy setup was verified. Do not claim it is supported by writing the field directly to MongoDB.
7. **Tampering configurability/recovery:** thresholds are code constants, global to the agent process, and no recovery incident is emitted. A hospital-specific timeout or recovery workflow needs an agent config/schema plus implementation and tests.
8. **Category discovery for a new organization:** onboarding creates categories, but category IDs must be retrieved through the authorized organization-scoped category API and provisioned into agent settings. The inspected `/v1/category/cat-info` implementation contains hard-coded API key/org values (`category.controller.js:56-64`); do not use it for a new hospital. Backend should provide a properly org-scoped agent configuration path.
9. **Production security review:** `POST /v1/auth/new-org` and the generic `/v1/organisation` routes are not protected by the inspected route middleware. Protect provisioning endpoints before public exposure. Also review the unprotected `/v1/auth/register` route and its missing validation middleware.
10. **Frontend URL:** UI REST host is a checked-in `localhost` constant. Make it a deployment setting and rebuild the frontend for the hospital API URL.

## 16. Source reference index

Line numbers are relative to the current sibling checkouts inspected on 22 October 2026. The agent repository is this project; backend/UI source references are in sibling directories `../VIS-backend` and `../VIS-UI` on the inspected development machine.

| Source file | Implementation documented |
|---|---|
| `../VIS-backend/src/config/config.js:11-50` | Backend environment variables, MongoDB URI fallback, JWT, AWS/S3 and provider configuration |
| `../VIS-backend/src/index.js:11-24` | MongoDB connection and backend listener startup |
| `../VIS-backend/src/routes/v1/auth.route.js:6-12` | Onboarding, register, login routes |
| `../VIS-backend/src/validations/auth.validation.js:14-32` | Login and organization onboarding request bodies |
| `../VIS-backend/src/controllers/auth.controller.js:14-33,40-218` | Login and transactional organization provisioning |
| `../VIS-backend/src/routes/v1/branch.route.js:10-45` | Branch API and permissions |
| `../VIS-backend/src/validations/branch.validation.js:3-27` | Branch API fields |
| `../VIS-backend/src/controllers/branch.controller.js:8-73` | Org-scoped branch operations |
| `../VIS-backend/src/services/branch.service.js:18-88` | Branch creation, duplicate check, camera branch resolution |
| `../VIS-backend/src/routes/v1/camera.route.js:10-54` | Camera API routes and permissions |
| `../VIS-backend/src/validations/camera.validation.js:1-162` | Create/update camera fields and nested Fire/Smoke/attendance validation |
| `../VIS-backend/src/controllers/camera.controller.js:9-18,57-103` | Camera org/branch assignment and agent camera-info response |
| `../VIS-backend/src/models/camera.model.js:6-140,142-269` | Camera, Fire/Smoke, attendance, Headcount and unauthorized-access schemas |
| `../VIS-backend/src/middlewares/validate.js:6-20` | Joi conversion and unknown-key stripping |
| `../VIS-backend/src/models/head-count.model.js:5-54` | Backend Headcount event record, not camera configuration |
| `../VIS-backend/src/services/websocket.js:429-465` | Headcount event persisted to MongoDB |
| `../VIS-UI/src/utils/endpoints.js:1-73` | UI REST routes and current hard-coded API host |
| `../VIS-UI/src/components/modals/AddCameraModal.jsx:27-179` | Add-camera UI form and submitted fields |
| `../VIS-UI/src/components/modals/EditCameraModal.jsx:110-210` | Edit-camera UI fields |
| `../VIS-UI/src/components/CamerasModule.jsx:111-151` | UI camera create/update calls |
| `control/api_client.py:14-59,64-235` | Agent API request, organization/online filtering, camera and model mapping/defaults |
| `control/supervisor_service.py:27-237,475-565` | Runtime config generation, unified worker setup, API polling/reload |
| `restart.sh:13-46`; `run_local_test.sh:7-35` | Production/API and local-file launch differences |
| `services/capture_service.py:20-42,65-143,201-208,227-275,312-315` | RTSP open/reconnect, per-camera tampering initialization, checks and frame publishing |
| `services/fire_smoke_inference_service.py:70-178,510-533` | Fire/Smoke labels, confidence, confirmation, cooldown |
| `services/publisher_service.py:251-257,412-479` | Fire/Smoke category IDs and backend event publishing |
| `services/headcount_inference_service.py:244-318,319-355,432-479,550-692` | Headcount defaults, model/ReID loading, dedupe, aggregation and publication |
| `visai_common/headcount_logger.py:137-200` | Peak/average window metrics, evidence/log write and Headcount event send |
| `visai_common/camera_tampering_detection.py:20-125,568-705,721-853` | Tampering thresholds, black frame logic, alert lifecycle/cooldown |

## 17. Hospital go-live checklist

- [ ] Approved deployment version and model checksums are recorded.
- [ ] Backend uses the hospital MongoDB URI; backup and restore have been verified.
- [ ] Production JWT and service credentials are stored securely, not in Git.
- [ ] Organization and initial admin were created through the intended onboarding procedure.
- [ ] Admin can log in; organization ID and agent API key were delivered securely to the correct agent.
- [ ] Branch exists under the hospital organization and exact branch name is selected for each camera.
- [ ] Camera record has correct org, branch, status, IP, RTSP port, and `cameraPath`.
- [ ] RTSP works from the agent host using a restricted camera account.
- [ ] UI REST base URL is the deployed backend URL, not localhost; WebSocket URL is configured separately.
- [ ] Agent `ORG_ID`, `HERITAGE_API_KEY`, `HERITAGE_API_BASE`, `WS_URL`, and `REDIS_URL` are correct.
- [ ] Fire/Smoke camera config is saved; model exists on agent; labels are exactly ordered `fire`, `default`, `smoke`; hospital category IDs are configured.
- [ ] Headcount Mongo field is backed up and verified; agent mapping mismatch is either accepted with documented fallback or fixed and validated in a release.
- [ ] Tampering thresholds are understood: >5s missing frames, near-black sample target 2s/24-frame minimum, 60s obstruction repeat cooldown.
- [ ] Test confirms incidents, backend records, correct branch/org, and browser-reachable evidence.
- [ ] Camera disconnect/reconnect and black-screen tests were run only on an approved test stream.
- [ ] Known gaps in Section 15 have owners and are accepted or fixed before production sign-off.
- [ ] Hospital IT/security approves retention, network access, monitoring, and support/rollback contacts.
