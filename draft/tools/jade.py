import trimesh,numpy as np,pymeshlab as ml
g=trimesh.load('ex/jade/art6.glb',process=False).dump()[0]; V=np.asarray(g.vertices);N=np.asarray(g.vertex_normals)
m=trimesh.Trimesh(V,g.faces,process=False); p,f=trimesh.sample.sample_surface_even(m,120000,seed=1)
b=[ (V[:,1]>9.5).sum(),(abs(V[:,0])>5.1).sum(),(V[:,1]<1.2).sum()]; print('ornament verts knob/ears/legs',b,'NaN',np.isnan(N).any(), 'len0',(np.linalg.norm(N,axis=1)<.5).sum())
# 면이 큰 몸통은 표면 샘플, 장식은 정점
bn=g.vertex_normals; tri=m.triangles_center[f]; bc=trimesh.triangles.points_to_barycentric(m.triangles[f],p); n=(N[g.faces[f]]*bc[:,:,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
P=np.vstack([V,p]);Q=np.vstack([N,n]); k=np.linalg.norm(Q,axis=1)>.5; P,Q=P[k],Q[k]
c=np.array([0,5,.2]); print('바깥 향 비율',((P-c)*Q).sum(1).__gt__(0).mean().round(2))
s=ml.MeshSet(); s.add_mesh(ml.Mesh(vertex_matrix=P,v_normals_matrix=Q)); s.generate_surface_reconstruction_screened_poisson(depth=9,pointweight=4,samplespernode=1.5,preclean=True)
r=s.current_mesh(); print('poisson',r.vertex_number(),r.face_number())
import fast_simplification as fs; vv,ff=fs.simplify(r.vertex_matrix().astype("f4"),r.face_matrix().astype("i4"),target_count=60000,agg=3)
t=trimesh.Trimesh(vv,ff,process=True); cc=sorted(trimesh.graph.connected_components(t.face_adjacency,nodes=np.arange(len(t.faces))),key=len)[::-1]
print('watertight',t.is_watertight,len(t.faces),t.bounds.round(2).tolist(),[len(x) for x in cc[:8]],len(cc)); np.savez('ex/jade_p.npz',v=t.vertices,f=t.faces)
trimesh.Trimesh(t.vertices,t.faces,process=False).export('ex/jade_d.glb')
