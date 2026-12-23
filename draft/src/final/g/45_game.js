/* =========================================================
   유물 불러오기
========================================================= */
/* 여러 메시(파트)를 하나의 유물로 묶는 래퍼 */
function makeWrapper(group,name,subs){
  const t={ group, name, subs, done:false, pct:0, _askArmAt:null, remain:1, initRemain:1, bars:[0,0,0] };
  const S0=()=>subs.reduce((a,s)=>a+s.initRemain*s.cntCount,0)||1;
  t.sample=function(){ let rr=0; const b=[0,0,0],b0=[0,0,0]; for(const s of subs){ s.remain=s.sample(); rr+=s.remain*s.cntCount; for(let k=0;k<3;k++){ b[k]+=s.st[k]; b0[k]+=s.st0[k]; } }
    t.initRemain=S0(); t.remain=rr; t.bars=b.map((x,k)=>b0[k]>0?1-x/b0[k]:1); return rr; };
  t.finishClean=function(keep){ subs.forEach(s=>s.finishClean(keep)); t.remain=0; t.pct=100; t.bars=[1,1,1]; };
  t.reset=function(){ subs.forEach(s=>s.reset()); t.done=false; t._askArmAt=null; t.pct=0; t.sample(); };
  t.serialize=function(){ const ps=subs.map(s=>s.serialize()), out=new Uint8Array(ps.reduce((a,p)=>a+p.length,0)); let o=0; for(const p of ps){ out.set(p,o); o+=p.length; } return out; };
  t.restore=function(arr){ if(!arr)return false; let o=0; for(const s of subs){ const seg=arr.subarray(o,o+s.gridLen); if(seg.length===s.gridLen) s.restore(seg); o+=s.gridLen; } t.sample(); return true; };
  t.flush=function(){ for(const s of subs){ if(s._amtDirty){ s.amtTex.needsUpdate=true; s._amtDirty=false; } } };
  /* 가장 많이 남은 곳(월드 좌표) */
  t.worst=function(max){ const L=[]; for(const s of subs) for(const q of s.worst(max)){ for(const o of q.pts){ o.p.applyMatrix4(s.mesh.matrixWorld); o.n.transformDirection(s.mesh.matrixWorld); } L.push(q); } return L.sort((a,b)=>b.w-a.w).slice(0,max); };
  t.sample(); return t;
}
/* 같은 자리의 면 법선을 넓이로 가중해 합침. cos 값보다 더 꺾인 면끼리는 섞지 않아 날카로운 모서리는 남김 */
function softNormals(geo,cs){
  const P=geo.attributes.position, ix=geo.index?geo.index.array:Uint32Array.from({length:P.count},(_,i)=>i), T=ix.length/3; geo.computeBoundingBox(); const q=1e5/geo.boundingBox.getSize(new THREE.Vector3()).length(), at=new Map(), id=new Int32Array(P.count), F=new Float32Array(T*3), L=new Float32Array(T), on=[];
  for(let i=0;i<P.count;i++){ const k=Math.round(P.getX(i)*q)+'_'+Math.round(P.getY(i)*q)+'_'+Math.round(P.getZ(i)*q); let j=at.get(k); if(j===undefined){ j=on.length; at.set(k,j); on.push([]); } id[i]=j; }
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
  for(let t=0;t<T;t++){ a.fromBufferAttribute(P,ix[t*3]); b.fromBufferAttribute(P,ix[t*3+1]).sub(a); c.fromBufferAttribute(P,ix[t*3+2]).sub(a); b.cross(c); const l=b.length()||1e-12; F[t*3]=b.x/l; F[t*3+1]=b.y/l; F[t*3+2]=b.z/l; L[t]=l; for(let e=0;e<3;e++) on[id[ix[t*3+e]]].push(t); }
  const U=geo.attributes.uv, op=new Float32Array(T*9), nn=new Float32Array(T*9), ou=new Float32Array(T*6);
  for(let t=0;t<T;t++) for(let e=0;e<3;e++){ const i=ix[t*3+e], o=t*3+e; let x=0,y=0,z=0; for(const s of on[id[i]]){ if(F[t*3]*F[s*3]+F[t*3+1]*F[s*3+1]+F[t*3+2]*F[s*3+2]<cs) continue; x+=F[s*3]*L[s]; y+=F[s*3+1]*L[s]; z+=F[s*3+2]*L[s]; }
    const l=Math.hypot(x,y,z)||1; nn[o*3]=x/l; nn[o*3+1]=y/l; nn[o*3+2]=z/l; op[o*3]=P.getX(i); op[o*3+1]=P.getY(i); op[o*3+2]=P.getZ(i); ou[o*2]=U.getX(i); ou[o*2+1]=U.getY(i); }
  for(const n in geo.attributes) geo.deleteAttribute(n); geo.setIndex(null); geo.setAttribute('position',new THREE.BufferAttribute(op,3)); geo.setAttribute('normal',new THREE.BufferAttribute(nn,3)); geo.setAttribute('uv',new THREE.BufferAttribute(ou,2));
}
/* 면이 성긴 원본(금동 방울 1,306면 등)은 윤곽이 다각형으로 보임 → 면을 k²로 나누고 법선이 말하는 곡면 쪽으로 밀어냄(퐁 테셀레이션).
   꺾인 모서리(법선이 40° 넘게 갈라진 자리)는 그대로 두고, 밀어내는 값은 꼭짓점 위치마다 하나라 틈이 벌어지지 않음 */
