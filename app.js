'use strict';
{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const COL=['#ff7a3d','#4cc3ff','#ffd84a','#ff86d0','#a9e34b','#c3a6ff','#3fe0c5','#ffb3a1','#f5f5f5','#5fd068','#e05cff','#d9a066'],
 COLN=['כתום','תכלת','צהוב','ורוד','ירוק בהיר','סגול בהיר','טורקיז','אפרסק','לבן','ירוק','סגול','חום'],
 col=i=>/^#[0-9a-f]{6}$/i.test(S.trajs[i]?.color)?S.trajs[i].color:COL[i%COL.length],KEY='biobuzz-planner-v2';
const MODES={stop:'עצור והפעל',time:'אחרי זמן (שניות)',disp:"אחרי מרחק (אינץ')"};
const TOOLS={sel:'בחירה וגרירה',add:'הוסף נקודה',pen:'ציור חופשי'};
const FKEY='biobuzz-files';let files={};try{files=JSON.parse(localStorage.getItem(FKEY))||{}}catch{}
let stops=[],result='',shown='',S,sim,ui={tab:'path',tool:'add',kind:'splineToConstantHeading',view:'main',br:'A',t:0,i:-1,snap:true},past=[],future=[],T=0,playing=0,stroke=null,drag=null;
// Projects saved while the size was still the 18 by 18 placeholder get the robot's real size.
const sized=o=>{const r=o.robot;if(r.front==null&&r.l==18&&r.w==18)Object.assign(r,{l:17.9,w:12.7,front:10.2});
 // Saved before the ramp setting existed: also move the old braking and turret defaults to the new robot code's.
 if(r.flower==null){r.flower=false;if(r.dec==30)r.dec=50;if(o.est.turret==null||o.est.turret==196)o.est.turret=391}return o};
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
const okAct=(o,a)=>ACTS[a.act]||o.custom.some(c=>c.id==a.act);
const valid=o=>{try{if(o?.v!=2||!o.start||!o.robot||!o.est||!o.opts||!Array.isArray(o.custom)||!o.trajs?.length||o.trajs[0].br)return false;
 return o.trajs.every(t=>['','A','B'].includes(t.br||'')&&(t.after||[]).every(a=>okAct(o,a))&&t.steps.every(s=>s.type=='act'?okAct(o,s)&&MODES[s.mode]:['wait','turn','turnTo','tangent','reversed'].includes(s.type)||s.type=='move'&&KINDS[s.kind]))&&o.custom.every(c=>typeof c.code=='string')&&(simulate(o),gen(o),true)}catch{return false}};
// Pasted project text: ignores anything around the JSON, and forces every number field to be a number.
const NUMS=new Set('front x y h t v a p sec deg w l vel acc dec av aa track lat spin stop cell turret time'.split(' '));
const parse=text=>{try{const o=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1),(k,v)=>NUMS.has(k)&&typeof v!='object'?(isFinite(v)?+v:0):v);return o.custom.every(c=>/^\w+$/.test(c.id))&&valid(o)?o:null}catch{return null}};
const adopt=o=>{if(playing)stop();S=sized(o);ui.br='A';ui.tab='path';pick(0,-1);T=0};
// In Claude the page may only save through this capability; opened as a plain file it uses a normal download.
const dl=window.claude?.use?window.claude.use('downloads').catch(()=>null):null;
const note=(m,bad)=>{$('fmsg').textContent=m;$('fmsg').className='note'+(bad?' bad':'')};
const uid=()=>'i'+Math.random().toString(36).slice(2,9);
const cur=()=>JSON.stringify(S);
let saved;
const commit=()=>{const c=cur();if(c==saved)return;past.push(saved);if(past.length>200)past.shift();future=[];saved=c;try{localStorage.setItem(KEY,c)}catch{}buttons()};
const travel=(a,b)=>{if(!a.length)return;b.push(saved);saved=a.pop();S=JSON.parse(saved);try{localStorage.setItem(KEY,saved)}catch{}fix();all()};
const fix=()=>{ui.t=min(ui.t,S.trajs.length-1);ui.i=min(ui.i,S.trajs[ui.t].steps.length-1)};
const buttons=()=>{$('undo').disabled=!past.length;$('redo').disabled=!future.length};
const pos=()=>ui.i<0?sim.starts[ui.t]:sim.ends[ui.t][ui.i];
const deg=r=>Math.round(wrap(r)/D),grid=v=>ui.snap?Math.round(v):Math.round(v*10)/10,clamp=v=>max(-72,min(72,v));
const pick=(t,i)=>{if(i<0)ui.col=null;ui.t=t;ui.i=i;const b=S.trajs[t].br;if(b&&b!=ui.br){ui.br=b;T=0}};
const insert=(...st)=>{S.trajs[ui.t].steps.splice(ui.i+1,0,...st);ui.i+=st.length};

/* field */
const pt=(x,y)=>x.toFixed(2)+','+(-y).toFixed(2);
// The robot's position is the middle of its four wheels, which isn't the middle of its length: the intake sticks out in front.
const front=R=>R.front??R.l/2;
const robotAt=(x,y,h,a)=>{const R=S.robot,f=front(R);return`<g transform="translate(${x} ${-y}) rotate(${-h/D})" ${a}><rect x="${f-R.l}" y="${-R.w/2}" width="${R.l}" height="${R.w}" rx="1.4"/><path d="M${f-4} -3L${f-.8} 0L${f-4} 3" fill="none"/></g>`};
let gridSvg='<rect x="-72" y="-72" width="144" height="144" fill="#53565b"/>';
for(let i=-72;i<=72;i+=24)gridSvg+=`<path d="M${i} -72V72M-72 ${i}H72" stroke="#6b6f75" stroke-width=".5"/>`;
const box=(x,y,w,h,c,o,t)=>`<rect x="${x}" y="${-y-h}" width="${w}" height="${h}" fill="${c}" fill-opacity="${o}" stroke="${c}" stroke-width="1"/>`+(t?`<text x="${x+w/2}" y="${-y-h/2+1}" text-anchor="middle" style="font-size:3px;fill:#fff">${t}</text>`:'');
// Positions follow the diagram in MeepMeep PR #24, rotated 180 degrees so our alliance is at the bottom.
const arena=()=>{const us=S.alliance=='BLUE'?'#4a7dff':'#ff4b4b',op=S.alliance=='BLUE'?'#ff4b4b':'#4a7dff',half=(k,c,n)=>{const g=n?1:-1,b=(x,y,w,h,o,t)=>g>0?box(x,y,w,h,c,o,t):box(-x-w,-y-h,w,h,c,o,t);
  return b(-48,-72,24,10.7,.3,n?'LOADING':'')+b(-22.2,-22.4,44.4,20.2,.22)+b(70.6,-72,1.4,23,1)+(n?`<text x="68" y="60" text-anchor="end" style="font-size:3px;fill:#fff">GARDEN</text>`:'')+[-CELL[0],CELL[0]].map(x=>`<circle cx="${x}" cy="${-CELL[1]*g}" r="3" fill="${c}" fill-opacity=".75" stroke="#fff" stroke-width=".5"/>`).join('')};
 return '<rect x="-21.2" y="-24.8" width="42.4" height="49.6" fill="none" stroke="#1d1f21" stroke-width=".9"/>'+half(0,op,false)+half(0,us,true)+[[23.5,-69.3],[-69.3,-23.6],[69.3,23.6],[-23.5,69.3]].map(f=>`<circle cx="${f[0]}" cy="${-f[1]}" r="2.8" fill="#f2c14b" stroke="#1d1f21" stroke-width=".6"><title>FLOWER</title></circle>`).join('')+`<text x="${S.alliance=='BLUE'?-63:56}" y="-3" style="font-size:3px">קהל</text>`};
