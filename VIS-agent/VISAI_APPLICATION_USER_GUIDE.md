# VIS AI Application User Guide

## Navigation and operating workflows

**Audience:** Organization administrators, security operators, incident responders, and attendance administrators  
**Version:** October 2026  
**Scope:** The current VIS AI UI and the paired agent configuration used by this project

---

## Contents

1. Sign in and navigate the application
2. First-time organization setup
3. Create employee and responder accounts
4. Enroll an employee face for attendance
5. Add branches, cameras, camera sets, and configure the agent
6. Run attendance and view its records
7. Create, assign, and complete an incident
8. Review unauthorized access and evidence
9. Test camera tampering and headcount
10. Generate reports and understand timing
11. Troubleshooting and current UI limits

---

## 1. Sign in and navigate the application

Open the VIS AI web address provided for your environment and sign in with your organization account. The pages available after sign-in depend on the permissions attached to your role.

| Left navigation | What it is for |
| --- | --- |
| **Dashboard** | Overview cards and dashboard tabs for attendance analytics, security monitoring, headcount analysis, and camera tampering. |
| **Cameras** | Create and maintain camera records and camera metadata. |
| **Incidents** | Search incidents, open their details, review evidence, add comments, and complete workflow stages. |
| **Unauthorized access** | Review unauthorized-access alert records and their attached evidence. |
| **People Tracking** | View attendance **Summary** and **Tracking Logs**, filter by date, department, and shift, and open an employee's history. |
| **Reports** | Select and generate available attendance or incident reports. |
| **Administration** | Manage **Users**, **Roles**, **Department**, **Incident Category Master**, **Shift Master**, and **Camera Set Master**. |

If a page or action is missing, ask the organization administrator to check your role permissions. A menu item being visible does not always mean the user can perform every write action on that page.

## 2. First-time organization setup

Complete setup in this order so that dropdowns and incident assignment have the records they need.

### 2.1 Create an organization (initial provisioning)

The current UI does not provide an organization-creation page. For a new organization, use Postman against the backend before signing in:

1. Create a **POST** request to `http://<backend-host>:4000/v1/auth/new-org` (replace the host and port with the backend URL for your environment).
2. Add the header `Content-Type: application/json`.
3. Select **Body → raw → JSON** and send the required fields:

```json
{
  "name": "Example Organization",
  "prefix": "EX",
  "userName": "Organization Admin",
  "email": "admin@example.com",
  "password": "<use a strong password>",
  "code": "ADMIN001"
}
```

4. On success, the backend creates the organization, an Admin role, the `SECURITY` department, the initial admin user, and default incident categories. Save the returned admin user's `orgId`, `roleId`, and department ID; sign in with the email and password you supplied.
5. The backend generates the organization's API key, but this endpoint's response does **not** return it. Obtain the API key through the approved backend provisioning process before configuring an agent. Do not guess it or copy another organization's key.

This endpoint is rate-limited but does not require a login in the current backend code. Use it only on a trusted environment; production deployments should have organization creation restricted by the backend owner.

### 2.2 Create roles and permissions

1. Open **Administration → Roles**.
2. Select **Add Role**.
3. Enter a role name, such as **Incident Responder** or **Attendance Administrator**.
4. Set permissions for the required sections, then save the role.
5. For a responder who works incidents, allow **Incidents: Read** and **Incidents: Write**. Give **Settings** write access only to users who administer the organization.

### 2.3 Create departments

1. Open **Administration → Department**.
2. Select **Add Department**.
3. Enter the department name and description.
4. Select a head of department if the form requests one, then save.

### 2.4 Create users

1. Open **Administration → Users** and select **Add User**.
2. Enter the person's name, email, and unique **Employee Code**.
3. Select the role and department.
4. Set the temporary password and welcome/password-change options, then create the user.
5. Confirm the user appears in the Users list.