function roundOut(geo,k){
  const P=geo.attributes.position, Nn=geo.attributes.normal, U=geo.attributes.uv; if(!Nn||!U) return; const ix=geo.index?geo.index.array:Uint32Array.from({length:P.count},(_,i)=>i), T=ix.length/3;
  geo.computeBoundingBox(); const q=1e5/geo.boundingBox.getSize(new THREE.Vector3()).length(), id=new Int32Array(P.count), map=new Map(), w=[], hard=[];
  for(let i=0;i<P.count;i++){ const key=Math.round(P.getX(i)*q)+'_'+Math.round(P.getY(i)*q)+'_'+Math.round(P.getZ(i)*q); let j=map.get(key); if(j===undefined){ j=w.length; map.set(key,j); w.push([0,0,0]); } id[i]=j; w[j][0]+=Nn.getX(i); w[j][1]+=Nn.getY(i); w[j][2]+=Nn.getZ(i); }
  w.forEach((v,j)=>{ const l=Math.hypot(v[0],v[1],v[2])||1; v[0]/=l; v[1]/=l; v[2]/=l; hard[j]=false; });
  for(let i=0;i<P.count;i++){ const v=w[id[i]]; if(v[0]*Nn.getX(i)+v[1]*Nn.getY(i)+v[2]*Nn.getZ(i)<.94) hard[id[i]]=true; }
  const bs=[], at={}; for(let i=0;i<=k;i++) for(let j=0;j<=k-i;j++){ at[i+'_'+j]=bs.length; bs.push([i/k,j/k,1-(i+j)/k]); }
  const tri=[]; for(let i=0;i<k;i++) for(let j=0;j<k-i;j++){ tri.push(at[i+'_'+j],at[(i+1)+'_'+j],at[i+'_'+(j+1)]); if(i+j<k-1) tri.push(at[(i+1)+'_'+j],at[(i+1)+'_'+(j+1)],at[i+'_'+(j+1)]); }
  const S=bs.length, op=new Float32Array(T*S*3), on=new Float32Array(T*S*3), ou=new Float32Array(T*S*2), oi=new Uint32Array(T*tri.length); let o=0,oo=0;
  for(let t=0;t<T;t++){ const v=[ix[t*3],ix[t*3+1],ix[t*3+2]], p=v.map(i=>[P.getX(i),P.getY(i),P.getZ(i)]), m=v.map(i=>[Nn.getX(i),Nn.getY(i),Nn.getZ(i)]), base=o;
    for(const b of bs){ const c=[0,1,2].map(e=>b[0]*p[0][e]+b[1]*p[1][e]+b[2]*p[2][e]); let dx=0,dy=0,dz=0;
      for(let a=0;a<3;a++){ if(!b[a]||hard[id[v[a]]]) continue; const g=w[id[v[a]]], d=((c[0]-p[a][0])*g[0]+(c[1]-p[a][1])*g[1]+(c[2]-p[a][2])*g[2])*b[a]*.8; dx-=d*g[0]; dy-=d*g[1]; dz-=d*g[2]; }
      op[o*3]=c[0]+dx; op[o*3+1]=c[1]+dy; op[o*3+2]=c[2]+dz; let nx=0,ny=0,nz=0; for(let a=0;a<3;a++){ nx+=b[a]*m[a][0]; ny+=b[a]*m[a][1]; nz+=b[a]*m[a][2]; } const l=Math.hypot(nx,ny,nz)||1; on[o*3]=nx/l; on[o*3+1]=ny/l; on[o*3+2]=nz/l;
      ou[o*2]=b[0]*U.getX(v[0])+b[1]*U.getX(v[1])+b[2]*U.getX(v[2]); ou[o*2+1]=b[0]*U.getY(v[0])+b[1]*U.getY(v[1])+b[2]*U.getY(v[2]); o++; }
    for(const e of tri) oi[oo++]=base+e; }
  for(const n in geo.attributes) geo.deleteAttribute(n);
  geo.setAttribute('position',new THREE.BufferAttribute(op,3)); geo.setAttribute('normal',new THREE.BufferAttribute(on,3)); geo.setAttribute('uv',new THREE.BufferAttribute(ou,2)); geo.setIndex(new THREE.BufferAttribute(oi,1)); geo.boundingBox=geo.boundingSphere=null;
}
/* 금관처럼 늘어뜨린 장식이 있는 유물은 받침대에 세운다(받침대는 오염·청소 대상이 아님) */
function makeStand(h,s,y){
  const M=new THREE.MeshStandardMaterial({color:0x0d0b09,roughness:.5,metalness:.2}), g=new THREE.Group(), H=h*.405*s;
  const add=(geo,yy)=>{ const m=new THREE.Mesh(geo,M); m.position.y=yy; m.castShadow=m.receiveShadow=true; m.layers.enable(1); g.add(m); };
  add(new THREE.CylinderGeometry(.016,.022,H,20),H/2); add(new THREE.CylinderGeometry(.27,.27,.018,48),H); add(new THREE.CylinderGeometry(.20,.215,.03,48),.015);
  g.position.y=y-h*s/2; return g;
}
const loading={};
function loadArtifact(id, cb){
  if(targets[id]){ cb(targets[id]); return; }
  if(loading[id]){ loading[id].push(cb); return; }
  const a=A(id); if(!a){ cb(null); return; }
  loading[id]=[cb]; const fin=t=>{ const q=loading[id]; delete loading[id]; q.forEach(f=>f(t)); };
  const as=a.assets;
  new THREE.GLTFLoader().load(as.glb, (gltf)=>{
    const obj=gltf.scene, meshes=[]; obj.traverse(o=>{ if(o.isMesh) meshes.push(o); });
    if(!meshes.length){ fin(null); return; }
    meshes.forEach(m=>{ if(!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); });  // 노멀 없는 메시 대비
    /* 작게 저장한 속성(정수)을 실수로 풀어 둠 → 오염 지도 계산이 같은 값을 읽도록 */
    meshes.forEach(m=>{ const at=m.geometry.attributes; for(const k in at){ const q=at[k]; if(!q.normalized) continue; const src=q.isInterleavedBufferAttribute?q.data.array:q.array, st=q.isInterleavedBufferAttribute?q.data.stride:q.itemSize, of=q.offset||0, dv=src instanceof Int8Array?127:src instanceof Uint8Array?255:src instanceof Int16Array?32767:65535, o=new Float32Array(q.count*q.itemSize);
      for(let i=0;i<q.count;i++) for(let j=0;j<q.itemSize;j++) o[i*q.itemSize+j]=src[i*st+of+j]/dv; m.geometry.setAttribute(k,new THREE.BufferAttribute(o,q.itemSize)); } });
    if(as.sm) meshes.forEach(m=>softNormals(m.geometry,as.sm));      // 면마다 따로 저장된 법선(각진 음영) → 이어진 면끼리 부드럽게
    meshes.forEach(m=>{ const c=(m.geometry.index?m.geometry.index.count:m.geometry.attributes.position.count)/3; if(c<3000) roundOut(m.geometry,4); else if(c<21000) roundOut(m.geometry,2); });
    obj.rotation.x=a.rx||0; obj.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(obj), sz=box.getSize(new THREE.Vector3()), ctr=box.getCenter(new THREE.Vector3());
    const s=2.05/Math.max(sz.x,sz.y,sz.z);                       // 모든 유물을 같은 크기로 → 도구 굵기가 늘 같은 느낌
    obj.position.sub(ctr);
    const group=new THREE.Group(); group.add(obj); group.scale.setScalar(s); group.position.y=.1; group.visible=false;
    group.traverse(o=>{ if(o.isMesh){ o.castShadow=o.receiveShadow=true; o.layers.enable(1); } });   // 1번 층: 빛기둥이 가려지는 깊이 계산용
    scene.add(group); group.updateMatrixWorld(true);
    const gray=u=>new Promise(r=>loadGray(u,r));
    Promise.all([gray(as.ao),gray(as.occ)]).then(([mask,occ])=>{
      let wait=meshes.length; const v=new THREE.Vector3(), pal=grimePalette(a.pal||a.material);
      const ready=()=>{ if(--wait) return;
        const t=makeWrapper(group,a.name,subs);
        t.radius={w:Math.hypot(sz.x,sz.z)*s/2,h:sz.y*s/2}; t.floorY=group.position.y-sz.y*s/2-.004;
        if(a.stand){ t.stand=makeStand(sz.y,s,group.position.y); t.stand.visible=false; scene.add(t.stand); }
        const sv=loadDirt(id);
        if(sv){ t.restore(sv); t.pct=100*(1-t.remain/t.initRemain); if(restored[id]&&t.pct>99.5){ t.finishClean(); t.done=true; clearDirt(id); } }   // 닦던 상태 이어하기
        else if(restored[id]){ t.finishClean(); t.done=true; }
        targets[id]=t; fin(t); };
      const subs=meshes.map(mesh=>{ const ws=mesh.getWorldScale(v).x, sub=buildCleanTarget(mesh,group,mask,occ,a.name,buildPosMap(mesh,ws),as.seedAO,as.accV); sub.ws=ws; return sub; });
      subs.forEach((sub,i)=>applyMaterial(meshes[i],sub,as,pal,sub.ws,ready));
    }).catch(e=>{ console.error('artifact build failed',id,e); fin(null); });
  }, undefined, (err)=>{ console.error('glb load failed',id,err); fin(null); });
}
function setActive(id,t){
  if(active&&active!==t){ active.group.visible=false; if(active.stand) active.stand.visible=false; }
  active=t; curArtifact=id; t.group.visible=true; if(t.stand) t.stand.visible=true;
  floor.position.y=t.floorY; renderer.shadowMap.needsUpdate=true; disposeOthers(id);
}

