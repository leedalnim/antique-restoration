import trimesh,numpy as np,json,struct
from PIL import Image
r=np.random.default_rng(11)
s=trimesh.load('ex/crown_902cf0c.glb',process=False); V=[];F=[];U=[];Nn=[];o=0;src=[]
for k,g in enumerate(s.dump()):
    V.append(g.vertices);U.append(np.asarray(g.visual.uv));Nn.append(g.vertex_normals);F.append(g.faces+o);src+= [k]*len(g.faces);o+=len(g.vertices)
V=np.vstack(V);U=np.vstack(U);Nn=np.vstack(Nn);F=np.vstack(F);src=np.array(src)
_,q=np.unique(np.sort(np.round(V[F],5).reshape(-1,9),1),axis=0,return_index=True); F=F[np.sort(q)];src=src[np.sort(q)]   # 겹친 면 제거
C=V[F].mean(1); body=np.array([(V[F[src==2]][:,:,1]).min()])
def part(m):
    f=F[m]; u=np.unique(f); mp=np.full(len(V),-1);mp[u]=np.arange(len(u)); return dict(v=V[u].copy(),n=Nn[u].copy(),u=U[u].copy(),f=mp[f])
B=lambda x0,x1,y0,y1,z0=-9,z1=9:(C[:,0]>x0)&(C[:,0]<x1)&(C[:,1]>y0)&(C[:,1]<y1)&(C[:,2]>z0)&(C[:,2]<z1)
jx=[.281,.313,.343,.371,.401,.423,.449,.469,.492,.515,.542,.565,.587,.612]; mids=[(a+b)/2 for a,b in zip(jx,jx[1:])]
J=[]
for i,x in enumerate(jx):
    lo=mids[i-1] if i else .27; hi=mids[i] if i<13 else .63; p=part(B(lo,hi,-.03,.03,.1,.16)); J.append(p)
