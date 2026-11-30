# VIS AI Production Deployment Guide

**Audience:** Customer IT, backend, frontend, and VIS AI deployment teams  
**Scope:** Production onboarding and deployment on a hospital on-premises server or in cloud infrastructure  
**Status:** This guide describes the current repository behavior and calls out integration gaps that must be resolved before production go-live.

## 1. Deployment overview

The production system has three deployable parts:

1. **Frontend:** the web application used by administrators and operators.
2. **Backend:** the API and WebSocket service, connected to MongoDB and the approved evidence store.
3. **Agent:** this Python project, installed on a server that can reach the cameras, backend, and Redis. It reads camera configuration from the backend API in production mode.

The local file `config/local_test_state.json` is for local testing. Do not use it as the production camera configuration source. The production agent calls `GET /v1/cameras/cam-info` and builds its runtime configuration from the online camera records returned by the backend.

```text
Administrator UI ──HTTPS──> Frontend ──HTTPS/API──> Backend ──> MongoDB
                                                    ├──> S3 or approved file store
                                                    └──WebSocket──> Agent
Camera RTSP ──────────────────────────────────────────────────────> Agent
Agent ──Redis streams / inference workers─────────────────────────> Agent
Agent ──HTTPS events and evidence─────────────────────────────────> Backend
```

The browser needs a reachable frontend URL. The agent needs reachable backend API and WebSocket URLs. The agent does not need to be exposed as a public web application.

## 2. Decide the hosting arrangement

### On-premises

- Place the agent on a supported Linux server on the hospital camera network.
- Place the backend and MongoDB on hospital-managed infrastructure, or use an approved hosted backend.
- Use hospital DNS and HTTPS certificates for the UI/API where required.
- Keep RTSP streams on the private camera network; firewall only the required camera-to-agent ports.
- Use persistent storage for MongoDB, Redis, model files, enrollment data, logs, and any local evidence store.

### Cloud

- Host the frontend and backend using the approved cloud platform.
- Use managed MongoDB and Redis where approved, or deploy and operate them separately.
- Run the agent where it can reach each camera. If cameras remain on a private hospital LAN, arrange a site-to-site VPN or another approved private connection. Publicly exposing RTSP cameras is not the default recommendation.
- Choose S3 or another approved object store for evidence and configure the backend to return browser-accessible evidence links.

The two arrangements use the same application components. Network routing, data residency, certificates, backups, availability, and security ownership differ and must be decided with customer IT.

## 3. Production prerequisites and owners

Collect information in two phases. The customer supplies its site and camera details; the deployment team creates the organization and provisions the system credentials.

### 3.1 Information supplied by the customer

- **Organization onboarding:** organization name and prefix, initial administrator name and email, and an initial password agreed through the customer's secure credential process.
- **Camera inventory:** camera names and IDs if already assigned, branch, floor, block, location, IP address, RTSP port and path, camera credentials, and the use cases requested for each camera.
- **Network and hosting:** whether the deployment is on-premises or cloud, agent server/network requirements, RTSP reachability, DNS names, and TLS certificate requirements.
- **Evidence storage decision:** approved S3 or other object-storage destination, region, access policy/IAM role, retention policy, and whether evidence must be private or browser-public/signed.
- **Attendance, if enabled:** approved employee enrollment photos, employee-code mapping, consent/retention requirements, and the customer owner authorized to manage enrollment data.

### 3.2 Values created or provisioned by the deployment team

- **Organization ID:** created by the backend during organization onboarding. Record it from the created organization/admin record or backend provisioning output; the customer does not need to provide it in advance.
- **Agent API key:** generated and stored by the backend for that organization. The current `POST /v1/auth/new-org` endpoint returns the initial admin user but does not return the API key. The backend owner must retrieve/provision it through the approved secure process and place it in the agent's production secret store.
- **MongoDB connection string:** configured only for the backend service by the backend/database owner. Do not put MongoDB credentials in the agent environment or ask the customer to provide them unless the customer hosts and administers the database.
- **Frontend, API, and WebSocket URLs:** assigned by the hosting/platform team after DNS, TLS, routing, and WebSocket proxy configuration.
- **Redis endpoint:** provisioned by the platform team and made reachable from the agent.
- **S3 configuration:** backend environment receives the bucket, region, and approved IAM access configuration. The agent should not receive AWS credentials when uploads are performed by the backend.
- **Category IDs and camera configuration:** obtained from the backend records created for the organization; confirm that each category is valid for the corresponding customer organization.
- **Model artifacts and manifest:** supplied and versioned by the VIS AI model owner for the selected use cases.