/* =========================================================
   진행 저장 / 이어하기 (localStorage)
========================================================= */
const restored={}, unlocked={bapga:true}; let curArtifact='bapga';
function unlockNext(id){ const ps=ARTIFACTS.filter(a=>a.playable).map(a=>a.id), i=ps.indexOf(id); if(i>=0&&i+1<ps.length) unlocked[ps[i+1]]=true; }
const SAVE_KEY='arGame_v1';
let _resetting=false;
function saveProgress(){ if(_resetting)return; try{ localStorage.setItem(SAVE_KEY, JSON.stringify({restored,unlocked,cur:curArtifact})); }catch(e){} }
function loadProgress(){ try{ const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); if(s){ Object.assign(restored,s.restored||{}); Object.assign(unlocked,s.unlocked||{}); unlocked.bapga=true; } }catch(e){}
  ARTIFACTS.forEach(a=>{ if(a.playable&&restored[a.id]) unlockNext(a.id); });                       // 완료한 유물은 항상 그다음 유물을 잠금해제
  try{ for(const a of ARTIFACTS){ const k='arDirt_'+a.id, v=localStorage.getItem(k); if(v&&restored[a.id]&&/^A+=*$/.test(v)) localStorage.removeItem(k); } }catch(e){} }   // 완성작의 빈 기록은 지워 저장공간 확보
