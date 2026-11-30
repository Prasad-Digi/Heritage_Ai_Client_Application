# VIS AI local setup guide for teammates

This guide runs the frontend, backend, and AI agent on one developer machine. The agent sends detection events to the local backend. Do not use the production `restart.sh`/hosted supervisor command for this setup.

## 1. Repositories and prerequisites

Keep the three repositories in sibling folders, or adjust paths in the commands below:

```text
your-workspace/
  vis-ai-ui/
  vis-ai-backend-master/
  vis-ai-agent2.0-all-models-working/
```

For the client-provided source versions, use the `all-models-working` branch for the agent and the `master` branch for both the UI and backend. Confirm with your team if they have since supplied newer branch instructions.

Install these before starting:

- Git
- Node.js 20 or later and npm
- Python 3 and `venv` support
- MongoDB running locally
- Redis running locally
- The two model files: `models/count.onnx` and `models/fire_smoke.onnx`
- Optional test clips: one people video and one fire/smoke video

The model files and video clips may be large. Transfer them using the team's approved storage; do not commit them unless the repository's policy explicitly allows it.

## 2. Configure and start MongoDB and Redis

The defaults used in this guide are:

- MongoDB: `mongodb://127.0.0.1:27017/ai-vision`
- Redis: `redis://127.0.0.1:6379/0`

The agent launcher does **not** install or start Redis. It only connects to Redis at `127.0.0.1:6379`; start Redis before launching the agent. MongoDB must also be running before the backend starts.

One portable option is Docker Desktop / Docker Engine. On first run, start both containers:

```bash
docker start visai-mongo || docker run -d --name visai-mongo -p 27017:27017 mongo:7
docker start visai-redis || docker run -d --name visai-redis -p 6379:6379 redis:7
```

For native installs, start Redis with `brew services start redis` on macOS with Homebrew, or `sudo systemctl start redis-server` on Ubuntu/Debian. Start MongoDB using the service name installed by your MongoDB package. If a command reports that the service/package is missing, install it for your OS first. Do not run both a Docker and native service on the same port.

Confirm both services are reachable before proceeding. If the command line clients are installed:

```bash
mongosh "mongodb://127.0.0.1:27017/ai-vision" --eval 'db.runCommand({ ping: 1 })'
redis-cli -h 127.0.0.1 -p 6379 ping
```

Mongo should return `ok: 1`; Redis should return `PONG`. If either command fails, start/install that local service and resolve it before starting the application.

## 3. Start the backend

In terminal 1:

```bash
cd /path/to/your-workspace/vis-ai-backend-master
npm install
npm run dev
```

The backend's `dev` script runs `nodemon src/index.js`. In the tested local setup, `.env` sets `PORT=4000`; backend configuration defaults to port 3000 if `PORT` is absent. Use the same port in the frontend and agent configuration. Check the startup output and open `http://localhost:4000` if the app exposes its API root there.

The backend repository used for this setup has no `.env.example`. Create a local `.env` from a trusted team template and set at minimum a local MongoDB URL (`MONGODB_URL=mongodb://127.0.0.1:27017/ai-vision`) and a free port (`PORT=4000`). Authentication also needs the token secrets/config expected by that backend's `src/config/config.js`. If your local checkout already has a working `.env`, keep it private and do not share it. Some features may need optional provider credentials; do not copy production secrets into a local test environment.

## 4. Start the frontend

In terminal 2:

```bash
cd /path/to/your-workspace/vis-ai-ui
npm install
npm run dev
```

In `src/utils/endpoints.js`, set `HOSTNAME` to the backend URL, for example:

```js
export const HOSTNAME = "http://localhost:4000";
```

Vite is configured for port 3000 in this checkout. Open the exact URL printed by Vite, normally `http://localhost:3000`.

## 5. Prepare the Python agent

In terminal 3, from the agent repository root:

```bash
cd /path/to/your-workspace/vis-ai-agent2.0-all-models-working
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

On Windows PowerShell, activate with `.venv\\Scripts\\Activate.ps1`; use WSL for the provided Bash launcher. Keep `.venv` local and do not share it between machines.

Verify the required model files exist:

```bash
test -f models/count.onnx && echo "count model found"
test -f models/fire_smoke.onnx && echo "fire/smoke model found"
```

For this local demo, the original developer used sample MP4 videos downloaded from Google and saved them on that machine. Each teammate must put their own approved sample clips on their machine (or use the team's approved shared source); these files are not included in the repository. Update `config/local_test_state.json` so the camera's `rtsp` value is the full local path to the selected MP4, for example:

```json
"rtsp": "/Users/yourname/Videos/people-sample.mp4"
```

Despite the config key being named `rtsp`, this local test uses a file path, not an actual RTSP camera URL. Use a path valid on your OS. Only one clip is selected per camera at a time. To change clips, edit this value and save; the supervisor checks desired state every 10 seconds.

The config refers to model files with paths relative to the agent root:

- Headcount: `models/count.onnx`
- Fire/smoke: `models/fire_smoke.onnx`

## 6. Set up a local test organization and IDs

The local test config must use an organization and camera that exist in the local backend. Use your team's approved onboarding flow, sign in to the local UI, and create a camera if needed. Get the organization and camera IDs from the UI/API response or local MongoDB (`organisations` and `cameras`). The local launcher reads `ORG_ID` from the agent `.env`; it sends events to the local WebSocket backend at port 4000.

Update `config/local_test_state.json` with your organization's ID, camera ID, and video path. Set `ORG_ID` in the agent `.env` to that same organization. Keep local credentials in the ignored `.env`; do not copy another person's password or production API keys into the repo.

## 7. Run the agent

With the virtual environment active, run from the agent root:

```bash
./run_local_test.sh
```

The launcher sources the agent `.env`, connects events to `ws://127.0.0.1:4000/`, uses local Redis, reads `config/local_test_state.json`, and polls desired state every 10 seconds. It does not use hosted API supervisor mode.