Keep passwords, API keys, MongoDB credentials, and AWS credentials in a secrets manager or protected service environment. Do not commit them to Git, put them in local test files, or send them in chat.

## 4. Onboard the customer organization

The current backend does not provide an organization creation page in the UI. Its onboarding endpoint is:

```http
POST https://<backend-host>/v1/auth/new-org
Content-Type: application/json
```

Example body (use customer-approved values):

```json
{
  "name": "Example Hospital",
  "prefix": "EH",
  "userName": "Hospital Admin",
  "email": "admin@example-hospital.com",
  "password": "<strong unique password>",
  "code": "ADMIN001"
}
```

The current backend creates an organization, an Admin role, a `SECURITY` department, an initial admin user, and default categories. **The endpoint response returns the user, not the generated organization API key.** The backend owner must retrieve/provision the API key through the approved secure process before the agent can call `cam-info`.

The endpoint is not authenticated in the current route. Protect it operationally and have the backend owner restrict or disable public organization creation in production.

## 5. Configure the backend

Set backend values in the backend service environment, not in the agent `.env`:

```dotenv
NODE_ENV=production
PORT=<backend-listen-port>
MONGODB_URL=<production-mongodb-uri>
JWT_SECRET=<long-random-secret>
JWT_EXPIRES_MINUTES=<approved-access-token-lifetime>
JWT_REFRESH_EXPIRES_DAYS=<approved-refresh-token-lifetime>

AWS_REGION=<bucket-region>
AWS_BUCKET=<evidence-bucket-name>
AWS_ACCESS_KEY_ID=<provided-through-secret-manager-or-role>
AWS_SECRET_ACCESS_KEY=<provided-through-secret-manager-or-role>
PUBLIC_BASE_URL=<browser-accessible-evidence-base>
```

The current backend code reads `MONGODB_URL`, `PORT`, JWT settings, and the listed AWS/S3 settings. The S3 upload middleware uses AWS S3 and these credentials. Prefer a narrowly scoped IAM role over long-lived access keys if the deployment platform and backend implementation support it.

### Evidence storage route behavior in the inspected backend

- `POST /v1/incidents/video/upload/cam` writes to local backend disk and is currently configured without route authentication.
- `POST /v1/incidents/video/upload` uses S3 middleware and requires a backend **JWT** bearer token.
- The agent's current uploader sends `HERITAGE_API_KEY` as a bearer token. An organization API key is not automatically a JWT. Therefore, merely changing the agent upload path to `/video/upload` is **not sufficient** for production S3 upload; the backend and agent authentication contract must be aligned and tested.
- The agent defaults `HERITAGE_IMAGE_UPLOAD_PATH` to `/v1/attendance/image/upload`, but that route is not present in the inspected backend. Image uploads fall back to the incident upload route. Confirm or implement the production image route and authorization behavior.
- The current S3 controller builds a URL from `PUBLIC_BASE_URL` and the object key. Confirm whether the bucket is public or the system should use signed URLs; do not expose patient/security evidence publicly without customer approval.

Treat the upload/authentication/link behavior as a production readiness item. Validate a real image and video upload end to end and confirm the UI can open the returned evidence URLs before go-live.

## 6. Configure the frontend

Deploy the frontend build to the customer-approved web host and configure its API base URL to the production backend. The frontend source/build configuration is not present in this agent repository, so use the frontend project's deployment guide and confirm its environment-variable names with that team.

Required network behavior:

- Browser can reach the frontend over HTTPS.
- Browser can reach the backend API and evidence URLs.
- Backend CORS allows only the intended frontend origin(s).
- Reverse proxy supports WebSocket upgrade for the WebSocket URL.
- Browser authentication uses the backend's normal login/token flow.

An `app.hospital.example` UI domain and an `api.hospital.example` API domain are examples only; the customer IT/backend owner supplies the actual addresses.

## 7. Configure and install the agent

### Production agent environment

Create a production service environment on the agent host. These are variable names used by this agent; obtain the values from the backend/customer owners:

