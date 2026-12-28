'use strict';
// Reads a routine back from Java: a file this planner exported, or a MainAuto.java.
// Works on text: comments are removed, then each expression is split at its own brackets.
const J={
 strip:s=>s.replace(/"(?:\\.|[^"\\\n])*"|\/\*[^]*?\*\/|\/\/[^\n]*/g,m=>m[0]=='"'?m:' '),
 // Index just after the bracket that closes the one at i.
 close(s,i){let d=0;for(;i<s.length;i++){const c=s[i];if(c=='"'){i++;while(i<s.length&&s[i]!='"')i+=s[i]=='\\'?2:1}else if('([{'.includes(c))d++;else if(')]}'.includes(c)&&!--d)return i+1}throw Error('סוגר חסר בקובץ')},
 split(s,sep){const o=[];let a=0;for(let i=0;i<s.length;i++){if('([{"'.includes(s[i])){i=s[i]=='"'?s.indexOf('"',i+1):J.close(s,i)-1;if(i<0)throw Error('מירכאות לא סגורות בקובץ')}else if(s[i]==sep){o.push(s.slice(a,i).trim());a=i+1}}const l=s.slice(a).trim();if(l||o.length&&sep==',')o.push(l);return o},
 // "a.b(x).c(y)" -> [{n:'a'},{n:'b',args:[...]},{n:'c',args:[...]}]; "new T(x)" -> [{n:'T',isNew,args}]
 chain(s){s=s.trim();const o=[];let i=0,m=/^new\s+/.exec(s),isNew=!!m;if(m)i=m[0].length;while(i<s.length){m=/^\s*\.?\s*([A-Za-z_]\w*)\s*/.exec(s.slice(i));if(!m)return null;i+=m[0].length;const c={n:m[1]};if(s[i]=='('){const e=J.close(s,i);c.args=J.split(s.slice(i+1,e-1),',');i=e;if(isNew){c.isNew=true;isNew=false}}o.push(c);if(i<s.length&&!/^\s*\./.test(s.slice(i)))return null}return o},
 flat:s=>s.replace(/\s+/g,' ').replace(/ ?([().,{}]) ?/g,(m,c)=>c==','?', ':c).trim()};
