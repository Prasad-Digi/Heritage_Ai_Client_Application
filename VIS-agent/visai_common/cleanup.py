import os
import time
import threading
from pathlib import Path
from datetime import datetime, timedelta


class PreviewVideoCleanup:
    """
    Manages deletion of old preview videos in the _preview directory.
    Videos older than the specified retention period are automatically deleted.
    """
    
    def __init__(self, preview_dir: str = "./_preview", retention_hours: int = 1, 
                 cleanup_interval_sec: int = 300):

        self.preview_dir = Path(preview_dir)
        self.retention_hours = retention_hours
        self.cleanup_interval_sec = cleanup_interval_sec
        self.stop_flag = False
        self.cleanup_thread = None
        
        # Create directory if it doesn't exist
        self.preview_dir.mkdir(parents=True, exist_ok=True)
        
        print(f"[CLEANUP] Initialized for directory: {self.preview_dir}")
        print(f"[CLEANUP] Retention period: {self.retention_hours} hour(s)")
        print(f"[CLEANUP] Cleanup interval: {self.cleanup_interval_sec} seconds")
    
    def _get_file_age_hours(self, file_path: Path) -> float:
        """
        Get the age of a file in hours.
        
        Args:
            file_path: Path to the file
            
        Returns:
            Age of file in hours
        """
        try:
            mod_time = os.path.getmtime(file_path)
            current_time = time.time()
            age_seconds = current_time - mod_time
            age_hours = age_seconds / 3600.0
            return age_hours
        except OSError as e:
            print(f"[CLEANUP] Error getting file age for {file_path}: {e}")
            return -1
    
    def _is_video_file(self, file_path: Path) -> bool:
        """Check if file is a video based on extension."""
        video_extensions = {'.avi', '.mp4', '.mov', '.mkv', '.flv', '.wmv', '.webm'}
        return file_path.suffix.lower() in video_extensions
    
    def cleanup_old_videos(self) -> dict:
        """
        Delete videos older than the retention period.
        
        Returns:
            Dictionary with cleanup statistics
        """
        stats = {
            "total_files": 0,
            "videos_found": 0,
            "videos_deleted": 0,
            "total_size_freed_mb": 0.0,
            "errors": 0,
            "deleted_files": []
        }
        
        try:
            if not self.preview_dir.exists():
                print(f"[CLEANUP] Preview directory does not exist: {self.preview_dir}")
                return stats
            
            # Scan directory for video files
            all_files = list(self.preview_dir.glob("*"))
            stats["total_files"] = len(all_files)
            
            current_time = time.time()
            cutoff_time = current_time - (self.retention_hours * 3600)
            
            cutoff_datetime = datetime.fromtimestamp(cutoff_time)
            print(f"[CLEANUP] Running cleanup at {datetime.fromtimestamp(current_time)}")
            print(f"[CLEANUP] Deleting files older than {cutoff_datetime}")
            
            for file_path in all_files:
                if not file_path.is_file():
                    continue
                
                if not self._is_video_file(file_path):
                    continue
                
                stats["videos_found"] += 1
                file_age_hours = self._get_file_age_hours(file_path)
                
                if file_age_hours < 0:
                    # Error getting age, skip
                    stats["errors"] += 1
                    continue
                
                # Delete if older than retention period
                if file_age_hours > self.retention_hours:
                    try:
                        file_size_mb = file_path.stat().st_size / (1024 * 1024)
                        file_mod_time = datetime.fromtimestamp(file_path.stat().st_mtime)
                        
                        os.remove(file_path)
                        
                        stats["videos_deleted"] += 1
                        stats["total_size_freed_mb"] += file_size_mb
                        stats["deleted_files"].append({
                            "filename": file_path.name,
                            "age_hours": round(file_age_hours, 2),
                            "size_mb": round(file_size_mb, 2),
                            "modified_time": file_mod_time.isoformat()
                        })
                        
                        print(f"[CLEANUP] Deleted: {file_path.name} "
                              f"(age: {file_age_hours:.2f}h, size: {file_size_mb:.2f}MB)")
                    
                    except OSError as e:
                        print(f"[CLEANUP] Error deleting {file_path}: {e}")
                        stats["errors"] += 1
            
            # Log summary
            print(f"[CLEANUP] Summary: found={stats['videos_found']}, "
                  f"deleted={stats['videos_deleted']}, "
                  f"freed={stats['total_size_freed_mb']:.2f}MB, "
                  f"errors={stats['errors']}")
            
            return stats
        
        except Exception as e:
            print(f"[CLEANUP] Error during cleanup: {e}")
            import traceback
            traceback.print_exc()
            stats["errors"] += 1
            return stats
    
    def _cleanup_loop(self):
        """Background thread that periodically runs cleanup."""
        print(f"[CLEANUP] Cleanup thread started")
        
        while not self.stop_flag:
            try:
                # Wait for the interval
                time.sleep(self.cleanup_interval_sec)
                
                if self.stop_flag:
                    break
                
                # Run cleanup
                self.cleanup_old_videos()
            
            except Exception as e:
                print(f"[CLEANUP] Error in cleanup loop: {e}")
                import traceback
                traceback.print_exc()
        
        print(f"[CLEANUP] Cleanup thread stopped")
    
    def start(self):
        """Start the background cleanup thread."""
        if self.cleanup_thread is not None and self.cleanup_thread.is_alive():
            print(f"[CLEANUP] Cleanup thread already running")
            return
        
        self.stop_flag = False
        self.cleanup_thread = threading.Thread(target=self._cleanup_loop, daemon=True)
        self.cleanup_thread.start()
        print(f"[CLEANUP] Cleanup thread started successfully")
    
    def stop(self):
        """Stop the background cleanup thread."""
        self.stop_flag = True
        
        if self.cleanup_thread and self.cleanup_thread.is_alive():
            self.cleanup_thread.join(timeout=5.0)
            print(f"[CLEANUP] Cleanup thread stopped")
    
    def run_once(self):
        """Run cleanup immediately (without background thread)."""
        return self.cleanup_old_videos()