```dotenv
HERITAGE_API_BASE=https://<backend-api-host>
HERITAGE_BASE_URL=https://<backend-api-host>
WS_ENABLED=1
WS_URL=wss://<backend-websocket-host>/<configured-path>
ORG_ID=<customer-organization-id>
HERITAGE_API_KEY=<customer-agent-api-key>
REDIS_URL=redis://<redis-host>:<port>/<db>

HERITAGE_UPLOAD_PATH=<backend-approved-evidence-upload-path>
HERITAGE_IMAGE_UPLOAD_PATH=<backend-approved-image-upload-path>
UPLOAD_TIMEOUT_SEC=900
```

Do not copy the developer `.env`. Do not use `127.0.0.1` unless that service is running on the agent host. Obtain the WebSocket path from the backend/reverse-proxy owner; it is not necessarily the API base URL with `ws://` prepended. Use `wss://` when connecting through HTTPS/TLS.

Also configure the organization-specific category IDs required by enabled use cases, including fire/smoke and camera tampering. The exact variables are documented in the agent `.env` template and should be populated from the customer's category records.

### Agent installation

1. Provision a supported Linux server/VM and install the required OS libraries, camera codecs, and Python version supported by the pinned dependencies.
2. Clone the reviewed agent release, create its virtual environment, and install `requirements.txt`.
3. Install/enable persistent Redis and configure `REDIS_URL`.
4. Provision the approved model assets described in Section 9.
5. Set production secrets through the approved secret mechanism.
6. Configure the agent to run under a process supervisor or container orchestrator with restart policy, log rotation, and health monitoring.
7. Start in API mode and confirm the agent fetches the right organization's online cameras from `/v1/cameras/cam-info`.

`run_local_test.sh` and `config/local_test_state.json` are local-test tools. Do not use them as the production launch/configuration source. Review `restart.sh` and the deployment scripts for the specific release before using them in production; local defaults and hard-coded values must not be assumed to be production values.

## 8. Configure cameras and use cases

### What the current UI Add Camera form contains

In the UI, open **Cameras → Add Camera**. The current form provides fields for:

- Branch, site, camera name, location, floor, and block.
- Camera type, resolution, IP address, RTSP port, and status.
- Username, password, and tags.

The form does **not** include a field for the full RTSP URL (`cameraPath`) or controls for selecting/configuring Headcount, Attendance, or Fire/Smoke. The edit-camera form has the same limitation. Therefore, adding a camera in the UI creates the camera's basic record, but does not by itself connect the RTSP stream to the agent or select its inference use cases.

### What currently needs Postman/backend support

The backend exposes authenticated camera endpoints:

```http
POST /v1/cameras       # create a camera (Cameras: Write permission)
PUT  /v1/cameras/:id   # update a camera (Cameras: Write permission)
```

Use the UI for the basic camera record if convenient, then use the returned camera ID in Postman to set `cameraPath` and the supported model configuration. Or create the record in Postman with the standard fields. These endpoints require a signed-in user's **JWT bearer token** with Cameras Write permission; the agent organization API key is not the token for these UI/API operations.

The backend currently accepts `cameraPath`, `attendance`, and `fireSmoke` fields in camera create/update validation. The `headCount` field exists in the Mongo camera model and the agent reads it, but it is omitted from **both** camera Joi request schemas in `VIS-backend/src/validations/camera.validation.js`: the `createCamera` schema and the `updateCamera` schema. Since `VIS-backend/src/middlewares/validate.js` enables `stripUnknown: true`, a request containing `headCount` can succeed while silently dropping that field before the controller saves the camera. This is why headcount cannot currently be configured through either camera creation or camera editing via this API.

### Per-camera unauthorized-access configuration: current support

The camera edit UI does **not** have controls for an employee allowlist, a blacklist, or a restricted zone. In the inspected backend, `VIS-backend/src/models/camera.model.js` defines an `unauthorizedAccess` MongoDB field, but `VIS-backend/src/validations/camera.validation.js` does not include that field in either the camera create or update request schema. Therefore, the current authenticated `POST /v1/cameras` and `PUT /v1/cameras/:id` endpoints do not provide a supported way to save this configuration through Postman. The backend's Unauthorized Access endpoints manage alert records; they are not camera allowlist configuration endpoints. No camera-configuration endpoint for these lists is documented in the inspected Swagger comments/specification.