If the supervisor is already running, stop that process with `Ctrl+C` before starting another. Agent and inference logs are under `logs/`.

## 8. Verify the end-to-end test

1. Confirm the backend terminal shows a successful start and MongoDB connection.
2. Confirm the agent logs show capture and the requested inference workers starting. Look for successful model initialization. Check `logs/inference1_headcount.err` and `logs/headcount_local-headcount.log` if headcount exits or repeatedly restarts. A running fire/smoke worker does not prove headcount loaded successfully.
3. Open the Vite URL and sign in with the local test account created in step 6.
4. For the people clip, open **Dashboard → Headcount Analysis**, choose the local camera, and select a date range covering the test. Headcount records are periodic samples (the model config aggregates in 10-second windows); they do not represent unique people seen over the whole video.
5. For the fire/smoke clip, open **Incidents** and refresh. An incident appears only when detections pass the configured confidence/trigger rules.
6. **Cameras** shows camera status. This test configuration does not provide a live video preview.

## Local attendance test

The attendance model is enabled by adding its model ID to the test camera's `models` list. The original `models/employee_db.pkl` contains 34 face embeddings. Local test enrollments belong in a separate database file so the original stays unchanged; the current local test config points to `models/employee_db_local_test.pkl`. Attendance events are matched to local backend users by employee `code` (or user ID); database keys must match those values in the same organization for the UI to associate them with a user.

The current `models/train` directory has loose image files, not one folder per employee. To build a separate database from approved employee images, arrange them like this, with each folder named for the employee's code:

```text
models/train/
  EMPLOYEE_CODE_1/
    front.jpg
    side.jpg
  EMPLOYEE_CODE_2/
    front.jpg
    side.jpg
```

Set `db_path` in `config/local_test_state.json` to a new filename that does not yet exist, then restart the agent. The builder uses each folder name as the employee code. Use only employee images approved for this purpose.

For a meaningful attendance check, set the camera's `rtsp` value to a video with clear views of an enrolled employee, then run `./run_local_test.sh`. Look for “Created system for cam” in the attendance inference log, and attendance events in `logs/attendance/` and the app's **Attendance** page. A fire-only clip can start the worker, but cannot confirm face recognition.

### Add a local employee face to the attendance database

The existing `models/employee_db.pkl` is loaded as-is at startup. To preserve it, make a separate copy for local testing, then add one consenting test employee's embedding to that copy:

```bash
cp models/employee_db.pkl models/employee_db_local_test.pkl
mkdir -p models/enrollment/EMPLOYEE_CODE
# Copy a few clear JPG/PNG photos of that employee into the folder above.
./.venv/bin/python scripts/add_attendance_employee.py EMPLOYEE_CODE models/enrollment/EMPLOYEE_CODE --db models/employee_db_local_test.pkl
```

Replace `EMPLOYEE_CODE` in both places with the employee's exact code from the local backend user record. The script requires exactly one detected face in every image, makes a timestamped backup, and appends the averaged embedding to the selected database. Set that file as `db_path` in `config/local_test_state.json`, then restart `./run_local_test.sh` so the worker loads it. Use a test user and approved photos; keep any video-derived demo identity local-only.

## Incident assignment and evidence

Incidents are assigned from the incident category's stage assignees. Create a responder user with an organization role that has **Incidents: WRITE** (and read access), then select that user for the category's first-stage assignee. Configure later stage users in the same category if your workflow needs investigation, resolution, and closure owners. An incident assignee is a user, not a role.

Fire/smoke evidence is saved locally under `logs/firesmoke/<camera-id>/evidence/`; the adjacent `incidents_<camera-id>.json` record identifies the evidence image/video for each detection by timestamp. The current fire/smoke publisher sends the incident alert without automatically uploading those files. Open the incident details in the UI and use **Upload Documents** to attach the image or clip that matches that incident's camera and timestamp.

## Evidence and cloud-service behavior

Fire/smoke evidence generated by the agent is saved under `logs/firesmoke/.../evidence` on the agent machine. The current fire/smoke publisher sends incident events to the backend, but does not automatically upload those local image/video files. Uploads made through the backend's upload route use the backend's configured S3 storage. Depending on backend `.env` configuration, real-time notifications may also use an external Pusher service. The app processes, MongoDB records, Redis queue, and generated agent evidence can be local while those optional integrations remain external.

## Local setup file inventory

The original local-run setup edited three existing project files and added one launcher. This checkout also has local attendance changes in `control/supervisor_service.py`, `config/local_test_state.json`, `run_local_test.sh`, and `requirements.txt`.

### Existing files edited

- `services/capture_service.py` (agent): shortened shared-memory names to support UUID-based tenant/camera IDs on macOS.
- `control/supervisor_service.py` (agent): stores per-camera attendance configuration in Redis and passes the configured attendance FPS to its worker.
- `config/local_test_state.json` (agent): local tenant/camera desired state, local Redis URL, ONNX model references, and selected local video path.
- `requirements.txt` (agent): installs macOS CPU ONNX Runtime and PyAV.
- `restart.sh` (agent): local/hosted API environment checks and launcher settings.
- `src/utils/endpoints.js` (frontend): points API calls at `http://localhost:4000`.

### New files

- `run_local_test.sh` (agent): loads the agent `.env` and launches the local supervisor; it does not start Redis.
- `LOCAL_TESTING.md` (agent): detailed editable setup and verification guide.
- `LOCAL_SETUP_GUIDE.pdf` (agent): PDF version of the teammate setup guide for sharing.

The model files and employee database were already present, and users/cameras remain backend database records rather than repository files.
