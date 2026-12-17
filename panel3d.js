'use strict';

window.RapidPanel = (() => {
 const PI = Math.PI;
 const profiles = {
  customer: {fabric:[47,116,192], skin:[211,147,111], hair:[56,35,32], trim:[233,214,182], gesture:1, tilt:.09, style:"long", sweep:.94},
  developer:{fabric:[167,67,67], skin:[173,113,78], hair:[42,28,31], trim:[241,179,118], gesture:-1, tilt:-.08, style:"short", sweep:1.30},
  builder:  {fabric:[53,137,102], skin:[226,173,132], hair:[97,57,35], trim:[210,230,162], gesture:1, tilt:.02, style:"side", sweep:1.12}
 };
 const box = {
  vertices:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
  faces:[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]]
 };
 const sphere = (() => {
  const vertices=[], faces=[], rings=10, slices=16;
  for(let row=0;row<=rings;row++){
   const phi=PI*row/rings;
   for(let col=0;col<slices;col++){
    const theta=2*PI*col/slices;
    vertices.push([Math.sin(phi)*Math.cos(theta),Math.cos(phi),Math.sin(phi)*Math.sin(theta)]);
   }
  }
  for(let row=0;row<rings;row++) for(let col=0;col<slices;col++){
   const a=row*slices+col,b=row*slices+(col+1)%slices;
   if(row===0)faces.push([a,b+slices,a+slices]);
   else if(row===rings-1)faces.push([a,b,a+slices]);
   else faces.push([a,b,b+slices,a+slices]);
  }
  return {vertices,faces};
 })();
 const dark = [17,24,38], ivory=[246,238,224];
 const add=(a,b)=>a.map((v,i)=>v+b[i]);
 const sub=(a,b)=>a.map((v,i)=>v-b[i]);
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=v=>{const length=Math.hypot(...v)||1;return v.map(x=>x/length);};
 function rotate([x,y,z],pitch,yaw,roll){
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  [x,z]=[x*cy+z*sy,z*cy-x*sy];
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  [y,z]=[y*cp-z*sp,y*sp+z*cp];
  const cr=Math.cos(roll),sr=Math.sin(roll);
  return [x*cr-y*sr,x*sr+y*cr,z];
 }
 function scene(canvas,profile,seconds,level,speaking,slight){
  const ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const room=ctx.createLinearGradient(0,0,0,h);
  room.addColorStop(0,'#162840');room.addColorStop(.72,'#223a56');room.addColorStop(1,'#101c2c');
  ctx.fillStyle=room;ctx.fillRect(0,0,w,h);
  const light=ctx.createRadialGradient(w*.5,h*.35,8,w*.5,h*.43,w*.58);
  light.addColorStop(0,'#b9d7ff28');light.addColorStop(1,'#b9d7ff00');
  ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#070c1866';ctx.beginPath();ctx.ellipse(w*.50,h*.91,w*.29,h*.043,0,0,2*PI);ctx.fill();

  const faces=[];
  const camera=[.1,1.61,8.7];
  const project=([x,y,z])=>{
   const scale=h*2.32/(camera[2]-z);
   return [w*.51+(x-camera[0])*scale,h*.51-(y-camera[1])*scale];
  };
  function mesh(shape,transform,color){
   const vertices=shape.vertices.map(transform);
   for(const ids of shape.faces){
    const points=ids.map(i=>vertices[i]);
    const middle=[0,0,0];
    for(const p of points)for(let i=0;i<3;i++)middle[i]+=p[i]/points.length;
    const normal=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
    if(dot(normal,sub(camera,middle))<=0)continue;
    const l=.47+.49*Math.max(0,dot(normal,[-.45,.68,.58]));
    faces.push({points:points.map(project), depth:middle[2], color:'rgb('+color.map(c=>Math.round(c*l)).join(',')+')'});
   }
  }
  function form(shape,position,size,color,parent=(p=>p),angles=[0,0,0]){
   mesh(shape,p=>parent(add(position,rotate(p.map((v,i)=>v*size[i]),...angles))),color);
  }
  const orb=(position,size,color,parent,angles)=>form(sphere,position,size,color,parent,angles);
  const cube=(position,size,color,parent,angles)=>form(box,position,size,color,parent,angles);
  function limb(start,end,radius,color,parent){
   const axis=unit(sub(end,start));
   const side=unit(cross(axis,Math.abs(axis[2])>.9?[1,0,0]:[0,0,1]));
   const depth=cross(side,axis);
   const middle=start.map((v,i)=>(v+end[i])/2);
   const length=Math.hypot(...sub(end,start))*.55;
   mesh(sphere,([x,y,z])=>parent(middle.map((v,i)=>v+side[i]*x*radius+axis[i]*y*length+depth[i]*z*radius)),color);
  }

  const chair=[54,68,89], base=[69,83,100];
  cube([0,1.33,-.39],[.76,.88,.14],chair);
  orb([0,2.10,-.35],[.78,.22,.19],base);
  cube([0,.63,.03],[.70,.10,.62],base);
  for(const x of [-.52,.52])for(const z of [-.32,.43])cube([x,.32,z],[.06,.30,.06],chair);
  for(const x of [-.35,.35]){
   limb([x,.80,.14],[x,.71,.83],.21,dark,p=>p);
   limb([x,.70,.83],[x,.19,.89],.16,dark,p=>p);
   orb([x,.16,1.02],[.19,.12,.27],[10,14,24]);
  }

  const activity=speaking?1:0;
  const breath=slight?0:Math.sin(seconds*2.0+profile.tilt*12)*.022;
  const beat=slight?0:Math.sin(seconds*6.2+profile.tilt*19)*.5+.5;
  const chest=p=>add([0,1.42,breath],rotate(p,.06-activity*.13,profile.tilt,0));
  orb([0,-.20,.04],[.58,.53,.34],profile.fabric,chest);
  orb([0,.02,.02],[.68,.43,.34],profile.fabric,chest);
  orb([0,.13,.289],[.25,.36,.08],profile.trim,chest);
  orb([0,.48,.05],[.22,.24,.20],profile.skin,chest);
  const head=p=>chest(add([0,.91,.11],rotate(p,slight?0:-activity*(.04+.10*beat),-profile.tilt*.5+(slight?0:Math.sin(seconds*2.1)*.10),slight?0:Math.sin(seconds*1.8)*.058)));
  if(profile.style==='long'){
   for(const side of [-1,1])orb([side*.35,-.19,-.18],[.22,.64,.24],profile.hair,head,[.09,0,side*.16]);
  }
  orb([0,.01,0],[profile.style==='short'?.53:.49,.57,.41],profile.skin,head);
  orb([0,.35,-.065],[.52,.29,.43],profile.hair,head,[0,0,profile.tilt]);
  orb([-.37,.31,.01],[.17,.29,.33],profile.hair,head,[0,0,-.22]);
  if(profile.style==='side')orb([.12,.39,.24],[.31,.12,.21],profile.hair,head,[.07,.27,-.36]);
  for(const side of [-1,1]){
   orb([side*.48,-.005,.015],[.095,.15,.10],profile.skin,head);
   const blink=slight?1:((seconds+profile.tilt*15)%4.2<.12? .12:1);
   orb([side*.174,.084,.358],[.100,.050*blink,.052],ivory,head);
   orb([side*.174+.015,.083,.399],[.042,.044*blink,.025],dark,head);
   orb([side*.173,.207+beat*.036*activity,.343],[.112,.026,.035],profile.hair,head,[0,0,-side*.12]);
  }
  orb([0,-.008,.388],[.059,.10,.089],profile.skin,head);
  const open=.020+level*.118;
  orb([0,-.187-level*.026,.364],[.133-open*.12,open,.036],[65,27,37],head);
  if(level>.35)orb([0,-.178+open*.28,.393],[.087,.021,.012],ivory,head);

  for(const side of [-1,1]){
   const emphasis=side===profile.gesture?1:.35;
   const progress=slight?0:activity*emphasis*(.53+beat*.47);
   const shoulder=[side*.55,.12,.02];
   const elbow=[side*(.66+progress*.15),-.38+progress*.12,.23+progress*.14];
   const palm=[side*(.39+progress*.47),-.58+progress*(profile.gesture===side?profile.sweep:.70),.75+progress*.10];
   limb(shoulder,elbow,.15,profile.fabric,chest);
   limb(elbow,palm,.12,profile.fabric,chest);
   orb(palm,[.11,.14,.095],profile.skin,chest,[0,side*.17,side*(.17+progress*.55)]);
   if(progress>.25){
    for(let j=0;j<4;j++){
     const finger=palm.map((v,i)=>v+[side*(j-1.5)*.041,.12+Math.sin(j*PI/3)*.034,.025][i]);
     orb(finger,[.029,.082,.035],profile.skin,chest,[0,0,-side*(.20+j*.06)]);
    }
   }
  }

  faces.sort((a,b)=>a.depth-b.depth);
  for(const face of faces){
   ctx.beginPath();face.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
   ctx.fillStyle=ctx.strokeStyle=face.color;ctx.lineWidth=.8;ctx.fill();ctx.stroke();
  }
 }
 let frame=0;
 let readLevel=null;
 function mount(panel){
  cancelAnimationFrame(frame);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const actors=[...panel.querySelectorAll('canvas[data-avatar]')].map(canvas=>({
   canvas,profile:profiles[canvas.dataset.avatar],card:canvas.closest('.person')
  }));
  let previous=0;
  function update(stamp){
   if(!panel.isConnected)return;
   if(stamp-previous>30){
    previous=stamp;
    for(const {canvas,profile,card} of actors){
     const speaking=card.classList.contains('speaking');
     if(!speaking && stamp%180>=36 && canvas.dataset.painted==='true')continue;
     canvas.dataset.painted='true';
     const fallback=.23+.53*Math.abs(Math.sin(stamp*.014)+.17*Math.sin(stamp*.037));
     const level=speaking? (readLevel?readLevel():Math.min(1,fallback)):0;
     scene(canvas,profile,stamp/1000,level,speaking,reduced.matches);
    }
   }
   frame=requestAnimationFrame(update);
  }
  frame=requestAnimationFrame(update);
 }
 return {mount,setVoiceLevel:get=>{readLevel=get;}};
})();