The model's shape also matters: `unauthorizedAccess.blacklistedPeople` is a list at the camera-document level (effectively organization-wide if copied onto multiple camera documents), while `unauthorizedAccess.cameras[]` contains camera-specific `cameraId`, `zone`, and `allowedPeople`. So the blacklist is **not** nested inside each `cameras[]` rule in this schema. The `cameraId` in a `cameras[]` entry identifies the camera whose zone and allowlist that entry describes; it is repeated even when the parent MongoDB record is itself a camera document.

Intended MongoDB shape for one camera (illustrative only; direct database edits are not a supported operational workflow in this build):

```json
{
  "unauthorizedAccess": {
    "blacklistedPeople": [
      { "employeeCode": "EMP-900", "employeeName": "Example Blacklisted Employee" }
    ],
    "cameras": [
      {
        "cameraId": "<THIS_CAMERA_ID>",
        "zone": { "x1": 0.25, "y1": 0.0, "x2": 1.0, "y2": 1.0 },
        "allowedPeople": [
          { "employeeCode": "EMP-001", "employeeName": "Example Authorized Employee" }
        ]
      }
    ]
  }
}
```

Do not treat writing this JSON directly to MongoDB as sufficient to enable enforcement. The current agent adapter in `control/api_client.py` looks for snake_case (`unauthorized_access`, `blacklisted_people`, `camera_id`, `allowed_people`), while the backend model/API response uses camelCase. The adapter and supervisor also expect a different flattened per-camera config shape. Consequently, the saved MongoDB document is not currently mapped reliably into the attendance worker; an empty allowlist or a missing blacklist can result. A successful database write alone does not prove the camera is enforcing the intended policy.

**Production readiness:** per-camera employee authorization is not currently configurable in the UI, through the inspected camera API/Postman validation, or through Swagger. Before relying on it at a customer site, the product/backend owner must add UI controls (or an explicitly supported API), validate and persist the chosen configuration, settle whether blacklists are organization-wide or camera-specific, align camelCase API fields with the agent's expected structure, and verify the effective config and both allowed/denied test cases in the worker logs. Until that end-to-end work is released and verified, treat this capability as an enhancement/pending production item—not as something enabled by directly editing MongoDB.

The camera metadata request fields include `name`, `status`, `location`, `branch`, `floor`, `block`, `site`, `cameraType`, `resolution`, `ipAddress`, and `rtspPort`. `cameraPath` is the **full RTSP URL**, not merely the IP address. The UI separately collects IP address and credentials, but it does not construct or submit `cameraPath` in the current source. Keep camera credentials protected and avoid including real values in shared examples.

### Combined camera update example: Attendance, Headcount, and Fire/Smoke

One camera record can carry more than one use-case configuration. For an existing camera, use the authenticated edit endpoint `PUT /v1/cameras/<CAMERA_ID>` with a user's JWT that has **Cameras: Write** permission. The following is the intended combined request body after the backend accepts all listed fields:

```json
{
  "cameraPath": "rtsp://<user>:<URL-encoded-password>@<camera-ip>:554/<stream-path>",
  "attendance": {
    "name": "attendance",
    "type": "entry",
    "logDir": "/var/log/visai/attendance",
    "trainDir": "/opt/visai/data/attendance/train",
    "threshold": 0.45,
    "dbPath": "/var/lib/visai/attendance/employee_db.pkl",
    "exitDirection": "left_to_right",
    "movementThreshold": 20,
    "trackingFrames": 15,
    "minCrossingDistance": 20,
    "directionConsistencyThreshold": 0.45,
    "exitZoneConfig": {
      "exitZoneXStart": 0.25,
      "exitZoneXEnd": 1,
      "exitZoneYStart": 0,
      "exitZoneYEnd": 1,
      "framesInZoneRequired": 2,
      "framesAfterZoneRequired": 5
    }
  },
  "headCount": {
    "onnx": "/opt/visai/models/count.onnx",
    "confThreshold": 0.3,
    "logDir": "/var/log/visai/headcount/realtime",
    "aggLogDir": "/var/log/visai/headcount/aggregate",
    "targetFps": 6
  },
  "fireSmoke": {
    "name": "fire-smoke",
    "onnx": "/opt/visai/models/fire_smoke.onnx",
    "inputSize": [800, 800],
    "conf": 0.25,
    "iou": 0.45,
    "labels": ["fire", "smoke"],
    "targetFps": 8,
    "coolDown": 30
  }
}
```

