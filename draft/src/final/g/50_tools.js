const toolCursor=new THREE.Group(); toolCursor.visible=false; scene.add(toolCursor);
const cursorRing=new THREE.Mesh(new THREE.RingGeometry(0.955,1,64),
  new THREE.MeshBasicMaterial({color:0xffe9b0,transparent:true,opacity:0.34,side:THREE.DoubleSide,depthWrite:false}));
scene.add(cursorRing); cursorRing.visible=false;
function buildTools(){
  const M=(c,r,m)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
  const tools={};
  { const g=new THREE.Group();
    const bodyMat=M(0x3a3f47,0.5,0.3), accent=M(0xd8ad58,0.35,0.8), grip=M(0x1c1e22,0.7,0.1);
    const body=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.19,0.5,20),bodyMat);
    body.rotation.x=Math.PI/2; body.position.z=-0.42; g.add(body);
    const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.14,0.36,20),accent);
    nozzle.rotation.x=Math.PI/2; nozzle.position.z=-0.13; g.add(nozzle);
    const tip=new THREE.Mesh(new THREE.TorusGeometry(0.035,0.012,8,16),accent); tip.position.z=0.03; g.add(tip);
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,0.34,14),grip);
    handle.position.set(0,-0.22,-0.5); handle.rotation.x=0.5; g.add(handle);
    const trigger=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.12,0.03),accent); trigger.position.set(0,-0.11,-0.4); g.add(trigger);
    tools.blow=g; }
  { const g=new THREE.Group();
    const wood=M(0x7a4e28,0.7,0.05), ferrule=M(0xc9a45c,0.3,0.85);
    const bris=[M(0xe8d9b0,0.92,0.0),M(0xd8c48c,0.92,0.0),M(0xc9b070,0.92,0.0)];
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.065,0.6,16),wood);
    handle.rotation.x=Math.PI/2; handle.position.z=-0.5; g.add(handle);
    const fer=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.07,0.12,18),ferrule);
    fer.rotation.x=Math.PI/2; fer.position.z=-0.17; g.add(fer);
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(0.072,0.072,0.03,18),M(0x8a7040,0.9,0));
    pad.rotation.x=Math.PI/2; pad.position.z=-0.11; g.add(pad);
    const rings=[{r:0.0,n:1,splay:0},{r:0.018,n:7,splay:0.05},{r:0.034,n:13,splay:0.10},{r:0.05,n:19,splay:0.16},{r:0.066,n:26,splay:0.24}];
    for(const ring of rings) for(let i=0;i<ring.n;i++){
      const a=(i/ring.n)*Math.PI*2+(ring.r*7); const len=0.15+Math.random()*0.04;
      const b=new THREE.Mesh(new THREE.CylinderGeometry(0.004,0.0028,len,5),bris[(i+Math.floor(ring.r*100))%3]);
      b.rotation.x=Math.PI/2;
      const holder=new THREE.Group(); holder.position.set(Math.cos(a)*ring.r,Math.sin(a)*ring.r,-0.03);
      holder.rotation.z=Math.atan2(Math.sin(a)*ring.r,Math.cos(a)*ring.r); holder.rotateX(ring.splay);
      b.position.z=-len*0.5+0.02; holder.add(b); g.add(holder);
    }
    tools.brush=g; }
  { const g=new THREE.Group();
    const stick=M(0xf2ede0,0.6,0.0), cotton=M(0xffffff,0.95,0.0);
    const rod=new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.014,0.5,10),stick);
    rod.rotation.x=Math.PI/2; rod.position.z=-0.3; g.add(rod);
    const tip=new THREE.Mesh(new THREE.SphereGeometry(0.035,14,12),cotton); tip.scale.z=1.5; tip.position.z=-0.02; g.add(tip);
    const back=new THREE.Mesh(new THREE.SphereGeometry(0.035,14,12),cotton); back.scale.z=1.5; back.position.z=-0.56; g.add(back);
    tools.swab=g; }
  return tools;
}
/* Blender 제작 정교 도구(tools.glb) 로드 — 실패 시 절차적 도구로 폴백 */
const TOOLMODELS={};
let brushBristle=null, brushBristleRest=null, scrubPulse=0;
const TOOLBASE={blow:0.62,brush:0.6,swab:0.7};
function addToolModel(key,obj3d){
  const inner=new THREE.Group(); inner.add(obj3d); inner.scale.setScalar(TOOLBASE[key]||1);
  const outer=new THREE.Group(); outer.add(inner); outer.visible=false;
  toolCursor.add(outer); TOOLMODELS[key]=outer;
}
new THREE.GLTFLoader().load('tools.glb',(gl)=>{
  const root=gl.scene||gl.scenes[0];
  ['blow','swab'].forEach(k=>{
    const node=root.getObjectByName(k);
    if(node){ if(node.parent)node.parent.remove(node); addToolModel(k,node); }
  });
  // 세척솔: 손잡이 + 강모(별도 노드)를 한 inner 그룹에, 강모는 애니메이션용 참조
  const bh=root.getObjectByName('brush'), bb=root.getObjectByName('brush_bristle');
  if(bh){
    const inner=new THREE.Group();
    if(bh.parent)bh.parent.remove(bh); inner.add(bh);
    if(bb){ if(bb.parent)bb.parent.remove(bb); inner.add(bb);
      brushBristle=bb; brushBristleRest={rx:bb.rotation.x,ry:bb.rotation.y,sx:bb.scale.x,sy:bb.scale.y,sz:bb.scale.z}; }
    inner.scale.setScalar(TOOLBASE.brush||1);
    const outer=new THREE.Group(); outer.add(inner); outer.visible=false;
    toolCursor.add(outer); TOOLMODELS.brush=outer;
  }
},undefined,(e)=>{
  console.log('TOOLS glb FAILED, fallback', e&&e.message);
  const proc=buildTools();
  for(const k in proc){ proc[k].visible=false; toolCursor.add(proc[k]); TOOLMODELS[k]=proc[k]; }
});

