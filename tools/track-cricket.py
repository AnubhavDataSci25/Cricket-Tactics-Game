"""Bake hip-relative markerless cricket motion from Acabashi's club cricket clip.
See src/assets/cricket-CREDITS.md. Requires mediapipe 0.10.21 and OpenCV."""
import cv2, mediapipe as mp, numpy as np, json, sys
video=cv2.VideoCapture(sys.argv[1])
tracks={'bowling':[],'drive':[],'keeping':[]}
# Regions in 264 x 148 reference image coordinates. One camera, three athletes.
regions={'bowling':(66,122,0,18,46,100),'drive':(76,142,88,29,148,144),'keeping':(45,147,150,22,215,144)}
estimators={k:mp.solutions.pose.Pose(static_image_mode=False,model_complexity=1,smooth_landmarks=False,min_detection_confidence=.28,min_tracking_confidence=.3) for k in tracks}
for i in range(148):
 if not video.grab():break
 if i<45:continue
 frame=video.retrieve()[1]
 for name,(a,b,x,y,x2,y2) in regions.items():
  if not a<=i<=b:continue
  crop=frame[int(y*1080/148):int(y2*1080/148),int(x*1920/264):int(x2*1920/264)]
  pad=32
  if name=='bowling':crop=cv2.copyMakeBorder(crop,0,0,pad,0,cv2.BORDER_REPLICATE)
  result=estimators[name].process(cv2.cvtColor(crop,cv2.COLOR_BGR2RGB))
  if not result.pose_world_landmarks:
   tracks[name].append(None);continue
  points=result.pose_world_landmarks.landmark
  data=np.array([[p.x,-p.y,p.z,p.visibility] for p in points])
  if name=='bowling':data[:,[0,2]]*=-1
  tracks[name].append(data.tolist())
for ob in estimators.values():ob.close()
video.release()
for k,v in tracks.items():print(k,len(v),sum(p is not None for p in v))
json.dump(tracks,open('node_modules/poses.json','w'))