function _b64enc(u8){ let s='',CH=0x8000; for(let i=0;i<u8.length;i+=CH) s+=String.fromCharCode.apply(null,u8.subarray(i,i+CH)); return btoa(s); }
function _b64dec(b64){ const bin=atob(b64), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i); return u8; }
function saveDirt(id,t){ if(_resetting||!t||!t.touched)return; try{ if(t.done){ clearDirt(id); return; } localStorage.setItem('arDirt_'+id, _b64enc(t.serialize())); t.touched=false; }catch(e){} }
function loadDirt(id){ try{ const b=localStorage.getItem('arDirt_'+id); return b?_b64dec(b):null; }catch(e){ return null; } }
function clearDirt(id){ try{ localStorage.removeItem('arDirt_'+id); }catch(e){} }
loadProgress();
const saveAll=()=>{ if(active) saveDirt(curArtifact,active); saveProgress(); };
addEventListener('pagehide',saveAll);
document.addEventListener('visibilitychange',()=>{ if(document.hidden){ Snd.stopClean(); saveAll(); } });
setInterval(()=>{ if(active&&active.touched&&!pointers.size) saveAll(); },15000);

/* GPU 메모리 보호: 한 번에 한 유물만 GPU에 유지 */
function disposeOthers(keepId){
  for(const id in targets){
    const t=targets[id]; if(id===keepId||!t||t===active) continue;
    try{
      scene.remove(t.group); if(t.stand){ scene.remove(t.stand); t.stand.traverse(o=>{ if(o.isMesh){ o.geometry.dispose(); o.material.dispose(); } }); }
      t.group.traverse(o=>{ if(o.isMesh){ o.geometry.dispose(); const m=o.material; ['map','normalMap','roughnessMap','metalnessMap'].forEach(k=>{ if(m[k])m[k].dispose(); }); m.dispose(); } });
      t.subs.forEach(s=>{ s.amtTex.dispose(); (s.extraTex||[]).forEach(x=>x.dispose()); });
    }catch(e){}
    delete targets[id];
  }
}

