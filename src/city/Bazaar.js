import * as THREE from 'three';

// One mipmapped atlas for the whole city. Each 512px tile reserves 72px for
// the fascia. Canvas text keeps Hebrew and Arabic shaping in the browser.
export function bazaarAtlas() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d');
  const trades = [
    ['בית הקפה','COFFEE','#214e46'], ['مخبز القدس','BAKERY','#793426'],
    ['ספרי העיר','BOOKS','#23354c'], ['العطارة','SPICES','#774318'],
    ['כלי בית','CERAMICS','#214f69'], ['السوق','TEXTILES','#742744'],
    ['מאפיית האבן','BAKERY','#814523'], ['زهور','FLOWERS','#244e37'],
  ];
  function rect(x,y,w,h,color) {
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  }
  function oval(x,y,w,h,color) {
    c.beginPath();
    c.ellipse(x,y,w,h,0,0,Math.PI*2);
    c.fillStyle=color;
    c.fill();
  }
  const brass='#d7a758', iron='#191c20';
  for(let k=0;k<16;k++) {
    const [name,sub,paint]=trades[k%8];
    c.save();
    c.translate(k%4*512,Math.floor(k/4)*512);
    rect(0,0,512,512,iron);
    rect(4,4,504,64,paint);
    rect(8,8,496,2,brass);
    rect(8,62,496,2,brass);
    c.textAlign='center';
    c.fillStyle='#fff0c8';
    c.font='bold 42px Arial';
    c.fillText(name,317,49,284);
    c.font='bold 21px Georgia';
    c.fillText(sub,97,44,148);
    rect(179,20,2,32,brass);
    if(k>=8) {
      // Painted joinery, recessed panels, strap hinges and ring handles.
      rect(8,79,496,426,paint);
      for(const x of [14,260]) {
        for(const y of [93,248,376]){
          const h=y===93?144:118;
          rect(x,y,237,h,'#0006');
          rect(x+3,y+3,231,h-6,'#ffda9822');
          rect(x+11,y+10,215,h-19,paint);
          for(let j=0;j<7;j++) {
            rect(x+11+j*30,y+10,2,h-19,'#0005');
            rect(x+13+j*30,y+10,1,h-19,'#fff2');
          }
        }
        const right=x>200;
        for(const y of [253,454]){
          const start=right?380:10;
          rect(start,y,122,11,iron);
          for(let t=0;t<4;t++) oval(start+13+31*t,y+5,2,2,brass);
        }
        const handle=right?286:226;
        oval(handle,316,14,19,iron);
        oval(handle,326,12,13,brass);
        oval(handle,326,9,10,iron);
        oval(handle,312,5,5,brass);
      }
      rect(253,86,5,424,iron);
    } else {
      const light=c.createLinearGradient(0,90,0,490);
      light.addColorStop(0,'#301d17');
      light.addColorStop(.5,'#ad7243');
      light.addColorStop(1,'#362620');
      rect(10,81,492,418,light);
      const colors=['#c77926','#ebcf8f','#6e3224','#39777c','#af4327','#829456'];
      for(let row=0;row<4;row++){
        const y=270+row*62;
        for(let j=0;j<13;j++) {
          const x=26+j*38;
          const color=colors[(j*5+row*3+k)%6];
          const h=23+(j*17+row*7)%22;
          if(k===2 || k===5){
            rect(x-13,y-h,26,h,color);
            rect(x-9,y-h+5,17,3,brass);
          } else if(k===1 || k===6){
            oval(x,y-11,19,11,'#e6a452');
            for(let i=-1;i<=1;i++) oval(x+i*8,y-16,2,5,'#ffe1a3');
          } else {
            oval(x,y-h/2,16,h/2,color);
            rect(x-10,y-h-4,20,8,color);
            rect(x-14,y-h/2,28,3,'#ffe3b4');
            if(k===7) for(let i=-1;i<=1;i++) oval(x+8*i,y-h-9,7,8,'#ff8471');
          }
        }
        rect(10,y,492,10,'#40291c');
        rect(10,y,492,2,brass);
      }
      for(const x of [96,256,416]){
        rect(x-2,80,4,99,iron);
        oval(x,179,22,13,brass);
        oval(x,184,17,6,'#fffbd2');
        const glow=c.createRadialGradient(x,185,1,x,185,77);
        glow.addColorStop(0,'#fff4c4eb');
        glow.addColorStop(1,'#ffb43f00');
        rect(x-77,108,154,154,glow);
      }
      rect(192,212,128,300,iron);
      rect(201,222,110,276,'#42362c');
      rect(207,226,98,179,'#74604a');
      rect(216,331,5,56,brass);
      rect(0,207,512,8,iron);
      for(const x of [10,492]) rect(x,80,10,432,paint);
    }
    c.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Wall fittings on the piers between Old City arches. Same tangent basis
// as the facade shader, with the shop centre half a bay from the pier.
export function wallFittings(buildings, terrain) {
  const metal=[], panes=[], foliage=[], arches=[];
  for(const b of buildings){
    if(![2,3].includes(b.facade?.[2]) || b.heightAboveGround<3.6) continue;
    const ring=b.rings[0];
    let area=0;
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2)
      area+=ring[j]*ring[i+1]-ring[i]*ring[j+1];
    for(let i=0;i<ring.length;i+=2){
      const j=(i+2)%ring.length;
      const x=ring[i],z=ring[i+1],dx=ring[j]-x,dz=ring[j+1]-z;
      const len=Math.hypot(dx,dz);
      if(len<3) continue;
      const nx=dz/len*Math.sign(area),nz=-dx/len*Math.sign(area);
      const a=-nz*x+nx*z, end=a-nz*dx+nx*dz;
      const ry=Math.atan2(nx,nz);
      const lo=Math.min(a,end),hi=Math.max(a,end);
      // Long blank walls have a projecting coping and rainwater leaders.
      // Position them against the end of the wall, clear of the walking line.
      if (b.facade[2]===2 && len>5 && b.kind==='building') {
        const cornice=b.height-.38;
        for(const [dy,height,depth] of [[0,.18,.22],[-.09,.09,.13]]) {
          metal.push({x:x+dx*.5+nx*depth*.45,y:cornice+dy,z:z+dz*.5+nz*depth*.45,
            sx:len,sy:height,sz:depth,ry,color:0xdac7a8});
        }
        const px=x+dx*.65/len,pz=z+dz*.65/len;
        const floor=terrain.heightAt(px,pz);
        if(cornice>floor+.5){
          const pipe=(y,sy,sx,sz,color)=>metal.push({x:px+nx*.116,y,z:pz+nz*.116,sx,sy,sz,ry,color});
          pipe(floor+.09,cornice-floor-.09,.103,.105,0x675748);
          pipe(cornice-.33,.32,.24,.22,0x463e36);
          for(let y=floor+.26;y<cornice-.45;y+=1.65) pipe(y,.053,.159,.226,0x302e2a);
        }
      }
      if(b.facade[2]===3) for(let centre=(Math.ceil((lo+1.32)/3.2-.5)+.5)*3.2; centre<hi-1.32; centre+=3.2){
        const t=(centre-a)/(end-a);
        const px=x+dx*t,pz=z+dz*t;
        const y=shopLevel(terrain,px,pz,nx,nz,b);
        arches.push({x:px,y,z:pz,ry,sx:1,sy:1,sz:1,color:0xffffff});
      }
      for(let bay=Math.ceil((Math.min(a,end)+.65)/3.2);bay*3.2<Math.max(a,end)-.65;bay++){
        const t=(bay*3.2-a)/(end-a), px=x+dx*t,pz=z+dz*t;
        const ground=terrain.heightAt(px+nx*.55,pz+nz*.55);
        const base=Math.max(ground,b.facade[3]);
        if(base+3.1>b.facade[3]+b.heightAboveGround) continue;
        function part(list,u,y,d,sx,sy,sz,color){
          list.push({x:px+nx*d+nz*u,y:base+y,z:pz+nz*d-nx*u,sx,sy,sz,ry,color});
        }
        const iron=0x29282a;
        if(bay%3===0){
          part(metal,0,2.45,.05,.16,.54,.11,iron);
          part(metal,0,2.92,.31,.065,.06,.62,iron);
          part(metal,0,2.78,.54,.04,.15,.04,iron);
          part(metal,0,2.74,.54,.39,.06,.39,iron);
          part(metal,0,2.8,.54,.26,.055,.26,0x775034);
          part(metal,0,2.24,.54,.19,.07,.19,iron);
          part(metal,0,2.18,.54,.08,.06,.08,0x775034);
          part(metal,0,2.46,.54,.318,.025,.318,iron);
          part(metal,0,2.31,.54,.35,.07,.35,iron);
          part(panes,0,2.38,.54,.29,.36,.29,0xffdb8c);
          for(const s of [-1,1]) for(const f of [-1,1])
            part(metal,.145*s,2.38,.54+.145*f,.032,.36,.032,iron);
        } else if(bay%2===0 && b.facade[2]===3){
          part(metal,0,2.69,.16,.87,.23,.34,0x944b32);
          part(metal,0,2.87,.16,.94,.08,.39,0xbe754e);
          for(let k=0;k<7;k++){
            const h=.15+.18*Math.sin(bay+k*3.7);
            part(foliage,k*.125-.38,2.98+h*.24,.29,.13,.13+Math.abs(h)*.36,.14,k%2?0x547338:0x34502a);
            part(foliage,k*.125-.38,3.06+h*.24,.403,.072,.067,.071,k%2?0xc43959:0xff9982);
          }
        }
      }
    }
  }
  return {metal,panes,foliage,arches};
}