Employee code is the identifier used to connect an attendance face enrollment to the employee. Enter it carefully and use the same spelling and capitalization in the agent's enrollment folder.

### 2.5 Create shifts and assign employees

1. Open **Administration → Shift Master** and select **Create Shift**.
2. Enter the shift name, department, start time, end time, and optional **Delay Time In Minutes**. This delay is the grace period used when deciding whether check-in is late.
3. Save the shift.
4. To assign employees, use the controls at the top of **Shift Master**:
   - Select **Download Shift Master**. This downloads an Excel sheet with employee rows and an **Id** and **Shift** column.
   - In the **Shift** column, enter the exact name of the existing shift for each employee. Keep the **Id** values unchanged.
   - Select **Upload Shift Master** and upload the edited `.xlsx` or `.xls` file.
5. Confirm the shift's **Users Count** increased and check the employee's shift in **People Tracking** or the downloaded sheet.

The current **Edit User** form does not contain a shift field. The Shift Master Excel download/upload is the UI path for assigning employees to shifts; the upload matches each row's **Id** to a user and its **Shift** value to an existing shift name. Use the exact shift name and do not remove the employee ID.

Example: a 9:00 AM shift with a 10-minute delay treats a check-in after 9:10 AM as late, subject to the backend's configured time zone and report generation.

## 3. Create employee and responder accounts

Employee accounts and responder accounts are both created under **Administration → Users**. Their purpose comes from their role, department, employee code, and shift assignment:

- An **attendance employee** needs a unique employee code, department, and shift. Their face enrollment is a separate agent-side step described in Section 4.
- An **incident responder** needs a role with incident read/write access. The person's account must be in the same organization as the incident.
- A person's name appearing in a category's stage-owner selector does not itself grant incident write permission. Set both the stage owner and the role permissions.

## 4. Enroll an employee face for attendance

### Current behavior: enrollment is not an upload in the UI

The current **Administration → Users → Add User** form has no face-photo upload control. Creating an employee in the UI stores their user record and employee code in the backend. The current local agent enrolls face photos from a folder on the agent machine.

### 4.1 Create the user record first

Create the employee under **Administration → Users** and note the exact employee code, for example `EMP1001`. Make sure the user belongs to the same organization as the attendance camera.

### 4.2 Add the approved photo to the agent folder

On the machine running the agent, open the agent repository folder and place the employee's clear, approved face image inside a directory named exactly with the employee code:

```text
VIS-agent/
  models/
    train/
      EMP1001/
        face.jpg
```

Use a clear image with one visible face. The current loader reads images from each employee-code subfolder and creates an embedding when it detects a face. It can combine embeddings from multiple readable photos in that employee's folder. Keep employee photos access-controlled and use them only for the organization's approved attendance purpose.

### 4.3 Restart the agent to load the enrollment

The running attendance worker loads its face database at startup. Stop the local agent with **Ctrl+C**, then from the `VIS-agent` repository root run:

```bash
./run_local_test.sh
```

In this local configuration, the agent merges the folders under `models/train/` with the base database and writes its local database to `models/employee_db_local_test.pkl`. Check the attendance inference log for the employee code and a message showing the database was saved/loaded. Do not edit or overwrite `models/employee_db.pkl` for this local enrollment flow.

### 4.4 Verify face matching

1. Confirm the configured attendance camera is assigned to the same organization as the employee.
2. Confirm the attendance model is enabled for that camera in the agent configuration.
3. Use a video or live stream that clearly shows the enrolled person facing the camera.
4. Open **People Tracking → Tracking Logs** and filter to the date/camera if needed.
5. Confirm the employee code resolves to the expected employee name.

Unknown faces do not become attendance records for an employee simply because a face is visible. Attendance matching requires an enrollment and a sufficiently confident face match.

> **Production note:** This describes the local folder-based enrollment present in this agent checkout. It is not a UI photo-enrollment feature. For an on-premises deployment, the agent must have a persistent, protected enrollment directory and database path, and the deployment must define how authorized administrators add/update photos and refresh the face database. Confirm that deployment procedure with the system owner before using production employee data.

