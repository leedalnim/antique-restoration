let active=null;         /* CleanTarget */
const AMT_S=512;     // 오염량 그리드 해상도
const targets={};    // id -> CleanTarget 캐시
/* AO(크레바스) 맵 로드 → 마스크 콜백(안쪽 면 제외용) */
function loadGray(url, cb){
  if(!url){ cb(null); return; }
  const img=new Image();
  img.onload=()=>{
    const W=img.width>img.height?AMT_S*2:AMT_S;               // 틈새 맵은 [그림자|요철] 2칸짜리
    const c=document.createElement('canvas'); c.width=W; c.height=AMT_S;
    const x=c.getContext('2d'); x.drawImage(img,0,0,W,AMT_S);
    const d=x.getImageData(0,0,AMT_S,AMT_S).data, arr=new Uint8Array(AMT_S*AMT_S);
    for(let i=0;i<arr.length;i++) arr[i]=d[i*4];
    cb(arr);
  };
  img.onerror=()=>cb(null);
  img.src=url;
}

/* 게임 지오메트리(uv+position)로 텍셀별 3D 위치·법선 맵을 래스터화한 뒤, 3D 격자로 묶는다.
   → 붓이 'UV 위의 원'이 아니라 '공간 속의 구'로 닦음: 이음새를 넘어 자연스럽게 이어지고,
     UV가 늘어난 곳도 같은 굵기로 닦이며, 얇은 판의 반대편은 법선으로 걸러낸다. */
function buildPosMap(mesh,ws){
  const geo=mesh.geometry, pos=geo.attributes.position, uv=geo.attributes.uv2||geo.attributes.uv, nor=geo.attributes.normal, idx=geo.index;
  if(!uv) return null;
  const N=AMT_S, n=N*N, px=new Float32Array(n),py=new Float32Array(n),pz=new Float32Array(n),val=new Uint8Array(n);
  const nx=new Int8Array(n),ny=new Int8Array(n),nz=new Int8Array(n);
  const triN = idx ? (idx.count/3) : (pos.count/3);
  for(let t=0;t<triN;t++){
    const a=idx?idx.getX(t*3):t*3, b=idx?idx.getX(t*3+1):t*3+1, c=idx?idx.getX(t*3+2):t*3+2;
    const u0=uv.getX(a)*N,v0=uv.getY(a)*N,u1=uv.getX(b)*N,v1=uv.getY(b)*N,u2=uv.getX(c)*N,v2=uv.getY(c)*N;
    let minx=Math.floor(Math.min(u0,u1,u2)),maxx=Math.ceil(Math.max(u0,u1,u2)),miny=Math.floor(Math.min(v0,v1,v2)),maxy=Math.ceil(Math.max(v0,v1,v2));
    if(minx<0)minx=0; if(miny<0)miny=0; if(maxx>N-1)maxx=N-1; if(maxy>N-1)maxy=N-1;
    if(maxx<minx||maxy<miny) continue;
    const den=(v1-v2)*(u0-u2)+(u2-u1)*(v0-v2); if(Math.abs(den)<1e-9) continue;
    const ax=pos.getX(a),ay=pos.getY(a),az=pos.getZ(a),bx=pos.getX(b),by=pos.getY(b),bz=pos.getZ(b),cx=pos.getX(c),cy=pos.getY(c),cz=pos.getZ(c);
    const mx=(nor.getX(a)+nor.getX(b)+nor.getX(c))*42,my=(nor.getY(a)+nor.getY(b)+nor.getY(c))*42,mz=(nor.getZ(a)+nor.getZ(b)+nor.getZ(c))*42;
    for(let y=miny;y<=maxy;y++)for(let x=minx;x<=maxx;x++){
      const fx=x+0.5,fy=y+0.5;
      const wa=((v1-v2)*(fx-u2)+(u2-u1)*(fy-v2))/den, wb=((v2-v0)*(fx-u2)+(u0-u2)*(fy-v2))/den, wc=1-wa-wb;
      if(wa<-0.002||wb<-0.002||wc<-0.002) continue;
      const i=y*N+x; px[i]=wa*ax+wb*bx+wc*cx; py[i]=wa*ay+wb*by+wc*cy; pz[i]=wa*az+wb*bz+wc*cz; 
      if(val[i]===1&&nx[i]*mx+ny[i]*my+nz[i]*mz<0){ nx[i]=ny[i]=nz[i]=0; } else { nx[i]=mx; ny[i]=my; nz[i]=mz; } val[i]=1;   // 앞뒤가 한 칸을 같이 쓰는 작은 장식은 어느 쪽에서 닦아도 닦임
    }
  }
  // 섬 경계 바깥 4px도 이웃 텍셀의 위치를 물려받아(=2) 함께 오염되고 함께 닦임 → 이음새 선·잔여 얼룩 방지
  for(let pass=0;pass<4;pass++){ const src=Uint8Array.from(val);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){ const i=y*N+x; if(src[i])continue;
      const j=(x>0&&src[i-1])?i-1:(x<N-1&&src[i+1])?i+1:(y>0&&src[i-N])?i-N:(y<N-1&&src[i+N])?i+N:-1;
      if(j<0)continue; val[i]=2; px[i]=px[j];py[i]=py[j];pz[i]=pz[j];nx[i]=nx[j];ny[i]=ny[j];nz[i]=nz[j]; } }
  // 3D 격자(계수 정렬)
  geo.computeBoundingBox(); const mn=geo.boundingBox.min, cell=0.05/ws, sz=geo.boundingBox.getSize(new THREE.Vector3());
  const gx=Math.floor(sz.x/cell)+1, gy=Math.floor(sz.y/cell)+1, gz=Math.floor(sz.z/cell)+1;
  const start=new Uint32Array(gx*gy*gz+1), key=new Int32Array(n).fill(-1); let m=0;
  for(let i=0;i<n;i++) if(val[i]){ const k=(Math.min(gz-1,Math.floor((pz[i]-mn.z)/cell))*gy+Math.min(gy-1,Math.floor((py[i]-mn.y)/cell)))*gx+Math.min(gx-1,Math.floor((px[i]-mn.x)/cell)); key[i]=k; start[k+1]++; m++; }
  for(let k=0;k<gx*gy*gz;k++) start[k+1]+=start[k];
  const fillAt=start.slice(), list=new Uint32Array(m);
  for(let i=0;i<n;i++) if(key[i]>=0) list[fillAt[key[i]]++]=i;
  return {px,py,pz,nx,ny,nz,val,grid:{mn,cell,gx,gy,gz,start,list}};
}

