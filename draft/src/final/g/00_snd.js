const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
['gesturestart','gesturechange','gestureend'].forEach(ev=>
  document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));
/* touchmove는 스크롤 영역(수장고 목록·도감·도움말) 안에서는 허용, 그 외(3D 캔버스)만 차단 */
document.addEventListener('touchmove',e=>{
  if(e.target&&e.target.closest&&e.target.closest('.scroll,#helpPanel,.txt')) return;
  e.preventDefault();
},{passive:false});
document.addEventListener('dblclick',e=>e.preventDefault());

/* ---------- 사운드 (WebAudio 실시간 합성) ---------- */
const Snd=(function(){
  let ac=null, noiseBuf=null, cleanNode=null;
  function ctx(){
    if(!ac){
      ac=new (window.AudioContext||window.webkitAudioContext)();
      const len=ac.sampleRate*1.2, b=ac.createBuffer(1,len,ac.sampleRate), d=b.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
      noiseBuf=b;
    }
    if(ac.state==='suspended')ac.resume();
    return ac;
  }
  const PROF={
    blow:{type:'highpass',freq:2600,q:0.7,gain:0.16},
    brush:{type:'bandpass',freq:1500,q:1.1,gain:0.2},
    swab:{type:'bandpass',freq:2400,q:3.5,gain:0.16},
  };
  function ensureClean(tool){
    const a=ctx(), p=PROF[tool];
    if(cleanNode&&cleanNode.tool===tool)return cleanNode;
    stopClean();
    const src=a.createBufferSource(); src.buffer=noiseBuf; src.loop=true;
    const filt=a.createBiquadFilter(); filt.type=p.type; filt.frequency.value=p.freq; filt.Q.value=p.q;
    const g=a.createGain(); g.gain.value=0;
    src.connect(filt); filt.connect(g); g.connect(a.destination);
    src.start();
    cleanNode={src,filt,g,tool,base:p.gain};
    return cleanNode;
  }
  function keepClean(tool,intensity){
    const n=ensureClean(tool), a=ctx();
    const target=n.base*Math.min(1,0.3+intensity);
    n.g.gain.setTargetAtTime(target,a.currentTime,0.03);
    n.filt.frequency.setTargetAtTime(PROF[tool].freq*(0.85+Math.random()*0.35),a.currentTime,0.04);
  }
  function stopClean(){
    if(!cleanNode)return;
    const a=ac, n=cleanNode; cleanNode=null;
    try{n.g.gain.setTargetAtTime(0,a.currentTime,0.05);
      setTimeout(()=>{try{n.src.stop();}catch(e){}},180);}catch(e){}
  }
  function ping(freq,dur,type,vol){
    const a=ctx();
    const o=a.createOscillator(), g=a.createGain();
    o.type=type||'triangle'; o.frequency.value=freq;
    g.gain.value=0; o.connect(g); g.connect(a.destination);
    const t=a.currentTime;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol||0.14,t+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001,t+(dur||0.15));
    o.start(t); o.stop(t+(dur||0.15)+0.02);
  }
  /* ---- 잔잔한 배경 앰비언트(오음계 패드 + 저음 드론 + 리버브) ---- */
  let ambient=null, ambTimer=0, ambOn=false;
  const AMB_VOL=0.26;
  const SCALE=[261.63,293.66,329.63,392.00,440.00,523.25,587.33,659.25]; // C D E G A C D E (펜타토닉)
  function makeReverb(a){
    const len=(a.sampleRate*2.8)|0, ir=a.createBuffer(2,len,a.sampleRate);
    for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6);}
    const c=a.createConvolver(); c.buffer=ir; return c;
  }
  function pluck(a,dest,freq,vol,dur){                  // 가야금 — 카플러스-스트롱(줄 뜯는 물리모델)
    const N=Math.max(2,Math.round(a.sampleRate/freq));
    const buf=a.createBuffer(1,Math.max(1,(a.sampleRate*dur)|0),a.sampleRate), d=buf.getChannelData(0);
    const y=new Float32Array(N); for(let i=0;i<N;i++)y[i]=Math.random()*2-1;
    let idx=0, prev=0;
    for(let i=0;i<d.length;i++){ const c=y[idx]; d[i]=c; const o=(c+prev)*0.5*0.9965; y[idx]=o; prev=c; idx=(idx+1)%N; }
    const src=a.createBufferSource(); src.buffer=buf; const g=a.createGain(); g.gain.value=vol;
    const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=3400;
    src.connect(f); f.connect(g); g.connect(dest); const t=a.currentTime; src.start(t); src.stop(t+dur+0.05);
  }
  function startAmbient(){
    ambOn=true; if(ambient)return; const a=ctx();
    const master=a.createGain(); master.gain.value=0;
    const rev=makeReverb(a), revG=a.createGain(); revG.gain.value=0.3;
    master.connect(a.destination); master.connect(rev); rev.connect(revG); revG.connect(a.destination);
    const p1=a.createOscillator(),pg=a.createGain(),pf=a.createBiquadFilter();  // 따뜻한 상위 패드(저음 드론 제거 → 안 무섭게)
    p1.type='sine'; p1.frequency.value=261.63; pf.type='lowpass'; pf.frequency.value=680; pg.gain.value=0.018;
    p1.connect(pf); pf.connect(pg); pg.connect(master); p1.start();
    ambient={master,drone:[p1]};
    master.gain.setTargetAtTime(AMB_VOL,a.currentTime,2.0);
    const MEL=[392.00,440.00,523.25,587.33,659.25,783.99,880.00]; // G A C D E G A (밝은 오음계)
    let idx=2;
    (function step(){
      if(!ambient)return;
      idx=Math.max(0,Math.min(MEL.length-1, idx+((Math.random()*3)|0)-1));    // 살랑살랑 걷는 선율
      pluck(a,master,MEL[idx],0.34+Math.random()*0.1,1.6+Math.random()*0.7);
      if(Math.random()<0.55) pluck(a,master,MEL[Math.max(0,idx-2)],0.2,1.5);   // 3~5도 화음
      if(Math.random()<0.35) pluck(a,master,MEL[Math.min(MEL.length-1,idx+2)]*0.5,0.15,2.3); // 저음 받침
      ambTimer=setTimeout(step,700+Math.random()*750);                          // 더 빠르게
    })();
  }
  function stopAmbient(){
    ambOn=false; if(!ambient)return; const a=ac; clearTimeout(ambTimer);
    try{ambient.master.gain.setTargetAtTime(0,a.currentTime,1.0);}catch(e){}
    const amb=ambient; ambient=null;
    setTimeout(()=>{amb.drone.forEach(o=>{try{o.stop();}catch(e){}});},1400);
  }
  return {
    keepClean,stopClean,
    pop(){ping(300,0.12,'sine',0.16);},
    tap(){ping(720,0.07,'triangle',0.085);},                                   // UI 클릭음
    enter(){[523.25,659.25,783.99].forEach((f,i)=>setTimeout(()=>ping(f,0.4,'triangle',0.11),i*95));},  // 밝은 입장음
    win(){[523,659,784,1047].forEach((f,i)=>setTimeout(()=>ping(f,0.22,'triangle',0.13),i*110));},
    stamp(){ const a=ctx(), t=a.currentTime, o=a.createOscillator(), g=a.createGain(); o.type='sine'; o.frequency.setValueAtTime(130,t); o.frequency.exponentialRampToValueAtTime(48,t+.16); g.gain.setValueAtTime(.42,t); g.gain.exponentialRampToValueAtTime(.0001,t+.28); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+.3);
      const n=a.createBufferSource(), f=a.createBiquadFilter(), q=a.createGain(); n.buffer=noiseBuf; f.type='lowpass'; f.frequency.value=900; q.gain.setValueAtTime(.22,t); q.gain.exponentialRampToValueAtTime(.0001,t+.07); n.connect(f); f.connect(q); q.connect(a.destination); n.start(t); n.stop(t+.09); },   // 도장 찍는 소리
    resume(){ctx();},
    startAmbient,stopAmbient,
    toggleAmbient(){ if(ambOn)stopAmbient(); else startAmbient(); return ambOn; },
    isAmbient(){ return ambOn; },
  };
})();

