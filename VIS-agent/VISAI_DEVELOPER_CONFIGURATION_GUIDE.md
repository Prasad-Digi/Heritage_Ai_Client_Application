# VIS AI Developer Configuration Guide

**For:** Developers and deployment engineers  
**Reviewed:** 21 October 2026  
**Purpose:** The manual setup steps needed to run the application, first locally and then in production.

## The two things to prepare

For each deployment, prepare these two areas:

1. **Camera record:** the camera's RTSP URL and the use cases assigned to it.
2. **Agent host:** model files, attendance photos and database, plus writable log/evidence folders.

The local setup uses a JSON file for camera/model settings. Production gets camera settings from the backend. These are separate workflows; a change in the local JSON does not update production.

## A. Local demo setup

### A1. Configure the camera and selected models

Run the local agent with:

```text
./run_local_test.sh
```

This reads `config/local_test_state.json`. In that file:

- `tenants[].cameras[]` defines the test camera ID, status, RTSP/video source, and selected model IDs.
- The top-level `models` object defines the settings for those model IDs.
- `redis_url` defines which local Redis instance the workers use.

Example camera selection:

```json
{
  "id": "<LOCAL_CAMERA_ID>",
  "status": "online",
  "rtsp": "rtsp://<user>:<encoded-password>@<camera-ip>:554/<stream>",
  "models": [
    {"id": "local-headcount"},
    {"id": "local-firesmoke"},
    {"id": "local-attendance"}
  ]
}
```

Only include the model IDs this camera should run. Their settings must exist under the top-level `models` key. Local headcount settings can use a short `aggregation_interval` for testing; the current local configuration uses 60 seconds. The API-mode worker defaults to 900 seconds when no interval is passed.

### A2. Prepare attendance employee photos

Attendance recognizes faces using InsightFace (`buffalo_l`). It does not use a VIS AI attendance ONNX file. First create one folder for each employee. Name each folder with the employee's exact code, then put that employee's photos directly inside it:

```text
VIS-agent/
  models/
    train/
      EMP001/
        front.jpg
        side.jpg
      EMP002/
        front.jpg
        side.jpg
```

Use approved photos with one clear face per picture. Do not put photos inside another nested folder. The folder name becomes the employee key in the attendance database and should match the employee code used by the application.

Set the local attendance model values in `config/local_test_state.json`:

```json
"local-attendance": {
  "id": "local-attendance",
  "type": "attendance",
  "train_dir": "models/train",
  "db_path": "models/employee_db_local_test.pkl",
  "base_db_path": "models/employee_db.pkl",
  "threshold": 0.41,
  "log_dir": "./logs/attendance",
  "target_fps": 1.0
}
```

Add `local-attendance` to the test camera's `models` list. `train_dir` is the parent of the employee-code folders. `db_path` is the writable database the worker loads and updates. In local mode, if that file does not exist, `base_db_path` can seed it from an existing database before the worker adds/updates people from the photo folders.

### A3. What the agent does with the attendance files

When the attendance worker starts:

1. It loads the existing `db_path` if the file exists.
2. If `db_path` is missing, local mode can copy the optional `base_db_path` database.
3. It reads each employee-code folder in `train_dir`, finds faces, and creates an embedding for each employee.
4. It saves the result to `db_path`.

If you choose a new `db_path` filename, the agent creates that file from the seed database and/or valid photo folders. It cannot recreate employees whose only copy was in a deleted pickle. Back up existing employee databases before replacing them. Removing an employee's photo folder does not necessarily delete that employee from an already existing pickle.

Restart the local agent after editing the JSON or adding photos. Check attendance logs for the face model loading, employee codes added, and database saved messages. Provide approved employee photos and protect both the photos and pickle as sensitive data.

## B. Production setup

### B1. Prepare the agent host first

Install the reviewed agent release on the machine that can reach the hospital cameras. Transfer the approved model artifacts separately from Git and create service-owned, writable data folders.

Typical required files:

- `models/count.onnx` for headcount.
- `models/fire_smoke.onnx` for fire/smoke.
- Optional OSNet ReID weights when headcount ReID is enabled.
- InsightFace `buffalo_l` weights/cache for attendance. Prepare the cache before an offline deployment.
- Approved attendance photo folders and a writable attendance database path, if attendance is enabled.

