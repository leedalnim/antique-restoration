/* ---------- 입자: 닦인 만큼만 피어오르는 먼지와 떨어지는 부스러기 ---------- */
const dustP=(function(){ const n=_MOBILE?160:320, p=new Float32Array(n*3).fill(-99), c=new Float32Array(n*4), z=new Float32Array(n), v=new Float32Array(n*3), L=new Float32Array(n), K=new Uint8Array(n);
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(p,3)); g.setAttribute('col',new THREE.BufferAttribute(c,4)); g.setAttribute('sz',new THREE.BufferAttribute(z,1));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pr:{value:1}},vertexShader:'attribute vec4 col;attribute float sz;uniform float pr;varying vec4 vC;void main(){vC=col;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(pr*sz/max(.3,-mv.z),160.);gl_Position=projectionMatrix*mv;}',
    fragmentShader:'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=vC.a*(vC.a>.5?smoothstep(1.,.55,d):exp(-d*d*3.2)*smoothstep(1.,.7,d));if(a<.003)discard;gl_FragColor=vec4(vC.rgb,a);}'});
  const o=new THREE.Points(g,m); o.frustumCulled=false; scene.add(o); let w=0,live=0;
  return { emit(pos,nor,dir,kind,k,pal){ const i=w; w=(w+1)%n; const R=()=>Math.random()-.5; K[i]=kind; L[i]=1; live=1;
      p[i*3]=pos.x+R()*.12;p[i*3+1]=pos.y+R()*.12;p[i*3+2]=pos.z+R()*.12; const s=kind?.55:.5;
      v[i*3]=nor.x*s*(.4+Math.random())+R()*.5+(dir?dir.x*.5:0); v[i*3+1]=nor.y*s*(.4+Math.random())+R()*.4+(kind?.25:.12); v[i*3+2]=nor.z*s*(.4+Math.random())+R()*.5+(dir?dir.z*.5:0);
      const q=kind?pal.b:pal.dust, u=kind?1.1:1.0; c[i*4]=q[0]*u;c[i*4+1]=q[1]*u;c[i*4+2]=q[2]*u;c[i*4+3]=kind?.95:.16+k*.1; z[i]=kind?.012+Math.random()*.018:.10+Math.random()*.14; },
    tick(dt){ if(!live) return; live=0; m.uniforms.pr.value=innerHeight*renderer.getPixelRatio()/(2*Math.tan(camera.fov*Math.PI/360));
      for(let i=0;i<n;i++) if(L[i]>0){ live=1; const k=K[i]; L[i]-=dt*(k?1.5:.75); const dr=Math.exp(-dt*(k?1:2.6)); v[i*3]*=dr;v[i*3+1]=v[i*3+1]*dr-(k?dt*3.4:-dt*.03);v[i*3+2]*=dr;
        for(let a=0;a<3;a++) p[i*3+a]+=v[i*3+a]*dt; if(k){ if(L[i]<.3) c[i*4+3]=.51+L[i]; } else { z[i]+=dt*.28; c[i*4+3]*=Math.exp(-dt*2.2); } if(L[i]<=0) p[i*3+1]=-99; }
      g.attributes.position.needsUpdate=g.attributes.col.needsUpdate=g.attributes.sz.needsUpdate=true; } }; })();

/* ---------- 도구 자세(표면 겨눔) ---------- */
function hideTool(){ toolCursor.visible=cursorRing.visible=false; }
const _z=new THREE.Vector3(0,0,1), _aim=new THREE.Vector3(), _nW=new THREE.Vector3(), _q=new THREE.Quaternion();
function poseTool(h,snap){
  const wr=TOOLS[tool].wr; _nW.copy(h.n);
  cursorRing.visible=true; cursorRing.position.copy(h.point).addScaledVector(_nW,.012); cursorRing.quaternion.setFromUnitVectors(_z,_nW); cursorRing.scale.setScalar(wr);
  for(const k in TOOLMODELS) TOOLMODELS[k].visible=(k===tool);
  const m=TOOLMODELS[tool]; if(!m){ toolCursor.visible=false; return; }
  _aim.copy(camera.position).sub(h.point).normalize().multiplyScalar(.55).addScaledVector(_nW,.6); _aim.x+=Math.cos(camTheta)*.35; _aim.z-=Math.sin(camTheta)*.35; _aim.normalize().negate();
  _q.setFromUnitVectors(_z,_aim); if(!toolCursor.visible||snap){ toolCursor.quaternion.copy(_q); } else toolCursor.quaternion.slerp(_q,.35);
  toolCursor.visible=true; toolCursor.position.copy(h.point); if(tool==='blow') toolCursor.position.addScaledVector(_aim,-.13);
  m.scale.setScalar(THREE.MathUtils.clamp(camR*.3,.45,1.5));
}

