/* ---------- 후처리: 빛기둥 → 블룸 → 톤매핑·색보정 ---------- */
const Post=(function(){
  const gl=renderer.getContext(), wgl2=renderer.capabilities.isWebGL2;
  let hf=wgl2&&(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
  if(hf){ const q=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,depthBuffer:false}); renderer.setRenderTarget(q); hf=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); q.dispose(); }   // 지원한다면서 실제로는 못 그리는 기기 대비
  const type=hf?THREE.HalfFloatType:THREE.UnsignedByteType;
  const opt={type,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false};
  const RT=o=>new THREE.WebGLRenderTarget(4,4,Object.assign({},opt,o));
  const msaa=!_MOBILE&&wgl2;
  const sceneRT=msaa?new THREE.WebGLMultisampleRenderTarget(4,4,Object.assign({},opt,{depthBuffer:true})):RT({depthBuffer:true});
  if(msaa) sceneRT.samples=4;
  const depthRT=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}), shaftRT=RT(), shaftRT2=RT();
  const LV=_MOBILE?4:5, down=[],up=[]; for(let i=0;i<LV;i++){down.push(RT());up.push(RT());}
  const ldrRT=_MOBILE?new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false}):null;
  const cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1), sc=new THREE.Scene(), quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); quad.frustumCulled=false; sc.add(quad);
  const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const mk=(u,f)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:'varying vec2 vUv;\n'+f,depthTest:false,depthWrite:false});
  const pass=(m,rt)=>{quad.material=m;renderer.setRenderTarget(rt);renderer.render(sc,cam);};
  const depthMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  /* 부피감 있는 빛기둥: 시선을 따라 원뿔 안을 걸으며 그림자맵을 읽음 → 유물이 가린 자리는 빛기둥에도 그늘이 짐 */
  const mShaft=mk({tD:{value:null},tS:{value:null},tN:{value:grimeNoise},iVP:{value:new THREE.Matrix4()},sM:{value:new THREE.Matrix4()},
    cP:{value:new THREE.Vector3()},L:{value:new THREE.Vector3()},D:{value:new THREE.Vector3()},cA:{value:Math.cos(SPOT_ANG*1.02)},uT:FX.uTime,uGust:{value:0}},
   `#include <packing>
    uniform sampler2D tD,tS,tN; uniform mat4 iVP,sM; uniform vec3 cP,L,D; uniform float cA,uT,uGust;
    void main(){
      float dz=unpackRGBAToDepth(texture2D(tD,vUv)); vec4 w=iVP*vec4(vUv*2.-1.,dz*2.-1.,1.); w/=w.w;
      vec3 rd=w.xyz-cP; float far=min(length(rd),dz>=.9999?14.:99.); rd=normalize(rd);
      vec3 co=cP-L; float dv=dot(rd,D),cv=dot(co,D),c2=cA*cA, a=dv*dv-c2, b=2.*(dv*cv-dot(rd,co)*c2), c=cv*cv-dot(co,co)*c2, q=b*b-4.*a*c;
      float t0=0.,t1=far;
      if(cv/length(co)<cA){ if(q<0.){gl_FragColor=vec4(0.);return;} q=sqrt(q); float s0=(-b-q)/(2.*a),s1=(-b+q)/(2.*a); t0=min(s0,s1);t1=max(s0,s1);
        if(a>0.){ t0=t1; t1=far; if(cv+dv*t0<0.){gl_FragColor=vec4(0.);return;} } if(t1<0.){gl_FragColor=vec4(0.);return;} }
      t0=max(t0,0.); t1=min(t1,far); if(t1<=t0){gl_FragColor=vec4(0.);return;}
      const int ST=${_MOBILE?14:26}; float dt=(t1-t0)/float(ST), j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))), s=0.; vec3 gx=normalize(cross(D,vec3(0.,0.,1.)));
      for(int i=0;i<ST;i++){ vec3 p=cP+rd*(t0+dt*(float(i)+j)); vec3 v=p-L; float h=dot(v,D), cs=h/length(v);
        float edge=smoothstep(cA,mix(cA,1.,.55),cs);
        vec4 sp=sM*vec4(p,1.); sp/=sp.w; float lit=(sp.x<0.||sp.x>1.||sp.y<0.||sp.y>1.)?1.:step(sp.z-.002,unpackRGBAToDepth(texture2D(tS,sp.xy)));
        float n=texture2D(tN,p.xy*.16+vec2(uT*.006,-uT*.004)).g*texture2D(tN,p.zy*.23-vec2(uT*.005,uT*.003)).g;
        float a1=dot(v,gx)/h; float gb=.10+1.9*smoothstep(.42,.72,texture2D(tN,vec2(a1*1.7+.31,.37+uT*.0012)).g)+.35*smoothstep(.45,.6,texture2D(tN,vec2(a1*2.7,.81)).r);
        s+=lit*edge*gb*(.35+2.6*n)*smoothstep(8.6,3.,h)*smoothstep(-1.9,-.6,p.y); }
      float ph=.55+.75*pow(max(0.,dot(rd,-D)*.5+.5),3.);
      gl_FragColor=vec4(vec3(1.,.80,.54)*s*dt*ph*.085,1.); }`);
  const mBlur=mk({t:{value:null},d:{value:new THREE.Vector2()}},`uniform sampler2D t;uniform vec2 d;void main(){vec4 c=vec4(0.);float w=0.;for(int i=-4;i<=4;i++){float g=exp(-float(i*i)*.11);c+=texture2D(t,vUv+d*float(i))*g;w+=g;}gl_FragColor=c/w;}`);
  const mDown=mk({t:{value:null},px:{value:new THREE.Vector2()},th:{value:0}},`uniform sampler2D t;uniform vec2 px;uniform float th;
    void main(){vec3 c=texture2D(t,vUv).rgb*.5+(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb)*.125;
      if(th>0.){c=min(c,vec3(14.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(th*.6,th*1.8,l);}gl_FragColor=vec4(c,1.);}`);
  const mUp=mk({t:{value:null},b:{value:null},px:{value:new THREE.Vector2()}},`uniform sampler2D t,b;uniform vec2 px;
    void main(){vec3 c=texture2D(t,vUv).rgb*.25;c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*.125;
      c+=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb)*.0625;gl_FragColor=vec4(texture2D(b,vUv).rgb+c*.92,1.);}`);
  const mFin=mk({t:{value:null},tB:{value:null},tS:{value:null},uT:FX.uTime,ex:{value:1.0},uSh:{value:1},asp:{value:1}},`uniform sampler2D t,tB,tS;uniform float uT,ex,uSh,asp;
    vec3 aces(vec3 c){ mat3 m=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),n=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      c=m*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081; return clamp(n*(a/b),0.,1.);}
    void main(){ vec3 c=texture2D(t,vUv).rgb+texture2D(tB,vUv).rgb*.075+texture2D(tS,vUv).rgb*uSh;
      vec2 q=(vUv-.5)*vec2(min(asp,1.35),1.); c*=mix(1.,.38,smoothstep(.28,.95,length(q)));
      c=aces(c*ex/.6*1.0); float l=dot(c,vec3(.3,.59,.11)); c=mix(c,c*vec3(.93,1.0,1.10),(1.-smoothstep(0.,.25,l))*.6); c=mix(vec3(l),c,1.05);
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(.41666))-.055,step(.0031308,c));
      float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*.016;
      gl_FragColor=vec4(c,1.);}`);
  /* 휴대폰: 계단 현상 완화(FXAA). PC는 MSAA로 처리 */
  const mAA=mk({t:{value:null},px:{value:new THREE.Vector2()}},`uniform sampler2D t;uniform vec2 px;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
    void main(){ vec3 m=texture2D(t,vUv).rgb; float a=L(texture2D(t,vUv+vec2(-.5,-.5)*px*2.).rgb),b=L(texture2D(t,vUv+vec2(.5,-.5)*px*2.).rgb),c=L(texture2D(t,vUv+vec2(-.5,.5)*px*2.).rgb),d=L(texture2D(t,vUv+vec2(.5,.5)*px*2.).rgb),e=L(m);
      float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d))); if(hi-lo<max(.035,hi*.11)){gl_FragColor=vec4(m,1.);return;}
      vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03125,.0078); dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+r),-8.,8.)*px;
      vec3 A=.5*(texture2D(t,vUv+dir*(1./3.-.5)).rgb+texture2D(t,vUv+dir*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(t,vUv-dir*.5).rgb+texture2D(t,vUv+dir*.5).rgb); float l=L(B); gl_FragColor=vec4(l<lo||l>hi?A:B,1.); }`);
  let W=1,H=1;
  function size(){ const p=renderer.getPixelRatio(); W=Math.round(innerWidth*p);H=Math.round(innerHeight*p); sceneRT.setSize(W,H);
    const s=_MOBILE?3:3, w=Math.ceil(W/s/Math.max(1,p*.75)),h=Math.ceil(H/s/Math.max(1,p*.75)); depthRT.setSize(w,h);shaftRT.setSize(w,h);shaftRT2.setSize(w,h);
    let a=W>>1,b=H>>1; for(let i=0;i<LV;i++){down[i].setSize(a,b);up[i].setSize(a,b);a=Math.max(2,a>>1);b=Math.max(2,b>>1);} mFin.uniforms.asp.value=W/H; if(ldrRT){ldrRT.setSize(W,H);mAA.uniforms.px.value.set(1/W,1/H);} }
  const api={shaft:1,size,exposure:mFin.uniforms.ex,render(){
    renderer.setRenderTarget(sceneRT); renderer.clear(); renderer.render(scene,camera);
    const sh=api.shaft>0&&spot.shadow.map;
    if(sh){
      scene.overrideMaterial=depthMat; camera.layers.set(1); const au=renderer.shadowMap.autoUpdate; const cc=new THREE.Color(); renderer.getClearColor(cc); renderer.setClearColor(0xffffff,1);
      renderer.setRenderTarget(depthRT); renderer.clear(); renderer.render(scene,camera);
      renderer.setClearColor(cc,1); camera.layers.set(0); scene.overrideMaterial=null;
      const u=mShaft.uniforms; u.tD.value=depthRT.texture;u.tS.value=spot.shadow.map.texture;u.sM.value.copy(spot.shadow.matrix);
      u.iVP.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert(); u.cP.value.copy(camera.position);
      spot.getWorldPosition(u.L.value); spot.target.getWorldPosition(u.D.value).sub(u.L.value).normalize();
      pass(mShaft,shaftRT); mBlur.uniforms.t.value=shaftRT.texture;mBlur.uniforms.d.value.set(1/shaftRT.width,0);pass(mBlur,shaftRT2);
      mBlur.uniforms.t.value=shaftRT2.texture;mBlur.uniforms.d.value.set(0,1/shaftRT.height);pass(mBlur,shaftRT);
    }
    let src=sceneRT.texture,sw=W,shh=H; for(let i=0;i<LV;i++){mDown.uniforms.t.value=src;mDown.uniforms.px.value.set(1/sw,1/shh);mDown.uniforms.th.value=i?0:1.15;pass(mDown,down[i]);src=down[i].texture;sw=down[i].width;shh=down[i].height;}
    let u=down[LV-1]; for(let i=LV-2;i>=0;i--){mUp.uniforms.t.value=u.texture;mUp.uniforms.b.value=down[i].texture;mUp.uniforms.px.value.set(1/u.width,1/u.height);pass(mUp,up[i]);u=up[i];}
    mFin.uniforms.t.value=sceneRT.texture;mFin.uniforms.tB.value=u.texture;mFin.uniforms.tS.value=shaftRT.texture;mFin.uniforms.uSh.value=sh?api.shaft:0; pass(mFin,ldrRT); if(ldrRT){mAA.uniforms.t.value=ldrRT.texture;pass(mAA,null);}
  }}; size(); return api; })();
