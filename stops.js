'use strict';
// Finds every place the robot stands still between two drives, says why, and fixes it where that is possible.
const isMove=s=>s.type=='move',INSTANT=/^(collect|stopCollect|spin|spinOff|prep|flowerDown|flowerUp|intake|feed|stopOpen|stopClose)/;
const REVERSE=120; // past this angle a continuous drive would have to loop around
const startTan=(S,o,ti,i)=>{const s=S.trajs[ti].steps[i],p=i?o.ends[ti][i-1]:o.starts[ti],e=o.ends[ti][i];return KINDS[s.kind][1]=='spline'?p.tan:atan2(e.y-p.y,e.x-p.x)};
const endTan=(S,o,ti,i)=>{const s=S.trajs[ti].steps[i];return KINDS[s.kind][1]=='spline'?s.t*D:startTan(S,o,ti,i)};
function findStops(S,o){
 const out=[];let a=null,mid=[];
 S.trajs.forEach((t,ti)=>{if(!o.tt[ti][2])return;if(ti)mid.push({k:'tr',ti});
  t.steps.forEach((s,i)=>{
   if(isMove(s)){const b={ti,i};if(a)junction(a,b,mid);a=b;mid=[]}
   else mid.push({k:s.type,ti,i,s})});
  (t.after||[]).forEach((s,k)=>mid.push({k:'act',ti,after:k,s:{...s,mode:'stop'}}))});
 function junction(a,b,mid){
  const key=a.ti+'-'+a.i,split=o.split[key],stand=mid.filter(m=>m.k=='act'&&m.s.mode=='stop'),cross=mid.some(m=>m.k=='tr'),hold=mid.filter(m=>['wait','turn','turnTo'].includes(m.k));
  if(!split&&!stand.length&&!cross&&!hold.length)return;
  const p=o.ends[a.ti][a.i],long=stand.filter(m=>ACTS[m.s.act]?!INSTANT.test(m.s.act):+custom(S,m.s.act)?.time>0),e=endTan(S,o,a.ti,a.i),d=wantTan(S,o,a,b),turn=Math.round(abs(wrap(d-e))/D);
  const q={a,b,x:p.x,y:p.y,t:o.at[key]??0,trajs:a.ti!=b.ti,fix:false};
  const names=l=>l.map(m=>m.k=='act'?actLabel(S,m.s):m.k=='wait'?`המתנה ${num(m.s.sec)} שנ'`:'סיבוב במקום').join(', ');
  if(long.length||hold.length){q.need=true;q.why=`הרובוט עומד בגלל: ${names([...long,...hold])}.`;q.how='אם לא צריך לעמוד: מחק את זה, או הפעל בזמן נסיעה עם "+ מערכת" ו"אחרי זמן".'}
  else if((S.trajs[a.ti].br||'')!=(S.trajs[b.ti].br||'')){q.need=true;q.why='הרובוט עומד כדי להחליט לפי המצלמה בין מסלול A למסלול B.';q.how='כאן צריך לעמוד.'}
  else if(turn>REVERSE){q.need=true;q.why=`הרובוט מגיע בכיוון ${Math.round(e/D)}° ויוצא בכיוון ${Math.round(d/D)}°, כמעט הפוך.`;q.how='כדי להסתובב אחורה חייבים לעצור. לנסיעה רציפה צריך להזיז את הנקודות, כך שהרובוט יעבור דרך הנקודה ולא יחזור ממנה.'}
  else{const w=[],h=[];q.fix=true;
   if(q.trajs){w.push('כאן נגמר מסלול ומתחיל חדש. RoadRunner תמיד עוצר בסוף מסלול');h.push('חבר את שני המסלולים לאחד')}
   if(stand.length){w.push(`הפעולה ${names(stand)} מופעלת בעצירה`);h.push('הפעל אותה ב"אחרי זמן", עם 0 שניות')}
   if(split=='tan'||(q.trajs||stand.length)&&turn>0){w.push(`הרובוט מגיע בכיוון ${Math.round(e/D)}° ויוצא בכיוון ${Math.round(d/D)}°`);h.push('תן לשתי העקומות אותו כיוון בנקודה: כיוון ההגעה (tangent) שווה לכיוון היציאה, בלי setTangent ביניהן. קו ישר מחליפים בעקומה')}
   if(split=='head'){w.push('קצב הסיבוב של הרובוט קופץ בין שתי התנועות');h.push('החלף תנועה "עם סיבוב" ל"עם סיבוב חלק" (SplineHeading)')}
   q.why=w.join('. ')+'.';q.how=h.join('. ')+'.'}
  out.push(q)}
 return out}
