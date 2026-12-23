/* ---------- 렌더러 / 씬 ---------- */
const stage=$('#stage');
const _MOBILE = navigator.maxTouchPoints>0 || ('ontouchstart' in window) || (window.matchMedia && matchMedia('(pointer:coarse)').matches);
const _QS=new URLSearchParams(location.search);
const _PR = Math.min(devicePixelRatio||1, _MOBILE?1.5:2);   // 모바일은 픽셀비 낮춰 GPU 메모리 절약(iOS 컨텍스트 유실 방지)
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});   // 안티앨리어싱은 후처리에서(PC=MSAA, 모바일=FXAA)
renderer.setPixelRatio(_PR);
/* WebGL 컨텍스트 유실(주로 iOS 메모리 부족) 시 얼어붙지 않게 → 진행 저장 후 자동 새로고침으로 복구 */
renderer.domElement.addEventListener('webglcontextlost',e=>{ e.preventDefault();
  try{ if(!_resetting){ if(active) saveDirt(curArtifact,active); saveProgress(); } }catch(_){}
  try{ toast&&toast('메모리 정리 후 복구 중…'); }catch(_){}
  setTimeout(()=>{ try{ location.reload(); }catch(_){} }, 500);
},false);
renderer.setSize(innerWidth,innerHeight);
renderer.outputEncoding=THREE.LinearEncoding;               // 톤매핑·감마는 마지막 합성 패스에서 한 번만
renderer.toneMapping=THREE.NoToneMapping;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;                        // 유물·조명이 움직일 때만 그림자 갱신(needsUpdate)
stage.appendChild(renderer.domElement);

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,0.05,60);
const camTarget=new THREE.Vector3(0,0.15,0);
const camTargetGoal=new THREE.Vector3(0,0.15,0);   // 더블탭 포커스 목표(부드럽게 이동)
let camR=3.5, camTheta=0.5, camPhi=1.12, camRTarget=camR;
let homeR=3.5, homeY=0.1;                           // 유물마다 화면에 꼭 맞는 기본 거리/높이
let camGoal=null, spinV=0, tiltV=0;                 // 자동 시점 이동 목표 / 드래그 관성
const PHI_MIN=0.04, clampPhi=p=>Math.max(PHI_MIN,Math.min(Math.PI-PHI_MIN,p));
function camMin(){ const w=active&&active.radius?active.radius.w:1; return 0.9+Math.max(0,w*0.75-camTargetGoal.distanceTo(_ctr.set(0,homeY,0))*0.75); }   // 작은 장식은 가까이, 유물 속으로는 못 들어가게
const camMax=()=>Math.max(6.5,homeR*1.5), _ctr=new THREE.Vector3();
const zoomBy=k=>{ camRTarget=Math.max(camMin(),Math.min(camMax(),camRTarget*k)); };
function placeCamera(){
  camera.position.set(
    camTarget.x+camR*Math.sin(camPhi)*Math.sin(camTheta),
    camTarget.y+camR*Math.cos(camPhi),
    camTarget.z+camR*Math.sin(camPhi)*Math.cos(camTheta));
  camera.lookAt(camTarget);
}
placeCamera();
/* UI(한지 판)가 가리는 만큼 화면 중심을 옮긴다(px). 레이캐스트도 같은 투영행렬을 쓰므로 조작 위치는 그대로 맞음 */
const viewOff={x:0,y:0,tx:0,ty:0,r:0,b:0};
function applyViewOffset(){ camera.setViewOffset(innerWidth,innerHeight,viewOff.x,viewOff.y,innerWidth,innerHeight); }
function layout(){
  const pc=innerWidth>=innerHeight*1.12&&innerWidth>=640, B=document.body.classList, z=Math.max(.46,Math.min(1,innerHeight/790));
  B.toggle('L-pc',pc); B.toggle('L-mo',!pc); document.documentElement.style.setProperty('--z',z);
  const p=$('.panel.show'); let r=0,b=0;
  if(p){ if(pc) r=p.offsetWidth*(p.currentCSSZoom?1:1)*z; else b=p.offsetHeight; }
  if(pc&&p&&p.id!=='intro') b=52;                              // 아래쪽 글자 메뉴 자리
  viewOff.r=r; viewOff.b=b; viewOff.tx=r/2; viewOff.ty=b/2;
  document.documentElement.style.setProperty('--cx',(r/2)+'px'); document.documentElement.style.setProperty('--cy',(pc?0:b)+'px');
}
/* 유물 크기와 화면 비율로 기본 거리를 계산 → 세로로 긴 휴대폰에서도 넓은 유물이 잘리지 않음 */
function frameArtifact(t,snap){
  layout(); if(!t) return;
  const r=t.radius, tan=Math.tan(camera.fov*Math.PI/360), W=innerWidth, H=innerHeight, asp=W/H;
  const aH=Math.max(.3,1-(viewOff.b+(viewOff.b>99?26:0))/H), aW=Math.max(.3,1-viewOff.r/W);
  homeR=Math.max(2.4, r.h*1.13/(tan*aH)+r.w*0.55, r.w*1.05/(tan*asp*aW)+r.w*0.25);
  homeY=t.group.position.y; camRTarget=homeR; camTargetGoal.set(0,homeY,0); camGoal=null;
  if(snap){ camR=homeR*1.14; camTarget.copy(camTargetGoal); viewOff.x=viewOff.tx; viewOff.y=viewOff.ty; applyViewOffset(); }
}
const _panR=new THREE.Vector3(),_panU=new THREE.Vector3();
function panBy(ddx,ddy){                          // 화면 평면에서 오브젝트(시점 중심) 이동
  _panR.setFromMatrixColumn(camera.matrixWorld,0);
  _panU.setFromMatrixColumn(camera.matrixWorld,1);
  const s=camR*2*Math.tan(camera.fov*Math.PI/360)/innerHeight;
  camTargetGoal.addScaledVector(_panR,-ddx*s).addScaledVector(_panU,ddy*s);
  camTargetGoal.x=Math.max(-2.2,Math.min(2.2,camTargetGoal.x));   // 너무 멀리 못 나가게 제한
  camTargetGoal.y=Math.max(-2.2,Math.min(2.6,camTargetGoal.y));
  camTargetGoal.z=Math.max(-2.2,Math.min(2.2,camTargetGoal.z));
  camTarget.copy(camTargetGoal);
}