/* =========================================================
   화면 / UI
========================================================= */
const isTouch=_MOBILE;
let screenNow='intro', tool='brush', heatT=0, cmpOn=false;
const HINT=isTouch?'유물을 <b>문지르면</b> 때가 벗겨집니다.<br><b>빈 곳</b>을 끌면 돌아갑니다.':'유물을 <b>문지르면</b> 때가 벗겨집니다.<br><b>빈 곳</b>을 끌거나 <b>오른쪽 버튼</b>으로 돌려 보세요.';
const HELP=[['블로워','겉에 앉은 먼지를 넓게 날립니다.'],['세척솔','눌어붙은 찌든 때를 벗깁니다.'],['면봉','솔이 닿지 않는 틈새를 닦습니다.']].concat(isTouch?
  [['돌리기','빈 곳을 끌거나 두 손가락으로 끕니다.'],['확대','두 손가락을 벌리거나, 보고 싶은 곳을 두 번 두드립니다.']]:
  [['돌리기','빈 곳을 끌거나 오른쪽 버튼으로 끕니다.'],['옮기기','휠을 누른 채 끕니다.'],['확대','휠을 굴리거나, 보고 싶은 곳을 두 번 누릅니다.']],
  [['남은 곳 찾기','때가 가장 많이 남은 곳으로 데려갑니다.']]);
$('#helpBody').innerHTML=HELP.map(h=>'<b>'+h[0]+'</b><span>'+h[1]+'</span>').join('');
let _hintSeen=false; try{ _hintSeen=localStorage.getItem('arHintSeen')==='1'; }catch(e){}
let hintTimer=0,toastTimer=0;
function showHint(){ $('#hint').innerHTML=HINT; $('#hint').classList.add('show'); clearTimeout(hintTimer); hintTimer=setTimeout(hideHint,6000); }
function hideHint(){ $('#hint').classList.remove('show'); }
function toast(msg,ms){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),ms||1700); }
function openHelp(){ hideHint(); disarmReset(); $('#helpWrap').classList.add('show'); }
function closeHelp(){ $('#helpWrap').classList.remove('show'); disarmReset(); }
$('#helpBtn').onclick=openHelp; $('#helpClose').onclick=closeHelp; $('#helpWrap').onclick=e=>{ if(e.target===$('#helpWrap')) closeHelp(); };
addEventListener('keydown',e=>{ if(e.key==='Escape') closeHelp(); if(screenNow==='game'&&'123'.includes(e.key)&&e.key) selectTool(['blow','brush','swab'][e.key-1]); });
/* 전체 초기화 — 실수 방지 2단계 확인 */
let _resetArmed=false,_resetT=0;
function disarmReset(){ _resetArmed=false; clearTimeout(_resetT); const b=$('#resetAll'); b.classList.remove('armed'); b.textContent='모든 유물 기록 지우기'; }
disarmReset();
$('#resetAll').onclick=()=>{ if(_resetArmed){ _resetting=true; try{ localStorage.clear(); }catch(e){} location.reload(); return; }
  _resetArmed=true; const b=$('#resetAll'); b.classList.add('armed'); b.textContent='한 번 더 누르면 모두 지워집니다'; clearTimeout(_resetT); _resetT=setTimeout(disarmReset,3500); };

function selectTool(id){ tool=id; $$('.tool').forEach(x=>x.classList.toggle('on',x.dataset.tool===id)); }
$$('.tool').forEach(b=>b.onclick=()=>selectTool(b.dataset.tool));
selectTool('blow');
function syncMusicBtn(){ $('#musicBtn').classList.toggle('off',!Snd.isAmbient()); }
$('#musicBtn').onclick=()=>{ Snd.toggleAmbient(); syncMusicBtn(); };
syncMusicBtn();

const NAV={ hub(){ Snd.stopClean(); goto('hub'); }, in(){ zoomBy(.8); }, out(){ zoomBy(1.25); }, find:findLeft,
  home(){ Snd.stopClean(); frameArtifact(active); camGoal={th:nearTurn(.5),ph:1.25}; } };
