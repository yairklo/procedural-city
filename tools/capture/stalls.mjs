// Per-frame times after load, with shader program count and draw calls: where do the long frames come from?
//   node tools/capture/stalls.mjs [quality=high] [http://127.0.0.1:5199]
// Prints every frame over 250 ms as: time | frame ms | shader programs | WebGL calls (count/ms).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel:'chrome', headless:true, args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--mute-audio'] });
const p = await b.newPage({ viewport:{width:1600,height:900} });
await p.addInitScript(()=>{ window.__f=[]; let l=performance.now(); const raf=requestAnimationFrame.bind(window);
 const P=WebGL2RenderingContext.prototype; window.__c={};
 for(const n of ['linkProgram','getProgramParameter','getProgramInfoLog','getShaderInfoLog','texImage2D','texSubImage2D','bufferData','drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced','readPixels','getError','clientWaitSync','generateMipmap','checkFramebufferStatus','getActiveUniform','getUniformLocation']){const o=P[n]; if(!o)continue; P[n]=function(...a){const t=performance.now(); const r=o.apply(this,a); const c=(window.__c[n]??=[0,0]); c[0]++; c[1]+=performance.now()-t; return r;};}
 const f=()=>{const n=performance.now(); const d=window.debug; window.__f.push([Math.round(n),Math.round(n-l),d?.renderer?.info.programs?.length??0,Object.entries(window.__c).filter(([k,v])=>v[1]>15).map(([k,v])=>k+':'+v[0]+'/'+Math.round(v[1])).join(' ')]); window.__c={}; l=n; raf(f)}; raf(f); });
await p.goto(`${process.argv[3]??'http://127.0.0.1:5199'}/?bench&${process.argv[2]??'quality=high'}`);
await p.waitForFunction(()=>window.debug?.player,null,{timeout:60000}); const t0=await p.evaluate(()=>performance.now());
await p.waitForTimeout(32000);
const f=await p.evaluate(()=>window.__f); console.log('player ready',Math.round(t0)); for(const r of f) if(r[1]>250) console.log(r.join(' | '));
await b.close();