/* =========================================================
   입력
========================================================= */
const pointers=new Map(), el=renderer.domElement;
let lastX=0,lastY=0,pinchD=0,lastCX=0,lastCY=0,tapInfo=null,lastHit=null,dragKind=null,brush=null,hover=null,trail=[];
const _nd=new THREE.Vector2(), _lp=new THREE.Vector3(), _ln=new THREE.Vector3();
/* 화면 좌표 → 표면(점·법선). 안쪽 면을 맞히면 도구 방향용 법선만 카메라 쪽으로 뒤집음 */
function pick(x,y){
  if(!active) return null; _nd.set(x/innerWidth*2-1,-(y/innerHeight)*2+1); raycaster.setFromCamera(_nd,camera);
  const h=raycaster.intersectObjects(active.subs.map(s=>s.mesh),true)[0]; if(!h||!h.face) return null;
  const sub=active.subs.find(s=>s.mesh===h.object), l=h.object.worldToLocal(h.point.clone()), n=h.face.normal.clone(), nw=n.clone().transformDirection(h.object.matrixWorld);
  if(nw.dot(raycaster.ray.direction)>0) nw.negate();      // ln은 뒤집지 않음: 뒤집혀 저장된 면도 '맞은 그 면'은 반드시 닦이게
  return {sub,point:h.point,l,ln:n,n:nw};
}
let _pal=null,_idle=0,_tips={blow:0,brush:0,swab:0};
function cleanTick(dt){
  if(!brush) return; const T=TOOLS[tool], out={got:0,left:0};
  const pts=trail.length>3?[trail[(trail.length/3)|0],trail[(trail.length*2/3)|0],trail[trail.length-1]]:trail.slice(); trail.length=0; if(!pts.length) pts.push([brush.x,brush.y]);
  let h=null, moved=0;
  for(const [x,y] of pts){ h=pick(x,y); if(!h){ lastHit=null; continue; }
    const R=T.wr/h.sub.ws, L=lastHit&&lastHit.sub===h.sub?lastHit:null, d=L?L.l.distanceTo(h.l):0; moved+=d/R;
    if(L&&d<R*4.5){ const st=Math.max(1,Math.min(16,Math.ceil(d/(R*.4)))), k=d<R*.15?Math.min(1,dt*7):.62;
      for(let i=1;i<=st;i++){ const f=i/st; _lp.lerpVectors(L.l,h.l,f); _ln.lerpVectors(L.ln,h.ln,f); h.sub.dab(_lp.x,_lp.y,_lp.z,_ln.x,_ln.y,_ln.z,R,T,k,out); } }
    else h.sub.dab(h.l.x,h.l.y,h.l.z,h.ln.x,h.ln.y,h.ln.z,R,T,.62,out);
    lastHit=h; }
  if(!h){ hideTool(); Snd.stopClean(); FX.uBrushP.value.w*=.8; return; }
  if(out.got>0) active.touched=true;
  poseTool(h); scrubPulse=Math.min(1,.35+moved);
  const pow=Math.min(1,out.got/90); Snd.keepClean(tool,Math.min(1,.15+moved*.35+pow*.6));
  const u=FX.uBrushP.value; u.set(h.point.x,h.point.y,h.point.z,Math.min(1,u.w+pow*dt*9));
  /* 벗겨낸 만큼만 먼지·부스러기 */
  if(!_pal||_pal.id!==curArtifact){ const a=A(curArtifact); _pal=Object.assign({id:curArtifact},grimePalette(a.pal||a.material)); }
  let e=out.got*.05*(tool==='blow'?1.2:.8); const cam=_aim; for(e=Math.min(6,e)+Math.random()*.9|0;e>0;e--) dustP.emit(h.point,h.n,tool==='blow'?cam:null,tool==='blow'?0:(Math.random()<.62?1:0),pow,_pal);
  /* 도구가 안 맞아 헛손질 중이면 알맞은 도구를 귀띔(도구별 두 번까지) */
  if(out.left>14&&out.got<out.left*.012&&moved>0) _idle+=dt; else if(out.got>2) _idle=Math.max(0,_idle-dt*2);
  if(_idle>1.1){ _idle=0; if(_tips[tool]++<2) toast(tool==='blow'?'눌어붙은 때는 세척솔로 벗겨집니다':'좁은 틈은 면봉으로 닦입니다',2200); }
}
function endBrush(){ brush=null; lastHit=null; trail.length=0; Snd.stopClean(); }
el.addEventListener('pointerdown',e=>{
  try{ el.setPointerCapture(e.pointerId); }catch(_){}
  Snd.resume(); hideHint(); camGoal=null; spinV=tiltV=0;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===1){
    lastX=e.clientX; lastY=e.clientY; lastHit=null; tapInfo={x:e.clientX,y:e.clientY};
    if(e.pointerType==='mouse'&&e.button===1) dragKind='pan';
    else if(cmpOn&&e.button!==2){ dragKind='split'; setSplit(e.clientX); }
    else if(screenNow==='game'&&active&&!active.done&&!(e.pointerType==='mouse'&&e.button===2)&&pick(e.clientX,e.clientY)){ dragKind='clean'; brush={x:e.clientX,y:e.clientY}; trail=[[e.clientX,e.clientY]]; }
    else dragKind='orbit';                                         // 빈 곳·오른쪽 버튼 → 회전
    if(dragKind!=='clean') el.style.cursor='grabbing';
  }else if(pointers.size===2){
    endBrush(); hideTool(); dragKind='two'; const p=[...pointers.values()];
    pinchD=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y); lastCX=(p[0].x+p[1].x)/2; lastCY=(p[0].y+p[1].y)/2; tapInfo=null;
  }
});
el.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)){ if(e.pointerType==='mouse') hover={x:e.clientX,y:e.clientY}; return; }
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size>=2){
    const p=[...pointers.values()], d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);
    if(pinchD>0&&d>0){ zoomBy(pinchD/d); camR=camRTarget; } pinchD=d;
    const cx=(p[0].x+p[1].x)/2, cy=(p[0].y+p[1].y)/2; camTheta-=(cx-lastCX)*.006; camPhi=clampPhi(camPhi-(cy-lastCY)*.005); lastCX=cx; lastCY=cy; return;
  }
  const dx=e.clientX-lastX, dy=e.clientY-lastY; lastX=e.clientX; lastY=e.clientY;
  if(dragKind==='clean'){ if(brush){ brush.x=e.clientX; brush.y=e.clientY; trail.push([e.clientX,e.clientY]); } }
  else if(dragKind==='split') setSplit(e.clientX);
  else if(dragKind==='pan') panBy(dx,dy);
  else if(dragKind==='orbit'){ camTheta-=dx*.0065; camPhi=clampPhi(camPhi-dy*.005); spinV=-dx*.0065*60; tiltV=-dy*.005*60; }
  if(tapInfo&&Math.hypot(e.clientX-tapInfo.x,e.clientY-tapInfo.y)>10) tapInfo=null;
});
let lastTapT=0,lastTapX=0,lastTapY=0;
function focusAt(x,y){ const h=pick(x,y); if(!h) return; camTargetGoal.copy(h.point); camRTarget=Math.max(camMin(),camR*.6); }   // 두 번 누른 지점을 확대
function endPointer(e){
  if(!pointers.has(e.pointerId)) return; pointers.delete(e.pointerId); pinchD=0;
  if(dragKind!=='orbit') spinV=tiltV=0; const was=dragKind; if(pointers.size===0) dragKind=null; else dragKind='idle';
  endBrush(); if(e.pointerType!=='mouse'||was!=='clean') hideTool(); el.style.cursor='';
  if(tapInfo){ const now=performance.now();
    if(now-lastTapT<330&&Math.hypot(e.clientX-lastTapX,e.clientY-lastTapY)<34){ focusAt(e.clientX,e.clientY); lastTapT=0; } else { lastTapT=now; lastTapX=e.clientX; lastTapY=e.clientY; } }
  tapInfo=null; if(e.pointerType==='mouse') hover={x:e.clientX,y:e.clientY};
}
['pointerup','pointercancel'].forEach(k=>addEventListener(k,endPointer));
el.addEventListener('lostpointercapture',endPointer);
el.addEventListener('pointerleave',()=>{ hover=null; if(!brush) hideTool(); });
el.addEventListener('wheel',e=>{ e.preventDefault(); camGoal=null; zoomBy(Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.0022)); },{passive:false});
addEventListener('contextmenu',e=>e.preventDefault());