Dl=[part(B(x-.0085,x+.0085,.05,.09,.09,.14)) for x in(.363,.381,.398,.414)]; Ds=[part(B(x-.006,x+.006,.05,.09,.09,.14)) for x in(.289,.301,.313)]
ring=part(B(.17,.2,.04,.08,.1,.13)); chain=part(B(.07,.09,-.3,-.02,.05,.062)); capj=part(B(-.335,-.305,-.03,.03,.1,.16)); loop=part(B(-.365,-.338,.005,.04,.1,.16))
bead=part(B(-.337,-.319,.05,.09,.1,.13)); disk=part(B(-.365,-.338,.055,.08,.1,.13)); heart=part(B(-.318,-.2955,.045,.09,.1,.13))
for n,p in dict(ring=ring,chain=chain,capj=capj,loop=loop,bead=bead,disk=disk,heart=heart,J0=J[0],J12=J[12],D=Dl[0],s=Ds[0]).items(): print(n,len(p['f']),p['v'].min(0).round(3),p['v'].max(0).round(3))
out=[]; tiles=[0]
frame=trimesh.load('ex/crown.glb',process=False).dump()[0]; fu=np.asarray(frame.visual.uv); fg=np.stack([fu[:,0],(1-fu[:,1])*.75],1)
out.append((frame.vertices,frame.vertex_normals,np.stack([fu[:,0],1-fu[:,1]],1),fg,frame.faces))
T=12/512
def add(p,anchor,pos,n=(0,0,1),yaw=0,strip=None,scale=1):
    n=np.array([n[0],0,n[2]]);n/=np.linalg.norm(n); a=np.arctan2(n[0],n[2])+yaw; c,s_=np.cos(a),np.sin(a); R=np.array([[c,0,s_],[0,1,0],[-s_,0,c]])
    L=(p['v']-anchor)*scale; v=L@R.T+pos; q=(p['v']-p['v'].min(0))/np.maximum(np.ptp(p['v'],0),1e-6)
    if strip is None: i=tiles[0];tiles[0]+=1; x0=(i%41)*T;y0=.752+(i//41)*T; g=np.stack([x0+T*(.17+.66*q[:,0]),y0+T*(.17+.66*(1-q[:,1]))],1)
    else: g=np.stack([(495+strip*8+1.5+q[:,0]*4)/512,(386+124*(1-q[:,1]))/512],1)
    out.append((v,p['n']@R.T,np.stack([p['u'][:,0],1-p['u'][:,1]],1),g,p['f']))
z=np.load('ex/boss.npz'); bp,bn,bv=z['p'],z['n'],z['v']; ok=bv>.112; bp,bn=bp[ok],bn[ok]; k=[0,0,0]
def hang(D,p,n,push=.0015):
    q=D['v']; b=q[:,2]<q[:,2].min()+.002; add(D,np.array([q[b,0].mean(),q[b,1].mean(),q[:,2].min()]),p+np.array([n[0],0,n[2]])*push,n,r.normal()*.18)
def jade(p,n):
    i=k[1]%14;k[1]+=1; D=J[i]; q=D['v']; top=q[:,1].max(); add(D,np.array([np.median(q[:,0]),top-.004,q[:,2].min()]),p+np.array([n[0],0,n[2]])*.002,n,r.normal()*.12)
cnt=dict(j=0,d=0)
for p,n in zip(bp,bn):
    y=p[1]; band=y<.035; ant=(not band) and (p[2]<-.015 or (abs(p[0])>.1 and p[2]<.0 and False)) 
    if band: 
        a=round((np.degrees(np.arctan2(p[0],p[2]))%360)/22); isj=a%2==1
        if abs(abs(p[0])-.079)<.008 and p[2]>.05: continue                         # 수식 자리는 비워 둠
    elif ant: isj=min(abs(y-t) for t in(.123,.268,.161,.297))<.006 and y<.29 or abs(y-.334)<.01
    else: isj=min(abs(y-t) for t in(.075,.15,.221))<.007 and not(abs(p[0])<.01 or abs(p[2]-.04)<.012)
    if isj: jade(p,n);cnt['j']+=1
    elif band: hang(Ds[k[0]%3],p,n);k[0]+=1;cnt['d']+=1
    else: hang(Dl[k[2]%4],p,n);k[2]+=1;cnt['d']+=1
print(cnt)
for sx,st in((1,0),(-1,1)):                                                         # 늘어뜨린 드리개 한 쌍
    P=np.array([.0965*sx if sx>0 else -.0885,0,.064]); n=np.array([.8*sx,0,.6]); c0=np.array([.083,0,.056]); ctr=lambda q:np.array([(q[:,0].min()+q[:,0].max())/2,q[:,1].max(),(q[:,2].min()+q[:,2].max())/2])
    add(ring,ctr(ring['v']),P+[0,.0075,0],n); y=-.0185
    add(bead,ctr(bead['v']),P+[0,y,0],n); y-=np.ptp(bead['v'][:,1])-.002
    q=chain['v']; L=.62; add(chain,ctr(q),P+[0,y+.002,0],n,0,st,np.array([1,L,1])); end=y-np.ptp(q[:,1])*L
    for i in range(6):
        yy=y-.014-i*(np.ptp(q[:,1])*L-.02)/6
        for t in range(3): a=t*2.094+i*.6; m=np.array([np.sin(a),0,np.cos(a)]); hang(Ds[(i+t)%3],P+[0,yy,0],m,.0)
    add(disk,ctr(disk['v']),P+[0,end+.004,0],n); add(loop,ctr(loop['v']),P+[0,end+.001,0],n); e2=end-np.ptp(loop['v'][:,1])+.006
    add(capj,ctr(capj['v']),P+[0,e2,0],n); hang(heart,P+[0,e2+.002,0]+n*.009,n,.0) if False else add(heart,ctr(heart['v']),P+[0,e2+.006,0]+n*.0125,n)
print('tiles',tiles[0],'of',41*10)
of=0;A=[[],[],[],[],[]]
for v,n,u,g,f in out:
    for i,x in enumerate((v,n,u,g)): A[i].append(np.asarray(x,'f4'))
    A[4].append(np.asarray(f)+of);of+=len(v)
P_,N_,U_,G_,I_=[np.vstack(x) for x in A]; N_/=np.linalg.norm(N_,axis=1,keepdims=True)+1e-9; print('verts',len(P_),'tris',len(I_),'bounds',P_.min(0).round(3),P_.max(0).round(3))
def glb(path,P,N,uvs,I):
    blobs=[P.astype('<f4').tobytes(),N.astype('<f4').tobytes()]+[u.astype('<f4').tobytes() for u in uvs]+[I.astype('<u4').tobytes()]; bv=[];acc=[];off=0
    for i,b in enumerate(blobs):
        last=i==len(blobs)-1; bv.append(dict(buffer=0,byteOffset=off,byteLength=len(b),target=34963 if last else 34962)); off+=len(b)
        acc.append(dict(bufferView=i,componentType=5125 if last else 5126,count=I.size if last else len(P),type='SCALAR' if last else('VEC3' if i<2 else 'VEC2')))
    acc[0].update(min=P.min(0).tolist(),max=P.max(0).tolist()); at={'POSITION':0,'NORMAL':1}; at.update({f'TEXCOORD_{i}':2+i for i in range(len(uvs))})
    j=json.dumps(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(attributes=at,indices=len(blobs)-1,material=0)])],materials=[dict(pbrMetallicRoughness=dict(metallicFactor=1))],buffers=[dict(byteLength=off)],bufferViews=bv,accessors=acc)).encode(); j+=b' '*(-len(j)%4); b=b''.join(blobs)
    open(path,'wb').write(b'glTF'+struct.pack('<II',2,20+len(j)+8+len(b))+struct.pack('<I',len(j))+b'JSON'+j+struct.pack('<I',len(b))+b'BIN\0'+b)