## 5. Add cameras and configure the agent

### 5.1 Select and set up a branch

The branch selector shown in the application header (for example, **Bengaluru**) selects the branch context for branch-aware pages. Select the branch you want before reviewing its cameras, incidents, or dashboard figures. A branch selector changes which organization's branch data is shown; it does not create a branch or move a camera to another branch.

To create a branch, use **Administration → Branches** or **Administration → Branch Master** if that page is available in your build. Enter the branch name and the required location/address fields, then save. If neither branch page nor an add-branch action appears, branch creation is not exposed in that UI build; ask the backend/application administrator to provision the branch. The agent repository does not create branch records.

### 5.2 Add a camera and associate its branch

1. Open **Cameras** and select **Add Camera**.
2. Enter the camera name, location, floor, **Block**, site, camera type, resolution, IP address, RTSP port, status, and credentials as applicable. If the form has a **Branch** field, select the branch that physically owns the camera. Do not use the **Site** or **Block** value as a substitute for Branch.
3. Save and confirm the camera is listed under the intended organization and branch. If the form has no Branch field, the UI does not let you associate it there; ask the application administrator how this build maps cameras to branches.

The UI camera form stores camera metadata. In this checkout, adding a camera does not by itself start an AI model or configure the agent's video source. The agent needs the camera ID, stream/file path, and enabled model in its own configuration. For this local test, that configuration is in `config/local_test_state.json`.

### 5.3 Group entry and exit cameras into a camera set

1. Open **Administration → Camera Set Master** and select **Add Camera Set**.
2. Enter a camera set name.
3. Select at least one camera in the **Entry Cameras** tab and at least one in the **Exit Cameras** tab.
4. Save the set. The table shows the number of entry and exit cameras in each set.
5. Use the row's **Edit** action to change the name or camera membership. Delete a set only if it is no longer needed.

Camera sets group camera records for camera-set reporting and administration. Creating a set does not configure an agent stream or enable an AI model. The create/edit form requires both an entry and an exit camera.

### 5.4 Configure entry and exit cameras

Attendance camera direction must be present in the attendance camera configuration consumed by the agent. An entry camera emits `ENTRY`; an exit camera emits `EXIT`. Do not assume that naming a camera “Exit” or adding a free-text UI tag changes its processing direction. Verify that the configured camera role is `entry` or `exit` in the agent/backend camera configuration and check the attendance log's startup message for the selected mode.

Use separate views/streams for entry and exit testing when possible. Replaying the same clip on both cameras can generate an entry followed by an exit from one repeated scene and is not a realistic end-to-end test.

### 5.5 Prepare the agent `.env` for local testing

Create or update `.env` in the `VIS-agent` repository root. Use the local backend address and IDs from the same local organization as the camera. Replace every `<...>` placeholder with the value from your own local backend; do not copy production credentials into this file.

```dotenv
# Local backend
HERITAGE_API_BASE=http://127.0.0.1:4000
HERITAGE_BASE_URL=http://127.0.0.1:4000
WS_ENABLED=1
WS_URL=ws://127.0.0.1:4000/

# Local organization credentials
ORG_ID=<local-organization-uuid>
HERITAGE_API_KEY=<local-agent-api-key>

# Category IDs from this same local organization
CAMERA_SPECIFIC_CAT=<camera-specific-category-uuid>
BLACKLISTED_USER_CAT=<blacklisted-user-category-uuid>
FIRE_CATEGORY_ID=<fire-category-uuid>
SMOKE_CATEGORY_ID=<smoke-category-uuid>
TAMPERING_OBSTRUCTION_CATEGORY_ID=<obstruction-category-uuid>
TAMPERING_DISCONNECTION_CATEGORY_ID=<disconnection-category-uuid>

# Optional local Redis override; local_test_state.json currently uses port 6379
# REDIS_URL=redis://127.0.0.1:6379/0
```