gridSvg+='<path d="M0 -72V72M-72 0H72" stroke="#8d9299" stroke-width=".6"/><rect x="-72.8" y="-72.8" width="145.6" height="145.6" fill="none" stroke="#1d1f21" stroke-width="1.6"/><text x="66" y="-1.6">X</text><text x="1.6" y="-67">Y</text>'+[-48,-24,24,48].map(v=>`<text x="${v+.8}" y="4.6" style="font-size:3.2px">${v}</text><text x=".8" y="${-v-.8}" style="font-size:3.2px">${v}</text>`).join('');
const handle=(x,y,a,k,c)=>{const d=max(abs(x+cos(a)*15),abs(y+sin(a)*15))>74?9:15,X=x+cos(a)*d,Y=y+sin(a)*d;return`<path d="M${pt(x,y)}L${pt(X,Y)}" stroke="${c}" stroke-width=".6" stroke-dasharray="1.4 1"/>`+(k=='t'?`<rect class="h" data-h="t" x="-2.1" y="-2.1" width="4.2" height="4.2" transform="translate(${X} ${-Y}) rotate(45)" fill="${c}" stroke="#111" stroke-width=".5"/>`:`<circle class="h" data-h="h" cx="${X}" cy="${-Y}" r="2.4" fill="${c}" stroke="#111" stroke-width=".5"/>`)+`<circle class="h" data-h="${k}" cx="${X}" cy="${-Y}" r="5" fill="transparent"/>`};
function ground(){
 let o=gridSvg+arena();
 sim.draw.forEach(d=>o+=`<polyline ${sim.tt[d.ti][2]?'':'stroke-dasharray="2 2"'} points="${d.pts.map(p=>pt(...p)).join(' ')}" fill="none" stroke="${col(d.ti)}" stroke-width="${d.ti==ui.t?1.5:1}" stroke-linecap="round" stroke-linejoin="round" ${d.ti==ui.t?'':'opacity=".7"'}/>`);
 sim.ev.forEach(e=>{const p=sim.pose(e.t0);o+=`<circle cx="${p[0]}" cy="${-p[1]}" r="1.1" fill="#fff" stroke="#111" stroke-width=".4"><title>${esc(e.name)}</title></circle>`});
 return o}
function field(){
 let o=ground();
 S.trajs.forEach((t,ti)=>t.steps.forEach((s,i)=>{if(s.type!='move'||!sim.tt[ti][2])return;const e=sim.ends[ti][i],on=ti==ui.t&&i==ui.i;o+=`<circle class="h" data-t="${ti}" data-i="${i}" cx="${e.x}" cy="${-e.y}" r="${on?2.8:2}" fill="${on?'#fff':col(ti)}" stroke="#111" stroke-width=".5"/><circle class="h" data-t="${ti}" data-i="${i}" cx="${e.x}" cy="${-e.y}" r="4" fill="transparent"/>`}));
 stops.filter(q=>q.fix).forEach(q=>o+=`<rect x="${q.x-3.6}" y="${-q.y-3.6}" width="7.2" height="7.2" fill="none" stroke="#ff4b4b" stroke-width="1.2" pointer-events="none"><title>עצירה שאפשר לבטל</title></rect>`);
 const b=S.start,so=ui.t==0&&ui.i<0;
 o+=robotAt(b.x,b.y,b.h*D,'fill="none" stroke="#fff" stroke-width=".6" stroke-dasharray="2 1.2"')+`<circle class="h" data-t="0" data-i="-1" cx="${b.x}" cy="${-b.y}" r="3" fill="${so?'#fff':'#111'}" stroke="#fff" stroke-width=".7"/>`;
 if(so)o+=handle(b.x,b.y,b.h*D,'h','#fff');
 const s=S.trajs[ui.t].steps[ui.i];
 if(s?.type=='move'){const f=KINDS[s.kind][3],e=pos();o+=robotAt(e.x,e.y,e.h,'fill="none" stroke="#fff" stroke-width=".5"');if(f.includes('h'))o+=handle(e.x,e.y,s.h*D,'h','#fff');if(f.includes('t'))o+=handle(e.x,e.y,s.t*D,'t',col(ui.t))}
 $('field').innerHTML=o+'<g id="bot"></g><polyline id="ink" fill="none" stroke="#fff" stroke-width="1" pointer-events="none"/>';
 $('field').setAttribute('class',ui.tool);if(ui.d3)V3?.floor(ground());bot()}
// 3D view: built the first time it is opened. Without the model file the button stays hidden.
let V3=null;
const has3d=typeof ROBOT_MODEL=='string'&&typeof view3d=='function';
function show3d(){if(ui.d3&&!has3d)ui.d3=false;if(ui.d3&&!V3){try{V3=view3d($('cad'))}catch{}if(!V3){ui.d3=false;note('הדפדפן הזה לא תומך בתצוגת 3D.',1)}else{V3.floor(ground());V3.follow(!ui.wide);V3.model(ROBOT_MODEL).catch(()=>note('לא הצלחתי לטעון את מודל הרובוט.',1))}}
 $('field').toggleAttribute('hidden',!!ui.d3);$('cadbox').hidden=!ui.d3;$('d3').hidden=!has3d;$('d3').textContent=ui.d3?'תצוגת 2D':'תצוגת 3D';$('wide').textContent=ui.wide?'התקרב לרובוט':'הצג את כל המגרש'}