### Local workstation values for the combined request

For the current Mac test setup, the agent project is at `/Users/admin/Desktop/Heritage_client_code/VIS-agent`. The following body uses that workstation's actual model, enrollment, database, and log paths. It is a **local test example**: these `/Users/admin/...` paths will not exist on a hospital Linux server and must be replaced with the installed agent paths before deployment. Add the real RTSP URL in Postman on your own machine; camera credentials are intentionally shown as placeholders here.

```json
{
  "cameraPath": "rtsp://<camera-user>:<URL-encoded-password>@<camera-ip>:<port>/<stream-path>",
  "attendance": {
    "name": "attendance",
    "type": "entry",
    "logDir": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/logs/attendance",
    "trainDir": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/models/train",
    "threshold": 0.41,
    "dbPath": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/models/employee_db_local_test.pkl",
    "exitDirection": "left_to_right",
    "movementThreshold": 20,
    "trackingFrames": 15,
    "minCrossingDistance": 20,
    "directionConsistencyThreshold": 0.45,
    "exitZoneConfig": {
      "exitZoneXStart": 0.25,
      "exitZoneXEnd": 1,
      "exitZoneYStart": 0,
      "exitZoneYEnd": 1,
      "framesInZoneRequired": 2,
      "framesAfterZoneRequired": 5
    }
  },
  "headCount": {
    "onnx": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/models/count.onnx",
    "confThreshold": 0.3,
    "logDir": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/headcount_logs",
    "aggLogDir": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/headcount_logs/headcount_aggregation",
    "targetFps": 6
  },
  "fireSmoke": {
    "onnx": "/Users/admin/Desktop/Heritage_client_code/VIS-agent/models/fire_smoke.onnx",
    "inputSize": [800, 800],
    "conf": 0.3,
    "iou": 0.45,
    "labels": ["fire", "default", "smoke"],
    "targetFps": 6
  }
}
```

Use `"type": "exit"` on the exit camera. The attendance database filename above is the local test database from `config/local_test_state.json`; it is not a production database to copy to another site. The face-enrollment photos used to build it are under the configured training folder.

**Important before sending this request:** the backend version inspected for this guide strips `headCount` from both camera create and update requests and strips several attendance keys, including `attendance.name`, `attendance.type`, and `attendance.exitZoneConfig`. Consequently, this example documents the intended combined configuration, but the current backend will not persist all of it as written. Have the backend schema updated to accept these fields, then confirm the response and MongoDB record before expecting the agent to run all three use cases from that camera. The agent API adapter also currently does not forward `aggLogDir`; it uses its configured/default aggregate log directory. These are backend/adapter integration tasks, not fixes to the JSON paths.

Set `attendance.type` to `entry` on an entry camera and `exit` on an exit camera. If the site uses separate physical entry and exit cameras, configure each camera's record with the appropriate type and camera-specific direction/zone values. The example movement and zone values are illustrative; calibrate them for the actual camera view. Headcount and Fire/Smoke can be enabled on the same camera record as Attendance if the agent host can process the combined workload.

Do not assume that the entry/exit behavior should be reverted for production. `type` is per-camera configuration that tells the attendance worker which crossing the camera represents. Before release, review the agent's source-control changes and keep approved fixes; exclude local-only files and test configuration such as `config/local_test_state.json`, local media paths, and local launch overrides. A production release should use reviewed code and production paths, not an automatic rollback of attendance logic.

**Current API limitation—do not expect the full example to apply unchanged.** In `VIS-backend/src/validations/camera.validation.js`, neither `createCamera` nor `updateCamera` defines a `headCount` request field. The Mongo camera model has a `headCount` schema, but `VIS-backend/src/middlewares/validate.js` strips unknown request fields, so both POST and PUT can omit it silently. The update schema accepts `cameraPath`, `fireSmoke`, and only a subset of `attendance`; it strips `attendance.name`, `attendance.type`, `attendance.exitZoneConfig` and `fireSmoke.name`. The create schema also omits `attendance.exitZoneConfig`. The backend owner must extend and validate both schemas, then verify that the POST/PUT response and saved MongoDB document retain the intended values. The UI also lacks these use-case controls, so Postman/API is required unless the UI is enhanced.