Save the file as `.env` (without `export` prefixes or shell line-continuation backslashes). `run_local_test.sh` loads `.env`, then explicitly pins the WebSocket and API base URL to the local backend on port 4000. The selected organization and camera in `config/local_test_state.json` must match `ORG_ID`. The local launcher does not start MongoDB or Redis; start those services before running the agent. Keep `.env` private and out of Git because it contains credentials. For an on-premises deployment, use that deployment's API URL, WebSocket URL, organization ID, API key, category IDs, and Redis address instead of these local values.

## 6. Run attendance and view its records

### Event capture

1. The agent reads frames from a configured attendance camera.
2. It detects a face and compares its embedding with the loaded employee face database.
3. When the face matches an employee and the camera role is **entry**, it emits an `ENTRY` attendance event. An **exit** camera emits `EXIT`.
4. The backend associates the employee code with the employee record and stores the attendance log.
5. View individual events in **People Tracking → Tracking Logs**. Use the date, department, and shift controls in **Summary** to inspect daily status and check-in/check-out values.

The agent applies duplicate/cooldown and presence-state rules, so seeing the same person in consecutive frames should not create a new entry on every frame. An exit event depends on the exit camera role and configured attendance logic.

### Daily attendance summary

The backend pairs `ENTRY` and `EXIT` events for each employee and shift. It calculates first check-in, last paired check-out, time on premises, and the daily status:

- **Present:** the employee has a check-in at or before the shift start plus the shift's **Delay Time In Minutes** grace period.
- **Late:** the employee's first check-in is after that grace-period cutoff. For example, a 9:00 AM shift with a 10-minute delay is late for a check-in after 9:10 AM; a check-in at 9:10 AM is still Present.
- **Absent:** the employee has no `ENTRY` check-in in the shift window. The report starts with Absent and only changes to Present or Late when a check-in is found.

These statuses appear in **People Tracking → Summary** after the daily report is generated. **Tracking Logs** shows individual events as they arrive; it does not itself finalize the daily Present/Late/Absent status. A check-in without a corresponding check-out can trigger an attendance incident, depending on the backend flow.

The report job runs every five minutes and only processes a shift instance after it ended at least one hour earlier. For example, a shift ending at 9:00 PM is not eligible before 10:00 PM; the report appears on the next cron run after that time. A daily report may therefore be absent while the shift is still in progress or during the one-hour wait.

## 7. Create, assign, and complete an incident

### Find incidents by branch, block, or type

1. Use the branch selector in the application header to choose the branch whose incidents you want to inspect.
2. Open **Incidents**. Use the incident list and its available date/status filters to find records for that branch. Check the incident's camera and reported time to distinguish repeated test events.
3. In **Incidents Overview**, select **Incidents by Block** to group incident volume by the camera's block, or **Incidents by Type** to group it by incident type/category. These are two different groupings of the incidents in the selected branch and date range; they are not separate incident records.
4. Open the incident to verify its camera, category/type, block/location, branch context, stage owner, and evidence.

If the two chart tabs appear to show the same breakdown or one is empty, confirm that the selected branch and date range contain incidents, and that each incident's camera is linked to that branch and has the expected **Block** value. Branch assignment and chart filters are backend/UI behavior; this agent checkout only publishes the camera ID and detection event and cannot fix incorrect UI aggregation.

### 7.1 Fire and smoke detection flow

Fire/smoke incidents are produced by the agent detector and then handled in the same **Incidents** workflow as other incidents.

