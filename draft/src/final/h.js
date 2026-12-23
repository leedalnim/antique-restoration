// 공용 하네스: CDN은 로컬로 라우팅, 저장소는 정적 서빙
const {chromium}=require('/opt/node-tools/node_modules/playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.env.ROOT||'/home/user/antique-restoration', T=__dirname;
const mime={'.html':'text/html','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.json':'application/json','.glb':'model/gltf-binary'};
exports.open=async(opt={})=>{
  const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
    fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){r.writeHead(404);r.end();return;}r.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});r.end(d);});});
  await new Promise(r=>srv.listen(0,r));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const ctx=await b.newContext({viewport:opt.vp||{width:1280,height:800},deviceScaleFactor:opt.dpr||1,hasTouch:!!opt.touch,isMobile:!!opt.touch,serviceWorkers:'block'});
  if(opt.save)await ctx.addInitScript(s=>{if(!localStorage.arGame_v1)localStorage.setItem('arGame_v1',JSON.stringify(s))},opt.save); const page=await ctx.newPage(); const errs=[];
  page.on('pageerror',e=>errs.push('PE '+e.message)); page.on('console',m=>{if(m.type()==='error'||/THREE|shader/i.test(m.text()))errs.push(m.text().slice(0,900));});
  await page.route(u=>!u.href.startsWith('http://127.0.0.1'),rt=>{const u=rt.request().url();let f=null;
    if(u.includes('three.js/r128'))f='node_modules/three/build/three.min.js'; else {const m=u.match(/three@0\.128\.0\/(.*)$/); if(m)f='node_modules/three/'+m[1]; else if(u.includes('MapoGolden'))f='node_modules/@noonnu/mapo-golden-pier/fonts/mapogoldenpier-normal.woff'; else if(u.includes('ChusaLove'))f='node_modules/@noonnu/chusa-love/fonts/chusalove-400.woff2';}
    const fp=f&&path.join(T,f); if(fp&&fs.existsSync(fp))rt.fulfill({path:fp,headers:{'access-control-allow-origin':'*'}}); else rt.abort();});
  await page.goto(`http://127.0.0.1:${srv.address().port}/?hq`); 
  await page.waitForFunction(()=>window.__play&&!document.querySelector('#startBtn').disabled,{timeout:60000});
  return {page,errs,close:async()=>{await b.close();srv.close();}};
};
exports.play=async(page,id)=>{await page.evaluate(i=>{__play(i)},id);await page.waitForFunction(i=>curArtifact===i&&active&&document.body.classList.contains('ingame'),id,{timeout:60000});};