/* 첫 유물 불러오기 */
goto('intro');
(function(){ const id=featuredId(); loadArtifact(id,t=>{ const b=$('#startBtn'); if(!t){ b.textContent='새로고침해 주세요'; return; }
  setActive(id,t); fillNames(A(id)); setNext(); camPhi=1.28; frameArtifact(t,true); b.disabled=false; b.textContent='입장'; }); })();

/* ---------- 메인 루프 ---------- */
const clock=new THREE.Clock(); let _shTh=99, _hv=0;
function animate(){
  requestAnimationFrame(animate);
  const raw=clock.getDelta(), dt=Math.min(.05,raw);
  if(screenNow==='hub'||screenNow==='codex'||!active) return;     // 한지 화면이 덮고 있을 때는 3D를 쉬게 함(배터리 절약)
  FX.uTime.value+=dt;
  if((screenNow==='intro'||screenNow==='finish')&&!pointers.size&&!cmpOn&&!camGoal) camTheta+=dt*.16;
  if(!pointers.size||dragKind==='idle'){ camTheta+=spinV*dt; camPhi=clampPhi(camPhi+tiltV*dt); const k=Math.exp(-dt*5); spinV*=k; tiltV*=k; } else if(dragKind==='orbit'){ const k=Math.exp(-dt*14); spinV*=k; tiltV*=k; }
  if(camGoal){ const k=1-Math.exp(-dt*4.5); camTheta+=(camGoal.th-camTheta)*k; camPhi+=(camGoal.ph-camPhi)*k; if(Math.abs(camGoal.th-camTheta)+Math.abs(camGoal.ph-camPhi)<.004) camGoal=null; }
  camR+=(camRTarget-camR)*Math.min(1,dt*7); camTarget.lerp(camTargetGoal,Math.min(1,dt*6));
  { const k=1-Math.exp(-dt*6); viewOff.x+=(viewOff.tx-viewOff.x)*k; viewOff.y+=(viewOff.ty-viewOff.y)*k; applyViewOffset(); }
  placeCamera(); camera.updateMatrixWorld();
  if(Math.abs(camTheta-_shTh)>.0008){ _shTh=camTheta; rig.rotation.y=camTheta; rig.updateMatrixWorld(true); FX.uEnvYaw.value.set(Math.sin(camTheta),Math.cos(camTheta)); renderer.shadowMap.needsUpdate=true; }
  if(dragKind==='clean') cleanTick(dt);
  else if(hover&&screenNow==='game'&&!active.done&&!pointers.size){ const h=pick(hover.x,hover.y); if(h){ poseTool(h); el.style.cursor='none'; } else { hideTool(); el.style.cursor=''; } hover.k=(hover.k||0)+1; if(hover.k>1&&Math.abs(camR-camRTarget)<.01) hover=null; }
  if(dragKind!=='clean') FX.uBrushP.value.w*=Math.exp(-dt*3);
  /* 남은 때 강조: 찾기를 누른 동안 또렷하게, 85%부터는 은은하게 */
  heatT=Math.max(0,heatT-dt); let hv=heatT>0?Math.min(1,heatT*1.5)*(.42+.3*Math.sin(FX.uTime.value*5)):0; if(!heatT&&!active.done&&screenNow==='game'&&active.pct>=85) hv=(.10+.09*Math.sin(FX.uTime.value*3.4))*Math.min(1,(active.pct-85)/10);
  _hv+=(hv-_hv)*Math.min(1,dt*8); FX.uHeat.value=_hv;
  if(fadeT>=0){ fadeT+=dt; active.subs.forEach(s=>s.fade(Math.exp(-dt*5))); if(fadeT>1){ active.finishClean(); fadeT=-1; } }
  if(sweepT>=0){ sweepT+=dt; FX.uSweep.value=-1.6+sweepT*1.75; if(sweepT>2.4){ sweepT=-1; FX.uSweep.value=-9; } }
  FX.uSplit.value=cmpOn?cmpX*renderer.getPixelRatio():-1;
  active.flush();
  scrubPulse=Math.max(0,scrubPulse-dt*3.5);
  if(toolCursor.visible&&brush){ const t=FX.uTime.value, k=scrubPulse, m=TOOLMODELS[tool]; if(m){ m.position.set(0,0,0); if(tool==='brush'){ m.position.x=Math.sin(t*26)*.022*k; } else if(tool==='swab'){ m.rotation.z=t*5; m.position.x=Math.sin(t*19)*.010*k; m.position.y=Math.cos(t*19)*.010*k; } else m.scale.y=m.scale.x*(1-.10*k*(.5+.5*Math.sin(t*15))); } }
  if(brushBristle&&brushBristleRest){ const on=tool==='brush'?scrubPulse:0, tt=FX.uTime.value*35, r=brushBristleRest, b=brushBristle;
    b.rotation.x=r.rx+Math.sin(tt)*.28*on; b.rotation.y=r.ry+Math.cos(tt*1.35)*.2*on; b.scale.set(r.sx*(1+.1*on),r.sy*(1+.1*on),r.sz*(1-.16*on)); }
  dustP.tick(dt); Post.render(); Q.tick(raw);
}
animate();
