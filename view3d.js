'use strict';
// 3D view of the robot on the field. Plain WebGL, no libraries. Inches, field axes, Z up.
// Where things are in the model file. Its front is -Y and its left is +X. y is the middle of the four wheels.
// Its unit isn't exactly a millimeter: mm is the real size of one, from the wheel spacing in the CAD (288 mm there, 312.2 here).
const CAD={mm:.92257,x:174.35,y:314.25,turretY:366.3,rampY:111.6,rampZ:130.1,rampTurn:125};
// Which joint moves a piece, from its box [x0,y0,z0,x1,y1,z1] in the file's units and its color: 1 the turret, 2 the flower ramp, 0 the body.
function cadGroup(b,color){const cx=(b[0]+b[3])/2,cy=(b[1]+b[4])/2,pinion=Math.hypot(cx-243,cy-435)<25&&b[5]<300;
 return color==0xe4572e||b[2]>240&&b[4]<190?2:b[1]>=235&&!pinion&&(b[2]>=258||b[2]>=250&&b[5]>280&&Math.hypot(cx-CAD.x,cy-CAD.turretY)<60)?1:0}
async function loadCad(b64){
 const raw=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),json=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).json(),out=[[],[],[]],box=[];
 for(const piece of json){const V=[],I=[];let a=[0,0,0],c=0;for(let k=0;k<piece.points.length;k+=3){a=a.map((q,j)=>q+piece.points[k+j]);V.push(a)}for(const d of piece.corners)I.push(c+=d);
  for(const{matrix:m,color}of piece.copies){const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9],W=V.map(v=>[0,1,2].map(r=>{const w=(m[r]*v[0]+m[4+r]*v[1]+m[8+r]*v[2]+m[12+r])/10;b[r]=Math.min(b[r],w);b[3+r]=Math.max(b[3+r],w);return w}));
   const g=cadGroup(b,color),P=W.map(w=>[CAD.y-w[1],w[0]-CAD.x,w[2]].map(q=>q*CAD.mm/25.4)),rgb=[color>>16&255,color>>8&255,color&255].map(q=>q/255),o=out[g];box.push({b,g});
   for(let k=0;k<I.length;k+=3){const[p,q,r]=[P[I[k]],P[I[k+1]],P[I[k+2]]],u=q.map((x,j)=>x-p[j]),v=r.map((x,j)=>x-p[j]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;for(const s of[p,q,r])o.push(...s,n[0]/l,n[1]/l,n[2]/l,...rgb)}}}
 return{groups:out.map(o=>new Float32Array(o)),box}}