1. In **Administration → Incident Category Master**, identify the active Fire and Smoke categories for the test organization. Each category must belong to the same organization as the camera. Configure the four stage owners for each category.
2. In the agent `.env`, set `FIRE_CATEGORY_ID` and `SMOKE_CATEGORY_ID` to the corresponding category IDs. These are category IDs from the backend, not camera IDs. The local launcher loads `.env` when the agent starts.
3. In `config/local_test_state.json`, select the camera and set its video path and model list to include the fire/smoke model ID `local-firesmoke`. Confirm the configured ONNX model file exists at `models/fire_smoke.onnx`.
4. Start the agent from the repository root with `./run_local_test.sh`. Check the fire/smoke inference and publisher logs for model initialization, accepted fire/smoke detections, and a successful incident WebSocket send.
5. Use a test clip that visibly contains fire or smoke. A detector only creates an event when its model output passes the configured confidence and detection rules; simply enabling the model does not create an incident.
6. When the backend receives the event, it looks up the camera and category in the camera's organization, creates a high-severity incident, and assigns Stage 1 using that category's Stage 1 owner.
7. Open **Incidents**, locate the incident by its type, camera, and event time, then complete its four configured stages as described below.

**Fire/smoke evidence:** the current agent saves its captured fire/smoke evidence locally under `logs/firesmoke/<camera-id>/evidence/`. The current publisher sends the incident event but does not automatically upload those local files to the backend. To show evidence in the UI, open the incident, use the file upload control beside **Add Comment**, select the matching image/clip using the incident camera and timestamp, then open **See attachments and Conversations** to confirm the uploaded attachment. The backend's configured storage route determines whether that upload is stored locally or in S3.

### Configure stage owners for new incidents

1. Open **Administration → Incident Category Master**.
2. Find and edit the incident category used by the event.
3. Set the owner for each available stage and save:
   - **Stage 1 — Assignment & Acknowledgement**
   - **Stage 2 — Investigation & Diagnosis**
   - **Stage 3 — Resolution & Recovery**
   - **Stage 4 — Closure & Review**
4. Verify each selected owner has incident read/write permission.

Stage owners are configured on the category and are applied to incidents created with that category. Changing the category does not automatically reassign already-created incidents. In the current UI source, the category creation controls are hidden; the existing category edit flow is available.

### Work an incident

1. Open **Incidents** and select an incident to open its details.
2. Check its category, camera, current stage, assigned owner, and evidence.
3. The assigned responder completes the current stage form and selects **Save**.
4. Complete the stages in order: acknowledgement, investigation/diagnosis, resolution/recovery, then closure/review.
5. Add comments in the incident detail when a written update is needed.
6. After the final stage is completed, verify that the incident status is closed.

The stage form asks for information relevant to that stage, such as acknowledgement/comments, root cause and diagnosis, resolution details, and closure/review information. The exact required fields depend on the incident category and current form configuration.

### View incident evidence

Open the incident and select **See attachments and Conversations** in its detail view. The viewer can display evidence only when the backend has stored an evidence URL/reference on the incident and that file is reachable from the browser. A file saved only on the agent computer is not automatically visible in the UI.

## 8. Review unauthorized access and evidence

1. Open **Unauthorized access** from the left menu.
2. Review the event list, camera, time, employee/unknown classification, and evidence available for each event.
3. Open a record to inspect its details and attached evidence.
4. If the event also created an incident, open the related incident from **Incidents** and follow its configured stages.

### Configure camera-specific authorization

Unauthorized access is evaluated by the attendance face-recognition worker; there is no separate unauthorized-access model to train. Enroll employee faces in the attendance database so the worker can identify them, then configure who is allowed on each camera:

1. In `config/local_test_state.json`, set `unauthorized_access.enabled` to `true` on each camera where this check should run.
2. Add `local-attendance` to that camera's `models` list. Enabling unauthorized access alone does not start the detector; the attendance model runs it.
3. For every camera, list employees permitted there in that camera's `unauthorized_access.allowed_people`. Use `employee_code` and optionally `employee_name`. The list is camera-specific: an employee can be allowed on Camera A and left off Camera B.
4. Keep a person's face enrolled even if that person should not have access to a particular camera. If face recognition identifies them but their code/name is absent from that camera's allowed list, they are treated as unauthorized when detected inside its restricted zone. A face that does not match the enrolled database is treated as **Unknown** and is also unauthorized inside the zone.
5. Set `unauthorized_access.zone` on the camera if only part of the image should be restricted. Local agent zone coordinates are normalized from `0.0` to `1.0` (`x1`, `y1`, `x2`, `y2`). If no zone is supplied, the detector uses its built-in default zone. A blacklisted match is handled as a blacklisted alert, which has priority over the regular allow-list check.
6. Save the config and restart the agent so the camera's attendance worker loads the settings. Check its log for the database size, detector initialization, `Allowed employees`, face recognition, and unauthorized alert messages.

For a local blacklisted-person test, put the enrolled person's employee code in that camera's `unauthorized_access.blacklisted_people`. The blacklisted list is separate from `allowed_people`; a blacklist match takes priority even when the person is also allowed on that camera:

```json
"unauthorized_access": {
  "enabled": true,
  "blacklisted_people": [
    { "employee_code": "EMP1003", "employee_name": "Employee Name" }
  ],
  "allowed_people": [
    { "employee_code": "EMP1003", "employee_name": "Employee Name" }
  ]
}
```

Example: allow `EMP1003` on one camera, but not another:

```json
{
  "id": "<CAMERA_A_ID>",
  "unauthorized_access": {
    "enabled": true,
    "allowed_people": [
      { "employee_code": "EMP1003", "employee_name": "Employee Name" }
    ]
  },
  "models": [{ "id": "local-attendance" }]
}
```

```json
{
  "id": "<CAMERA_B_ID>",
  "unauthorized_access": {
    "enabled": true,
    "allowed_people": []
  },
  "models": [{ "id": "local-attendance" }]
}
```

With this setup, EMP1003 is allowed on Camera A. On Camera B, the same recognized face is unauthorized if it enters the restricted zone. The category IDs for regular camera-specific and blacklisted alerts must also be valid in the agent `.env` (`CAMERA_SPECIFIC_CAT` and `BLACKLISTED_USER_CAT`).

### What the current production flow supports

The local file-mode flow above is usable for testing. It is not currently a production UI workflow. Production camera settings are fetched by the agent from the backend camera API (`/v1/cameras/cam-info`); they are not read from `config/local_test_state.json`.

Current production code has an `unauthorizedAccess` structure in the backend Mongo camera model, intended to hold a global `blacklistedPeople` list and per-camera entries with `cameraId`, `allowedPeople`, and `zone`. However, the current camera create/update request validation does not accept `unauthorizedAccess`, and the UI does not expose controls to manage this configuration. There is therefore no supported UI/API workflow for an administrator to set permitted or blacklisted employees for a camera today. The model's blacklist is organization-level in this schema, while allowed-person lists and zones are nested per camera; do not assume the local per-camera blacklist JSON maps to that same production schema.

There is also an agent/backend mapping mismatch: the backend model serializes `unauthorizedAccess`, `blacklistedPeople`, `cameraId`, and `allowedPeople` in camelCase, while `control/api_client.py` looks for `unauthorized_access`, `blacklisted_people`, and `camera_id`. The adapter then stores per-camera allowlists in a nested `cameras` array, while `control/supervisor_service.py` passes flat `allowed_people` and `zone` values to the attendance worker. As a result, manually adding the nested Mongo field does not currently establish a reliable production allowlist; the worker may receive an empty allowlist. Do not treat a direct Mongo edit as a supported workaround.

To enable this use case in production, the product/backend implementation needs to:

1. Add administrator controls to the camera create/edit UI for enabling unauthorized-access checks, choosing permitted employees for each camera, setting its restricted zone, and maintaining the organization blacklist. Define explicitly whether blacklist membership applies organization-wide or per camera.
2. Add and validate the matching field in the backend camera create/update API. Persist the allowlist per camera using a defined employee identifier, preferably the employee code.
3. Align the API response and agent adapter field names and structure. Resolve the camera’s own allowlist by camera ID and pass that camera’s `enabled`, `allowed_people`, `blacklisted_people`, and `zone` into its attendance worker.
4. Verify in production that the API response contains the saved camera settings, the agent log shows the expected allowed-employee count for each camera, an allowed employee does not alert, and an unknown or non-allowlisted face alerts only when it enters the restricted zone. Also verify the blacklisted-face path separately.

Until these changes are implemented and verified, production may still generate generic unknown/restricted-zone unauthorized-access events where the detector is enabled, but an administrator cannot reliably manage or rely on employee-specific camera permissions or blacklist membership through the production UI/backend. The local JSON configuration remains a local testing mechanism only. Treat camera-specific authorization and blacklisted-person workflows as **not ready for customer production use** until the UI/API/agent path is implemented and tested end to end.

The dedicated Unauthorized Access page and the Dashboard security widgets may use different backend data queries and filters. In the current checkout, the Dashboard query filters categories to `BLACKLISTED_USER` and `CAMERA_SPECIFIC`, while the unauthorized page reads the unauthorized-access records. Therefore the dashboard can show zero while the Unauthorized Access page has records. This guide records that current behavior; changing it requires a backend change.

Evidence storage depends on the backend upload route and its deployment configuration. Local evidence links and S3-backed links behave differently. Confirm the configured storage method for the environment, then verify that the evidence link opens from the browser and that the backend has attached it to the record.

## 9. Test camera tampering and headcount

### Camera tampering

1. Confirm the camera is configured for the agent and the relevant obstruction/disconnection category IDs are set as required by the deployed configuration.
2. For an **obstruction** test, cover the lens or use a video containing a sustained obstructed/black view. A few dark frames may not meet the detector threshold.
3. For a **disconnection** test, stop the stream so that frames stop arriving. A normal video that keeps playing does not simulate disconnection.
4. Check the agent tampering log and evidence output directory for a detection.
5. Open **Dashboard → Camera Tampering** for the dashboard view and **Incidents** for the incident workflow/evidence.

### Headcount

1. Confirm the headcount model is enabled for the selected camera in the agent configuration and that the required model file is present.
2. Run a video with visible people through that camera.
3. Open **Dashboard → Headcount Analysis**, choose the camera and date/period, and review hourly distribution and totals.

The headcount page requires headcount events for the selected camera and period. Attendance face recognition events are a separate data stream and do not populate headcount charts.

#### Headcount aggregation interval: local and production

- **Local testing:** `config/local_test_state.json` sets `aggregation_interval` to `10`, so the agent closes a 10-second window and sends one count for that window.
- **Production API mode (current code):** `control/api_client.py` builds the headcount model settings from the backend camera configuration but does not currently pass an aggregation interval. Therefore `services/headcount_inference_service.py` uses its fallback of `900` seconds (15 minutes), unless the model configuration supplies another value.
- The production fallback is defined at `services/headcount_inference_service.py`, in `self.model_cfg.get("aggregation_interval", 900)`. The API-to-agent model mapping is in `control/api_client.py`, inside the `if headcount_cfg` block.
- The agent sends the **peak occupancy** for each completed aggregation window: the highest simultaneous person count seen in a sampled frame during that window. It does not send the average or total people who passed through. The local aggregation log also calculates an average, but the WebSocket `count` is the peak.
- **How the dashboard's “Total On-Site Headcount (Today)” value is calculated:** the backend takes the average of the `count` field across all non-archived headcount records for the organization whose `startTime` falls today. Each record is one aggregation window, so with local 10-second windows it averages today's 10-second peak counts. For example, two records with counts `2` and `2` average to `(2 + 2) / 2 = 2`. With 100 records, it adds all 100 counts and divides by 100. Thus a displayed `1.5` is a daily average per record; it is not the count in the latest window or a count of distinct people for the day. The calculation is implemented in `VIS-backend/src/services/dashboard.service.js` in `getHeadCountStats` (the `today` facet uses `$avg: "$count"`).
- **How Headcount Analysis chart values differ:** the chart endpoint groups records into the selected chart interval (15 minutes, 30 minutes, or 1 hour) and **sums** their `count` values in each slot. Therefore its slot value is not the same as the Overview card's daily average and can be larger than an individual 10-second window count.
- **Local evidence image retention:** the agent saves headcount evidence images with unique timestamped filenames under `headcount_logs/evidence_images/<camera_id>/`. It keeps the 10 newest images per camera; when another image is saved, older local image files are deleted. This cleanup does not delete the MongoDB headcount records and does not apply to backend/S3 copies.
- `bucket_sec` is a separate setting used for deduplicating person IDs. Its 900-second default is not the headcount send interval.

