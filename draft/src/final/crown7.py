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
v=bead['v']; e=v[:,1]>.0755; v[e,1]-=.0049
def soften(p,n=4,al=.82):
    # 옥 몸체: 같은 자리 꼭짓점을 합쳐 부드러운 법선을 만들고, 면을 n²개로 나눠 곡면 쪽으로 밀어냄(퐁 테셀레이션) → 이음새가 벌어지지 않음
    v,f,u=p['v'].copy(),p['f'],p['u']; _,inv=np.unique(np.round(v,5),axis=0,return_inverse=True); inv=inv.ravel(); W=np.zeros((inv.max()+1,3)); np.add.at(W,inv,v); W/=np.bincount(inv)[:,None]
    G=inv[f]; t=trimesh.Trimesh(W,G,process=False); body=max(trimesh.graph.connected_components(t.face_adjacency,nodes=np.arange(len(G))),key=lambda c:np.prod(np.ptp(W[G[c]].reshape(-1,3),axis=0)+1e-4)); bg=G[body]; e=np.vstack([bg[:,[0,1]],bg[:,[1,2]],bg[:,[2,0]]]); ids=np.unique(bg)
    for lam in (.5,-.52,.5,-.52,.45,-.47):                                       # 모양은 지키며 모서리만 누그러뜨림(타우빈)
        A=np.zeros_like(W);C_n=np.zeros(len(W)); 
        for a,b in((0,1),(1,0)): np.add.at(A,e[:,a],W[e[:,b]]); np.add.at(C_n,e[:,a],1)
        d=np.zeros_like(W); d[ids]=A[ids]/C_n[ids][:,None]-W[ids]; W=W+lam*d
    fn=np.cross(W[bg[:,1]]-W[bg[:,0]],W[bg[:,2]]-W[bg[:,0]]); VN=np.zeros_like(W)
    for k in range(3): np.add.at(VN,bg[:,k],fn)
    VN/=np.linalg.norm(VN,axis=1,keepdims=True)+1e-12
    bs=[(i/n,j/n,1-i/n-j/n) for i in range(n+1) for j in range(n+1-i)]; ix={(i,j):k for k,(i,j) in enumerate((i,j) for i in range(n+1) for j in range(n+1-i))}
    tri=[(ix[i,j],ix[i+1,j],ix[i,j+1]) for i in range(n) for j in range(n-i)]+[(ix[i+1,j],ix[i+1,j+1],ix[i,j+1]) for i in range(n) for j in range(n-1-i)]
    B_=np.array(bs); P=np.einsum('kb,fbc->fkc',B_,W[bg]); Nn_=np.einsum('kb,fbc->fkc',B_,VN[bg]); Nn_/=np.linalg.norm(Nn_,axis=2,keepdims=True); U_=np.einsum('kb,fbc->fkc',B_,u[f[body]])
    pr=np.zeros_like(P)
    for b in range(3): c=W[bg[:,b]][:,None]; m=VN[bg[:,b]][:,None]; pr+=B_[None,:,b:b+1]*(P-((P-c)*m).sum(2,keepdims=True)*m)
    P=P*(1-al)+pr*al; K=P.shape[1]; F_=(np.array(tri)[None]+np.arange(len(bg))[:,None,None]*K).reshape(-1,3)
    P,Nn_,U_=P.reshape(-1,3),Nn_.reshape(-1,3),U_.reshape(-1,2); q=np.round(np.c_[P,U_],6); _,a,b=np.unique(q,axis=0,return_index=True,return_inverse=True); b=b.ravel()   # 겹친 점 정리
    rest=np.setdiff1d(np.arange(len(f)),body); ru=np.unique(f[rest]); mp=np.full(len(v),-1); mp[ru]=np.arange(len(ru))
    return dict(v=np.vstack([P[a],v[ru]]),n=np.vstack([Nn_[a],p['n'][ru]]),u=np.vstack([U_[a],u[ru]]),f=np.vstack([b[F_],mp[f[rest]]+len(a)]))
