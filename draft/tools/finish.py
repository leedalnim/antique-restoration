import sys,numpy as np,trimesh,xatlas,struct,json,re,fast_simplification as fs
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as EDT, map_coordinates
id=sys.argv[1]
src=open('crown.py').read(); exec(src[src.index('def glb('):src.index("glb('ex/crownA.glb'")])
def big(v,f,k=1):
    t=trimesh.Trimesh(v,f,process=True); c=sorted(trimesh.graph.connected_components(t.face_adjacency,nodes=np.arange(len(t.faces))),key=len)[::-1][:k]; t=trimesh.Trimesh(t.vertices,t.faces[np.concatenate(c)],process=True); return t
if id=='jade':
    from jade2 import *
    seg=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pr,axis=0),axis=1))]
    from scipy.interpolate import PchipInterpolator as PI
    tt=np.unique(np.r_[np.linspace(0,seg[-1],64),seg]); PR=np.c_[PI(seg,pr[:,0])(tt),PI(seg,pr[:,1])(tt)]; PR[0,0]=0
    def lathe(P,n=112):
        a=np.linspace(0,2*np.pi,n,endpoint=False); v=np.stack([CX+P[:,0][:,None]*np.cos(a),np.repeat(P[:,1][:,None],n,1),CZ+P[:,0][:,None]*np.sin(a)],-1).reshape(-1,3); k=len(P); i,j=np.meshgrid(np.arange(k-1),np.arange(n),indexing='ij'); A=i*n+j;B=i*n+(j+1)%n
        f=np.concatenate([np.stack([A,A+n,B],-1),np.stack([B,A+n,B+n],-1)]).reshape(-1,3); t=trimesh.Trimesh(v,f,process=True); t.update_faces(t.nondegenerate_faces()); return t
    a=np.linspace(np.radians(4),np.pi/2,34); lid=np.c_[R*np.cos(a),CY+R*np.sin(a)]; lid[-1,0]=0
    body=lathe(PR); L=lathe(lid)
    q=np.load('ex/jade_full.npz'); v,f=q['v'].astype(float),q['f']; c=v[f].mean(1); r=np.hypot(c[:,0]-CX,c[:,2]-CZ); lim=np.interp(c[:,1],[1,1.4,2,3,4,4.9,5.3,5.6,6,6.9,7.0,7.05],[0,2.8,3.8,4.62,4.97,5.03,4.35,4.24,4.5,4.79,4.5,3.4])
    parts=[body,L]
    for sg in(1,-1):
        k=(c[:,0]*sg>3.9)&(abs(c[:,2]-CZ)<2.3)&(c[:,1]>2.2)&(c[:,1]<7.8)&(r>lim+.035); t=big(v,f[k]); vv,ff=fs.simplify(t.vertices.astype('f4'),t.faces.astype('i4'),target_count=11000,agg=3); t=big(vv,ff); print('ear',sg,len(t.faces),t.bounds.round(2).tolist()); parts.append(t)
    d=np.linalg.norm(c-[CX,CY,CZ],axis=1); k=(c[:,1]>9.2)&(d>R+.02)&(r<2); t=big(v,f[k]); vv,ff=fs.simplify(t.vertices.astype('f4'),t.faces.astype('i4'),target_count=9000,agg=3); t=big(vv,ff); print('knob',len(t.faces),t.bounds.round(2).tolist()); parts.append(t)
    S=np.array([(0,2.5,.60,.48),(.05,2.5,.66,.54),(.18,2.5,.68,.55),(.34,2.36,.68,.46),(.65,2.24,.66,.43),(1.0,2.32,.72,.5),(1.4,2.78,.86,.6),(1.8,3.32,.84,.6),(2.3,3.8,.62,.5),(2.8,4.22,.42,.36),(3.15,4.5,.2,.16)]); T=np.linspace(0,1,44); u=np.linspace(0,1,len(S)); S2=np.stack([PI(u,S[:,i])(T) for i in range(4)],1); ns=36; th=np.linspace(0,2*np.pi,ns,endpoint=False); e=.8
    for ang in(150,30,-90):
        A=np.radians(ang); er,et=np.array([np.cos(A),np.sin(A)]),np.array([-np.sin(A),np.cos(A)]); V=[]
        for y,rc,hr,hw in S2:
            x=rc+hr*np.sign(np.cos(th))*abs(np.cos(th))**e; w=hw*np.sign(np.sin(th))*abs(np.sin(th))**e
            toe=np.clip(1-y/.55,0,1)*np.clip((x-rc)/hr,0,1)*.07*np.cos(w/hw*np.pi*3); x=x+toe                                           # 발가락 골
            V.append(np.stack([CX+x*er[0]+w*et[0],np.full(ns,y),CZ+x*er[1]+w*et[1]],1))
        V=np.vstack(V+[[[CX+2.5*er[0],0,CZ+2.5*er[1]]]]); k=len(S2); i,j=np.meshgrid(np.arange(k-1),np.arange(ns),indexing='ij'); a0=i*ns+j;b0=i*ns+(j+1)%ns
        F=np.concatenate([np.stack([a0,a0+ns,b0],-1),np.stack([b0,a0+ns,b0+ns],-1)]).reshape(-1,3); F=np.vstack([F,[[j,(j+1)%ns,len(V)-1] for j in range(ns)]]); t=trimesh.Trimesh(V,F,process=True)
        parts.append(t)
    for t in parts:
        t.merge_vertices(); 
        if ((t.triangles_center-t.vertices.mean(0))*t.face_normals).sum(1).mean()<0: t.invert()
    base=[(.62,.70,.655),(.30,.42,.36)]; rough=88; amp=.10