/* 빛기둥 속을 떠다니는 먼지 */
const motes=(function(){ const n=_MOBILE?170:380,p=new Float32Array(n*3),s=new Float32Array(n*4); for(let i=0;i<n;i++){const y=Math.random(),r=Math.sqrt(Math.random())*1.9,a=Math.random()*6.283;p[i*3]=Math.cos(a)*r-y*1.1+.3;p[i*3+1]=-1.2+y*3.6;p[i*3+2]=Math.sin(a)*r+y*.7;s[i*4]=Math.random()*6.28;s[i*4+1]=.3+Math.random();s[i*4+2]=Math.pow(Math.random(),3.);s[i*4+3]=Math.random();}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('sd',new THREE.BufferAttribute(s,4));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uT:FX.uTime,uL:{value:SPOT_POS},uD:{value:new THREE.Vector3(0,-.1,0).sub(SPOT_POS).normalize()},pr:{value:innerHeight*renderer.getPixelRatio()}},
   vertexShader:`attribute vec4 sd;uniform float uT,pr;uniform vec3 uL,uD;varying float vA,vB;void main(){vec3 p=position;p+=vec3(sin(uT*.11*sd.y+sd.x),sin(uT*.07*sd.y+sd.x*2.),cos(uT*.09*sd.y+sd.x*1.7))*.28;
     vec3 v=p-uL;float cs=dot(normalize(v),uD);float lit=smoothstep(${Math.cos(SPOT_ANG*1.05).toFixed(4)},${Math.cos(SPOT_ANG*.6).toFixed(4)},cs);
     vec4 mv=modelViewMatrix*vec4(p,1.);float dz=abs(-mv.z-3.6);vB=smoothstep(.5,2.,dz);gl_PointSize=min(pr*.0036*(1.+2.6*sd.z+vB*3.)*3.4/max(.6,-mv.z),44.);
     vA=lit*(.35+.65*sin(uT*.6*sd.y+sd.x)*.5+.3)*mix(1.,.14,vB)*(.4+sd.w);gl_Position=projectionMatrix*mv;}`,
   fragmentShader:`varying float vA,vB;void main(){float d=length(gl_PointCoord-.5)*2.;float a=mix(exp(-d*d*4.5),smoothstep(1.,.8,d)*(.6+.4*d),vB)*vA;gl_FragColor=vec4(vec3(1.5,1.12,.70)*a,a);}`});
  const q=new THREE.Points(g,m);q.frustumCulled=false;rig.add(q);return q;})();

/* 기기가 버거워하면 화질을 한 단계씩 낮춰 끊김을 막음 */
const Q={lv:0,n:0,t:0,lock:_QS.has('hq'),tick(dt){ if(this.lock||document.hidden) return; this.t+=dt; this.n++; if(this.t<2.5) return; const fps=this.n/this.t; this.t=this.n=0;
  if(fps<27&&this.lv<4){ this.lv++; Post.shaft=this.lv>=2?0:1; renderer.setPixelRatio(Math.max(.75,_PR*[1,.82,.82,.66,.52][this.lv])); Post.size(); } }};