/* ---------- 조명 ----------
   조명 전체를 카메라 방향에 묶는다: 시점을 돌리면 '유물을 돌림판 위에서 돌리는' 느낌이 되어
   어느 면을 닦든 밝고, 림라이트가 항상 윤곽을 따라 흐른다. */
const rig=new THREE.Group(); scene.add(rig);
const SPOT_POS=new THREE.Vector3(-2.7,5.0,1.9), SPOT_ANG=0.235;
const spot=new THREE.SpotLight(0xffe0b0,1.75,0,SPOT_ANG,0.85,0);
spot.position.copy(SPOT_POS); spot.target.position.set(0,-0.1,0);
spot.castShadow=true; spot.shadow.mapSize.set(_MOBILE?1024:2048,_MOBILE?1024:2048);
spot.shadow.bias=-0.0004; spot.shadow.normalBias=0.012; spot.shadow.radius=3;
spot.shadow.camera.near=2; spot.shadow.camera.far=11;
rig.add(spot); rig.add(spot.target);
const fillL=new THREE.DirectionalLight(0xffd9a8,0.14); fillL.position.set(2.6,0.9,3.2); rig.add(fillL);
const rimL=new THREE.DirectionalLight(0xffb766,0.75); rimL.position.set(-3,1.6,-3.2); rig.add(rimL);     // 따뜻한 역광
const rimR=new THREE.DirectionalLight(0x9fc3e6,0.6); rimR.position.set(3.4,2.4,-2.6); rig.add(rimR);    // 차가운 역광(색 대비)

/* IBL: 소프트박스가 놓인 작은 스튜디오를 HDR로 구움 → 금속에 '창문 같은' 반사가 맺힘 */
(function makeEnvIBL(){
  const s=new THREE.Scene(), box=new THREE.BoxGeometry(1,1,1);
  const wall=(r,g,b)=>{const m=new THREE.MeshBasicMaterial({side:THREE.BackSide}); m.color.setRGB(r,g,b); return m;};
  const room=new THREE.Mesh(box,[wall(.10,.075,.05),wall(.075,.06,.05),wall(.20,.16,.11),wall(.035,.024,.015),wall(.11,.08,.055),wall(.05,.045,.045)]);
  room.scale.set(12,8,12); s.add(room);
  const lamp=(x,y,z,w,h,r,g,b)=>{const m=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}); m.color.setRGB(r,g,b);
    const p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m); p.position.set(x,y,z); p.lookAt(0,0,0); s.add(p);};
  lamp(-3.4,3.2,2.8, 2.6,1.7, 11,8.8,6.2);        // 주광 소프트박스
  lamp( 4.6,1.4,2.2, 0.7,3.6, 3.6,2.9,2.1);       // 세로 스트립
  lamp( 3.6,2.6,-3.8,1.0,3.4, 2.6,3.7,5.2);       // 차가운 역광
  lamp(-4.4,0.8,-3.0,0.8,3.4, 6.2,3.9,1.9);       // 따뜻한 역광
  lamp( 0,3.8,0.2, 2.6,1.0, 3.4,2.9,2.3);
  lamp( 0,-3.6,2.4,4.0,1.4, .5,.34,.19);          // 바닥 반사광
  const pm=new THREE.PMREMGenerator(renderer);
  scene.environment=pm.fromScene(s,0.025).texture; pm.dispose();
})();

