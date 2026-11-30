from visai_common.bus import Bus
import json

redis_url = "redis://localhost:7001"
bus = Bus(redis_url)

tenant = "ad95fa55-52a0-4dce-b957-1f6bcf4f78b7"
cam_id = "81eb3b94-3d5b-4939-a891-880e7072d5ef"

config = {
    "model_id": "attendance",
    "location": "Location-001",
    "exit_direction": "right_to_left",
    "movement_threshold": 50,
    "tracking_frames": 10,
    "min_crossing_distance": 70,
    "direction_consistency_threshold": 0.65
}

bus.set_value(f"cam_config:{tenant}:{cam_id}", config)

print("Attendance config pushed to Redis")