J=[soften(x,3,.85) for x in J]; capj=soften(capj,3)
for n,p in dict(ring=ring,chain=chain,capj=capj,loop=loop,bead=bead,disk=disk,heart=heart,J0=J[0],J12=J[12],D=Dl[0],s=Ds[0]).items(): print(n,len(p['f']),p['v'].min(0).round(3),p['v'].max(0).round(3))
out=[]; tiles=[0]
frame=trimesh.load('ex/crown.glb',process=False).dump()[0]; fu=np.asarray(frame.visual.uv); fg=np.stack([fu[:,0],(1-fu[:,1])*.75],1)
OUT0=True
T=12/512
def add(p,anchor,pos,n=(0,0,1),yaw=0,strip=None,scale=1):
    n=np.array([n[0],0,n[2]]);n/=np.linalg.norm(n); a=np.arctan2(n[0],n[2])+yaw; c,s_=np.cos(a),np.sin(a); R=np.array([[c,0,s_],[0,1,0],[-s_,0,c]])
    L=(p['v']-anchor)*scale; v=L@R.T+pos; q=(p['v']-p['v'].min(0))/np.maximum(np.ptp(p['v'],0),1e-6)
    if strip is None: i=tiles[0];tiles[0]+=1; x0=(i%41)*T;y0=.752+(i//41)*T; g=np.stack([x0+T*(.17+.66*q[:,0]),y0+T*(.17+.66*(1-q[:,1]))],1)
    else: g=np.stack([(495+strip*8+1.5+q[:,0]*4)/512,(386+124*(1-q[:,1]))/512],1)
    out.append((v,p['n']@R.T,np.stack([p['u'][:,0],1-p['u'][:,1]],1),g,p['f']))
z=np.load('ex/boss.npz'); bp,bn,bv=z['p'],z['n'],z['v']; ok=bv>.112; bp,bn=bp[ok],bn[ok]; k=[0,0,0]
def loosen(D):                                                                       # 달개 잎은 고리에 걸려 제각각 돌아가 있음 → 옆에서 봐도 보이게
    t=trimesh.Trimesh(D['v'],D['f'],process=False);t.merge_vertices(merge_tex=True,merge_norm=True)
    cs=sorted(trimesh.graph.connected_components(t.face_adjacency,nodes=np.arange(len(t.faces))),key=lambda c:t.vertices[t.faces[c]].reshape(-1,3)[:,1].min())
    ix=np.unique(D['f'][cs[0]]); v=D['v'].copy(); nn=D['n'].copy(); q=v[ix]; a=(r.choice([-1,1])*r.uniform(.45,1.25)); c,s_=np.cos(a),np.sin(a); R=np.array([[c,0,s_],[0,1,0],[-s_,0,c]])
    o=np.array([np.median(q[:,0]),q[:,1].max(),np.median(q[:,2])]); v[ix]=((q-o)*1.28)@R.T+o; nn[ix]=nn[ix]@R.T; return dict(v=v,n=nn,u=D['u'],f=D['f'])
def hang(D,p,n,push=-.0022):
    q=D['v']; b=q[:,2]<q[:,2].min()+.002; D=loosen(D); add(D,np.array([q[b,0].mean(),q[b,1].mean(),q[:,2].min()]),p+np.array([n[0],0,n[2]])*push,n,r.normal()*.18)
def jade(p,n):
    i=k[1]%14;k[1]+=1; D=J[i]; q=D['v']; top=q[:,1].max(); add(D,np.array([np.median(q[:,0]),top-.004,q[:,2].min()]),p+np.array([n[0],0,n[2]])*-.0022,n,r.normal()*.12)
fr=trimesh.Trimesh(frame.vertices,frame.faces,process=False); s2,fi=trimesh.sample.sample_surface(fr,300000,seed=2); from scipy.spatial import cKDTree; k2=cKDTree(s2)
def onface(p,n): ii=k2.query_ball_point(p,.011); return (np.abs(fr.face_normals[fi[ii]]@n)>.7).mean()       # 판의 옆모서리에 잘못 잡힌 자리 거르기
fc=np.array([onface(p,n) for p,n in zip(bp,bn)]); print('판 위 비율',np.sort(fc)[:12].round(2)); bp,bn=bp[fc>.4],bn[fc>.4]
# 볼록 돌기: 요철 그림으로만 있던 것을 실제로 솟게. 돌기 둘레의 면만 잘게 나누고(경계는 높이 0이라 틈 없음) 판의 앞뒤를 함께 밀어 두들겨 낸 모양으로
BH,BR=.0036,.0088
fv=np.asarray(frame.vertices).copy(); fN=np.asarray(frame.vertex_normals).copy(); FU=np.stack([fu[:,0],1-fu[:,1]],1); FG=fg.copy(); FF=np.asarray(frame.faces).copy(); kb=cKDTree(bp)
for it in range(6):
    tv=fv[FF]; el=np.linalg.norm(tv-np.roll(tv,-1,1),axis=2).max(1); cc=tv.mean(1); D_=np.min([kb.query(tv[:,a]*w0+tv[:,(a+1)%3]*w1+tv[:,(a+2)%3]*w2)[0] for a in range(3) for w0,w1,w2 in((1,0,0),(.5,.5,0),(.34,.33,.33),(.75,.25,0),(.6,.2,.2))],0); near=D_<BR*.95; sel=near&(el>.0040)
    if not sel.any(): break
    f=FF[sel]; e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1); ue,inv=np.unique(e,axis=0,return_inverse=True); inv=inv.ravel()+len(fv); m=len(f); A,B_,C_=inv[:m],inv[m:2*m],inv[2*m:]
    mid=lambda X:(X[ue[:,0]]+X[ue[:,1]])/2
    fv,FU,FG,fN=np.vstack([fv,mid(fv)]),np.vstack([FU,mid(FU)]),np.vstack([FG,mid(FG)]),np.vstack([fN,mid(fN)])
    FF=np.vstack([FF[~sel],np.c_[f[:,0],A,C_],np.c_[A,f[:,1],B_],np.c_[C_,B_,f[:,2]],np.c_[A,B_,C_]])