Camera tampering/disconnection detection is implemented in agent code and has no separate model file. Logs and local evidence also need writable persistent locations if the deployed setup stores them on the agent.

Set the agent service environment with production values for `HERITAGE_BASE_URL`, `HERITAGE_API_BASE`, `WS_URL`, `ORG_ID`, `HERITAGE_API_KEY`, `REDIS_URL`, and approved upload paths. Keep secrets in the deployment secret store. The agent fetches its production camera list from `GET /v1/cameras/cam-info`; it does not use `config/local_test_state.json` as the production source.

### B2. Create the camera record in the UI

Use **Cameras → Add Camera** to create the basic record: name, location, branch, floor, block, site, camera type, IP address, RTSP port, resolution, status, tags, and camera credentials.

The current UI does not expose the full RTSP URL or use-case settings. After creating the record, use the camera ID for the configuration step below. Set the camera online only when its stream is reachable.

### B3. Set the RTSP URL and use cases

Camera create/update APIs:

```http
POST /v1/cameras
PUT /v1/cameras/<CAMERA_ID>
```

Use an administrator's signed-in JWT with camera write permission. The agent API key is not the administrator JWT. Set `cameraPath` to the full RTSP URL. Password characters reserved by URLs must be percent-encoded.

The camera API does not expose every setting in the MongoDB camera model. Use the notes below to see what can be configured through Postman today and where manual work or a code change is still needed.

### Fire and smoke

The camera API accepts the `fireSmoke` object. The backend validator and MongoDB model accept the three labels expected by the agent, in this order: `fire`, `default`, `smoke`.

- `default` keeps the model output channels aligned. It is not an incident category.
- Only `fire` and `smoke` detections can create incidents.
- The backend schema and validation were updated to accept `default` for this model.

### Attendance

The camera API accepts some fields in the `attendance` object. The MongoDB camera model has additional fields for entry/exit behavior and zones, but the current create/update validators omit fields such as `type` and `exitZoneConfig`.

Add the missing fields to both camera validators before relying on Postman to configure the complete attendance workflow. Until then, verify the saved camera record and the agent's `/v1/cameras/cam-info` response.

### Headcount

The MongoDB camera model includes `headCount`, but the camera create/update API validators do not accept it. The current manual setup is to update that camera document directly in MongoDB. The agent mapping also does not currently forward `aggLogDir` or a custom aggregation interval.

### Unauthorized access

The MongoDB camera model includes `unauthorizedAccess`, and separate backend APIs manage unauthorized-access alert records. The camera create/update API does not accept the per-camera access policy. A direct MongoDB edit can store a blacklist, but the current agent mapping drops the per-camera allowed list and restricted zone. This is not a complete production configuration path; the backend API and agent mapping need to be aligned.

After updating through Postman, read the camera record back and confirm that the response and saved document contain the fields. The backend validator strips unknown fields, so a successful HTTP response alone does not prove a field was saved.

### B4. Configure attendance photos on the production agent

Use the same folder arrangement as local testing, but store it in the persistent data directory on the production **agent host**:

```text
/opt/visai/data/attendance/train/
  EMP001/
    front.jpg
    side.jpg
  EMP002/
    front.jpg
```

Set the camera's attendance paths to the agent paths, for example:

```json
"attendance": {
  "name": "attendance",
  "type": "entry",
  "trainDir": "/opt/visai/data/attendance/train",
  "dbPath": "/var/lib/visai/attendance/employee_db.pkl",
  "logDir": "/var/log/visai/attendance",
  "threshold": 0.45
}
```

For an exit camera use `"type": "exit"` and set the correct direction/zone after validating the camera view. The worker builds/updates the face database from employee-code folders and writes to `dbPath`. Ensure the service account can read photos and write the database. Back up and protect the database. The current agent API adapter does not pass `base_db_path`, so production must use an existing complete `dbPath` or have that seed behavior added and verified.

### B5. Configure headcount in MongoDB (current workaround)

The backend's camera API currently strips `headCount`. A developer can add it directly to the camera document in the correct MongoDB database and `cameras` collection:

```javascript
db.cameras.updateOne(
  { _id: "<CAMERA_ID>", orgId: "<ORG_ID>" },
  {
    $set: {
      headCount: {
        onnx: "/opt/visai/models/count.onnx",
        confThreshold: 0.3,
        logDir: "/var/log/visai/headcount/realtime",
        aggLogDir: "/var/log/visai/headcount/aggregate",
        targetFps: 6
      }
    }
  }
)
```

Back up the document first. Use both camera ID and organization ID in the filter, then check `matchedCount`/`modifiedCount` and read the field back. The agent adapter currently forwards the ONNX path, confidence, log directory, and target FPS; it does not forward `aggLogDir` or an aggregation interval. The worker defaults to 900 seconds (15 minutes) for API mode unless the adapter is changed to pass an interval.

### B6. Unauthorized-access configuration: what MongoDB can and cannot do

**Current support**

- **MongoDB:** A direct update can store a blacklist. For the agent to read it, the raw field must use the snake_case form `unauthorized_access.blacklisted_people`.
- **Allowlist and zone:** The current agent builds these under a nested `cameras` list, but the supervisor reads them from the top level. They do not reach the detector reliably.
- **Field names:** The backend model uses camelCase (`unauthorizedAccess`, `blacklistedPeople`, `cameraId`, `allowedPeople`). The agent adapter reads snake_case (`unauthorized_access`, `blacklisted_people`, `camera_id`, `allowed_people`). Writing only the camelCase model shape to MongoDB will not fix the mismatch.
- **Backend API:** Camera create/update validation does not accept the camera policy field. Unauthorized-access APIs manage alert records and workflow; they do not configure camera employee policies.
- **UI:** There are no camera policy controls.

**Development-only blacklist example**

This raw MongoDB update can be used to check blacklist delivery to the attendance worker:

```javascript
db.cameras.updateOne(
  { _id: "<CAMERA_ID>", orgId: "<ORG_ID>" },
  {
    $set: {
      unauthorized_access: {
        enabled: true,
        blacklisted_people: [
          { employee_code: "EMP-900", employee_name: "Test Employee" }
        ]
      }
    }
  }
)
```

Before using it, back up the development document. Then verify the field appears in `/v1/cameras/cam-info` and the attendance worker log receives the blacklist. This bypasses Mongoose validation. It does not configure an allowlist or restricted zone, so it is not complete camera-specific authorization.

**Work required for full production support**

- Accept and validate the policy in both camera create and update APIs.
- Add camera policy controls to the UI or provide a supported admin endpoint.
- Align backend field names with the agent mapping.
- Pass `enabled`, `allowed_people`, `blacklisted_people`, and `zone` through the supervisor to the attendance detector.
- Test allowed, unlisted, and blacklisted employees on a live camera.

The local JSON flow can configure access policy for local testing. Production needs the changes above before the same per-camera behavior is supported.

## C. After configuration: verify the live flow

For each camera, verify these points:

- **Camera record:** status is `online`; `cameraPath` contains the correct RTSP URL.
- **Agent configuration:** `/v1/cameras/cam-info` returns the camera under the expected organization.
- **Capture:** agent logs show frames arriving from the RTSP stream.
- **Inference:** the requested worker loads and processes frames without restarting.
- **Event:** the backend receives the expected event with the correct camera, organization, and category.
- **Evidence:** the image/video opens in the UI. A file saved only on the agent disk is not automatically available to the browser.
- **Database/API read-back:** for MongoDB, confirm the update result and reread the document; for API updates, confirm the response retained the fields.

## Developer files to check

- **Local configuration:** `config/local_test_state.json`, `run_local_test.sh`.
- **Production camera fetch/mapping:** `control/api_client.py`.
- **Worker startup/configuration:** `control/supervisor_service.py`.
- **Attendance enrollment/database:** `services/attendance_inference_service.py`, `visai_common/attendance_model.py`.
- **Headcount windowing:** `services/headcount_inference_service.py`.
- **Fire/smoke inference:** `services/fire_smoke_inference_service.py`.
- **Capture and tampering:** `services/capture_service.py`.
- **Backend camera fields and API validation:** `src/models/camera.model.js`, `src/validations/camera.validation.js`.

Keep this guide aligned with the deployed code. When adding a setting, update the Mongo schema, create and update validators, UI/API, agent mapping, runtime worker, and documentation together.