/* 도구별 성격 — wr:반경(월드) pow:한 번에 벗기는 양 floor:이 도구로 내려갈 수 있는 한계 cav:틈새에서의 효율 */
const DIRT_FULL=0.97, DUST_LINE=0.5;      // DUST_LINE 위=겉먼지층, 아래=찌든 때층
const TOOLS={
  blow :{wr:0.20, pow:0.30, floor:DUST_LINE, cav:0.55, pn:5},
  brush:{wr:0.15, pow:0.34, floor:0,         cav:0.07, pn:3},
  swab :{wr:0.08, pow:0.60, floor:0,         cav:1.00, pn:2},
};
function buildCleanTarget(mesh,group,maskData,occData,name,posMap,seedAO){
  const N=AMT_S, n=N*N;
  const dirt=new Float32Array(n), amt=new Uint8Array(n);     // 오염량 0..1 / GPU 업로드용
  const amtTex=new THREE.DataTexture(amt,N,N,THREE.LuminanceFormat);
  amtTex.needsUpdate=true; amtTex.flipY=false; amtTex.minFilter=THREE.LinearFilter; amtTex.magFilter=THREE.LinearFilter;
  const surf=new Uint8Array(n), cav=new Float32Array(n);     // 오염이 깔릴 표면 / 틈새 정도
  let cntN=0;
  for(let i=0;i<n;i++){
    const v=posMap?posMap.val[i]:1;
    surf[i]=(v&&(!seedAO||!maskData||maskData[i]>3))?1:0;    // seedAO 유물: 도구가 닿지 않는 안쪽은 처음부터 깨끗
    if(v===1&&surf[i]) cntN++;
    if(occData){ const o=1-occData[i]/255, c=Math.max(0,Math.min(1,(o-0.55)/0.4)); cav[i]=c*c*(3-2*c); }
  }
  cntN=cntN||1;
  const put=(i,d)=>{ dirt[i]=d; amt[i]=(d*255)|0; };
  function avg(){ let s=0; const v=posMap&&posMap.val; for(let i=0;i<n;i++) if(surf[i]&&(!v||v[i]===1)) s+=dirt[i]; return s/cntN; }
  function seed(){ for(let i=0;i<n;i++) put(i,surf[i]?DIRT_FULL:0); t.initRemain=avg(); t.remain=t.initRemain; t._amtDirty=true; }
  const t={
    mesh, group, amtTex, posMap, name, cntCount:cntN, gridLen:n, uniforms:null,
    dirtyStat:false, done:false, pct:0, remain:1, initRemain:1, _amtDirty:false,
    /* (hx,hy,hz)=로컬 히트점, (mx,my,mz)=히트 법선, R=로컬 반경. 반환: 벗겨낸 양 / 아직 남은 양 */
    dab(hx,hy,hz,mx,my,mz,R,T,k,out){
      if(!posMap) return;
      const g=posMap.grid, c=g.cell, P=posMap, R2=R*R;
      const x0=Math.max(0,Math.floor((hx-R-g.mn.x)/c)),x1=Math.min(g.gx-1,Math.floor((hx+R-g.mn.x)/c));
      const y0=Math.max(0,Math.floor((hy-R-g.mn.y)/c)),y1=Math.min(g.gy-1,Math.floor((hy+R-g.mn.y)/c));
      const z0=Math.max(0,Math.floor((hz-R-g.mn.z)/c)),z1=Math.min(g.gz-1,Math.floor((hz+R-g.mn.z)/c));
      let got=0,left=0;
      for(let z=z0;z<=z1;z++)for(let y=y0;y<=y1;y++){ const row=(z*g.gy+y)*g.gx;
        for(let q=g.start[row+x0],e=g.start[row+x1+1];q<e;q++){ const i=g.list[q], d0=dirt[i]; if(d0<=0)continue;
          const dx=P.px[i]-hx,dy=P.py[i]-hy,dz=P.pz[i]-hz,dd=dx*dx+dy*dy+dz*dz; if(dd>R2)continue;
          if(P.nx[i]*mx+P.ny[i]*my+P.nz[i]*mz<-25) continue;               // 얇은 판 반대편은 건드리지 않음
          const f=1-dd/R2, eff=1-cav[i]*(1-T.cav);
          let nd=d0-T.pow*k*f*Math.max(eff,T.cav); if(nd<T.floor) nd=Math.min(d0,T.floor); if(nd<0.05) nd=0;
          left+=nd*f; if(nd!==d0){ got+=d0-nd; put(i,nd); }
        } }
      if(got>0){ this._amtDirty=true; this.dirtyStat=true; }
      out.got+=got; out.left+=left;
    },
    /* 가장 많이 남은 얼룩의 위치·법선(로컬) */
    worst(){
      if(!posMap) return null; const P=posMap,g=P.grid,k=5,gx=Math.ceil(g.gx/k),gy=Math.ceil(g.gy/k),gz=Math.ceil(g.gz/k), a=new Float32Array(gx*gy*gz*7);
      for(let i=0;i<n;i++) if(P.val[i]===1&&surf[i]&&dirt[i]>0.12){ const w=dirt[i];
        const o=((Math.min(gz-1,Math.floor((P.pz[i]-g.mn.z)/g.cell/k))*gy+Math.min(gy-1,Math.floor((P.py[i]-g.mn.y)/g.cell/k)))*gx+Math.min(gx-1,Math.floor((P.px[i]-g.mn.x)/g.cell/k)))*7;
        a[o]+=w; a[o+1]+=P.px[i]*w; a[o+2]+=P.py[i]*w; a[o+3]+=P.pz[i]*w; a[o+4]+=P.nx[i]*w; a[o+5]+=P.ny[i]*w; a[o+6]+=P.nz[i]*w; }
      let b=-1,bw=0; for(let o=0;o<a.length;o+=7) if(a[o]>bw){bw=a[o];b=o;}
      return b<0?null:{w:bw,p:new THREE.Vector3(a[b+1]/bw,a[b+2]/bw,a[b+3]/bw),n:new THREE.Vector3(a[b+4],a[b+5],a[b+6]).normalize()};
    },
    sample(){ return avg(); },
    reset(){ seed(); this.done=false; this.pct=0; this.dirtyStat=true; },
    finishClean(){ dirt.fill(0); amt.fill(0); this._amtDirty=true; this.remain=0; this.pct=100; },  // 복원 완료 → 완전히 깨끗
    serialize(){ const out=new Uint8Array(n); for(let i=0;i<n;i++) out[i]=(dirt[i]*255)|0; return out; },
    restore(arr){ if(!arr||arr.length!==n) return false;                 // 저장된 오염 상태 복원(이어하기)
      for(let i=0;i<n;i++) put(i,surf[i]?Math.min(DIRT_FULL,arr[i]/255):0);
      this._amtDirty=true; this.remain=this.sample(); return true; },
  };
  seed();
  return t;
}