fN/=np.linalg.norm(fN,axis=1,keepdims=True)+1e-9; dv=np.zeros_like(fv)
for p,n in zip(bp,bn):
    n=n/np.linalg.norm(n); d=fv-p; h=d@n; lat=np.linalg.norm(d-h[:,None]*n,axis=1); ok=(lat<BR)&(np.abs(h)<.0085)&(np.abs(fN@n)>.55); x=lat[ok]/BR; dv[ok]=n*(BH*(1-x**2)**2)[:,None]*1.0
fv+=dv; bs0=bp.copy(); bp=bp+bn/np.linalg.norm(bn,axis=1,keepdims=True)*BH*.9
out.append((fv,fN,FU,FG,FF)); print('판 면수',len(FF))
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
# 볼록 장식 사이 빈자리에도 작은 달개를 단다(세움장식 판 위로 투영)
from scipy.spatial import cKDTree; sp,_=trimesh.sample.sample_surface(trimesh.Trimesh(frame.vertices,frame.faces,process=False),400000,seed=1); kd=cKDTree(sp); ex=[]
for i in range(len(bp)):
    for j in range(i):
        if bn[i]@bn[j]<.9: continue
        d=bp[i]-bp[j]; L=np.linalg.norm(d)
        if not(.030<L<.080) or min(bp[i,1],bp[j,1])<.035: continue
        m=(bs0[i]+bs0[j])/2; n=bn[i]+bn[j]; n/=np.linalg.norm(n); ds,ii=kd.query([m]); cp=sp[ii]
        if ds[0]>.006: continue
        h=cp[0]
        if min(np.linalg.norm(bp-h,axis=1))<.0145 or (ex and min(np.linalg.norm(np.array(ex)-h,axis=1))<.017): continue
        ex.append(h); hang(Ds[len(ex)%3],h,n); cnt['d']+=1