/* 배경 벽: 유물 뒤가 완전한 검정이 아니라 은은히 물러나는 어둠 */
const backdrop=new THREE.Mesh(new THREE.SphereGeometry(24,24,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,
  vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 vP;void main(){ vec3 p=normalize(vP);
    float g=exp(-pow(length(vec2(p.x+.16,p.y-.10)*vec2(1.5,1.7)),2.)*2.2)*smoothstep(.1,-.9,p.z);
    vec3 c=mix(vec3(.0022,.0018,.0016),vec3(.016,.0108,.0068),g);
    gl_FragColor=vec4(c,1.); }`}));
backdrop.renderOrder=-10; rig.add(backdrop);

/* 바닥: 빛 웅덩이와 접지 그림자만 받는 어두운 작업대(아래에서 올려다보면 사라져 바닥면도 닦을 수 있음) */
const floor=(function(){
  const m=new THREE.MeshStandardMaterial({color:0x1c150e,roughness:.7,metalness:0,envMapIntensity:.12,transparent:true,depthWrite:false});
  m.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 vF;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vF=position.xy;');
    sh.fragmentShader='varying vec2 vF;\n'+sh.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor.a*=smoothstep(2.5,.25,length(vF));');
  };
  const f=new THREE.Mesh(new THREE.CircleGeometry(2.6,48),m); f.rotation.x=-Math.PI/2; f.receiveShadow=true; f.position.y=-1.2; scene.add(f); return f;
})();

const raycaster=new THREE.Raycaster();

/* =========================================================
   오염 질감 — 이음새 없이 반복되는 노이즈 1장을 모든 유물이 공유
   R=딱지 높이  G=큰 얼룩  B=고운 먼지 입자
   (예전엔 유물마다 1024px 그림을 새로 그려 UV에 붙임 → 로딩 지연·이음새·늘어짐의 원인)
========================================================= */
const grimeNoise=(function(){
  const S=256, d=new Uint8Array(S*S*4);
  let sd=7; const rnd=()=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd/0x7fffffff;};
  const layer=()=>{const t=new Float32Array(S*S);for(let i=0;i<t.length;i++)t[i]=rnd();return t;};
  const L=[layer(),layer(),layer()];
  const val=(t,x,y,p)=>{const X=x*p/S,Y=y*p/S,x0=Math.floor(X),y0=Math.floor(Y),fx=X-x0,fy=Y-y0,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const a=(i,j)=>t[((j%p)*S+(i%p))]; return (a(x0,y0)*(1-u)+a(x0+1,y0)*u)*(1-v)+(a(x0,y0+1)*(1-u)+a(x0+1,y0+1)*u)*v;};
  const fbm=(t,x,y,p,o)=>{let f=0,a=.5,n=0;for(let k=0;k<o;k++){f+=a*val(t,x,y,p);n+=a;p*=2;a*=.55;}return f/n;};
  const c8=v=>Math.max(0,Math.min(255,v*255|0));
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const k=(y*S+x)*4;
    const r=fbm(L[0],x,y,8,5), ridge=1-Math.abs(fbm(L[1],x,y,6,4)*2-1);
    d[k]=c8((r*.75+ridge*.35-.3)*1.55); d[k+1]=c8((fbm(L[2],x,y,4,4)-.28)*2.2); d[k+2]=c8(fbm(L[1],x,y,64,2)); d[k+3]=255;}
  const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat); t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.anisotropy=4; t.needsUpdate=true; return t;
})();
/* 재질별 오염 색: 청동은 녹청, 금은 흙빛, 돌은 이끼, 토기는 그을음 */
function grimePalette(mat){
  if(/청동|금동/.test(mat)) return {a:[.085,.185,.135],b:[.17,.105,.055],dust:[.27,.235,.18]};
  if(/금/.test(mat)&&!/조개/.test(mat)) return {a:[.17,.095,.045],b:[.085,.055,.032],dust:[.28,.23,.165]};
  if(/석|곱돌/.test(mat)) return {a:[.075,.105,.042],b:[.105,.08,.055],dust:[.27,.25,.21]};
  if(/조개/.test(mat)) return {a:[.15,.115,.065],b:[.075,.095,.075],dust:[.27,.245,.195]};
  return {a:[.135,.085,.05],b:[.06,.052,.042],dust:[.28,.235,.18]};
}