export function shopLevel(terrain,x,z,nx,nz,b) {
  return Math.min(b.height-3, Math.max(b.groundY,terrain.heightAt(x+nx*.45,z+nz*.45)+.055));
}

// Individual voussoirs, projecting keystone and alternating jamb blocks.
// The back is embedded in the facade, so only the exposed faces are drawn.
export function archGeometry() {
  const points=[],colors=[];
  function block(a,b,c,d,depth,tone){
    const color=new THREE.Color(0xe5cda8).multiplyScalar(tone);
    const front=[a,b,c,d].map(([x,y])=>[x,y,depth]);
    function quad(a,b,c,d){
      points.push(...a,...b,...c,...a,...c,...d);
      for(let i=0;i<6;i++) colors.push(color.r,color.g,color.b);
    }
    quad(...front);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad([...front[i].slice(0,2),-.015],[...front[j].slice(0,2),-.015],front[j],front[i]);
    }
  }
  for(let i=0;i<13;i++){
    const a=i*Math.PI/13+.004,b=(i+1)*Math.PI/13-.004;
    const p=(r,t)=>[r*Math.cos(t),1.5+r*Math.sin(t)];
    const radius=i===6?1.37:1.29;
    block(p(1.1,a),p(radius,a),p(radius,b),p(1.1,b),i===6?.155:.094,.79+.07*(i%4));
  }
  for(const x of [-1.29,1.1]) for(let i=0;i<5;i++){
    const y=i*.35-.25;
    block([x,y],[x+.19,y],[x+.19,y+.34],[x,y+.34],.095,.83+.07*(i%3));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}