**Fire/smoke label compatibility—backend change required:** the current agent's ONNX model metadata/decoder expects the ordered classes `fire`, `default`, `smoke`. The `default` class is part of the model output mapping and should not create an incident. In `VIS-backend/src/validations/camera.validation.js`, both the create and update validators currently allow only `fire` and `smoke` in `fireSmoke.labels`. The Mongoose enum in `VIS-backend/src/models/camera.model.js` (`fireSmokeSchema.labels`) also allows only those two labels. The backend owner must update both files consistently to accept and persist the three ordered labels. Then confirm the camera API response/MongoDB record and the agent runtime configuration contain `labels: ["fire", "default", "smoke"]`. Until then, adding `default` through Postman may be rejected or stripped, and the agent will continue failing detector initialization with a runtime-label/ONNX-metadata mismatch. Preserve the model's class order; the `default` class should not create an incident. A saved Fire/Smoke object alone does not prove inference is running.

`trainDir`, `dbPath`, `logDir`, model paths, and evidence paths refer to the **agent host**, not the backend host. Create the directories with appropriate service-user permissions. The agent API mapping currently passes Attendance `trainDir` and `dbPath`, but not `base_db_path`. Its Headcount mapping currently reads `onnx`, `confThreshold`, `logDir`, and `targetFps`; it does not map `aggLogDir`. Production API mode currently uses a 900-second headcount aggregation default unless the mapping is changed to pass an interval. Include the necessary adapter work in production readiness if these unmapped values are required. Provide approved face enrollment photos and document consent, retention, access, and database backup handling.

The camera tampering detector is code-based in the capture service and does not need an ONNX path or a `tampering` object in this request. It runs for captured cameras subject to the agent's enabled configuration and requires the organization-specific obstruction/disconnection category IDs in the protected agent environment.

Production API mode currently falls back to a 900-second headcount aggregation window unless the mapping is updated to pass a configured interval. Local values in `local_test_state.json` do not change production API mode.

### Camera tampering

The capture service starts the code-based tampering detector for cameras it captures; no model file or `tampering` model object is needed. It detects sustained dark/obstructed frames and missing frames. Configure valid organization-specific obstruction and disconnection category IDs in the protected agent environment. Test both cases on the deployed camera stream.

### General camera API request skeleton

Use the API's authenticated camera create flow (`POST /v1/cameras`) with a user bearer token that has camera write access. The common fields below are required by current request validation; add one model-specific object above as supported:

```json
{
  "name": "ER Entrance Camera",
  "status": "online",
  "location": "ER Entrance",
  "branch": "<branch-id-or-name>",
  "floor": "Ground Floor",
  "block": "A",
  "site": "hospital",
  "cameraType": "bullet",
  "resolution": "1080p",
  "ipAddress": "<camera-private-ip>",
  "rtspPort": 554,
  "cameraPath": "rtsp://<user>:<encoded-password>@<camera-ip>:554/<stream-path>",
  "tags": []
}
```

Create or update one record per camera. Mark it `online` only when the stream is reachable and ready; the current agent API adapter filters to online cameras. Do not put the camera model list inside the `credentials` object.

## 9. Model and data assets

Model weights are excluded from Git in this checkout. Transfer approved, versioned assets through the deployment artifact store, not by copying a developer machine wholesale.

For a deployment using headcount, fire/smoke, tampering, and optionally attendance:

- `models/count.onnx`: headcount detector.
- `models/fire_smoke.onnx`: fire/smoke detector.
- `models/osnet_ain_ms_d_m.pth.tar`: optional headcount ReID model when configured/enabled; otherwise the code can use tracker fallback.
- Camera tampering: no separate weight file; it is implemented in agent code.
- Attendance: InsightFace `buffalo_l` weights are used by the attendance implementation and are usually cached by InsightFace outside the project `models` directory. Provision the required weights for offline operation.
- Attendance employee photos and generated database are customer data, not model weights. Provision only approved data and the configured persistent paths.

Do not include local test videos, debug artifacts, arbitrary `.pkl` databases, local employee photos, logs, caches, `.DS_Store`, or the developer's local state file in the production package.

## 10. Environment and URL map