Changing the local JSON setting affects local file-mode testing only. To change the production API-mode interval, the production configuration must provide the value and the agent's `control/api_client.py` mapping must pass it through as `aggregation_interval`; restart the headcount worker after deployment.

## 10. Generate reports and understand timing

1. Open **Reports**.
2. Choose a report family and report type from the available selectors.
3. Select the relevant date range, camera set, department, or other requested filters.
4. Select the generate/download action and open the resulting file.

The current **Reports → Quick Report** selector includes the following report choices, subject to the options enabled in this build:

- **People Tracking:** People Tracking Report, Headcount Monitoring Report, User Wise Summary Report, User Wise Attendance Tracking, Camera Wise Report, and Camera Set Wise Report.
- **Incidents:** Incident Master Report, Camera Tampering Report, Geo Fencing Report, and Smoke & Fire Report.

For camera-wise attendance reports, select the cameras. For camera-set-wise reports, select a camera set. Select **Last 7 Days**, **Last 30 Days**, **Last 90 Days**, or **Custom Range** as applicable, then choose **Generate Report**. Some report paths may request additional filters before generating the spreadsheet.

**Dashboard → Attendance Analytics** shows aggregate analytics for the date range implemented by the current backend. **People Tracking → Summary** shows daily employee/shift records for the selected date. These are different screens and can have different report timing and filters.

## 11. Troubleshooting and current UI limits

| What you see | Check |
| --- | --- |
| Employee is visible in Users but never matches | Employee code matches the `models/train/<CODE>/` folder exactly; folder contains readable face photos; photo has a detectable face; employee and camera are in the same organization; agent was restarted after enrollment; attendance model is enabled. |
| Attendance logs appear but daily summary does not | Check the selected date/department/shift, whether the shift has ended, and the one-hour report delay. Verify both entry and exit events and check the backend report-job logs. |
| Duplicate employee rows or zero/blank on-premise time | Compare daily report records and source logs. These indicate data/report-generation quality issues in the current local test and are not fixed by refreshing the UI. |
| Incident does not show the expected assignee | Check category stage owners, the incident's current stage, same organization, and responder's incident read/write access. Existing incidents may retain their original assignment. |
| Evidence file exists on agent disk but is missing in incident details | Check agent upload logs, backend upload route/storage configuration, saved evidence URL on the incident, and browser access to that URL. |
| Dashboard unauthorized count is zero while Unauthorized Access has rows | Current dashboard category filter differs from the dedicated page's data source; see Section 8. |
| No hourly headcount chart | Check that the headcount model is enabled, the camera actually produced headcount events, and the selected date/camera matches those events. |

### Local test versus on-premises operation

The application UI steps are broadly the same when deployed on-premises, but local file paths, API/WebSocket URLs, Redis, model files, evidence storage, and service management must be set for the on-prem server. The face-photo folder and generated face database must live on persistent storage available to the deployed attendance agent. A local `.pkl` file on a developer laptop is not automatically copied to an on-premises server.
