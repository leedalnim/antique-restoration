import sys,numpy as np,trimesh,xatlas,json
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as EDT, map_coordinates
id=sys.argv[1]
def comps(m,minf):
    k=trimesh.Trimesh(m.vertices,m.faces,process=False); k.merge_vertices(merge_tex=True,merge_norm=True)
    c=trimesh.graph.connected_components(k.face_adjacency,nodes=np.arange(len(k.faces))); return np.sort(np.concatenate([x for x in c if len(x)>=minf]))
def save(m,uv,img):
    m.visual=trimesh.visual.TextureVisuals(uv=uv,material=trimesh.visual.material.PBRMaterial()); m.export(f'ex/{id}.glb')
def raster(m,uv,N,attr):
    out=np.zeros((N,N,attr.shape[1])); ok=np.zeros((N,N),bool); U=np.stack([uv[:,0],1-uv[:,1]],1)*N
    for f in m.faces:
        q=U[f]; lo=np.maximum(np.floor(q.min(0)).astype(int),0);hi=np.minimum(np.ceil(q.max(0)).astype(int),N-1)
        d=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
        if abs(d)<1e-9 or (hi<lo).any(): continue
        X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); fx=X+.5;fy=Y+.5
        a=((q[1,1]-q[2,1])*(fx-q[2,0])+(q[2,0]-q[1,0])*(fy-q[2,1]))/d; b=((q[2,1]-q[0,1])*(fx-q[2,0])+(q[0,0]-q[2,0])*(fy-q[2,1]))/d; c=1-a-b
        k=(a>-.01)&(b>-.01)&(c>-.01); out[Y[k],X[k]]=a[k][:,None]*attr[f[0]]+b[k][:,None]*attr[f[1]]+c[k][:,None]*attr[f[2]]; ok[Y[k],X[k]]=True
    ii=EDT(~ok,return_distances=False,return_indices=True); return out[ii[0],ii[1]],ok
if id=='crown':
    g=trimesh.load('ex/crown_be4fc58.glb',process=False).dump()[0]; uv=np.asarray(g.visual.uv).copy(); keep=comps(g,300)
    m=trimesh.Trimesh(g.vertices,g.faces[keep],process=False); m2=trimesh.Trimesh(g.vertices,g.faces[keep],process=False); used=np.unique(m.faces); r=np.full(len(g.vertices),-1); r[used]=np.arange(len(used))
    o=trimesh.Trimesh(g.vertices[used],r[m.faces],vertex_normals=g.vertex_normals[used],process=False); save(o,uv[used],None); print('crown',len(g.faces),'->',len(o.faces))
if id=='dog':
    g=trimesh.load('/home/user/antique-restoration/dog.glb',process=False).dump()[0]; k=trimesh.Trimesh(g.vertices,g.faces,process=False); k.merge_vertices(merge_tex=True,merge_norm=True)
    c=trimesh.graph.connected_components(k.face_adjacency,nodes=np.arange(len(k.faces))); big=max(c,key=len); k=trimesh.Trimesh(k.vertices,k.faces[big],process=True)
    A=xatlas.Atlas(); A.add_mesh(k.vertices.astype('f4'),k.faces.astype('u4'),k.vertex_normals.astype('f4')); po=xatlas.PackOptions(); po.resolution=1024; po.padding=6; co=xatlas.ChartOptions(); co.max_iterations=4; A.generate(co,po)
    vm,F,uv=A[0]; m=trimesh.Trimesh(k.vertices[vm],F.astype(int),vertex_normals=k.vertex_normals[vm],process=False); tu=np.stack([uv[:,0],1-uv[:,1]],1); save(m,tu,None)
    print('dog charts',A.chart_count,'util %.2f'%A.utilization)
    # 원본에 색 정보가 없어 흙색은 만든 것: 공간 노이즈로 이음새 없는 토기색
    P,ok=raster(m,tu,1024,np.asarray(m.vertices)); P=(P-m.bounds[0])/m.extents.max(); r=np.random.default_rng(4)
    def nz(fr,s): v=G(r.random((48,48,48)),.6,mode='wrap'); v=(v-v.mean())/v.std(); return map_coordinates(v,(P*fr*1.).reshape(-1,3).T%48,order=1,mode='wrap').reshape(1024,1024)*s
    n=nz(9,.5)+nz(23,.3)+nz(70,.22); C=np.array([158,112,78])*(1+.09*n[...,None])+np.array([-26,-20,-12])*np.clip(nz(6,1.),0,2)[...,None]*.45
    Image.fromarray(np.clip(C,0,255).astype('uint8')).save('ex/dog_C.webp',quality=86); Image.fromarray(np.clip(225+n*10,0,255).astype('uint8')).convert('RGB').save('ex/dog_R.webp'); 
    Image.new('RGB',(8,8),(0,0,0)).save('ex/dog_M.webp',lossless=True)
    h=n*.5; gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); gx=np.clip(gx,-.5,.5)*.5; gy=np.clip(gy,-.5,.5)*.5; Image.fromarray(np.clip(np.stack([127.5-gx*127,127.5-gy*127,np.full_like(gx,250)],-1),0,255).astype('uint8')).save('ex/dog_N.webp',quality=86)
if id=='jade':
    import shutil; shutil.copy('ex/jade/art6.glb','ex/jade.glb')
    for x in'CMNR': Image.open(f'ex/jade/jade_{x}.png').convert('RGB').save(f'ex/jade_{x}.webp',quality=88)
if id=='crown':
    for x in'CMNR': shutil=__import__('shutil'); shutil.copy(f'/home/user/antique-restoration/tex12/crown_{x}.webp',f'ex/crown_{x}.webp')
import importlib; sys.argv=['x']; bake=importlib.import_module('bake'); bake.R=''; bake.RAYS=48
a={'id':id,'glb':f'ex/{id}.glb','n':f'ex/{id}_N.webp'}; bake.bake(a)
o=np.asarray(Image.open(f'occ/{id}.webp').convert('L'))[:,:1024]; Image.fromarray(np.where(o>14,255,0).astype('uint8')).convert('RGB').save(f'ex/{id}_ao.webp',lossless=True)