// The ramp servo moves in about 0.4 s: 0 is folded, 1 is down.
const rampAt=t=>{if(!S.robot.flower)return 0;let v=0,to=0,t0=-9;for(const e of [...sim.ev].filter(e=>/^flower(Down|Up)$/.test(e.act)&&e.t0<=t).sort((a,b)=>a.t0-b.t0)){v+=(to-v)*min(1,(e.t0-t0)/.4);to=+(e.act=='flowerDown');t0=e.t0}return v+(to-v)*min(1,(t-t0)/.4)};
function bot(){const p=sim.pose(T),k=sim.tt.findIndex(t=>t[2]&&T<=t[1]+1e-6),n=k<0?0:k,m=mech(T),R=S.robot,tu=aim(p),ta=sim.turret(T),hit=abs(wrap((ta-tu.ang)*D))<=8*D,td=p[2]+ta*D;
 $('bot').innerHTML=robotAt(p[0],p[1],p[2],`fill="${col(n)}" fill-opacity=".45" stroke="#fff" stroke-width=".8" pointer-events="none"`)+`<g pointer-events="none" transform="translate(${p[0]} ${-p[1]}) rotate(${-p[2]/D})">${m.ramp?`<rect x="${front(R)}" y="-3" width="3.5" height="6" fill="#f2c14b" stroke="#111" stroke-width=".4"/>`:''}${m.intake>0?`<rect x="${front(R)-1.6}" y="${-R.w/2+1}" width="1.6" height="${R.w-2}" fill="#8df0a0"/>`:''}</g>`+`<g pointer-events="none"><circle cx="${tu.x}" cy="${-tu.y}" r="3.6" fill="#1d1f21" stroke="#fff" stroke-width=".6"/><path d="M${pt(tu.x,tu.y)}L${pt(tu.x+cos(td)*6.5,tu.y+sin(td)*6.5)}" stroke="#f2c14b" stroke-width="2"/></g>`+(m.shoot?`<path pointer-events="none" d="M${pt(tu.x+cos(td)*7,tu.y+sin(td)*7)}L${hit?pt(tu.cx,CELL[1]):pt(tu.x+cos(td)*30,tu.y+sin(td)*30)}" stroke="${hit?'#f2c14b':'#ff4b4b'}" stroke-width="1.2" stroke-dasharray=".1 3" stroke-linecap="round"/>`:'');
 if(ui.d3)V3?.draw({x:p[0],y:p[1],h:p[2],turret:ta*D,ramp:rampAt(T),flower:!!S.robot.flower});
 $('time').textContent=T.toFixed(1)+' / '+sim.total.toFixed(1)+'s';$('scrub').value=sim.total?T/sim.total*1000:0;
 const a=[m.shoot?'יורה':m.spin?'שוטר מסתובב':'',m.intake>0?'אוסף':m.intake<0?'איסוף אחורה':'',m.ramp?'רמפה למטה':'',...sim.ev.filter(e=>/^see|^ready/.test(e.act)&&T>=e.t0&&T<e.t0+e.dur).map(e=>e.name),...sim.ev.filter(e=>!ACTS[e.act]&&T>=e.t0&&T<=e.t0+max(.25,e.dur)).map(e=>e.name)].filter(Boolean);
 $('now').textContent=a.join(' · ')}
// Mechanism state at time t, following the order the events start.
function mech(t){const m={spin:0,intake:0,ramp:0,shoot:0};for(const e of [...sim.ev].sort((a,b)=>a.t0-b.t0)){if(e.t0>t)break;const a=e.act;
 if(a=='spin'||a=='prep'||isShot(a))m.spin=1;if(a=='spinOff')m.spin=0;if(a=='collect'||a=='intakeOn')m.intake=1;if(a=='stopCollect'||a=='intakeOff')m.intake=0;if(a=='intakeRev')m.intake=-1;if(a=='flowerDown')m.ramp=+!!S.robot.flower;if(a=='flowerUp')m.ramp=0;
 if(isShot(a)&&!e.skip&&t<e.t0+e.dur&&t>=e.t0+e.dur-(e.p??1.5))m.shoot=1}return m}
function timeline(){const W=sim.total||1;$('tl').innerHTML=sim.tt.map((t,i)=>!t[2]?'':`<i style="left:${t[0]/W*100}%;width:${(t[1]-t[0])/W*100}%;background:${col(i)}"></i>`).join('')+sim.ev.map(e=>`<b title="${esc(e.name)}" style="left:${e.t0/W*100}%;width:${e.dur/W*100}%"></b>`).join('');
 const w=[],R=S.robot,n=Object.keys(sim.err).length;
 if(n)w.push(`יש ${n} צעדים שיגרמו לקריסה או להתנהגות שגויה. הם מסומנים באדום ברשימה.`);
 if(sim.total>30)w.push('המסלול ארוך מ-30 שניות. מה שאחרי 30 לא יקרה באוטונומי.');
 const miss=sim.shots.filter(q=>q.bad),at=l=>l.map(q=>q.t.toFixed(1)).join(', '),track=tracks(S),tb=shotTable(S),far=sim.shots.filter(q=>q.act=='shoot'&&(q.dist<tb[0][0]||q.dist>tb.at(-1)[0]));
 if(miss.length)w.push(track?`הצריח לא מגיע ל-CELL בירי בשניות ${at(miss)}, והקוד ידלג על הירי. הוא צריך יותר מ-2 שניות להסתובב. עצור לפני הירי, או סובב את הרובוט.`:`הצריח לא פונה ל-CELL בירי בשניות ${at(miss)}, כי הוא נשאר אחורה. בחר "עוקב" בלשונית "רובוט", או סובב את הרובוט.`);
 if(!track&&(S.trajs.some(t=>t.br)||sim.ev.some(e=>/^see/.test(e.act))))w.push('המצלמה מותקנת על הצריח, ולכן גם היא פונה אחורה. בדוק שהיא רואה את ה-HIVE כשהקוד מחפש CELL.');
 if(far.length)w.push(`המרחק בירי בשניות ${at(far)} מחוץ לטבלת הירי. השוטר יקבל את המהירות של קצה הטבלה.`);
 for(let t=0;t<=sim.total;t+=.05){const p=sim.pose(t),c=cos(p[2]),q=sin(p[2]),f=front(R);if([f,f-R.l].some(u=>[-R.w/2,R.w/2].some(v=>abs(p[0]+u*c-v*q)>72.5||abs(p[1]+u*q+v*c)>72.5))){w.push(`הרובוט חורג מגבול המגרש בשנייה ${t.toFixed(1)}. בדוק את הנקודה ואת מידות הרובוט.`);break}}
 const ramp=!R.flower&&sim.ev.some(e=>/^flower/.test(e.act));
 $('warn').innerHTML=w.map(x=>`<p class="bad">${x}</p>`).join('')+(ramp?'<p class="note">רמפת ה-FLOWER לא מותקנת על הרובוט, ולכן פעולות הרמפה במסלול לא יעשו כלום.</p>':'');stopList()}
// Every stop between two drives: the ones that can be driven through first, with a button; the rest folded.
function stopList(){const f=stops.filter(q=>q.fix),n=stops.filter(q=>!q.fix),open=$('stops').querySelector('details')?.open,
  li=q=>`<div class="sp"><p><b>שנייה ${q.t.toFixed(1)}, סוף <bdi>${esc(S.trajs[q.a.ti].name)}</bdi> צעד ${q.a.i+1}</b></p><p>${esc(q.why)}</p><p class="note">${esc(q.how)}</p>${q.fix?`<button data-a="fix" data-v="${stops.indexOf(q)}">תקן את העצירה</button>`:''}</div>`;
 $('stops').innerHTML=(f.length?`<h2>עצירות שאפשר לבטל (${f.length})</h2><p class="note">מסומנות בריבוע אדום על המגרש. התיקון משנה מעט את צורת המסלול, אז בדוק אותו אחר כך.</p>${f.length>1?'<button class="pri" data-a="fixall" style="margin-bottom:10px">תקן את כולן</button>':''}${f.map(li).join('')}`:'')+(n.length?`<details ${open?'open':''}><summary>עצירות שצריך (${n.length})</summary>${n.map(li).join('')}</details>`:'')}