// The direction the next drive wants. A stop inside a trajectory resets it to the robot's heading; without the stop it just continues.
const wantTan=(S,o,a,b)=>{const st=S.trajs[b.ti].steps;if(KINDS[st[b.i].kind][1]=='spline'&&a.ti==b.ti&&!st.slice(a.i+1,b.i).some(s=>s.type=='tangent'||s.type=='reversed'))return endTan(S,o,a.ti,a.i);return startTan(S,o,b.ti,b.i)};
const withHead=(kind,hm)=>Object.keys(KINDS).find(k=>KINDS[k][1]==KINDS[kind][1]&&KINDS[k][2]==hm);
// Returns a changed copy of S in which the robot drives through this stop, or null.
function fixStop(S,view,stop){
 const before=simulate(S,view),count=(s,o)=>findStops(s,o).filter(q=>!q.need).length,n0=count(S,before);
 const C=JSON.parse(JSON.stringify(S)),o=before,{a,b}=stop,ta=C.trajs[a.ti],tb=C.trajs[b.ti],A=ta.steps[a.i],B=tb.steps[b.i];
 const p=o.ends[a.ti][a.i],q=o.ends[b.ti][b.i],e=endTan(S,o,a.ti,a.i),d=wantTan(S,o,a,b),off=wrap(d-e),dg=r=>Math.round(wrap(r)/D),line=s=>KINDS[s.kind][1]!='spline';
 // Everything between the two drives moves with the robot: actions start as it passes the point.
 const mid=[];for(let t=a.ti;t<=b.ti;t++){if(!o.tt[t][2])continue;const T=C.trajs[t];T.steps.forEach((s,i)=>{if((t>a.ti||i>a.i)&&(t<b.ti||i<b.i)&&s.type=='act')mid.push(s.mode=='stop'?{...s,mode:'time',v:0}:s)});if(t<b.ti)(T.after||[]).forEach(s=>mid.push({type:'act',...s,mode:'time',v:0}))}
 const head=ta.steps.slice(0,a.i+1),tail=tb.steps.slice(b.i+1);
 const toSpline=(s,pt,t)=>{const hm=KINDS[s.kind][2];s.h=hm=='tan'||hm=='const'?dg(pt.h):s.h;s.kind={tan:'splineToConstantHeading',const:'splineToConstantHeading',lin:'splineToLinearHeading',spl:'splineToSplineHeading'}[hm];s.x=+(+pt.x).toFixed(3);s.y=+(+pt.y).toFixed(3);s.t=t};
 let lead=[];
 if(abs(off)>1e-6){
  const t=line(B)?dg(d):line(A)&&abs(off)<1e-3?dg(e):dg(e+off/2);
  if(line(A)){const at=startTan(S,o,a.ti,a.i),from=a.i?o.ends[a.ti][a.i-1]:o.starts[a.ti];if(abs(wrap(at-from.tan))>1e-6)lead=[{type:'tangent',deg:dg(at)}];toSpline(A,p,t)}else A.t=t;
  if(line(B))toSpline(B,q,dg(d))}
 ta.steps=[...head.slice(0,a.i),...lead,A,...mid,B,...tail];
 if(b.ti>a.ti){ta.after=tb.after;ta.par=tb.par;C.trajs=C.trajs.filter((_,t)=>!(t>a.ti&&t<=b.ti&&o.tt[t][2]))}
 const ai=a.i+lead.length,bi=ai+mid.length+1;
 for(let k=0;k<3;k++){const r=simulate(C,view);if(r.split[a.ti+'-'+ai]!='head')break;
  const x=ta.steps[ai],y=ta.steps[bi],hx=KINDS[x.kind][2],hy=KINDS[y.kind][2];
  if(hy=='lin')y.kind=withHead(y.kind,'spl');else if(hx=='lin')x.kind=withHead(x.kind,'spl');else if(hy!='spl'){y.h=dg(r.ends[a.ti][bi].h);y.kind=withHead(y.kind,'spl')}else break}
 const r=simulate(C,view);return Object.keys(r.err).length<=Object.keys(before.err).length&&count(C,r)<n0?C:null}
