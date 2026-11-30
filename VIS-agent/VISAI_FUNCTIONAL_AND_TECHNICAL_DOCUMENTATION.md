# VisAI Simple User Guide

This guide explains the main actions available after you sign in: adding cameras, setting up departments and roles, creating users, assigning incident stages, and working on incidents. The steps use the labels shown in the current UI.

## 1. Sign in and find the main pages

After login, use the left menu:

- **Dashboard** — overview and charts. Headcount and camera tampering summaries are tabs on this page.
- **Cameras** — create and manage camera records.
- **Incidents** — open incidents and work through their stages.
- **Unauthorized access** — review access alerts.
- **People Tracking** — view attendance logs and summaries.
- **Reports** — choose and download reports.
- **Administration** — manage users, roles, departments, incident categories, shifts, and camera sets.

If a page or button is missing, your role may not have permission. Ask an administrator to grant access to that section.

## 2. Recommended first-time setup order

1. Create or review a **Role** and its permissions.
2. Create a **Department** and select a Head of Department (HOD). A user must already exist to select as HOD; use the initial admin if needed.
3. Create the employee or responder under **Users**, choosing the role and department.
4. Add the camera under **Cameras**.
5. Set the incident category’s four stage owners.
6. Test with a new incident and check each stage.

## 3. Add a camera

1. Select **Cameras** from the left menu.
2. Click **Add Camera**.
3. Enter the required camera details: **Camera Name**, **Location**, **Floor**, **Block**, **Site**, **Camera Type**, **Resolution**, **IP Address**, and **Status**.
4. Enter the RTSP port and camera username/password if required.
5. Add tags if useful, then click **Add Camera**.
6. Find the camera in the table and check its status.

**Important:** the current Add Camera form does not ask for an RTSP URL or which AI model to run. Saving a camera record does not by itself prove that the agent is receiving its video or running a model. For this local test setup, the video path and enabled models are in `config/local_test_state.json`. A deployed agent must also receive the camera stream and model configuration.

## 4. Create a role and choose permissions

1. Go to **Administration → Roles**.
2. Click **Add Role**.
3. Enter a role name, such as `Incident Responder`.
4. Select the sections this role needs and choose **Read**, **Write**, or **Admin** for each.
5. Click **Create Role** (or **Update Role** when editing an existing role).

For someone who needs to investigate and update incidents, give **Incidents: Write**. Give **Incidents: Read** as well so they can view the incident list and details. Use **Settings: Write** only for people who should manage administration screens.

## 5. Create a department

1. Go to **Administration → Department**.
2. Click **Add Department**.
3. Enter the **Department Name** and **Description**.
4. Select a **Head of Department (HOD)** from the user list.
5. Click **Create Department**.

## 6. Create a user or employee

1. Go to **Administration → Users**.
2. Click **Add User**.
3. Enter the person’s name, email, and employee code.
4. Choose their **Role** and **Department**.
5. Set or generate a temporary password. Choose whether to send a welcome email and require a password change at first login.
6. Click **Create User**.

The user record stores the employee code in the backend. **This form does not upload or enroll a face photo.** For the current local attendance test, an approved photo must also be placed in `models/train/<EMPLOYEE_CODE>/` in the agent folder, then the agent must be restarted to load that face. The folder name must exactly match the user’s employee code.

## 7. Set who gets each incident stage

Incident assignment is configured on the **incident category**, not by assigning a role to a camera.

1. Go to **Administration → Incident Category Master**.
2. Find the category used by the incident, such as the category configured for fire or camera obstruction.
3. Click that category’s **Edit** action.
4. In **Stage Assignees**, select a user for each stage:
   - **Stage 1 — Assignment & Acknowledgement**
   - **Stage 2 — Investigation & Diagnosis**
   - **Stage 3 — Resolution & Recovery**
   - **Stage 4 — Closure & Review**
5. Save the category.

For example, to send investigation work to Abu, choose Abu as the **Stage 2** assignee. Abu also needs permission to read and write incidents.

The category screen in this UI currently shows editing for existing categories, but its **Add Category** button is hidden. A category edit controls assignments copied into **new incidents**. Do not expect changing the category to reassign an incident that was already created.

## 8. Work an incident through its stages

1. Open **Incidents** and select an incident.
2. The incident detail shows its current stage and assigned user. The assigned stage owner signs in and opens the incident.
3. **Assignment & Acknowledgement:** select **Acknowledged By**, add comments if needed, and click **Save**.
4. The incident advances to **Investigation & Diagnosis** and routes to the Stage 2 user configured on the category.
5. **Investigation & Diagnosis:** enter the investigation date, root cause, and diagnosis notes. Add evidence if needed, then click **Save**.
6. **Resolution & Recovery:** enter the resolution time, type, verification status, and summary, then click **Save**.
7. **Closure & Review:** enter the closure time, approval time, and closure comments, then click **Save**.
8. After Stage 4 is saved, the incident becomes **Closed**.

Stages must be completed in order. The backend checks the organization, current stage, and assigned user. If the wrong person is signed in or does not have incident write access, the save can be rejected.

## 9. Find attendance, headcount, tampering, and reports

- **Attendance:** open **People Tracking** and select the logs or summary view. A face match is associated with a backend employee only when its code matches a user in the same organization.
- **Headcount:** open **Dashboard → Headcount Analysis**.
- **Camera tampering summary:** open **Dashboard → Camera Tampering**.
- **Specific tampering incident:** open **Incidents** and select the incident.
- **Evidence attachments:** in incident details, click **See attachments and Conversations**. Uploaded evidence appears as a clickable file entry. A file that exists only on the agent computer will not appear in the UI.
- **Reports:** open **Reports**, choose the report type and date range, then use the available download action.

## 10. Things to know when testing locally

- The local agent is started from the `VIS-agent` folder with `./run_local_test.sh` after the backend, Redis, and required configuration are ready.
- Local camera video paths and enabled models are configured in `config/local_test_state.json`.
- A continuously playing video does not simulate a camera disconnection. Disconnection detection requires frames to stop arriving; black frames can trigger obstruction detection.
- Current local logs showed tampering images saved on disk, but the UI upload failed: the agent’s image endpoint returned 404 and its S3 fallback failed with the local backend’s storage credentials. The upload/storage setup must work before those images can appear in incident attachments.
- The local agent setup and an on-prem deployment may use different backend URLs, camera configuration, model paths, and storage credentials. Confirm those values with the deployment owner before using production cameras.

## Source note

These steps were checked against the current UI components and backend stage flow. The relevant UI files are `VIS-UI/src/components/Sidebar.jsx`, `CamerasModule.jsx`, `AdminPanel.jsx`, `helper-components/Category.jsx`, and `helper-components/incident-stage-form.jsx`. The agent’s local setup is in `run_local_test.sh` and `config/local_test_state.json`.