/* panel */
const F=(k,l,v,st=1)=>`<label>${l}<input type="number" step="${st}" id="f-${k.replace(/\./g,'-')}" data-k="${k}" value="${esc(v??0)}"></label>`;
const X=(k,l,v)=>`<label>${l}<input class="en" dir="ltr" spellcheck="false" id="f-${k.replace(/\./g,'-')}" data-k="${k}" value="${esc(v)}"></label>`;
const C=(k,l,v)=>`<label class="c"><input type="checkbox" id="f-${k.replace(/\./g,'-')}" data-k="${k}" ${v?'checked':''}>${l}</label>`;
const O=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${k}" ${k==v?'selected':''}>${esc(t)}</option>`).join('');
const L=(k,l,o,v)=>`<label>${l}<select id="f-${k.replace(/\./g,'-')}" data-k="${k}">${O(o,v)}</select></label>`;
const actOpts=v=>{const g={};Object.entries(ACTS).forEach(([k,a])=>(g[a[1]]??={})[k]=a[0]);if(S.custom.length)g['פעולות נוספות']=Object.fromEntries(S.custom.map(c=>[c.id,c.name]));return Object.entries(g).map(([n,o])=>`<optgroup label="${n}">${O(o,v)}</optgroup>`).join('')};
const PF=(p,a)=>ACTS[a.act]?.[3]?F(p+'.p',ACTS[a.act][3],a.p??ACTS[a.act][4],a.act=='spin'?10:.1):'';
const kinds=()=>Object.fromEntries(Object.entries(KINDS).map(([k,v])=>[k,v[0]]));
const title=s=>s.type=='move'?KINDS[s.kind][0]:s.type=='act'?({stop:'עצירה והפעלה',time:`הפעלה אחרי ${num(s.v)} שנ'`,disp:`הפעלה אחרי ${num(s.v)} אינץ'`})[s.mode]:{wait:'המתנה',turn:'סיבוב יחסי',turnTo:'סיבוב לכיוון',tangent:'כיוון יציאה',reversed:'נסיעה לאחור'}[s.type];
const desc=s=>{if(s.type=='move'){const f=KINDS[s.kind][3],p=[];if(f.includes('x'))p.push('x '+num(s.x));if(f.includes('y'))p.push('y '+num(s.y));if(f.includes('h'))p.push(num(s.h)+'°');return p.join('  ')}
 return s.type=='act'?actLabel(S,s):s.type=='wait'?num(s.sec)+'s':s.type=='reversed'?String(!!s.on):num(s.deg)+'°'};
function editor(s,p,ti,i){let o='<div class="ed"><div class="g">';
 if(s.type=='move'){const f=KINDS[s.kind][3];o+=`<div class="w">${L(p+'.kind','סוג תנועה',kinds(),s.kind)}</div>`;
  if(f.includes('x'))o+=F(p+'.x','X',s.x);if(f.includes('y'))o+=F(p+'.y','Y',s.y);if(f.includes('h'))o+=F(p+'.h','כיוון הרובוט°',s.h,5);if(f.includes('t'))o+=F(p+'.t','כיוון הגעה° (tangent)',s.t,5);
  o+=F(p+'.v',"מהירות מרבית (0 = רגיל)",s.v,5)+F(p+'.a','תאוצה (0 = רגיל)',s.a,5)}
 if(s.type=='act')o+=`<div class="w"><label>פעולה<select id="f-${p.replace(/\./g,'-')}-act" data-k="${p}.act">${actOpts(s.act)}</select></label></div>`+PF(p,s)+L(p+'.mode','מתי',MODES,s.mode)+(s.mode=='stop'?'':F(p+'.v',s.mode=='time'?'שניות':"אינץ'",s.v,.1));
 if(s.type=='wait')o+=F(p+'.sec','שניות',s.sec,.1);if('deg' in s)o+=F(p+'.deg','מעלות',s.deg,5);if(s.type=='reversed')o+=C(p+'.on','setReversed(true)',s.on);
 o+='</div>';if(s.type=='act'&&s.mode!='stop')o+='<p class="note">הספירה מתחילה מסוף הצעד שמעל. הפעולה רצה במקביל לתנועה שמתחת.</p>';
 return o+`<div class="row" style="margin-top:8px"><button data-a="up" ${i?'':'disabled'}>למעלה</button><button data-a="down" ${i<S.trajs[ti].steps.length-1?'':'disabled'}>למטה</button><button data-a="dup">שכפל</button><button data-a="del">מחק</button></div></div>`}
