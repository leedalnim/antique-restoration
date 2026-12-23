import sys; from arts import *; from PIL import Image; import numpy as np, trimesh, time
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as EDT
N=1024; H=512; RAYS=72; rng=np.random.default_rng(1)
def bake(a):
    t0=time.time(); s=trimesh.load(R+a['glb'],process=False)
    ms=[]
    for nn in s.graph.nodes_geometry:
        T,g=s.graph[nn]; m=s.geometry[g].copy(); m.apply_transform(T); ms.append(m)
    occ=trimesh.util.concatenate([trimesh.Trimesh(m.vertices,m.faces,process=False) for m in ms])
    P0=np.zeros((H*H,3));N0=np.zeros((H*H,3));val=np.zeros(H*H,bool)
    for m in ms:
        uv=np.asarray(m.visual.uv).copy(); uv[:,1]=1-uv[:,1]           # trimesh가 뒤집은 V를 게임(glTF) 기준으로 복원
        V=m.vertices; VN=m.vertex_normals
        for f in m.faces:
            q=uv[f]*H; lo=np.maximum(np.floor(q.min(0)).astype(int),0); hi=np.minimum(np.ceil(q.max(0)).astype(int),H-1)
            if (hi<lo).any(): continue
            d=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
            if abs(d)<1e-9: continue
            X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); X=X.ravel();Y=Y.ravel(); fx=X+.5;fy=Y+.5
            wa=((q[1,1]-q[2,1])*(fx-q[2,0])+(q[2,0]-q[1,0])*(fy-q[2,1]))/d
            wb=((q[2,1]-q[0,1])*(fx-q[2,0])+(q[0,0]-q[2,0])*(fy-q[2,1]))/d; wc=1-wa-wb
            k=(wa>-.002)&(wb>-.002)&(wc>-.002)
            if not k.any(): continue
            i=Y[k]*H+X[k]; W=np.stack([wa[k],wb[k],wc[k]],1); P0[i]=W@V[f]; N0[i]=W@VN[f]; val[i]=True
    idx=np.where(val)[0]; p=P0[idx]; n=N0[idx]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    ext=np.ptp(occ.vertices,0).max(); o=p+n*ext*.004
    up=np.where(np.abs(n[:,2:3])>.9,[[1.,0,0]],[[0,0,1.]]); T=np.cross(up,n);T/=np.linalg.norm(T,axis=1,keepdims=True);B=np.cross(n,T)
    ao=np.zeros(len(idx)); inter=occ.ray
    for k in range(RAYS):
        u=(k+rng.random(len(idx)))/RAYS; th=rng.random(len(idx))*2*np.pi; r=np.sqrt(u)      # 코사인 가중
        d=T*(r*np.cos(th))[:,None]+B*(r*np.sin(th))[:,None]+n*np.sqrt(1-u)[:,None]
        ao+=~inter.intersects_any(o,d)
    ao/=RAYS
    im=np.zeros(H*H); im[idx]=ao; v2=val.reshape(H,H); im=im.reshape(H,H)
    w=G(v2*1.,.7); im=np.where(v2,G(im*v2,.7)/np.maximum(w,1e-6),0)
    ii=EDT(~v2,return_distances=False,return_indices=True); im=im[ii[0],ii[1]]
    A0=np.asarray(Image.fromarray((im*255).astype('uint8')).resize((N,N),Image.BICUBIC),float)/255
    # 노멀맵 발산 = 미세 요철(볼록+ / 오목-)
    nm=np.asarray(Image.open(R+a['n']).convert('RGB').resize((N,N),1),float)/127.5-1
    x,y=nm[...,0],nm[...,1]*(-1 if a['id']=='beast' else 1)
    c=np.zeros((N,N))
    for sg,wt in((1.0,.5),(3,1.),(7,1.4)):
        gx,gy=G(x,sg),G(y,sg); c+=wt*sg*((np.roll(gx,-1,1)-np.roll(gx,1,1))+(np.roll(gy,-1,0)-np.roll(gy,1,0)))
    vN=np.asarray(Image.fromarray(v2).resize((N,N),0)); sd=np.percentile(np.abs(c[vN]),92)+1e-6
    c=np.tanh(c/max(sd,.05))
    aof=np.clip(A0*(1-.55*np.clip(-c,0,1)),0,1)                          # 큰 틈 × 미세 홈
    out=np.concatenate([aof,c*.5+.5],1)
    Image.fromarray((np.clip(out,0,1)*255).astype('uint8')).convert('RGB').save(f"occ/{a['id']}.webp",quality=80,method=6)
    q=aof[vN]; print(f"{a['id']:8} AO mean {q.mean():.2f} p10 {np.percentile(q,10):.2f} p50 {np.percentile(q,50):.2f} p90 {np.percentile(q,90):.2f}  {time.time()-t0:.0f}s",flush=True)
for a in P:
    if a['id'] in sys.argv[1:]: bake(a)
