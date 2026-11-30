# Heritage AI Client Application

This repository contains the three application components:

- `VIS-agent/` — camera capture, inference workers, and evidence publisher.
- `VIS-backend/` — Node.js API and MongoDB integration.
- `VIS-UI/` — React/Vite application.

## Model files

Reusable ONNX and PyTorch inference weights are stored with Git LFS. Install Git LFS before cloning or pulling the model files.

## Local configuration

Runtime `.env` files, camera URLs and credentials, private employee face datasets, generated logs, and uploaded incident evidence are excluded from Git. Copy `VIS-agent/config/local_test_state.example.json` to `VIS-agent/config/local_test_state.json` and fill in your organization, camera IDs, and RTSP URLs locally.