function pathTab(){let o='';
 const nt=b=>`<button class="pri" style="width:100%;margin-bottom:14px" data-a="newtr" data-v="${b}">סיים מסלול והתחל חדש</button>`,split=S.trajs.some(t=>t.br);
 S.trajs.forEach((t,ti)=>{const a=ti==ui.t,m=sim.tt[ti],b=t.br||'';
  if(b&&b!=(S.trajs[ti-1].br||'')){o+=nt(S.trajs[ti-1].br||'');if(!S.trajs[ti-1].br)o+=`<div class="g" style="margin-bottom:12px">${L('cond','החלטה: האם המצלמה רואה',{garden:'CELL בצד ה-GARDEN',loading:'CELL בצד ה-LOADING'},S.cond)}</div>`;o+=`<p class="bh"><span>${b=='A'?'מסלול A: רואה את ה-CELL':'מסלול B: לא רואה'}</span><button data-a="see" data-v="${b}" class="${ui.br==b?'on':''}">${ui.br==b?'מוצג בסימולציה':'הצג בסימולציה'}</button></p>`}
  o+=`<div class="tr"><div class="th"><button class="dot" id="c-${ti}" data-a="colors" data-v="${ti}" aria-expanded="${ui.col==ti}" aria-label="צבע המסלול" title="צבע המסלול"><s style="background:${col(ti)}"></s></button><input class="en" dir="ltr" spellcheck="false" id="f-tn-${ti}" aria-label="שם המסלול" data-k="trajs.${ti}.name" value="${esc(t.name)}"><span>${(m[1]-m[0]).toFixed(1)} שנ'</span>${ti?`<button class="flat" data-a="deltr" data-v="${ti}" aria-label="מחק מסלול">מחק</button>`:''}</div>`;
  if(ui.col===ti)o+=`<div class="pal">${COL.map((c,i)=>`<button class="dot" data-a="color" data-v="${c}" aria-pressed="${col(ti)==c}" aria-label="${COLN[i]}" title="${COLN[i]}"><s style="background:${c}"></s></button>`).join('')}<label>צבע אחר<input type="color" id="f-col-${ti}" data-k="trajs.${ti}.color" value="${col(ti)}"></label>${t.color?'<button data-a="color" data-v="">צבע אוטומטי</button>':''}</div>`;
  o+=`<div class="st ${a&&ui.i<0?'sel':''}"><button data-a="pick" data-v="${ti},-1">${ti?'המשך מסוף המסלול הקודם':'נקודת התחלה'} <code>${ti?`x ${num(sim.starts[ti].x)}  y ${num(sim.starts[ti].y)}`:`x ${num(S.start.x)}  y ${num(S.start.y)}  ${num(S.start.h)}°`}</code></button></div>`;
  if(a&&ui.i<0&&!ti)o+=`<div class="ed"><div class="g">${F('start.x','X',S.start.x)}${F('start.y','Y',S.start.y)}${F('start.h','כיוון°',S.start.h,5)}</div></div>`;
  t.steps.forEach((s,i)=>{const on=a&&ui.i==i,k=ti+'-'+i,p=`trajs.${ti}.steps.${i}`;
   o+=`<div class="st ${on?'sel':''} ${sim.err[k]?'err':''}"><button data-a="pick" data-v="${ti},${i}">${esc(title(s))} <code>${esc(desc(s))}</code></button></div>`;
   if(sim.err[k])o+=`<p class="note bad" style="padding-inline:10px">${sim.err[k]}</p>`;else if(on&&sim.info[k])o+=`<p class="note" style="padding-inline:10px">${sim.info[k]}</p>`;
   if(on)o+=editor(s,p,ti,i)});
  if(a)o+=`<div class="row" style="padding:8px 0"><button data-a="addact">+ מערכת</button><button data-a="addstep" data-v="wait">+ המתנה</button><button data-a="addstep" data-v="turnTo">+ סיבוב</button><button data-a="addstep" data-v="tangent">+ כיוון יציאה</button></div>`;
  o+=`<div class="aft"><div class="row"><b style="flex:1;font-weight:500">בסיום המסלול</b><button class="flat" data-a="addaft" data-v="${ti}">+ פעולה</button></div>`+(t.after||[]).map((x,k)=>{const p=`trajs.${ti}.after.${k}`;return`<div class="act" style="${ACTS[x.act]?.[3]?'':'grid-template-columns:minmax(0,1fr) 44px'}"><label>פעולה<select id="f-af-${ti}-${k}" data-k="${p}.act">${actOpts(x.act)}</select></label>${PF(p,x)}<button data-a="delaft" data-v="${ti},${k}" aria-label="מחק פעולה">✕</button></div>`+(sim.err[ti+'-a'+k]?`<p class="note bad">${sim.err[ti+'-a'+k]}</p>`:a&&sim.info[ti+'-a'+k]?`<p class="note">${sim.info[ti+'-a'+k]}</p>`:'')}).join('')+((t.after||[]).length>1?C(`trajs.${ti}.par`,'הפעל את כולן במקביל',t.par):'')+'</div></div>'});
 return o+nt(S.trajs.at(-1).br||'')+(split?'':'<button style="width:100%" data-a="split">פצל לפי המצלמה (מסלול A / B)</button>')}
const sysTab=()=>{const g={};Object.values(ACTS).forEach(a=>(g[a[1]]??=[]).push(a));
 return`<h2 style="font-size:17px;margin:0 0 8px">זמנים לסימולציה</h2><div class="g">${F('est.spin','האצת השוטר (שניות)',S.est.spin,.1)}${F('est.stop','פתיחת המעצור (שניות)',S.est.stop,.05)}${F('est.cell','עד שהמצלמה רואה CELL',S.est.cell,.5)}${F('est.turret','מהירות הצריח (מעלות לשנייה)',S.est.turret||391,10)}<div class="w">${X('est.table','טבלת ירי: מרחק:מהירות',S.est.table||SHOT_TABLE)}</div></div><p class="note">האצת השוטר, המצלמה והצריח הן הערכות. מדוד על הרובוט ועדכן. טבלת הירי היא העתק של <bdi>SHOT_TABLE</bdi>: עדכן אותה כאן אחרי מדידה חדשה. כל אלה לא משנים את הקוד.</p>
 <h2 style="font-size:17px;margin:18px 0 8px">פעולות מהקוד שלכם</h2>${Object.entries(g).map(([n,l])=>`<div class="sys"><b>${n}</b>${l.map(a=>`<div class="note"><span style="color:var(--ink)">${a[0]}</span><br><code dir="ltr" style="unicode-bidi:isolate">${esc(a[2](a[4]))}</code></div>`).join('')}</div>`).join('')}
 <h2 style="font-size:17px;margin:18px 0 8px">פעולות נוספות</h2><p class="note">מערכת חדשה ב-<bdi>Robot</bdi>? הוסף כאן את הקריאה ל-Action שלה.</p>${S.custom.map((c,i)=>`<div class="sys"><div class="g"><label>שם<input id="f-custom-${i}-name" data-k="custom.${i}.name" value="${esc(c.name)}"></label>${F(`custom.${i}.time`,'משך (שניות)',c.time,.1)}<div class="w">${X(`custom.${i}.code`,'קוד Java',c.code)}</div></div><button style="margin-top:8px" data-a="delcus" data-v="${i}">מחק</button></div>`).join('')}<button class="pri" style="width:100%" data-a="newcus">+ פעולה</button>`};