| Setting | Service | Purpose |
|---|---|---|
| `MONGODB_URL` | Backend | Production MongoDB connection |
| `AWS_REGION`, `AWS_BUCKET`, S3 access mechanism, `PUBLIC_BASE_URL` | Backend | S3 evidence upload and returned evidence URL, if S3 is selected |
| Frontend API base URL (name is frontend-project-specific) | Frontend | API requests to production backend |
| `HERITAGE_API_BASE` | Agent | Camera configuration API address |
| `HERITAGE_BASE_URL` | Agent | Base for evidence upload URLs |
| `WS_URL` | Agent | WebSocket endpoint supplied by backend/proxy owner |
| `ORG_ID`, `HERITAGE_API_KEY` | Agent | Organization identity and camera configuration fetch |
| `REDIS_URL` | Agent | Redis stream/bus connection |
| `HERITAGE_UPLOAD_PATH`, `HERITAGE_IMAGE_UPLOAD_PATH` | Agent | Evidence routes; must match deployed backend and auth behavior |
| Model/category/path fields | Backend camera record + agent | Select models, weights, categories, and agent-side data paths |

Do not assume the frontend URL, API URL, WebSocket URL, and S3 evidence URL are identical. Obtain and test each one separately.

## 11. Pre-go-live gaps to resolve

The following items are visible in the inspected source and need an owner/decision before production acceptance:

1. **S3 upload authentication:** the backend S3 route requires a JWT, while the agent currently sends its API key as a bearer token. Add an approved service-auth path or change the agent/backend contract; then validate uploads.
2. **Attendance image route:** the agent's default attendance image route is absent in this backend checkout. Add the route or configure a verified fallback route.
3. **Camera use-case API validation:** in `VIS-backend/src/validations/camera.validation.js`, add and validate `headCount` in both `createCamera` and `updateCamera`, and accept the complete `attendance` tracking/zone configuration. Align Fire/Smoke label validation with the ONNX class order expected by the agent. Confirm the API preserves all fields and the agent consumes them. The current UI does not expose these settings.
4. **Customer API key provisioning:** organization creation generates an API key but does not return it. Define a secure retrieval/provisioning process.
5. **Attendance base database:** API mode does not currently map `base_db_path`. If production requires seeding from a base pickle, add and validate the field or provision a prebuilt `dbPath`.
6. **Camera-specific unauthorized access:** the current UI/API/agent mapping has mismatches for per-camera allowlists/blacklists; treat it as not production-ready until the workflow is aligned and tested.
7. **Secrets and public evidence:** choose public versus signed evidence URLs, ensure correct bucket permissions, and rotate any credentials previously shared outside the secret manager.
8. **Deployment scripts:** review script defaults, service user, paths, agent ID, worker count, and monitoring against the hospital's production topology.

These are implementation/configuration gaps, not setup steps that can be solved by changing `local_test_state.json`.

## 12. Deployment verification

Before enabling all cameras:

1. Verify frontend login and organization scope.
2. Verify backend health, MongoDB connection, Redis connectivity, and WebSocket upgrade through the production proxy.
3. Verify the agent fetches only the intended organization's online camera records.
4. Start with one camera and one use case. Confirm RTSP frames, model initialization, event creation, and evidence upload.
5. Open the evidence URL from the actual browser/UI, not only from the backend server.
6. Test camera tampering by obstructing the lens and by stopping the stream; confirm the expected categories and evidence.
7. For headcount, compare a few known windows with stored records and the UI aggregation range.
8. If attendance is enabled, validate approved enrollment photos, ENTRY/EXIT behavior, persistent database path, and report timing.
9. Add remaining cameras gradually, monitor CPU/GPU, memory, storage, network, worker restarts, and error logs.
10. Reboot the host in a planned maintenance window and confirm services recover without manual shell sessions.

## 13. Summary

- `config/local_test_state.json` and the developer `.env` are not production deployment inputs.
- Production still requires protected service environment values and backend-managed camera configuration.
- Model weights are provisioned separately because they are excluded from Git.
- Camera RTSP URLs are saved as `cameraPath`; the agent consumes online camera records from the backend API.
- Tampering is code-based and runs per captured camera; it does not need model weights.
- Resolve the readiness gaps in Section 11—especially S3 service authentication and headcount API validation—before calling the deployment production-ready.