glb('ex/crownA.glb',P_,N_,[U_,G_],I_); glb('ex/crownA_bake.glb',P_,N_,[G_],I_)
# 옥 부분만 비금속으로: 초록/회색 옥의 UV 자리를 금속도 0으로
R_=np.asarray(Image.open('ex/crown_R.webp').convert('L').resize((1024,1024)),float); C_=np.asarray(Image.open('ex/crown_C.webp').convert('RGB').resize((1024,1024)),float)
from PIL import ImageDraw; from scipy.ndimage import binary_dilation as BD
im=Image.new('L',(1024,1024)); d=ImageDraw.Draw(im)
for i,p in enumerate(J+[capj]):
    y=p['v'][p['f']].mean(1); keep=np.ones(len(p['f']),bool)
    if i in(8,11): continue                                             # 금 곱은옥 2점은 금속 그대로
    if i<14:                                                            # 옥 몸체만(철사 제외)
        t=trimesh.Trimesh(p['v'],p['f'],process=False); t.merge_vertices(merge_tex=True,merge_norm=True); c=max(trimesh.graph.connected_components(t.face_adjacency,nodes=np.arange(len(t.faces))),key=len); keep[:]=False; keep[c]=True
    for f in p['f'][keep]:
        q=[(p['u'][k,0]*1024,(1-p['u'][k,1])*1024) for k in f]; m=np.mean(q,0).astype(int)%1024
        if i==14 and C_[m[1],m[0],0]>C_[m[1],m[0],1]*1.12: continue
        d.polygon(q,fill=255,outline=255)
g=BD(np.asarray(im)>0,iterations=2); Image.fromarray(np.where(g,0,255).astype('uint8')).convert('RGB').save('ex/crownA_M.webp',lossless=True)
Image.fromarray(np.where(g,80,R_).astype('uint8')).convert('RGB').save('ex/crownA_R.webp',quality=88); print('jade px',g.sum())
n2=Image.new('RGB',(1024,1024),(128,128,255)); n2.paste(Image.open('ex/crown_N.webp').convert('RGB').resize((1024,768)),(0,0)); n2.save('ex/crownA_bakeN.png')