print(cnt,'extra',len(ex))
for sx,st in((1,0),(-1,1)):                                                         # 늘어뜨린 드리개 한 쌍
    n=np.array([.8*sx,0,.6]); ctr=lambda q:np.array([(q[:,0].min()+q[:,0].max())/2,q[:,1].max(),(q[:,2].min()+q[:,2].max())/2])
    # 관테 아래 가장자리를 실제로 재서, 큰 고리가 그 자리를 꿰고 걸리게(고리 면을 관테와 직각으로)
    rr=np.hypot(sp[:,0],sp[:,2]); m=(sp[:,1]<.03)&((sp[:,[0,2]]@n[[0,2]])/rr>.9985); q=sp[m]; y0=q[:,1].min(); lo=q[q[:,1]<y0+.004]; rm=(np.hypot(lo[:,0],lo[:,2]).min()+np.hypot(lo[:,0],lo[:,2]).max())/2
    rc=np.array([.18495,.0627,.1153]); at=n*rm+np.array([0,y0-.0028,0]); add(ring,rc,at,n,np.pi/2)
    w=out[-1][0]; bt=w[w[:,1]<w[:,1].min()+.003]; P=np.array([(bt[:,0].min()+bt[:,0].max())/2,0,(bt[:,2].min()+bt[:,2].max())/2]); y=w[:,1].min()+.0034   # 작은 고리 끝에 구슬 귀가 맞물림
    add(bead,ctr(bead['v']),P+[0,y,0],n); y-=np.ptp(bead['v'][:,1])-.002
    q=chain['v']; L=.595; add(chain,ctr(q),P+[0,y+.002,0],n,0,st,np.array([1,L,1])); end=y-np.ptp(q[:,1])*L
    for i in range(6):
        yy=y-.014-i*(np.ptp(q[:,1])*L-.02)/6
        for t in range(3): a=t*2.094+i*.6; m=np.array([np.sin(a),0,np.cos(a)]); hang(Ds[(i+t)%3],P+[0,yy,0],m,.0004)
    add(disk,ctr(disk['v']),P+[0,end+.004,0],n); add(loop,ctr(loop['v']),P+[0,end+.001,0],n); e2=end-np.ptp(loop['v'][:,1])+.006
    add(capj,ctr(capj['v']),P+[0,e2,0],n); hang(heart,P+[0,e2+.002,0]+n*.009,n,.0) if False else add(heart,ctr(heart['v']),P+[0,e2+.006,0]+n*.0125,n)
print('tiles',tiles[0],'of',41*10)
of=0;A=[[],[],[],[],[]]
for v,n,u,g,f in out:
    for i,x in enumerate((v,n,u,g)): A[i].append(np.asarray(x,'f4'))
    A[4].append(np.asarray(f)+of);of+=len(v)
P_,N_,U_,G_,I_=[np.vstack(x) for x in A]; N_/=np.linalg.norm(N_,axis=1,keepdims=True)+1e-9; print('verts',len(P_),'tris',len(I_),'bounds',P_.min(0).round(3),P_.max(0).round(3))
def glb(path,P,N,uvs,I):
    q8=np.zeros((len(N),4),'i1'); q8[:,:3]=np.round(np.clip(N,-1,1)*127); ok=all(u.min()>=-1e-4 and u.max()<=1.0001 for u in uvs); print('uv 0..1',ok)
    blobs=[P.astype('<f4').tobytes(),q8.tobytes()]+[(np.round(np.clip(u,0,1)*65535).astype('<u2') if ok else u.astype('<f4')).tobytes() for u in uvs]+[I.astype('<u4').tobytes()]; bv=[];acc=[];off=0
    for i,b in enumerate(blobs):
        last=i==len(blobs)-1; v=dict(buffer=0,byteOffset=off,byteLength=len(b),target=34963 if last else 34962)
        if i==1: v['byteStride']=4
        bv.append(v); off+=len(b)
        c=dict(bufferView=i,componentType=5125 if last else 5126 if i==0 else 5120 if i==1 else (5123 if ok else 5126),count=I.size if last else len(P),type='SCALAR' if last else('VEC3' if i<2 else 'VEC2'))
        if i==1 or(i>1 and not last and ok): c['normalized']=True
        acc.append(c)
    acc[0].update(min=P.min(0).tolist(),max=P.max(0).tolist()); at={'POSITION':0,'NORMAL':1}; at.update({f'TEXCOORD_{i}':2+i for i in range(len(uvs))})
    j=json.dumps(dict(asset=dict(version='2.0'),extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(attributes=at,indices=len(blobs)-1,material=0)])],materials=[dict(pbrMetallicRoughness=dict(metallicFactor=1))],buffers=[dict(byteLength=off)],bufferViews=bv,accessors=acc)).encode(); j+=b' '*(-len(j)%4); b=b''.join(blobs)
    open(path,'wb').write(b'glTF'+struct.pack('<II',2,20+len(j)+8+len(b))+struct.pack('<I',len(j))+b'JSON'+j+struct.pack('<I',len(b))+b'BIN\0'+b)
glb('ex/crownA.glb',P_,N_,[U_,G_],I_); 

import numpy as _n;_n.savez('ex/bk.npz',P=P_,N=N_,G=G_,I=I_)
