import os
import cv2
import time
import uuid
import numpy as np
from pathlib import Path
from datetime import datetime
from typing import Optional, Tuple
from collections import deque


def generate_event_id(prefix: str, camera_id: str) -> str:
    """
    Generate unique event ID with consistent format.
    
    Args:
        prefix: Event type prefix (e.g., 'TAM', 'FS', 'UA')
        camera_id: Camera identifier
        
    Returns:
        Formatted event ID string
    """
    return f"{prefix}-{camera_id}-{str(uuid.uuid4())}"


def save_evidence_video(
    frame_buffer: deque,
    evidence_dir: Path,
    tag: str,
    event_type: str,
    fps: float = 12.0
) -> Optional[str]:
    """
    Save buffered frames as evidence video file.
    
    Args:
        frame_buffer: Deque containing frame history
        evidence_dir: Directory to save video
        tag: Identifier tag for filename (e.g., employee_code, camera_id)
        event_type: Type of event (e.g., 'obstruction', 'blacklisted', 'fire')
        fps: Frames per second for video output
        
    Returns:
        Path to saved video file, or None if failed
    """
    print(f"[EVIDENCE] ===== SAVING EVIDENCE VIDEO =====")
    print(f"[EVIDENCE] Timestamp: {datetime.now()}")
    print(f"[EVIDENCE] Buffer size: {len(frame_buffer)} frames")
    
    if not frame_buffer or len(frame_buffer) == 0:
        print(f"[EVIDENCE] ERROR: No frames in buffer to save")
        return None
    
    try:
        timestamp = int(time.time() * 1000)
        filename = f"{event_type}_{tag}_{timestamp}.mp4"
        video_path = evidence_dir / filename
        
        print(f"[EVIDENCE] Output path: {video_path}")
        
        first_frame = frame_buffer[0]
        h, w = first_frame.shape[:2]
        print(f"[EVIDENCE] Frame dimensions: {w}x{h}")
        
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        out = cv2.VideoWriter(str(video_path), fourcc, fps, (w, h))
        
        if not out.isOpened():
            print(f"[EVIDENCE] MP4 codec failed, trying AVI...")
            filename = f"{event_type}_{tag}_{timestamp}.avi"
            video_path = evidence_dir / filename
            fourcc = cv2.VideoWriter_fourcc(*"MJPG")
            out = cv2.VideoWriter(str(video_path), fourcc, fps, (w, h))
        
        if not out.isOpened():
            print(f"[EVIDENCE] ERROR: VideoWriter failed to open")
            return None
        
        frames_written = 0
        for frame in frame_buffer:
            out.write(frame)
            frames_written += 1
        
        out.release()
        
        if not os.path.exists(video_path):
            print(f"[EVIDENCE] ERROR: Video file was not created")
            return None
        
        file_size = os.path.getsize(video_path)
        print(f"[EVIDENCE] SUCCESS: Video saved")
        print(f"[EVIDENCE] Path: {video_path}")
        print(f"[EVIDENCE] Frames: {frames_written}")
        print(f"[EVIDENCE] Size: {file_size} bytes ({file_size/1024/1024:.2f} MB)")
        print(f"[EVIDENCE] Timestamp: {datetime.now()}")
        
        return str(video_path)
        
    except Exception as e:
        print(f"[EVIDENCE] ERROR: Failed to save evidence video: {e}")
        import traceback
        traceback.print_exc()
        return None


def save_evidence_image(
    frame: np.ndarray,
    evidence_dir: Path,
    tag: str,
    event_type: str,
    bbox: Optional[Tuple[float, float, float, float]] = None,
    label: Optional[str] = None,
    confidence: Optional[float] = None
) -> Optional[str]:
    """
    Save single frame as evidence image with optional annotations.
    
    Args:
        frame: Frame to save
        evidence_dir: Directory to save image
        tag: Identifier tag for filename
        event_type: Type of event
        bbox: Optional bounding box (x1, y1, x2, y2) to draw
        label: Optional label text
        confidence: Optional confidence score
        
    Returns:
        Path to saved image file, or None if failed
    """
    print("###Detected at time:",int(time.time()))
    print(f"[EVIDENCE] ===== SAVING EVIDENCE IMAGE =====")
    print(f"[EVIDENCE] Timestamp: {datetime.now()}")
    
    if frame is None or frame.size == 0:
        print(f"[EVIDENCE] ERROR: Invalid frame for image save")
        return None
    
    try:
        frame_copy = frame.copy()
        
        if bbox is not None and len(bbox) == 4:
            x1, y1, x2, y2 = [int(v) for v in bbox]
            cv2.rectangle(frame_copy, (x1, y1), (x2, y2), (0, 255, 0), 2)
            
            if label:
                display_label = f"{label}"
                if confidence is not None:
                    display_label += f" {confidence:.2f}"
                    
                (label_w, label_h), baseline = cv2.getTextSize(
                    display_label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2
                )
                cv2.rectangle(frame_copy, (x1, y1 - label_h - baseline - 5),
                            (x1 + label_w, y1), (0, 255, 0), -1)
                cv2.putText(frame_copy, display_label, (x1, y1 - 5),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 2)
        
        timestamp = int(time.time() * 1000)
        filename = f"{event_type}_{tag}_{timestamp}.jpg"
        image_path = evidence_dir / filename
        
        print(f"[EVIDENCE] Output path: {image_path}")
        
        cv2.imwrite(str(image_path), frame_copy, [cv2.IMWRITE_JPEG_QUALITY, 95])
        
        if not os.path.exists(image_path):
            print(f"[EVIDENCE] ERROR: Image file was not created")
            return None
        
        file_size = os.path.getsize(image_path)
        print(f"[EVIDENCE] SUCCESS: Image saved")
        print(f"[EVIDENCE] Path: {image_path}")
        print(f"[EVIDENCE] Size: {file_size} bytes ({file_size/1024:.2f} KB)")
        print(f"[EVIDENCE] Timestamp: {datetime.now()}")
        
        return str(image_path)
        
    except Exception as e:
        print(f"[EVIDENCE] ERROR: Failed to save evidence image: {e}")
        import traceback
        traceback.print_exc()
        return None


def create_frame_buffer(duration_sec: float, fps: float) -> deque:
    """
    Create circular frame buffer with appropriate size.
    
    Args:
        duration_sec: Duration of video to buffer
        fps: Frames per second
        
    Returns:
        Deque with correct maxlen
    """
    buffer_size = max(1, int(fps * duration_sec))
    print(f"[EVIDENCE] Created frame buffer: {buffer_size} frames ({duration_sec}s @ {fps} fps)")
    return deque(maxlen=buffer_size)