const robTab=()=>`<div class="g">${F('robot.l',"אורך (אינץ')",S.robot.l,.5)}${F('robot.w',"רוחב (אינץ')",S.robot.w,.5)}${F('robot.front','ממרכז הגלגלים לחזית',front(S.robot),.5)}${F('robot.vel','maxWheelVel',S.robot.vel)}${F('robot.acc','maxProfileAccel',S.robot.acc)}${F('robot.dec','minProfileAccel (חיובי)',S.robot.dec)}${F('robot.av','maxAngVel°',S.robot.av,5)}${F('robot.aa','maxAngAccel°',S.robot.aa,5)}${F('robot.track',"trackWidth (אינץ')",S.robot.track,.5)}${F('robot.lat','מקדם תנועה צידית',S.robot.lat,.05)}<div class="w">${L('robot.aim','צריח באוטונומי',{track:'עוקב אחרי ה-CELL הקרוב',fwd:'נשאר אחורה (0)'},S.robot.aim||'track')}</div></div>${C('robot.flower','רמפת ה-FLOWER מותקנת',S.robot.flower)}<p class="note">משנה רק את הסימולציה. ברובוט מפעילים אותה עם <bdi>FLOWER_INSTALLED</bdi> ב-<bdi>FlowerCollectorConstants</bdi>.</p>
<p class="note">הבחירה משנה גם את הקוד שנוצר. ב"עוקב" הקוד מסובב את הצריח לאורך המסלול, ומחכה שהוא יהיה מכוון לפני כל ירי.</p>
<p class="note">הערכים כאן כבר מהקוד שלכם. הם משפיעים על הזמנים בסימולציה בלבד. המידות 18 על 18 זמניות גם בקוד שלכם: מדוד כולל פגושים. trackWidth הוא inPerTick × trackWidthTicks, והמקדם הוא inPerTick / lateralInPerTick.</p>
<h2 style="font-size:17px;margin:18px 0 8px">גיבוי ושיתוף</h2><textarea id="json" aria-label="נתוני הפרויקט">${esc(cur())}</textarea><div class="row" style="margin-top:8px"><button data-a="copyjson">העתק</button><button data-a="import">טען מהטקסט</button><span id="jmsg" class="note"></span></div>`;
function panel(){const f=document.activeElement?.id,y=$('side').scrollTop;$('tabs').innerHTML=Object.entries({path:'מסלול',sys:'מערכות',rob:'רובוט'}).map(([k,v])=>`<button role="tab" id="tab-${k}" aria-selected="${ui.tab==k}" data-a="tab" data-v="${k}">${v}</button>`).join('');
 $('panel').innerHTML={path:pathTab,sys:sysTab,rob:robTab}[ui.tab]();$('side').scrollTop=y;
 const w=ui.tab+ui.t+','+ui.i,q=$('panel').querySelector('.st.sel');if(q&&w!=shown){const d=q.getBoundingClientRect().top-$('side').getBoundingClientRect().top,v=$('side').clientHeight;if(d<0||d>v-320)$('side').scrollTop+=d-v/3}shown=w;if(f&&document.activeElement?.id!=f)$(f)?.focus({preventScroll:true})}