$$('#navG [data-n]').forEach(b=>b.onclick=()=>NAV[b.dataset.n]());
const nearTurn=th=>th+Math.round((camTheta-th)/(2*Math.PI))*2*Math.PI;
/* 남은 곳 찾기: 때가 가장 많이 남은 곳이 보이는 각도로 시점을 돌리고 잠깐 밝혀 준다 */
/* 실제 카메라 자리에서 그 때가 보이는지 광선으로 확인한 뒤 데려감. 어느 방향에서도 안 보이는 안쪽 때는 도구가 닿을 수 없으므로 정리 */
function findLeft(){
  if(!active) return; const A=[[0,0],[.5,0],[-.5,0],[0,.45],[0,-.45],[.95,.2],[-.95,.2],[.95,-.3],[-.95,-.3],[1.6,.3],[-1.6,.3],[2.4,.2],[-2.4,.2]];
  const L=active.worst(8); if(!L.length){ toast('남은 때가 없습니다'); return; }
  const ms=active.subs.map(s=>s.mesh), t0=performance.now(), T=new THREE.Vector3(), d=new THREE.Vector3(), c=new THREE.Vector3(); let best=null, hid=0;
  for(const q of L){ let seen=false;
    for(const o of q.pts){ for(const [a,b] of A){
      const th=Math.atan2(o.n.x,o.n.z)+a, ph=clampPhi(Math.max(.2,Math.min(2.85,Math.acos(Math.max(-1,Math.min(1,o.n.y)))+b)));
      T.set(0,homeY,0).lerp(o.p,.85); camTargetGoal.copy(T); const R=Math.max(camMin(),homeR*.55);
      c.set(Math.sin(ph)*Math.sin(th),Math.cos(ph),Math.sin(ph)*Math.cos(th)).multiplyScalar(R).add(T); d.copy(o.p).sub(c).normalize(); raycaster.set(c,d);
      const h=raycaster.intersectObjects(ms,true)[0], miss=h?h.point.distanceTo(o.p)+(_ln.copy(h.face.normal).transformDirection(h.object.matrixWorld).dot(o.n)<-.25?1:0):9;   // 얇은 벽 반대편이면 닿지 않는 것
       if(!best||miss<best.miss-.02) best={th,ph,miss,R,T:T.clone()};
      if(miss<.045){ seen=true; break; } }
      if(seen||performance.now()-t0>350) break; }
    if(seen||performance.now()-t0>350) break;
    if(active.pct>70){ q.sub.wipe(q.ix); hid++; } }
  if(hid){ active.touched=true; active.sample(); updateProgressUI(); if(active.done) return; }
  camGoal={th:nearTurn(best.th),ph:best.ph}; spinV=tiltV=0; camTargetGoal.copy(best.T); camRTarget=best.R; heatT=2.6;
  const s=active.bars; toast(active.pct<45?'겉먼지는 블로워가 빠릅니다':s[1]<s[2]?'찌든 때는 세척솔로 벗겨집니다':'좁은 틈은 면봉으로 닦입니다',2600);
}
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight; renderer.setSize(innerWidth,innerHeight); Post.size(); const keep=camR/homeR; frameArtifact(active); camRTarget=homeR*Math.min(1.3,keep); viewOff.x=viewOff.tx; viewOff.y=viewOff.ty; fitNames(); });

/* 인트로 뒤에 세울 유물: 지금 복원할 차례 → 없으면 마지막 복원 유물 */
function nextId(){ const n=ARTIFACTS.find(a=>a.playable&&unlocked[a.id]&&!restored[a.id]); return n?n.id:null; }
function featuredId(){ const n=nextId(); if(n) return n; const d=[...ARTIFACTS].reverse().find(a=>restored[a.id]); return d?d.id:'bapga'; }

