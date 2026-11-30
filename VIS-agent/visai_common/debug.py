import cv2


def debug(self, frame):
    debug_frame = frame.copy()
    cv2.imshow("Attendance Debug View", debug_frame)
    key = cv2.waitKey(1)
    if key == ord('s'):
        filename = f"debug_frame_{int(time.time())}.jpg"
        cv2.imwrite(filename, debug_frame)
        print(f"[DEBUG] Snapshot saved: {filename}")
    elif key == 27:
        print("[DEBUG] Stopping live debug window.")
        cv2.destroyAllWindows()