// 4x4 matrices, column by column.
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const shift=(x,y,z)=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);
const turnZ=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])};
const turnY=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])};
const around=(x,y,z,m)=>mul(shift(x,y,z),mul(m,shift(-x,-y,-z)));
// Returns null where WebGL is missing. draw({x,y,h,turret,ramp,flower}): inches and radians, turret 0 to the front, ramp 0 folded to 1 down, flower: is the ramp there.
function view3d(canvas){
 const gl=canvas.getContext('webgl',{antialias:true});if(!gl)return null;
 const prog=(v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,'precision highp float;'+f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.linkProgram(p);return p};
 const solid=prog('attribute vec3 p,n,c;uniform mat4 M,VP;varying vec3 w,N,C;void main(){vec4 q=M*vec4(p,1.);w=q.xyz;N=mat3(M)*n;C=c;gl_Position=VP*q;}',
  'uniform vec3 eye;varying vec3 w,N,C;void main(){vec3 n=normalize(N),e=normalize(eye-w);if(dot(n,e)<0.)n=-n;float d=.5+.2*n.z+.4*max(0.,dot(n,normalize(vec3(-.5,-.65,.9))));vec3 h=normalize(e+normalize(vec3(-.5,-.65,.9)));gl_FragColor=vec4(C*d+.12*pow(max(0.,dot(n,h)),30.),1.);}');
 const flat=prog('attribute vec3 p;uniform mat4 VP;varying vec2 t;void main(){t=vec2(p.x,-p.y)/152.+.5;gl_Position=VP*vec4(p,1.);}','uniform sampler2D s;varying vec2 t;void main(){gl_FragColor=vec4(texture2D(s,t).rgb,1.);}');
 const buf=a=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);return{b,n:a.length}};
 const floor=buf(new Float32Array([-73.6,-73.6,0,73.6,-73.6,0,73.6,73.6,0,-73.6,-73.6,0,73.6,73.6,0,-73.6,73.6,0])),tex=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([83,86,91,255]));
 let groups=null,state=null,floorKey='',cam={a:-125*Math.PI/180,e:32*Math.PI/180,d:62,follow:true},queued=0;
 const attr=(p,name,size,stride,off)=>{const l=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,stride,off)},U=(p,n)=>gl.getUniformLocation(p,n);
 function paint(){queued=0;const k=Math.min(2,window.devicePixelRatio||1),W=Math.round(canvas.clientWidth*k),H=Math.round(canvas.clientHeight*k);if(!W||!H||!state)return;if(canvas.width!=W||canvas.height!=H){canvas.width=W;canvas.height=H}
  const at=cam.follow?[state.x,state.y,8]:[0,0,0],ce=Math.cos(cam.e),z=[Math.cos(cam.a)*ce,Math.sin(cam.a)*ce,Math.sin(cam.e)],eye=at.map((q,i)=>q+z[i]*cam.d),x=[-Math.sin(cam.a),Math.cos(cam.a),0],y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]],dot=v=>-(v[0]*eye[0]+v[1]*eye[1]+v[2]*eye[2]);
  const f=1/Math.tan(.35),near=2,far=700,P=new Float32Array([f*H/W,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]),VP=mul(P,new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,dot(x),dot(y),dot(z),1]));
  gl.viewport(0,0,W,H);gl.clearColor(.17,.18,.19,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
  gl.useProgram(flat);gl.bindBuffer(gl.ARRAY_BUFFER,floor.b);attr(flat,'p',3,0,0);gl.uniformMatrix4fv(U(flat,'VP'),false,VP);gl.drawArrays(gl.TRIANGLES,0,6);
  if(!groups)return;gl.useProgram(solid);gl.uniformMatrix4fv(U(solid,'VP'),false,VP);gl.uniform3fv(U(solid,'eye'),eye);
  const body=mul(shift(state.x,state.y,0),turnZ(state.h)),mm=q=>q*CAD.mm/25.4,M=[body,mul(body,around(mm(CAD.y-CAD.turretY),0,0,turnZ(state.turret))),mul(body,around(mm(CAD.y-CAD.rampY),0,mm(CAD.rampZ),turnY(state.ramp*CAD.rampTurn*Math.PI/180)))];
  groups.forEach((g,i)=>{if(!g.n||i==2&&!state.flower)return;gl.bindBuffer(gl.ARRAY_BUFFER,g.b);attr(solid,'p',3,36,0);attr(solid,'n',3,36,12);attr(solid,'c',3,36,24);gl.uniformMatrix4fv(U(solid,'M'),false,M[i]);gl.drawArrays(gl.TRIANGLES,0,g.n/9)})}
 const ask=()=>{queued=queued||requestAnimationFrame(paint)};
 // Turn with one finger or the mouse, zoom with two fingers or the wheel.
 const zoom=k=>{cam.d=Math.max(20,Math.min(420,cam.d*k));ask()},down=new Map();
 canvas.addEventListener('pointerdown',e=>{down.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{const o=down.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY];
  if(down.size==1){cam.a-=(n[0]-o[0])*.008;cam.e=Math.max(.05,Math.min(1.55,cam.e+(n[1]-o[1])*.008));ask()}
  else{const q=[...down].find(([k])=>k!=e.pointerId)[1],l=p=>Math.hypot(p[0]-q[0],p[1]-q[1]);if(l(n)>5)zoom(l(o)/l(n))}down.set(e.pointerId,n)});
 for(const t of['pointerup','pointercancel'])canvas.addEventListener(t,e=>down.delete(e.pointerId));
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0012))},{passive:false});
 canvas.addEventListener('keydown',e=>{const k={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];if(k){cam.a+=k[0];cam.e=Math.max(.05,Math.min(1.55,cam.e+k[1]))}else if(e.key=='+'||e.key=='=')zoom(.9);else if(e.key=='-')zoom(1.1);else return;e.preventDefault();e.stopPropagation();ask()});
 new ResizeObserver(ask).observe(canvas);
 return{draw(s){state=s;ask()},follow(on){cam.follow=on;cam.d=on?62:235;ask()},model:async b64=>{const m=await loadCad(b64);groups=m.groups.map(buf);ask()},
  // Paints the flat field drawing, the same one as in 2D, on the floor.
  floor(svg){if(svg==floorKey)return;floorKey=svg;const im=new Image();im.onload=()=>{if(svg!=floorKey)return;const c=document.createElement('canvas');c.width=c.height=2048;c.getContext('2d').drawImage(im,0,0,2048,2048);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const x=gl.getExtension('EXT_texture_filter_anisotropic');if(x)gl.texParameterf(gl.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,8);ask()};
   im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-76 -76 152 152" width="2048" height="2048"><style>text{font:4px sans-serif;fill:#d6d9dd}</style>${svg}</svg>`)}}}