else:
    g=trimesh.load('/home/user/antique-restoration/dog.glb',process=False).dump()[0]; t=big(np.asarray(g.vertices),np.asarray(g.faces)); trimesh.repair.fix_normals(t); parts=[t]; base=[(.60,.42,.29),(.42,.27,.18)]; rough=222; amp=.09
A=xatlas.Atlas(); 
Ps=np.vstack([t.vertices for t in parts]); Ns=np.vstack([t.vertex_normals for t in parts]); o=np.cumsum([0]+[len(t.vertices) for t in parts]); Fs=np.vstack([t.faces+k for t,k in zip(parts,o)])
sc=1/np.ptp(Ps,0).max(); 
A.add_mesh((Ps*sc).astype('f4'),Fs.astype('u4')); co=xatlas.ChartOptions(); co.max_cost=float(sys.argv[2]) if len(sys.argv)>2 else 12; co.normal_deviation_weight=1.; co.roundness_weight=.02; co.straightness_weight=3; co.normal_seam_weight=1; co.max_iterations=3; po=xatlas.PackOptions(); po.resolution=1024; po.padding=5; po.bilinear=True
A.generate(co,po); vm,F,uv=A[0]; F=F.astype(int); P,N=Ps[vm],Ns[vm]; print(id,'tris',len(F),'charts',A.chart_count,'util %.2f'%A.utilization)
def raster(M,attr):
    out=np.zeros((M,M,attr.shape[1]));ok=np.zeros((M,M),bool);U=uv*M
    for f in F:
        q=U[f];lo=np.maximum(np.floor(q.min(0)).astype(int),0);hi=np.minimum(np.ceil(q.max(0)).astype(int),M-1);d=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
        if abs(d)<1e-9 or (hi<lo).any(): continue
        X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));a=((q[1,1]-q[2,1])*(X+.5-q[2,0])+(q[2,0]-q[1,0])*(Y+.5-q[2,1]))/d;b=((q[2,1]-q[0,1])*(X+.5-q[2,0])+(q[0,0]-q[2,0])*(Y+.5-q[2,1]))/d;c=1-a-b;k=(a>-.01)&(b>-.01)&(c>-.01)
        out[Y[k],X[k]]=a[k][:,None]*attr[f[0]]+b[k][:,None]*attr[f[1]]+c[k][:,None]*attr[f[2]];ok[Y[k],X[k]]=True
    ii=EDT(~ok,return_distances=False,return_indices=True);return out[ii[0],ii[1]]
Q=(raster(1024,P)-P.min(0))*sc; rg=np.random.default_rng(4); vol=G(rg.random((64,)*3),.7,mode='wrap');vol=(vol-vol.mean())/vol.std(); nz=lambda fr:map_coordinates(vol,(Q*fr).reshape(-1,3).T%64,order=1,mode='wrap').reshape(1024,1024)
n=.5*nz(7)+.3*nz(19)+.2*nz(60); vein=np.exp(-(nz(5)+.6*nz(11))**2*9); B0,B1=np.array(base[0]),np.array(base[1]); mix=np.clip(.12+.16*n+(.38*vein if id=='jade' else .22*np.clip(nz(4),0,2)),0,1)[...,None]
C=(B0*(1-mix)+B1*mix)*(1+amp*(nz(90)*.25+n*.4))[...,None]; Image.fromarray(np.clip(C*255,0,255).astype('uint8')).save(f'ex/{id}_C.webp',quality=86)
Image.fromarray(np.clip(rough+n*12,0,255).astype('uint8')).convert('RGB').save(f'ex/{id}_R.webp',quality=80); Image.new('RGB',(8,8)).save(f'ex/{id}_M.webp',lossless=True); Image.new('RGB',(8,8),(128,128,255)).save(f'ex/{id}_N.webp',lossless=True)
glb(f'ex/{id}.glb',P,N,[uv],F)
sys.argv=['x']; import bake; bake.R='';bake.RAYS=64; bake.bake({'id':id,'glb':f'ex/{id}.glb','n':f'ex/{id}_N.webp'})
o=np.asarray(Image.open(f'occ/{id}.webp').convert('L'))[:,:1024]; Image.fromarray(np.where(o>10,255,0).astype('uint8')).convert('RGB').save(f'ex/{id}_ao.webp',lossless=True)