/* 모든 유물 재질이 함께 쓰는 연출 값 */
const FX={ uTime:{value:0}, uEnvYaw:{value:new THREE.Vector2(0,1)}, uGrimeN:{value:grimeNoise}, uHeat:{value:0},
  uSplit:{value:-1}, uSweep:{value:-9}, uBrushP:{value:new THREE.Vector4(0,0,0,0)}, uRimDir:{value:new THREE.Vector3(-.55,.5,-.35).normalize()} };
function applyMaterial(mesh,target,assets,pal,ws){
  const tl=new THREE.TextureLoader();
  const Tx=(u,srgb)=>{const tt=tl.load(u);tt.flipY=false;if(srgb)tt.encoding=THREE.sRGBEncoding;tt.anisotropy=8;return tt;};
  const C=Tx(assets.c,true), M=Tx(assets.m,false), N=Tx(assets.n,false), O=Tx(assets.occ,false);
  const R=assets.r?Tx(assets.r,false):M;
  const mat=new THREE.MeshStandardMaterial({map:C,normalMap:N,metalnessMap:M,roughnessMap:R,metalness:1,roughness:1,envMapIntensity:1,side:THREE.DoubleSide});
  if(assets.nY) mat.normalScale.set(1,assets.nY);          // 노멀맵 규약이 반대인 유물(요철이 뒤집혀 보임) 보정
  target.extraTex=[O];
  if(!mesh.geometry.attributes.uv2) mesh.geometry.setAttribute('uv2',mesh.geometry.attributes.uv);   // 오염 전용 좌표(없으면 색 좌표를 같이 씀)
  mat.onBeforeCompile=(sh)=>{
    Object.assign(sh.uniforms,FX,{uAmt:{value:target.amtTex},uOcc:{value:O},uWS:{value:ws},
      uCa:{value:new THREE.Vector3(...pal.a)},uCb:{value:new THREE.Vector3(...pal.b)},uCd:{value:new THREE.Vector3(...pal.dust)}});
    target.uniforms=sh.uniforms;
    sh.vertexShader='attribute vec2 uv2; varying vec2 vDv; uniform float uWS; varying vec3 vOP; varying vec3 vON; varying vec3 vWP;\n'+sh.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vDv=uv2; vOP=position*uWS; vON=normal; vWP=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader=`varying vec2 vDv; uniform sampler2D uAmt,uOcc,uGrimeN; uniform vec3 uCa,uCb,uCd,uRimDir; uniform vec4 uBrushP; uniform vec2 uEnvYaw;
      uniform float uHeat,uSplit,uSweep,uTime,uWS; varying vec3 vOP; varying vec3 vON; varying vec3 vWP;
      vec4 tri(vec3 p,vec3 w){ return texture2D(uGrimeN,p.zy)*w.x+texture2D(uGrimeN,p.xz)*w.y+texture2D(uGrimeN,p.xy)*w.z; }\n`
     +sh.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>',THREE.ShaderChunk.envmap_physical_pars_fragment    // 환경 반사도 조명처럼 카메라를 따라 돎
        .replace('vec3 worldNormal = inverseTransformDirection( geometry.normal, viewMatrix );','vec3 worldNormal = inverseTransformDirection( geometry.normal, viewMatrix ); worldNormal.xz=mat2(uEnvYaw.y,uEnvYaw.x,-uEnvYaw.x,uEnvYaw.y)*worldNormal.xz;')
        .replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );','reflectVec = inverseTransformDirection( reflectVec, viewMatrix ); reflectVec.xz=mat2(uEnvYaw.y,uEnvYaw.x,-uEnvYaw.x,uEnvYaw.y)*reflectVec.xz;'))
      .replace('#include <map_fragment>',`#include <map_fragment>
        float amtG=texture2D(uAmt,vDv).r;
        vec3 tw=pow(abs(normalize(vON)),vec3(4.)); tw/=(tw.x+tw.y+tw.z);
        vec4 g1=tri(vOP*.62,tw), g2=tri(vOP*2.3+.37,tw);
        float hG=clamp(g1.r*.5+g2.r*.6-.05,0.,1.);
        if(uSplit>=0.){ float e=(gl_FragCoord.x-uSplit)+(hG-.5)*46.; amtG=mix(.97,0.,smoothstep(-9.,9.,e)); }   // 복원 전|후 비교
        vec2 ouv=vec2(clamp(vDv.x,.002,.998)*.5,vDv.y);
        float aoT=texture2D(uOcc,ouv).r, cvT=texture2D(uOcc,ouv+vec2(.5,0.)).r*2.-1.;
        float hollow=clamp(max(1.-aoT*1.25,-cvT*.8),0.,1.), edge=clamp(cvT,0.,1.);
        // 두 겹: 찌든 때(crust)는 두께가 있어 울퉁불퉁 떨어지고, 그 위에 겉먼지(dust)가 앉는다
        float crust=smoothstep(hG*.30,hG*.30+.15,amtG);
        float dust=smoothstep(.54+hG*.22,.68+hG*.22,amtG);
        vec3 upV=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
        float upN=dot(normalize(vNormal),upV)*(gl_FrontFacing?1.:-1.);
        float dustK=dust*clamp(.60+.45*upN+(g2.g-.5)*.5-hollow*.25,.12,1.);
        vec3 baseC=diffuseColor.rgb*(1.+edge*.16-hollow*.10);
        vec3 crustC=mix(uCa,uCb,smoothstep(.25,.75,g1.g+hollow*.35))*(.55+hG*.95)*mix(1.,.5,hollow);
        diffuseColor.rgb=mix(baseC*mix(1.,.72,smoothstep(0.,.22,amtG)),crustC,crust*.97);
        diffuseColor.rgb=mix(diffuseColor.rgb,uCd*(.62+.55*g2.b),dustK);
        float cleanK=1.-max(crust,dustK);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(1.-edge*.22+(g2.b-.5)*.18),.06,1.);
        roughnessFactor=mix(roughnessFactor,mix(.78+.2*hG,1.,dustK),1.-cleanK);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor*=cleanK;`)
      .replace('#include <normal_fragment_maps>',`vec3 nGeo=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,nGeo,crust*.30+dustK*.25));
        { float hh=(crust*(.35+hG)*.016+dustK*g2.r*.006);                 // 때의 두께 → 벗겨진 가장자리에 턱이 생김
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), xA=cross(sy,normal), xB=cross(normal,sx);
          float dt=dot(sx,xA)*(gl_FrontFacing?1.:-1.); vec3 gr=sign(dt)*(dFdx(hh)*xA+dFdy(hh)*xB);
          normal=normalize(abs(dt)*normal-gr); }`)
      .replace('#include <aomap_fragment>',`
        { float ao=mix(1.,aoT,.94), nv=saturate(dot(geometry.normal,geometry.viewDir));
          vec3 al=mix(material.diffuseColor,material.specularColor,metalnessFactor);
          vec3 ka=2.0404*al-.3324, kb=-4.7951*al+.6417, kc=2.7552*al+.6903;
          vec3 aoC=max(vec3(ao),((ao*ka+kb)*ao+kc)*ao);                   // 다중 반사 AO: 금의 틈은 검정이 아니라 짙은 주홍으로
          float so=saturate(pow(nv+ao,exp2(-16.*material.specularRoughness-1.))-1.+ao);
          reflectedLight.indirectDiffuse*=aoC; reflectedLight.indirectSpecular*=mix(aoC*so,aoC,.25);
          reflectedLight.directDiffuse*=mix(vec3(1.),aoC,.55); reflectedLight.directSpecular*=smoothstep(.02,.55,ao); }`)
      .replace('#include <tonemapping_fragment>',`
        { float nv=saturate(dot(normal,normalize(vViewPosition))), fr=pow(1.-nv,3.4), ao=smoothstep(.1,.8,aoT);
          float sL=smoothstep(-.1,.8,dot(normal,uRimDir)), sR=smoothstep(-.1,.8,dot(normal,uRimDir*vec3(-1.,1.,1.)));
          vec3 rc=mix(vec3(1.),diffuseColor.rgb*1.6,metalnessFactor*.6);
          gl_FragColor.rgb+=(vec3(.62,.36,.17)*sL+vec3(.22,.33,.50)*sR)*fr*ao*rc*mix(.30,.95,cleanK);        // 림라이트
          float bd=distance(vWP,uBrushP.xyz); 
          gl_FragColor.rgb+=baseC*cleanK*exp(-bd*bd*42.)*uBrushP.w*(.35+1.6*fr+.8*edge);                      // 닦는 순간 번지는 윤기
          float sw=(vWP.y*.8+dot(vWP.xz,vec2(uEnvYaw.y,-uEnvYaw.x))*.55)-uSweep;
          gl_FragColor.rgb+=(baseC*1.5+vec3(.10,.07,.03))*exp(-sw*sw*46.)*ao;                                   // 완성 순간 훑는 빛
          float hl=uHeat*smoothstep(.04,.2,amtG);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.35,.36,.05)*(.5+.5*nv),hl); }
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey=()=>'relic';
  mesh.material=mat;
  return mat;
}