const PANEL={intro:'#intro',game:'#dock',finish:'#finish'};
function goto(scr){
  if(screenNow==='game'&&scr!=='game') saveAll();
  screenNow=scr; document.body.dataset.s=scr; document.body.classList.toggle('ingame',scr==='game');
  for(const k in PANEL) $(PANEL[k]).classList.toggle('show',k===scr);
  $('#navG').classList.toggle('show',scr==='game'); $('#navS').classList.toggle('show',scr==='game'); $('#navF').classList.toggle('show',scr==='finish');
  $('#hub').classList.toggle('show',scr==='hub'); $('#codex').classList.toggle('show',scr==='codex');
  hideHint(); hideFinishAsk(); disarmReplay(); setCompare(false); hideTool(); $('#toast').classList.remove('show'); el.style.cursor='';
  if(scr==='hub') buildHub(); if(scr==='codex') buildCodex();
  fitNames(); if(active&&PANEL[scr]) frameArtifact(active);
  if(scr==='game'&&!_hintSeen){ showHint(); _hintSeen=true; try{ localStorage.setItem('arHintSeen','1'); }catch(e){} }   // 사용법은 첫 유물에서 한 번만
}
/* 세로 글씨 이름이 길어도 판 안에 들어가도록 크기 맞춤 */
function fitNames(){
  const pc=document.body.classList.contains('L-pc'), z=pc?+getComputedStyle(document.documentElement).getPropertyValue('--z')||1:1, H=innerHeight/z;
  for(const [n,s,mx,room] of [['#gName','#gSeal',pc?54:36,pc?H-386-52-24:innerHeight-206-120],['#finName','#finSeal',pc?64:40,pc?H-52-300:innerHeight-340-110]]){
    const e=$(n), len=(e.textContent||'').length||1, seal=$(s).style.display!=='none', av=room-(seal?76:0);
    e.style.fontSize=Math.max(22,Math.min(mx,av/len/.98))+'px';
    if(pc&&seal) $(s).style.top=(52+e.offsetHeight+16)+'px'; else $(s).style.top='';
  }
}
function fillNames(a){
  for(const p of ['g','fin']){ $('#'+p+'Name').textContent=a.sn; $('#'+p+'Meta').textContent=a.era+' '+(a.mt||a.material); $('#'+p+'Seal').style.display=a.desig==='국보'?'':'none'; }
  const f=$('#finBlurb'); f.textContent=a.blurb; if(a.note){ const s=document.createElement('small'); s.textContent=a.note; f.appendChild(s); } f.scrollTop=0;
  $('#pCrev span').textContent=a.assets.accV?'장식':'틈새';
}
const NUM=['','한','두','세','네','다섯','여섯','일곱','여덟','아홉','열','열한','열두','열세','열네','열다섯','열여섯','열일곱','열여덟','열아홉','스무'];
function buildHub(){
  const g=$('#hubGrid'), ps=ARTIFACTS.filter(a=>a.playable), nx=nextId(), n=ps.filter(a=>restored[a.id]).length; g.innerHTML='';
  $('#hubSub').textContent=n===ps.length?'모든 유물을 되살렸습니다':NUM[ps.length]+' 점 중 '+(n?NUM[n]+' 점을 되살렸습니다':'첫 유물이 기다립니다');
  for(const a of ps){
    const un=unlocked[a.id], done=restored[a.id], c=document.createElement('button');
    c.className='p'+(un?'':' lk')+(a.id===nx?' on':''); c.dataset.id=a.id;
    c.innerHTML='<img class="im" loading="lazy" alt="" src="thumbs/'+a.id+'_'+(done?'c':un?'d':'g')+'.webp"><span class="n">'+a.sn+'</span>'+(done?'<span class="seal"></span>':'');
    c.setAttribute('aria-label',a.sn+(done?', 복원 완료':un?', 복원 대기':', 잠김'));
    c.onclick=()=>{ if(un) startGame(a.id,c); else toast('앞의 유물을 먼저 복원해 주세요'); };
    g.appendChild(c);
  }
}
function buildCodex(){
  const g=$('#codexGrid'), done=ARTIFACTS.filter(a=>a.playable&&restored[a.id]); g.innerHTML='';
  $('#codexSrc').textContent=done.length?'출처 · '+SRC:'';
  if(!done.length){ g.innerHTML='<p class="none">아직 복원한 유물이 없습니다.<br>유물을 되살리면 이곳에 기록됩니다.</p>'; return; }
  for(const a of done){ const r=document.createElement('div');
    r.innerHTML='<img loading="lazy" alt="" src="thumbs/'+a.id+'_c.webp"><div><h3>'+a.name+'</h3><p class="mt">'+(a.desig==='국보'?'국보 · ':'')+a.era+' · '+a.material+'</p><p>'+a.blurb+'</p>'+(a.note?'<p class="nt">'+a.note+'</p>':'')+'</div>'; g.appendChild(r); }
}
let _starting=0;
function startGame(id,card,fresh){
  Snd.resume(); const a=A(id); if(!a||!a.playable||!unlocked[id]) return;
  const my=++_starting; if(card){ $$('.p.busy').forEach(x=>{ x.classList.remove('busy'); x.querySelector('.n').textContent=A(x.dataset.id).sn; }); card.classList.add('busy'); card.querySelector('.n').textContent='꺼내는 중'; }
  loadArtifact(id,(t)=>{
    if(my!==_starting){ if(t&&t!==active) setTimeout(()=>disposeOthers(curArtifact),0); return; }
    if(!t){ toast('유물을 불러오지 못했습니다'); if(card){ card.classList.remove('busy'); card.querySelector('.n').textContent=a.sn; } return; }
    setActive(id,t); if(fresh){ t.reset(); t.touched=true; }
    fillNames(a); camTheta=.5; camPhi=1.25; spinV=tiltV=0; FX.uSweep.value=-9;
    goto(t.done?'finish':'game'); frameArtifact(t,true);
    if(!t.done) selectTool(t.pct<40?'blow':tool);
    updateProgressUI();
  });
}
window.__unlockAll=function(){ ARTIFACTS.forEach(a=>{ if(a.playable) unlocked[a.id]=true; }); saveProgress(); if(screenNow==='hub') buildHub(); };
window.__play=function(id){ unlocked[id]=true; startGame(id); };
$('#toCodex').onclick=()=>goto('codex'); $('#codexBack').onclick=()=>goto('hub');
$('#finHome').onclick=()=>goto('hub');
$('#finReplay').onclick=()=>{ clearDirt(curArtifact); startGame(curArtifact,null,true); };
$('#finNext').onclick=()=>{ const n=nextId(); if(n){ $('#finNext span').textContent='꺼내는 중'; startGame(n); } else goto('codex'); };
$('#finCmp').onclick=()=>setCompare(!cmpOn);
/* 복원 전후 비교: 선을 끌어 옮기며 비교 */
function setSplit(x){ x=Math.max(20,Math.min(innerWidth-viewOff.r-20,x)); $('#cmp').style.left=x+'px'; cmpX=x; }
let cmpX=0;
function setCompare(on){ cmpOn=on; $('#cmp').classList.toggle('show',on); $('#finCmp span').textContent=on?'비교 끝내기':'복원 전후 비교'; if(on){ $('#cmp').style.bottom=(viewOff.b>99?viewOff.b:0)+'px'; setSplit((innerWidth-viewOff.r)/2); spinV=0; } else FX.uSplit.value=-1; }

