# Stabilize depth, normalize player scale, and repair intermittent handedness
# flips from single-camera tracking before converting to game coordinates.
import numpy as np,json
tracks=json.load(open('node_modules/poses.json'))
baked={}
for key,(start,end) in {'bowling':(20,46),'drive':(16,60),'keeping':(40,92)}.items():
 frames=[]
 for i,sample in enumerate(tracks[key]):
  if sample is None: continue
  points=np.asarray(sample)[:,:3]
  if key=='keeping':
   if points[11,0]>points[12,0]:
    for j in (11,13,15,23,25,27):
     points[[j,j+1]]=points[[j+1,j]]
  else:points[:,2]*=-1
  joints=points[[11,12,13,14,15,16,25,26,27,28,0]]
  height=np.clip(.08-min(points[27:29,1])*1.11,.56,.96)
  joints[6:10]*=1.11
  frames.append([i,height,*joints.flatten()])
 frames=np.array(frames)
 sample=np.array([np.interp(np.arange(start,end+1),frames[:,0],column) for column in frames[:,1:].T]).T
 pad=np.pad(sample,((2,2),(0,0)),'edge')
 smooth=sum(pad[i:i+len(sample)]*w for i,w in enumerate([1,3,6,3,1]))/14
 baked[key]=np.rint(smooth*1000).astype(int).tolist()
json.dump(baked,open('src/assets/cricket.json','w'),separators=(',',':'))

