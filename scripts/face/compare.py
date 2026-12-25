"""Side-by-side: reference photo face crop vs fit renders. compare.py out.png render1.png [render2.png ...]"""
import cv2, numpy as np, json, sys, os
R='/home/ab060/projects/myWebSite/'
def crop_by_lm(im, l, f=0.8):
    h,w=im.shape[:2]; X0,X1=l[:,0].min()*w,l[:,0].max()*w; Y0,Y1=l[:,1].min()*h,l[:,1].max()*h
    c=((X0+X1)/2,(Y0+Y1)/2); S=(Y1-Y0)*f
    pad=int(S*2); im=cv2.copyMakeBorder(im,pad,pad,pad,pad,cv2.BORDER_REPLICATE)
    return cv2.resize(im[int(c[1]-S)+pad:int(c[1]+S)+pad,int(c[0]-S)+pad:int(c[0]+S)+pad],(512,512))
d=json.load(open(R+'assets/3d/reference/landmarks.json'))
name='WhatsApp Image 2026-12-24 at 23.08.59.jpeg'
ims=[crop_by_lm(cv2.imread(R+'photos/'+name), np.array(d[name]['landmarks']))]
for p in sys.argv[2:]:
    j=p.replace('.png','.json')
    ims.append(crop_by_lm(cv2.imread(p), np.array(json.load(open(j)))))
cv2.imwrite(sys.argv[1], np.hstack(ims))
