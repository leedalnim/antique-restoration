# 금관 뼈대의 볼록한 징(달개를 매다는 자리)을 노멀맵 볼록도에서 찾아 3D 위치로
import trimesh,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, maximum_filter as MF
g=trimesh.load('ex/crown.glb',process=False).dump()[0]; N=1024
uv=np.asarray(g.visual.uv); U=np.stack([uv[:,0],1-uv[:,1]],1)*N; V=g.vertices; VN=g.vertex_normals
P=np.zeros((N,N,3));Q=np.zeros((N,N,3));ok=np.zeros((N,N),bool); px=[]
for f in g.faces:
    q=U[f]; lo=np.maximum(np.floor(q.min(0)).astype(int),0);hi=np.minimum(np.ceil(q.max(0)).astype(int),N-1)
    d=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
    if abs(d)<1e-9: continue
    X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); a=((q[1,1]-q[2,1])*(X+.5-q[2,0])+(q[2,0]-q[1,0])*(Y+.5-q[2,1]))/d; b=((q[2,1]-q[0,1])*(X+.5-q[2,0])+(q[0,0]-q[2,0])*(Y+.5-q[2,1]))/d;c=1-a-b
    k=(a>=0)&(b>=0)&(c>=0); P[Y[k],X[k]]=np.stack([a[k],b[k],c[k]],1)@V[f];Q[Y[k],X[k]]=np.stack([a[k],b[k],c[k]],1)@VN[f];ok[Y[k],X[k]]=True
    e=np.linalg.norm(V[f[1]]-V[f[0]]); u=np.linalg.norm(q[1]-q[0]); px.append(u/max(e,1e-9))
print('px per unit',np.median(px),'normals out?')
nm=np.asarray(Image.open('ex/crown_N.webp').convert('RGB').resize((N,N),1),float)/127.5-1
s=5; gx,gy=G(nm[...,0],s),G(nm[...,1],s); c=(np.roll(gx,-1,1)-np.roll(gx,1,1))+(np.roll(gy,-1,0)-np.roll(gy,1,0)); c[~ok]=0
m=(c==MF(c,17))&(c>np.percentile(c[ok],96)); Y,X=np.where(m); p=P[Y,X];n=Q[Y,X];n/=np.linalg.norm(n,axis=1,keepdims=True)
rad=p*[1,0,1]; rad/=np.linalg.norm(rad,axis=1,keepdims=True); out=(n*rad).sum(1)>.35; val=c[Y,X]
print('cand',len(p),'outward',out.sum(),'inward',((n*rad).sum(1)<-.35).sum())
p,n,val=p[out],n[out],val[out]; o=np.argsort(-val); keep=[]
for i in o:
    if all(np.linalg.norm(p[i]-p[j])>.016 for j in keep): keep.append(i)
p,n,val=p[keep],n[keep],val[keep]; print(len(p)); np.savez('ex/boss.npz',p=p,n=n,v=val)
for i in range(len(p)): print(p[i].round(3),n[i].round(2),round(float(val[i]),3),end=' | ' if i%3<2 else '\n')