function tools(){$('tools').innerHTML=Object.entries(TOOLS).map(([k,v])=>`<button data-a="tool" data-v="${k}" class="${ui.tool==k?'on':''}" aria-pressed="${ui.tool==k}">${v}</button>`).join('');$('kind').innerHTML=O(kinds(),ui.kind);$('kind').hidden=ui.tool!='add';$('alli').value=S.alliance;$('preset').innerHTML='<option value="">טען מסלול...</option><option value="new">ריק</option>'+O(Object.fromEntries(Object.entries(PRE).map(([k,v])=>[k,v[0]])))}
const hi=s=>esc(s).replace(/(\/\/[^\n]*)|(&#34;.*?&#34;)|\b(package|import|public|private|protected|abstract|super|this|static|final|class|extends|return|new|if|void|boolean|int|double|null)\b|(\.\w+)(?=\()/g,(m,c,q,k,f)=>c?`<span class="m">${c}</span>`:q?`<span class="s">${q}</span>`:k?`<span class="k">${k}</span>`:`<span class="n">${f}</span>`);
function code(){const p=$('out'),a=p.scrollTop,b=p.scrollLeft,v=ui.view,f=FILES[v]+'.java',src=files[v]||'',w=src.trim()?weave(S,v,src):null,R=routine(S);
 result=w?.text||'';const t=result||(v=='main'?mainBlock(S):autoBlock(S,v));
 p.innerHTML=hi(t);p.scrollTop=a;p.scrollLeft=b;Object.keys(FILES).forEach(k=>$('v-'+k).className=v==k?'on':'');
 for(const[k,x]of[['cls',S.opts.cls],['title',S.opts.title]])if(document.activeElement!=$('f-opts-'+k))$('f-opts-'+k).value=x;
 $('srcl').textContent='הדבק כאן את '+f+' הנוכחי מהקוד שלכם';if($('src').value!=src)$('src').value=src;
 $('srcm').className='note'+(w?.error?' bad':'');$('srcm').textContent=w?.error||(w?`${R.e} נמצא בקובץ שלמטה. העתק והחלף את כל ${f}. אם הקובץ השתנה בקוד שלכם, הדבק אותו מחדש.`:'עד שתדביק, מוצג למטה רק החלק שיתווסף.');
 $('copy').disabled=!result;$('copy').textContent='העתק '+f}
$('src').addEventListener('input',e=>{files[ui.view]=e.target.value;try{localStorage.setItem(FKEY,JSON.stringify(files))}catch{}code();jump()});
// Scrolls the output to the added routine.
function jump(){const p=$('out'),w=document.createTreeWalker(p,4);let n;while(n=w.nextNode())if(n.data.includes('>>> מתכנן המסלולים: '+routine(S).e)){const r=document.createRange();r.selectNode(n);p.scrollTop+=r.getBoundingClientRect().top-p.getBoundingClientRect().top-12;return}}
const calc=()=>{sim=simulate(S,ui.br);stops=findStops(S,sim);T=min(T,sim.total)};
const draw=()=>{calc();field();timeline();code()};
const all=()=>{show3d();draw();panel();tools();buttons()};

/* actions */
const say=(el,m)=>{const o=el.textContent;el.textContent=m;setTimeout(()=>{if(el.isConnected)el.textContent=o},1600)};
const copy=(t,el)=>navigator.clipboard.writeText(t).then(()=>say(el,'הועתק'),()=>say(el,'ההעתקה נחסמה, סמן והעתק ידנית'));
const drop=id=>S.trajs.forEach(t=>{t.steps=t.steps.filter(s=>s.act!=id);t.after=(t.after||[]).filter(a=>a.act!=id)});
const setAct=(o,v)=>{o.act=v;if(ACTS[v]?.[3])o.p=ACTS[v][4];else delete o.p};
const lastOf=b=>S.trajs.findLastIndex(t=>(t.br||'')==b);
const A={
 undo(){travel(past,future)},redo(){travel(future,past)},
 play(){playing?stop():play()},tab(v){ui.tab=v},tool(v){ui.tool=v;ui.d3=false},view(v){ui.view=v;setTimeout(jump)},
 pick(v){const[t,i]=v.split(',').map(Number);const same=t==ui.t&&i==ui.i;pick(t,same&&i>=0?i:i)},
 d3(){ui.d3=!ui.d3;all();return 1},wide(){ui.wide=!ui.wide;show3d();V3?.follow(!ui.wide);return 1},
 colors(v){ui.col=ui.col===+v?null:+v;panel();$('c-'+v)?.focus();return 1},
 color(v){const t=S.trajs[ui.col];if(v)t.color=v;else delete t.color},
 newtr(b){const n=lastOf(b)+1;let k=S.trajs.length+1;while(S.trajs.some(t=>t.name=='traj'+k))k++;S.trajs.splice(n,0,TR('traj'+k,[],[],b));pick(n,-1);if(ui.tool=='sel')ui.tool='add'},
 split(){S.trajs.push(TR('pathATraj',[],[],'A'),TR('pathBTraj',[],[],'B'));pick(lastOf('A'),-1)},see(v){pick(lastOf(v),-1)},
 deltr(v){S.trajs.splice(+v,1);for(const b of['A','B'])if(S.trajs.some(t=>t.br)&&lastOf(b)<0)S.trajs.splice(b=='A'?lastOf('')+1:S.trajs.length,0,TR('path'+b+'Traj',[],[],b));if(S.trajs.every(t=>!t.br||!t.steps.length&&!t.after.length))S.trajs=S.trajs.filter(t=>!t.br);pick(min(+v,S.trajs.length-1),-1)},
 addact(){insert({type:'act',act:'shoot',p:1.5,mode:'stop',v:0})},
 addstep(v){insert({wait:{type:'wait',sec:.5},turnTo:{type:'turnTo',deg:deg(pos().h+Math.PI/2)},tangent:{type:'tangent',deg:deg(pos().tan+Math.PI/2)}}[v])},
 up(){const a=S.trajs[ui.t].steps;[a[ui.i-1],a[ui.i]]=[a[ui.i],a[ui.i-1]];ui.i--},down(){const a=S.trajs[ui.t].steps;[a[ui.i+1],a[ui.i]]=[a[ui.i],a[ui.i+1]];ui.i++},
 dup(){insert({...S.trajs[ui.t].steps[ui.i]})},del(){if(ui.i>=0)S.trajs[ui.t].steps.splice(ui.i--,1)},
 addaft(v){(S.trajs[v].after??=[]).push({act:'shoot',p:1.5})},delaft(v){const[t,k]=v.split(',');S.trajs[t].after.splice(k,1)},
 newcus(){S.custom.push({id:uid(),name:'פעולה '+(S.custom.length+1),code:'robot.intake.onAction()',time:0})},delcus(v){drop(S.custom.splice(+v,1)[0].id);fix()},
 copy(_,b){copy(result,b);return 1},copyjson(_,b){copy(cur(),b);return 1},
 import(){const o=parse($('json').value);if(!o){$('jmsg').textContent='הטקסט אינו פרויקט תקין. הפרויקט הנוכחי לא השתנה.';return 1}adopt(o)},
 save(){save();return 1},open(){$('file').value='';$('file').click();return 1},
 fix(v){const r=fixStop(S,ui.br,stops[v]);if(!r){note('לא הצלחתי לבטל את העצירה הזו לבד. שנה את הנקודות ידנית לפי ההסבר.',1);return 1}S=r;pick(0,-1);note('העצירה בוטלה. "בטל" מחזיר את המסלול הקודם.')},
 fixall(){let n=0;for(let g=0;g<60;g++){const q=findStops(S,simulate(S,ui.br)).filter(q=>q.fix);let r=null;for(const x of q)if(r=fixStop(S,ui.br,x))break;if(!r)break;S=r;n++}
  if(!n){note('לא הצלחתי לבטל את העצירות לבד. שנה את הנקודות ידנית לפי ההסבר.',1);return 1}pick(0,-1);const left=findStops(S,simulate(S,ui.br)).filter(q=>q.fix).length;note(`${n} עצירות בוטלו.${left?` ${left} נשארו לתיקון ידני.`:''} "בטל" מחזיר את המסלול הקודם.`)},
 take(v){take(v)}};
// Opens a file this planner exported, a MainAuto.java, or a saved project text.
let picked=null;
function take(name){const f=picked;$('pickr').hidden=true;let r;try{r=fromJava(f.java,name,S,f.many?null:f.title);if(!valid(r.S))throw Error('הקוד לא יוצר מסלול תקין')}catch(e){note(`לא הצלחתי לייבא את ${f.name}. ${/[\u0590-\u05ff]/.test(e.message)?e.message:'הקוד שונה ממה שהמתכנן יודע לקרוא.'} המסלול הנוכחי לא השתנה.`,1);return}
 adopt(r.S);note(`${f.name} נטען. "בטל" מחזיר את המסלול הקודם. ${r.notes.join(' ')}`)}
$('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;$('pickr').hidden=true;let t='';try{if(f.size<5e6)t=await f.text()}catch{}
 const o=/^\ufeff?\s*\{/.test(t)?parse(t):null;if(o){adopt(o);commit();all();note(f.name+' נטען. "בטל" מחזיר את המסלול הקודם.');return}
 let j=null;try{j=javaRoutines(t)}catch{}
 if(!j?.names.length){note(`לא מצאתי מסלול בקובץ ${f.name}. המסלול הנוכחי לא השתנה.`,1);return}
 picked={java:j,name:f.name,title:f.name.replace(/\.[^.]*$/,'').replace(/ \(\d+\)$/,''),many:j.names.length>1};
 if(picked.many){note('יש כמה מסלולים בקובץ. איזה לטעון?');$('pickr').innerHTML=j.names.map(n=>`<button data-a="take" data-v="${n}"><bdi>${n}</bdi></button>`).join('');$('pickr').hidden=false}else{take(j.names[0]);commit();all()}});
// Exports the routine's Java alone, as the code panel shows it before a file is pasted.
async function save(){const filename=(String(S.opts.title||S.opts.cls).replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,80)||'path')+'.txt',data=mainBlock(S)+'\n';
 if(!dl){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/plain'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9999);note('הקובץ '+filename+' נשלח להורדה.');return}
 try{const d=await dl;if(!d)throw{};await d.save({filename,data});note('הקובץ '+filename+' נשמר.')}
 catch(e){if(e?.code=='declined')note('השמירה בוטלה.');else if(e?.code=='rate_limited')note('חלון שמירה כבר פתוח, או שהיו יותר מדי ניסיונות. חכה רגע ונסה שוב.',1);else note('אי אפשר לשמור קובץ כאן. סמן את הקוד שמוצג למטה והעתק אותו.',1)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;if(!A[a](b.dataset.v,b)&&a!='play'&&a!='undo'&&a!='redo'){commit();all()}});
$('kind').addEventListener('change',e=>{ui.kind=e.target.value});
$('preset').addEventListener('change',e=>{const v=e.target.value,o=S;if(!v)return;const n=v=='new'?base('My Auto','PlannedAuto',{x:62,y:-13,h:0},[TR('traj1',[])]):PRE[v][1]();S={...n,robot:o.robot,est:o.est,alliance:o.alliance,custom:o.custom};if(playing)stop();ui.br='A';pick(0,-1);T=0;commit();all()});
function setK(k,v){const p=k.split('.'),l=p.pop();let o=S;for(const x of p)o=o[x];
 if(l=='act')setAct(o,v);else if(l=='kind'){const e=pos();o.kind=v;o.x??=grid(e.x);o.y??=grid(e.y);o.h??=deg(e.h);o.t??=deg(e.tan)}else o[l]=v}
const POS=/^robot\.(l|w|front|vel|acc|dec|av|aa|track|lat)$/;
document.addEventListener('input',e=>{const x=e.target,k=x.dataset.k;if(!k)return;let v=x.type=='checkbox'?x.checked:x.value;
 if(x.type=='number'){v=x.valueAsNumber;const bad=!isFinite(v)||POS.test(k)&&v<=0||abs(v)>1e5;x.setAttribute('aria-invalid',bad);if(bad)return}
 setK(k,v);draw();if(x.tagName=='SELECT'||x.type=='checkbox')panel()});
document.addEventListener('change',e=>{if(e.target.dataset.k){commit();if(e.target.type!='checkbox'&&e.target.tagName!='SELECT')setTimeout(panel)}});
document.addEventListener('keydown',e=>{const f=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&e.target.type!='range';if(f)return;const k=e.code;
 if((e.ctrlKey||e.metaKey)&&k=='KeyZ'){e.preventDefault();e.shiftKey?A.redo():A.undo()}else if((e.ctrlKey||e.metaKey)&&k=='KeyY'){e.preventDefault();A.redo()}
 else if((k=='Delete'||k=='Backspace')&&ui.i>=0){e.preventDefault();A.del();commit();all()}});

/* playback */
let lastT=0;
const loop=n=>{if(!playing)return;T+=(n-lastT)/1000*$('speed').value;lastT=n;if(T>=sim.total){T=sim.total;stop();return}bot();playing=requestAnimationFrame(loop)};
function play(){if(!sim.total)return;if(T>=sim.total-.01)T=0;lastT=performance.now();$('play').textContent='עצור';playing=requestAnimationFrame(loop)}
function stop(){cancelAnimationFrame(playing);playing=0;$('play').textContent='נגן';bot()}
$('scrub').addEventListener('input',e=>{if(playing)stop();T=e.target.value/1000*sim.total;bot()});

/* pointer */
const at=e=>{const m=$('field').getScreenCTM().inverse(),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);return[p.x,-p.y]};
// Fits the freehand stroke with the same quintic splines RoadRunner will follow.
function fit(raw){
 const b=pos(),P=[[b.x,b.y]];for(const q of raw){let l=P[P.length-1],d=hypot(q[0]-l[0],q[1]-l[1]);while(d>=1){l=[l[0]+(q[0]-l[0])/d,l[1]+(q[1]-l[1])/d];P.push(l);d=hypot(q[0]-l[0],q[1]-l[1])}}
 let Q=P;for(let k=0;k<3;k++)Q=Q.map((p,i)=>i&&i<Q.length-1?[0,1].map(j=>(Q[i-1][j]+2*p[j]+Q[i+1][j])/4):p);
 const n=Q.length-1;if(n<4)return[];
 const tg=i=>{const a=Q[max(0,i-3)],c=Q[min(n,i+3)];return atan2(c[1]-a[1],c[0]-a[0])},out=[];
 const t0=tg(0),turned=abs(wrap(t0-b.tan))>20*D,begin=turned?deg(t0)*D:b.tan;if(turned)out.push({type:'tangent',deg:deg(t0)});
 const rec=(i,j,a)=>{const x=grid(clamp(Q[j][0])),y=grid(clamp(Q[j][1])),t=deg(tg(j)),s=i?[grid(clamp(Q[i][0])),grid(clamp(Q[i][1]))]:Q[0];
  const g=splineSeg(s[0],s[1],a,x,y,t*D);let w=0;for(let k=0;k<=30;k++){const p=g.at(g.len*k/30);let m=1e9;for(let q=i;q<=j;q++)m=min(m,hypot(p[0]-Q[q][0],p[1]-Q[q][1]));w=max(w,m)}
  for(let q=i;q<=j;q+=2){let m=1e9;for(let k=0;k<=60;k++){const p=g.at(g.len*k/60);m=min(m,hypot(p[0]-Q[q][0],p[1]-Q[q][1]))}w=max(w,m)}
  if(w>2.2&&j-i>14){const m=i+j>>1;rec(i,m,a);rec(m,j,deg(tg(m))*D)}else out.push({type:'move',kind:'splineToConstantHeading',x,y,h:deg(b.h),t,v:0,a:0})};
 rec(0,n,begin);return out}
$('field').addEventListener('pointerdown',e=>{if(e.button)return;const d=e.target.dataset,p=at(e);
 if(ui.tool=='pen'){stroke=[p]}
 else if(d.h||d.t!=null){if(d.t!=null){pick(+d.t,+d.i);ui.tab='path';all()}drag={h:d.h||'p'}}else{drag=ui.tool=='add'?{tap:[e.clientX,e.clientY]}:null;return}
 e.preventDefault();$('field').setPointerCapture(e.pointerId)});
$('field').addEventListener('pointermove',e=>{const p=at(e);
 if(stroke){stroke.push(p);$('ink').setAttribute('points',stroke.map(q=>pt(...q)).join(' '));return}
 if(!drag||drag.tap)return;const s=ui.i<0?S.start:S.trajs[ui.t].steps[ui.i],c=ui.i<0?{x:s.x,y:s.y}:pos();
 if(drag.h=='p'){if(s.type!='move'||KINDS[s.kind][3].includes('x'))s.x=grid(clamp(p[0]));if(s.type!='move'||KINDS[s.kind][3].includes('y'))s.y=grid(clamp(p[1]))}
 else{const a=atan2(p[1]-c.y,p[0]-c.x)/D;s[drag.h]=Math.round(a/5)*5}
 draw();panel()});
const up=e=>{if(stroke){const st=fit(stroke);stroke=null;if(st.length)insert(...st);commit();all()}
 else if(drag?.tap){const[x,y]=drag.tap,p=at(e);drag=null;if(hypot(e.clientX-x,e.clientY-y)>8||abs(p[0])>73||abs(p[1])>73)return;
  const c=pos(),X=grid(clamp(p[0])),Y=grid(clamp(p[1]));const a=deg(atan2(Y-c.y,X-c.x)),q=S.trajs[ui.t].steps[ui.i]?.type;
  // From a standstill the start tangent is free, so aim it at the new point instead of looping back.
  if(KINDS[ui.kind][1]=='spline'&&q!='move'&&q!='tangent'&&q!='reversed'&&abs(wrap(a*D-c.tan))>60*D)insert({type:'tangent',deg:a});
  insert({type:'move',kind:ui.kind,x:X,y:Y,h:deg(c.h),t:deg(atan2(Y-c.y,X-c.x)),v:0,a:0});ui.tab='path';commit();all()}
 else if(drag){drag=null;commit()}};
$('field').addEventListener('pointerup',up);$('field').addEventListener('pointercancel',()=>{if(stroke){stroke=null;field()}if(drag&&!drag.tap)commit();drag=null});

const start=d=>{const l=load();S=sized(valid(d?.S)?d.S:valid(l)?l:SAMPLE());if(d?.ui)Object.assign(ui,d.ui);if(!FILES[ui.view])ui.view='main';if(d?.files)files=d.files;saved=cur();fix();if(!d&&!l)T=1.2;all()};
const hot=window.claude?.hot;hot?.snapshot?.(()=>({S,ui,files}));
hot?.ready?hot.ready(start):start(hot?.data);
}
