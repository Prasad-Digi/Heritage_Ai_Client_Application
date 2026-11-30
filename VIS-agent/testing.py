import cv2

import os

url = os.environ.get("TEST_RTSP_URL")
if not url:
    raise RuntimeError("Set TEST_RTSP_URL before running this camera test")


print("Starting")
cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
if not cap.isOpened():
    print("Open errror")


while True:
    print("...")
    ret, frame = cap.read()
    if not ret:
        print("failed")
        break
    cv2.imshow("stream",frame)

    if cv2.waitKey(1):
        break

cap.release()
cv2.destroyAllWindows()
# frame=cv2.read
# debug_frame = frame.copy()
# cv2.imshow("View", debug_frame)
# key = cv2.waitKey(1)

# filename = f"debug_frame_{int(time.time())}.jpg"
# cv2.imwrite(filename, debug_frame)
# print(f"[DEBUG] Snapshot saved: {filename}")