$('#startBtn').onclick=()=>{ if($('#startBtn').disabled) return; Snd.resume(); Snd.enter(); Snd.startAmbient(); syncMusicBtn(); goto('hub'); };
/* 첫 조작 때 배경음악 시작(브라우저 자동재생 정책) */
let _ambKick=()=>{ if(!Snd.isAmbient()){ Snd.resume(); Snd.startAmbient(); syncMusicBtn(); } document.removeEventListener('pointerdown',_ambKick,true); };
document.addEventListener('pointerdown',_ambKick,true);
document.addEventListener('click',e=>{ const b=e.target.closest('button'); if(b&&b.id!=='startBtn'&&!b.disabled&&!b.classList.contains('lk')) Snd.tap(); },true);

/* ---------- 진행률·완성 ---------- */
function setBar(id,v){ const e=$(id), p=Math.max(0,Math.min(1,v)); e.querySelector('i').style.setProperty('--w',(p*100).toFixed(1)+'%'); e.classList.toggle('z',p<.02); e.classList.toggle('ok',p>=.97); }
function updateProgressUI(){
  if(!active)return;
  const pct=Math.max(0,Math.min(100,(1-active.remain/active.initRemain)*100)); active.pct=pct;
  $('#pct').textContent=Math.floor(pct+1e-6); setBar('#pDust',active.bars[0]); setBar('#pCrust',active.bars[1]); setBar('#pCrev',active.bars[2]);
  if(active.done||screenNow!=='game') return;
  const accOk=!A(curArtifact).assets.accV||active.bars[2]>=.94;   // 작은 장식이 많은 유물은 장식까지 닦아야 완성
  if((pct>=96&&accOk)||pct>=99) completeArtifact(); else if(pct>=92) showFinishAsk(accOk); else hideFinishAsk();
}
let sweepT=-1, fadeT=-1;
function completeArtifact(){
  if(!active||active.done)return;
  active.done=true; const first=!restored[curArtifact]; restored[curArtifact]=true; unlockNext(curArtifact);
  active.finishClean(true); fadeT=0; sweepT=0;                    // 남은 얼룩이 스르르 사라지고 빛이 한 번 훑고 지나감
  clearDirt(curArtifact); saveProgress(); updateProgressUI(); hideFinishAsk(); hideHint(); hideTool(); Snd.stopClean(); Snd.win(); dragKind=null; camGoal=null;
  const id=curArtifact; setTimeout(()=>{ if(curArtifact!==id||screenNow!=='game'||!active.done) return; setNext(); goto('finish'); camGoal={th:nearTurn(.45),ph:1.28}; setTimeout(()=>{ if(screenNow==='finish') Snd.stamp(); },620); },2100);
}
function setNext(){ $('#finNext span').textContent=nextId()?'다음 유물':'도감 보기'; }
function showFinishAsk(accOk){ if(active._askArmAt!=null&&active.pct<active._askArmAt)return; $('#askMsg').innerHTML=(accOk?'거의 다 닦았습니다.':'달개와 곱은옥에 때가 남아 있습니다.')+'<br>남은 때를 한 번에 정리할까요?'; hideHint(); $('#finishAsk').classList.add('show'); }
function hideFinishAsk(){ $('#finishAsk').classList.remove('show'); }
$('#askFinish').onclick=completeArtifact;
$('#askKeep').onclick=()=>{ if(active) active._askArmAt=active.pct+1.5; hideFinishAsk(); if(active&&active.pct>90) findLeft(); };
/* 처음부터(진행 중) — 2단계 확인 */
let _replayArmed=false,_replayT=0;
function disarmReplay(){ _replayArmed=false; clearTimeout(_replayT); const b=$('#replayBtn'); b.classList.remove('armed'); b.querySelector('span').textContent='처음부터'; }
$('#replayBtn').onclick=()=>{ if(!active||active.done) return; const b=$('#replayBtn');
  if(!_replayArmed){ _replayArmed=true; b.classList.add('armed'); b.querySelector('span').textContent='한 번 더 누르면 처음부터'; clearTimeout(_replayT); _replayT=setTimeout(disarmReplay,3000); return; }
  disarmReplay(); clearDirt(curArtifact); active.reset(); active.touched=true; frameArtifact(active); selectTool('blow'); updateProgressUI(); };
setInterval(()=>{ if(active&&active.subs.some(s=>s.dirtyStat)){ active.subs.forEach(s=>s.dirtyStat=false); active.sample(); updateProgressUI(); } },300);