function javaRoutines(text){
 const src=J.strip(text),methods={};
 for(const m of src.matchAll(/\bAction\s+(\w+)\s*\(([^)]*)\)\s*\{/g)){const b=m.index+m[0].length-1;methods[m[1]]={params:J.split(m[2],',').map(p=>p.split(/\s+/).pop()),body:src.slice(b+1,J.close(src,b)-1)}}
 return{src,methods,names:Object.keys(methods).filter(n=>!methods[n].params.length&&/actionBuilder\s*\(/.test(methods[n].body))}}
// Returns {S, notes}. keep = the open project, whose robot, times and known custom actions stay.
function fromJava(file,name,keep,title){
 const{src,methods}=file,consts={},notes=[],custom=JSON.parse(JSON.stringify(keep.custom||[]));let tracking=false,cond='garden';
 for(const m of src.matchAll(/\bstatic\s+(?:final\s+)?[\w<>]+\s+(\w+)\s*=\s*([^;]+);/g))consts[m[1]]=m[2];
 const no=m=>{throw Error(m)},short=s=>{s=J.flat(s);return s.length>60?s.slice(0,57)+'...':s};
 const scope=(body,params={})=>{const v={...params};let ret=null;for(const s of J.split(body,';')){let m=/^return\s+([^]+)$/.exec(s);if(m){ret=m[1];continue}m=/^(?:final\s+)?[\w<>.]+\s+(\w+)\s*=\s*([^]+)$/.exec(s);if(m)v[m[1]]={e:m[2],in:v};else if(s)no(`שורה שלא נתמכת בייבוא: ${short(s)}`)}return{v,ret}};
 // Numbers, Pose2d, Vector2d and constraints. env holds local variables.
 const val=(e,env)=>{e=e.trim();
  if(/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?[dDfF]?$/.test(e))return parseFloat(e);if(e=='null')return null;if(e=='true'||e=='false')return e=='true';
  if(e[0]=='('&&J.close(e,0)==e.length)return val(e.slice(1,-1),env);
  let d=0,at=-1,mul=-1;for(let i=0;i<e.length;i++){const c=e[i];if(c=='(')i=J.close(e,i)-1;else if('+-'.includes(c)&&/[\w).]\s*$/.test(e.slice(0,i)))at=i;else if('*/'.includes(c))mul=i}
  if(at<0)at=mul;if(at>0){const a=val(e.slice(0,at),env),b=val(e.slice(at+1),env);if(typeof a!='number'||typeof b!='number')no(`ביטוי שלא נתמך בייבוא: ${short(e)}`);return{'+':a+b,'-':a-b,'*':a*b,'/':a/b}[e[at]]}
  if(e[0]=='-')return-val(e.slice(1),env);
  const c=J.chain(e);if(!c)no(`ביטוי שלא נתמך בייבוא: ${short(e)}`);const[f,g]=c,A=()=>f.args.map(a=>val(a,env));
  if(f.isNew&&c.length==1){const a=A();if(f.n=='Pose2d')return a.length==2?{x:a[0].x,y:a[0].y,h:a[1]}:{x:a[0],y:a[1],h:a[2]};if(f.n=='Vector2d')return{x:a[0],y:a[1]};if(f.n=='TranslationalVelConstraint')return{vel:a[0]};if(f.n=='ProfileAccelConstraint'){if(abs(a[0]+a[1])>1e-6)notes.push('תאוצה ובלימה שונות באותו קטע: נלקחה התאוצה.');return{acc:a[1]}}}
  if(f.n=='Math'&&g){if(g.n=='PI')return Math.PI;if(g.n=='toRadians')return val(g.args[0],env)*D}
  if(!f.args){const l=env[f.n],k=l?val(l.e,l.in):f.n in consts?val(consts[f.n],{}):no(`לא מצאתי בקובץ את הערך של ${f.n}`);if(c.length==1)return k;if(c.length==2&&g.n=='position')return{x:k.x,y:k.y};if(c.length==2&&g.n=='heading')return k.h}
  no(`ביטוי שלא נתמך בייבוא: ${short(e)}`)};
 const N=(e,env)=>{const n=val(e,env);if(!isFinite(n)||typeof n!='number')no(`מספר לא תקין: ${short(e)}`);return+n.toFixed(4)},A=(e,env)=>{const n=val(e,env);if(typeof n!='number'||!isFinite(n))no(`זווית לא תקינה: ${short(e)}`);return+(n/D).toFixed(3)};
 const cells=s=>s.replace(/\bgardenSideCell\(\)/g,'forAlliance(Vision.Cell.RED_AUDIENCE)').replace(/\bloadingSideCell\(\)/g,'forAlliance(Vision.Cell.RED_FAR)');
 const pats=Object.entries(ACTS).map(([k,a])=>[k,new RegExp('^'+cells(J.flat(a[2]('ZZ'))).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace('ZZ','([^]+)')+'$')]);
 const wraps=(m,t)=>m&&m.params.length==1&&t.test(m.body);
 const action=(e,env)=>{const c=J.chain(e);if(c?.length==1&&!c[0].isNew&&c[0].args?.length==1&&wraps(methods[c[0].n],/\.isOnTarget\s*\(/))return action(c[0].args[0],env);
  const f=cells(J.flat(e));if(f=='robot.shootAction()')return{act:'shootRaw',p:1.5};
  for(const[k,r]of pats){const m=r.exec(f);if(m){if(!ACTS[k][3])return{act:k};let p;try{p=N(m[1],env)}catch{continue}return{act:k,p}}}
  let u=custom.find(q=>cells(J.flat(q.code))==f);if(!u){u={id:'i'+(custom.length+1)+Math.random().toString(36).slice(2,7),name:short(e),code:f,time:0};custom.push(u);notes.push(`פעולה שהמתכנן לא מכיר נוספה ל"פעולות נוספות": ${u.name}. קבע שם כמה זמן היא נמשכת.`)}return{act:u.id}};
 const builder=(e,env,seen=0)=>{ // -> {steps, from: pose or null}
  const c=J.chain(e);if(!c||seen>50)no(`מסלול שלא נתמך בייבוא: ${short(e)}`);let from=null,k;
  if(c[0].n=='robot'&&c[2]?.n=='actionBuilder'){from=val(c[2].args[0],env);k=3}else if(env[c[0].n])k=1;else no(`מסלול שלא נתמך בייבוא: ${short(e)}`);
  const steps=[];for(const q of c.slice(k)){const a=q.args||[];
   if(['build','endTrajectory','fresh'].includes(q.n))continue;const kind=q.n=='strafeTo'?'strafeToConstantHeading':q.n;
   if(Object.hasOwn(KINDS,kind)){const f=KINDS[kind][3],s={type:'move',kind,v:0,a:0};let i=0;
    if(f.startsWith('xy')){const p=val(a[i++],env);s.x=+p.x.toFixed(4);s.y=+p.y.toFixed(4);if(f=='xyht')s.h=+(p.h/D).toFixed(3)}else s[f[0]]=N(a[i++],env);
    if(f.includes('h')&&f!='xyht')s.h=A(a[i++],env);if(f.includes('t'))s.t=A(a[i++],env);
    for(;i<a.length;i++){const p=val(a[i],env);if(p?.vel)s.v=p.vel;else if(p?.acc)s.a=p.acc;else if(p!=null)no(`הגבלה שלא נתמכת בייבוא: ${short(a[i])}`)}steps.push(s)}
   else if(q.n=='setTangent')steps.push({type:'tangent',deg:A(a[0],env)});else if(q.n=='setReversed')steps.push({type:'reversed',on:val(a[0],env)});
   else if(q.n=='waitSeconds')steps.push({type:'wait',sec:N(a[0],env)});else if(q.n=='turn'||q.n=='turnTo')steps.push({type:q.n,deg:A(a[0],env)});
   else if(q.n=='stopAndAdd')steps.push({type:'act',...action(a[0],env),mode:'stop',v:0});
   else if(q.n=='afterTime'||q.n=='afterDisp')steps.push({type:'act',...action(a[1],env),mode:q.n=='afterTime'?'time':'disp',v:N(a[0],env)});
   else no(`פקודה שלא נתמכת בייבוא: .${q.n}(...)`)}
  return{steps,from}};
 const trajs=[];let br='',pend=[],start=null;
 const lastTr=()=>{const t=trajs.at(-1);return t&&(t.br||'')==br&&!pend.length?t:null},host=()=>{const t=TR('step'+(trajs.length+1),pend,[],br);pend=[];trajs.push(t);return t};
 const add=(acts,par)=>{let t=lastTr();if(!t){if(!par||acts.length<2){pend.push(...acts.map(a=>({type:'act',...a,mode:'stop',v:0})));return}t=host()}
  if(t.after.length&&(par&&acts.length>1||t.par))t=host();t.after.push(...acts);if(par&&acts.length>1)t.par=true};
 const drive=(n,b)=>{if(b.from){if(!start)start=b.from;else if(b.steps.some(s=>s.type=='move')&&!['tangent','reversed'].includes(b.steps.find(s=>s.type!='act')?.type))b.steps.unshift({type:'tangent',deg:+(b.from.h/D).toFixed(3)})}
  const t=TR(n||'traj'+(trajs.length+1),[...pend,...b.steps],[],br);pend=[];t.from=b.from;trajs.push(t)};
 let depth=0;const walk=(e,env,n)=>{if(++depth>400)no('הקוד מקונן מדי');
  const c=J.chain(e),f=c?.[0];
  if(f?.isNew&&c.length==1&&f.n=='SequentialAction')f.args.forEach(a=>a&&walk(a,env));
  else if(f?.isNew&&f.n=='ParallelAction'){if(f.args.some(a=>/actionBuilder|\.build\s*\(/.test(a)||env[a]))no('ParallelAction עם נסיעה בפנים לא נתמך בייבוא. במתכנן מפעילים מערכת בזמן נסיעה עם "אחרי זמן" או "אחרי מרחק".');add(f.args.map(a=>action(a,env)),true)}
  else if(f?.isNew&&f.n=='SleepAction'){const w={type:'wait',sec:N(f.args[0],env)},t=lastTr();if(!t)pend.push(w);else if(!t.after.length)t.steps.push(w);else host().steps.push(w)}
  else if(f?.isNew&&f.n=='IfAction'){if(br)no('פיצול בתוך פיצול לא נתמך בייבוא.');const g=cells(J.flat(f.args[0]));cond=/^\(\) ?-> ?robot\.vision\.sees\(forAlliance\(Vision\.Cell\.RED_(AUDIENCE|FAR)\)\)$/.exec(g)?.[1]=='AUDIENCE'?'garden':/RED_FAR\)\)$/.test(g)&&!/[|&!]/.test(g)?'loading':no(`תנאי פיצול שלא נתמך בייבוא: ${short(f.args[0])}`);
   if(pend.length||!trajs.length)host();for(const b of['A','B']){br=b;const k=trajs.length;walk(f.args[b=='A'?1:2],env);if(pend.length||trajs.length==k)host()}br='-'}
  else if(br=='-')no('יש קוד אחרי הפיצול. במתכנן כל מסלול ממשיך לבד אחרי הפיצול.');
  else if(c&&c.at(-1).n=='build'&&c.at(-1).args){const v=env[f.n];if(c.length==2&&v)drive(f.n,builder(v.e,v.in));else drive(n,builder(e,env))}
  else if(c?.length==1&&!f.args&&env[f.n])walk(env[f.n].e,env[f.n].in,f.n);
  else if(c?.length==1&&!f.isNew&&f.args&&wraps(methods[f.n],/\bturret\s*\.\s*update\s*\(/)){tracking=true;walk(f.args[0],env)}
  else if(c?.length==1&&!f.isNew&&f.args&&methods[f.n]&&!/^(shoot|prepareShot)$/.test(f.n)&&!wraps(methods[f.n],/\.isOnTarget\s*\(/)){const m=methods[f.n],s=scope(m.body,Object.fromEntries(m.params.map((p,i)=>[p,{e:f.args[i],in:env}])));if(!s.ret)no(`לא מצאתי return ב-${f.n}`);walk(s.ret,s.v)}
  else add([action(e,env)]);depth--};
 const m=methods[name],top=scope(m.body);if(!top.ret)no(`לא מצאתי return ב-${name}`);walk(top.ret,top.v);if(pend.length)host();
 if(!start)no('לא מצאתי נסיעה בקובץ.');
 const S={...base(title||name,cap(name),{x:+start.x.toFixed(4),y:+start.y.toFixed(4),h:+(start.h/D).toFixed(3)},trajs),robot:{...keep.robot,aim:tracking?'track':'fwd'},est:keep.est,alliance:keep.alliance,custom,cond};
 // The planner always continues from where the previous trajectory ended, so a different start in the file is reported.
 for(const v of trajs.some(t=>t.br)?['A','B']:['A']){const o=simulate(S,v);trajs.forEach((t,i)=>{if(t.from&&i&&o.tt[i][2]&&hypot(t.from.x-o.starts[i].x,t.from.y-o.starts[i].y)>.5){const q=`${t.name} מתחיל בקוד בנקודה אחרת מסוף המסלול שלפניו. המתכנן ממשיך מסוף המסלול.`;if(!notes.includes(q))notes.push(q)}})}
 trajs.forEach(t=>delete t.from);
 return{S,notes}}
