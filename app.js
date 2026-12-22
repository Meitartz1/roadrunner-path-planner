'use strict';
{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const COL=['#ff7a3d','#4cc3ff','#ffd84a','#ff86d0','#a9e34b','#c3a6ff'],col=i=>COL[i%COL.length],KEY='rr-planner-v1';
const TYPES={servo:'סרוו',motor:'מנוע עם אנקודר',power:'מנוע לפי כוח',cr:'סרוו רציף'},MODES={stop:'עצור והפעל',time:'אחרי זמן (שניות)',disp:"אחרי מרחק (אינץ')"};
const TOOLS={sel:'בחירה וגרירה',add:'הוסף נקודה',pen:'ציור חופשי'};
let shown='',S,sim,ui={tab:'path',tool:'add',kind:'splineToConstantHeading',view:'full',t:0,i:-1,snap:true},past=[],future=[],T=0,playing=0,stroke=null,drag=null;
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
const valid=o=>{try{if(!o?.start||!o.robot||!o.opts||!Array.isArray(o.systems)||!o.trajs?.length)return false;
 return o.trajs.every(t=>Array.isArray(t.steps)&&t.steps.every(s=>['act','wait','turn','turnTo','tangent','reversed'].includes(s.type)||s.type=='move'&&KINDS[s.kind]))&&o.systems.every(y=>TYPES[y.type]&&Array.isArray(y.acts))&&(simulate(o),gen(o,'full'),true)}catch{return false}};
const uid=()=>'i'+Math.random().toString(36).slice(2,9);
const cur=()=>JSON.stringify(S);
let saved;
const commit=()=>{const c=cur();if(c==saved)return;past.push(saved);if(past.length>200)past.shift();future=[];saved=c;try{localStorage.setItem(KEY,c)}catch{}buttons()};
const travel=(a,b)=>{if(!a.length)return;b.push(saved);saved=a.pop();S=JSON.parse(saved);try{localStorage.setItem(KEY,saved)}catch{}fix();all()};
const fix=()=>{ui.t=min(ui.t,S.trajs.length-1);ui.i=min(ui.i,S.trajs[ui.t].steps.length-1)};
const buttons=()=>{$('undo').disabled=!past.length;$('redo').disabled=!future.length};
const pos=()=>ui.i<0?sim.starts[ui.t]:sim.ends[ui.t][ui.i];
const deg=r=>Math.round(wrap(r)/D),grid=v=>ui.snap?Math.round(v):Math.round(v*10)/10,clamp=v=>max(-72,min(72,v));
const pick=(t,i)=>{ui.t=t;ui.i=i};
const insert=(...st)=>{S.trajs[ui.t].steps.splice(ui.i+1,0,...st);ui.i+=st.length};

/* field */
const pt=(x,y)=>x.toFixed(2)+','+(-y).toFixed(2);
const robotAt=(x,y,h,a)=>{const R=S.robot;return`<g transform="translate(${x} ${-y}) rotate(${-h/D})" ${a}><rect x="${-R.l/2}" y="${-R.w/2}" width="${R.l}" height="${R.w}" rx="1.4"/><path d="M${R.l/2-4} -3L${R.l/2-.8} 0L${R.l/2-4} 3" fill="none"/></g>`};
let gridSvg='<rect x="-72" y="-72" width="144" height="144" fill="#53565b"/>';
for(let i=-72;i<=72;i+=24)gridSvg+=`<path d="M${i} -72V72M-72 ${i}H72" stroke="#6b6f75" stroke-width=".5"/>`;
gridSvg+='<path d="M0 -72V72M-72 0H72" stroke="#8d9299" stroke-width=".6"/><rect x="-72.8" y="-72.8" width="145.6" height="145.6" fill="none" stroke="#1d1f21" stroke-width="1.6"/><text x="66" y="-1.6">X</text><text x="1.6" y="-67">Y</text>'+[-48,-24,24,48].map(v=>`<text x="${v+.8}" y="4.6" style="font-size:3.2px">${v}</text><text x=".8" y="${-v-.8}" style="font-size:3.2px">${v}</text>`).join('');
const handle=(x,y,a,k,c)=>{const X=x+cos(a)*15,Y=y+sin(a)*15;return`<path d="M${pt(x,y)}L${pt(X,Y)}" stroke="${c}" stroke-width=".6" stroke-dasharray="1.4 1"/>`+(k=='t'?`<rect class="h" data-h="t" x="-2.1" y="-2.1" width="4.2" height="4.2" transform="translate(${X} ${-Y}) rotate(45)" fill="${c}" stroke="#111" stroke-width=".5"/>`:`<circle class="h" data-h="h" cx="${X}" cy="${-Y}" r="2.4" fill="${c}" stroke="#111" stroke-width=".5"/>`)+`<circle class="h" data-h="${k}" cx="${X}" cy="${-Y}" r="5" fill="transparent"/>`};
function field(){
 let o=gridSvg;
 sim.draw.forEach(d=>o+=`<polyline points="${d.pts.map(p=>pt(...p)).join(' ')}" fill="none" stroke="${col(d.ti)}" stroke-width="${d.ti==ui.t?1.5:1}" stroke-linecap="round" stroke-linejoin="round" ${d.ti==ui.t?'':'opacity=".7"'}/>`);
 sim.ev.forEach(e=>{const p=sim.pose(e.t0);o+=`<circle cx="${p[0]}" cy="${-p[1]}" r="1.1" fill="#fff" stroke="#111" stroke-width=".4"><title>${esc(e.name)}</title></circle>`});
 S.trajs.forEach((t,ti)=>t.steps.forEach((s,i)=>{if(s.type!='move')return;const e=sim.ends[ti][i],on=ti==ui.t&&i==ui.i;o+=`<circle class="h" data-t="${ti}" data-i="${i}" cx="${e.x}" cy="${-e.y}" r="${on?2.8:2}" fill="${on?'#fff':col(ti)}" stroke="#111" stroke-width=".5"/><circle class="h" data-t="${ti}" data-i="${i}" cx="${e.x}" cy="${-e.y}" r="4" fill="transparent"/>`}));
 const b=S.start,so=ui.t==0&&ui.i<0;
 o+=robotAt(b.x,b.y,b.h*D,'fill="none" stroke="#fff" stroke-width=".6" stroke-dasharray="2 1.2"')+`<circle class="h" data-t="0" data-i="-1" cx="${b.x}" cy="${-b.y}" r="3" fill="${so?'#fff':'#111'}" stroke="#fff" stroke-width=".7"/>`;
 if(so)o+=handle(b.x,b.y,b.h*D,'h','#fff');
 const s=S.trajs[ui.t].steps[ui.i];
 if(s?.type=='move'){const f=KINDS[s.kind][3],e=pos();o+=robotAt(e.x,e.y,e.h,'fill="none" stroke="#fff" stroke-width=".5"');if(f.includes('h'))o+=handle(e.x,e.y,s.h*D,'h','#fff');if(f.includes('t'))o+=handle(e.x,e.y,s.t*D,'t',col(ui.t))}
 $('field').innerHTML=o+'<g id="bot"></g><polyline id="ink" fill="none" stroke="#fff" stroke-width="1" pointer-events="none"/>';
 $('field').setAttribute('class',ui.tool);bot()}
function bot(){const p=sim.pose(T),k=sim.tt.findIndex(t=>T<=t[1]+1e-6),n=k<0?S.trajs.length-1:k;
 $('bot').innerHTML=robotAt(p[0],p[1],p[2],`fill="${col(n)}" fill-opacity=".45" stroke="#fff" stroke-width=".8" pointer-events="none"`);
 $('time').textContent=T.toFixed(1)+' / '+sim.total.toFixed(1)+'s';$('scrub').value=sim.total?T/sim.total*1000:0;
 const a=sim.ev.filter(e=>T>=e.t0&&T<=e.t0+max(.25,e.dur)&&(playing||T>0)).map(e=>e.name);
 $('now').innerHTML=a.length?'פועל: <bdi class="en">'+esc(a.join(', '))+'</bdi>':''}
function timeline(){const W=sim.total||1;$('tl').innerHTML=sim.tt.map((t,i)=>`<i style="left:${t[0]/W*100}%;width:${(t[1]-t[0])/W*100}%;background:${col(i)}"></i>`).join('')+sim.ev.map(e=>`<b title="${esc(e.name)}" style="left:${e.t0/W*100}%;width:${e.dur/W*100}%"></b>`).join('');
 const w=[],R=S.robot,n=Object.keys(sim.err).length;
 if(n)w.push(`יש ${n} צעדים שיגרמו לקריסה או להתנהגות שגויה. הם מסומנים באדום ברשימה.`);
 if(sim.total>30)w.push('המסלול ארוך מ-30 שניות של אוטונומי.');
 for(let t=0;t<=sim.total;t+=.05){const p=sim.pose(t),ex=abs(cos(p[2]))*R.l/2+abs(sin(p[2]))*R.w/2,ey=abs(sin(p[2]))*R.l/2+abs(cos(p[2]))*R.w/2;if(abs(p[0])+ex>72.5||abs(p[1])+ey>72.5){w.push(`הרובוט חורג מגבול המגרש בשנייה ${t.toFixed(1)}.`);break}}
 $('warn').innerHTML=w.map(x=>`<p class="bad">${x}</p>`).join('')}

/* panel */
const F=(k,l,v,st=1)=>`<label>${l}<input type="number" step="${st}" id="f-${k.replace(/\./g,'-')}" data-k="${k}" value="${v??0}"></label>`;
const X=(k,l,v)=>`<label>${l}<input class="en" dir="ltr" spellcheck="false" id="f-${k.replace(/\./g,'-')}" data-k="${k}" value="${esc(v)}"></label>`;
const C=(k,l,v)=>`<label class="c"><input type="checkbox" id="f-${k.replace(/\./g,'-')}" data-k="${k}" ${v?'checked':''}>${l}</label>`;
const O=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${k}" ${k==v?'selected':''}>${esc(t)}</option>`).join('');
const L=(k,l,o,v)=>`<label>${l}<select id="f-${k.replace(/\./g,'-')}" data-k="${k}">${O(o,v)}</select></label>`;
const acts=()=>Object.fromEntries(S.systems.flatMap(y=>y.acts.map(a=>[y.id+'|'+a.id,y.name+'.'+a.name])));
const kinds=()=>Object.fromEntries(Object.entries(KINDS).map(([k,v])=>[k,v[0]]));
const title=s=>s.type=='move'?KINDS[s.kind][0]:s.type=='act'?({stop:'עצירה והפעלה',time:`הפעלה אחרי ${num(s.v)} שנ'`,disp:`הפעלה אחרי ${num(s.v)} אינץ'`})[s.mode]:{wait:'המתנה',turn:'סיבוב יחסי',turnTo:'סיבוב לכיוון',tangent:'כיוון יציאה',reversed:'נסיעה לאחור'}[s.type];
const desc=s=>{if(s.type=='move'){const f=KINDS[s.kind][3],p=[];if(f.includes('x'))p.push('x '+num(s.x));if(f.includes('y'))p.push('y '+num(s.y));if(f.includes('h'))p.push(num(s.h)+'°');return p.join('  ')}
 return s.type=='act'?actLabel(S,s.sys,s.act):s.type=='wait'?num(s.sec)+'s':s.type=='reversed'?String(!!s.on):num(s.deg)+'°'};
function editor(s,p,ti,i){let o='<div class="ed"><div class="g">';
 if(s.type=='move'){const f=KINDS[s.kind][3];o+=`<div class="w">${L(p+'.kind','סוג תנועה',kinds(),s.kind)}</div>`;
  if(f.includes('x'))o+=F(p+'.x','X',s.x);if(f.includes('y'))o+=F(p+'.y','Y',s.y);if(f.includes('h'))o+=F(p+'.h','כיוון הרובוט°',s.h,5);if(f.includes('t'))o+=F(p+'.t','כיוון הגעה° (tangent)',s.t,5);
  o+=F(p+'.v',"מהירות מרבית (0 = רגיל)",s.v,5)}
 if(s.type=='act')o+=`<div class="w">${L(p+'.ref','פעולה',acts(),s.sys+'|'+s.act)}</div>`+L(p+'.mode','מתי',MODES,s.mode)+(s.mode=='stop'?'':F(p+'.v',s.mode=='time'?'שניות':"אינץ'",s.v,.1));
 if(s.type=='wait')o+=F(p+'.sec','שניות',s.sec,.1);if('deg' in s)o+=F(p+'.deg','מעלות',s.deg,5);if(s.type=='reversed')o+=C(p+'.on','setReversed(true)',s.on);
 o+='</div>';if(s.type=='act'&&s.mode!='stop')o+='<p class="note">הספירה מתחילה מסוף הצעד שמעל. הפעולה רצה במקביל לתנועה שמתחת.</p>';
 return o+`<div class="row" style="margin-top:8px"><button data-a="up" ${i?'':'disabled'}>למעלה</button><button data-a="down" ${i<S.trajs[ti].steps.length-1?'':'disabled'}>למטה</button><button data-a="dup">שכפל</button><button data-a="del">מחק</button></div></div>`}
function pathTab(){let o='';
 S.trajs.forEach((t,ti)=>{const a=ti==ui.t,m=sim.tt[ti];
  o+=`<div class="tr"><div class="th"><s style="background:${col(ti)}"></s><input class="en" dir="ltr" spellcheck="false" id="f-tn-${ti}" aria-label="שם המסלול" data-k="trajs.${ti}.name" value="${esc(t.name)}"><span>${(m[1]-m[0]).toFixed(1)} שנ'</span>${S.trajs.length>1?`<button class="flat" data-a="deltr" data-v="${ti}" aria-label="מחק מסלול">מחק</button>`:''}</div>`;
  o+=`<div class="st ${a&&ui.i<0?'sel':''}"><button data-a="pick" data-v="${ti},-1">${ti?'המשך מסוף המסלול הקודם':'נקודת התחלה'} <code>${ti?`x ${num(sim.starts[ti].x)}  y ${num(sim.starts[ti].y)}`:`x ${num(S.start.x)}  y ${num(S.start.y)}  ${num(S.start.h)}°`}</code></button></div>`;
  if(a&&ui.i<0&&!ti)o+=`<div class="ed"><div class="g">${F('start.x','X',S.start.x)}${F('start.y','Y',S.start.y)}${F('start.h','כיוון°',S.start.h,5)}</div></div>`;
  t.steps.forEach((s,i)=>{const on=a&&ui.i==i,k=ti+'-'+i,p=`trajs.${ti}.steps.${i}`;
   o+=`<div class="st ${on?'sel':''} ${sim.err[k]?'err':''}"><button data-a="pick" data-v="${ti},${i}">${esc(title(s))} <code>${esc(desc(s))}</code></button></div>`;
   if(sim.err[k])o+=`<p class="note bad" style="padding-inline:10px">${sim.err[k]}</p>`;else if(on&&sim.info[k])o+=`<p class="note" style="padding-inline:10px">${sim.info[k]}</p>`;
   if(on)o+=editor(s,p,ti,i)});
  if(a)o+=`<div class="row" style="padding:8px 0"><button data-a="addact" ${Object.keys(acts()).length?'':'disabled'}>+ מערכת</button><button data-a="addstep" data-v="wait">+ המתנה</button><button data-a="addstep" data-v="turnTo">+ סיבוב</button><button data-a="addstep" data-v="tangent">+ כיוון יציאה</button></div>`;
  o+=`<div class="aft"><div class="row"><b style="flex:1;font-weight:500">בסיום המסלול</b><button class="flat" data-a="addaft" data-v="${ti}" ${Object.keys(acts()).length?'':'disabled'}>+ פעולה</button></div>`+(t.after||[]).map((x,k)=>`<div class="row" style="flex-wrap:nowrap;margin-top:6px"><select id="f-af-${ti}-${k}" aria-label="פעולה בסיום" class="en" data-k="trajs.${ti}.after.${k}.ref">${O(acts(),x.sys+'|'+x.act)}</select><button data-a="delaft" data-v="${ti},${k}">מחק</button></div>`).join('')+((t.after||[]).length>1?C(`trajs.${ti}.par`,'הפעל את כולן במקביל',t.par):'')+'</div></div>'});
 return o+'<button class="pri" style="width:100%" data-a="newtr">סיים מסלול והתחל חדש</button>'}
const VAL={servo:'מיקום 0 עד 1',motor:'יעד (ticks)',power:'כוח -1 עד 1',cr:'כוח -1 עד 1'};
const sysTab=()=>S.systems.map((y,i)=>{const p='systems.'+i,pw=y.type=='power'||y.type=='cr';return`<div class="sys"><div class="g">${X(p+'.name','שם המערכת (אנגלית)',y.name)}${L(p+'.type','סוג',TYPES,y.type)}${X(p+'.hw','שם ב-Configuration',y.hw)}${C(p+'.rev','כיוון הפוך',y.rev)}${X(p+'.hw2','התקן שני (לא חובה)',y.hw2)}${y.hw2?C(p+'.rev2','שני הפוך',y.rev2):''}${y.type=='motor'?F(p+'.pow','כוח',y.pow,.1):''}</div>
 ${y.acts.map((a,k)=>`<div class="act">${X(`${p}.acts.${k}.name`,'פעולה',a.name)}${F(`${p}.acts.${k}.val`,VAL[y.type],a.val,y.type=='motor'?50:.05)}${F(`${p}.acts.${k}.time`,y.type=='motor'?'משך משוער':'משך (שניות)',a.time,.1)}<button data-a="delact" data-v="${i},${k}" aria-label="מחק פעולה">✕</button></div>${pw&&a.time>0?C(`${p}.acts.${k}.off`,'כבה בסוף המשך',a.off):''}`).join('')}
 ${y.type=='motor'?'<p class="note">המשך המשוער משפיע רק על הסימולציה. ברובוט הפעולה מסתיימת כשהמנוע מגיע ליעד, או אחרי 4 שניות.</p>':pw?'<p class="note">משך 0: המנוע נשאר דולק עד הפעולה הבאה.</p>':''}
 <div class="row" style="margin-top:8px"><button data-a="newact" data-v="${i}">+ פעולה</button><button data-a="delsys" data-v="${i}">מחק מערכת</button></div></div>`}).join('')+'<button class="pri" style="width:100%" data-a="newsys">+ מערכת חדשה</button>';
const robTab=()=>`<div class="g">${F('robot.l',"אורך (אינץ')",S.robot.l,.5)}${F('robot.w',"רוחב (אינץ')",S.robot.w,.5)}${F('robot.vel','maxWheelVel',S.robot.vel)}${F('robot.acc','maxProfileAccel',S.robot.acc)}${F('robot.dec','minProfileAccel (חיובי)',S.robot.dec)}${F('robot.av','maxAngVel°',S.robot.av,5)}${F('robot.aa','maxAngAccel°',S.robot.aa,5)}${F('robot.track',"trackWidth (אינץ')",S.robot.track,.5)}${F('robot.lat','מקדם תנועה צידית',S.robot.lat,.05)}</div>
<p class="note">העתק את הערכים מ-<bdi>MecanumDrive.PARAMS</bdi>. הם משפיעים על הזמנים בסימולציה בלבד. trackWidth הוא inPerTick × trackWidthTicks, והמקדם הוא inPerTick / lateralInPerTick.</p>
<div class="g">${X('opts.cls','שם המחלקה',S.opts.cls)}<label>שם ב-Driver Station<input id="f-opts-title" data-k="opts.title" value="${esc(S.opts.title)}"></label></div>
<h2 style="font-size:17px;margin:18px 0 8px">שיקוף לצד השני</h2><div class="row"><button data-a="mirror" data-v="y">שקף סביב ציר X</button><button data-a="mirror" data-v="x">שקף סביב ציר Y</button><button data-a="mirror" data-v="r">סובב 180°</button></div>
<h2 style="font-size:17px;margin:18px 0 8px">גיבוי ושיתוף</h2><textarea id="json" aria-label="נתוני הפרויקט">${esc(cur())}</textarea><div class="row" style="margin-top:8px"><button data-a="copyjson">העתק</button><button data-a="import">טען מהטקסט</button><span id="jmsg" class="note"></span></div>`;
function panel(){const f=document.activeElement?.id,y=$('side').scrollTop;$('tabs').innerHTML=Object.entries({path:'מסלול',sys:'מערכות',rob:'רובוט'}).map(([k,v])=>`<button role="tab" id="tab-${k}" aria-selected="${ui.tab==k}" data-a="tab" data-v="${k}">${v}</button>`).join('');
 $('panel').innerHTML={path:pathTab,sys:sysTab,rob:robTab}[ui.tab]();$('side').scrollTop=y;
 const w=ui.tab+ui.t+','+ui.i,q=$('panel').querySelector('.st.sel');if(q&&w!=shown){const d=q.getBoundingClientRect().top-$('side').getBoundingClientRect().top,v=$('side').clientHeight;if(d<0||d>v-320)$('side').scrollTop+=d-v/3}shown=w;if(f&&document.activeElement?.id!=f)$(f)?.focus({preventScroll:true})}
function tools(){$('tools').innerHTML=Object.entries(TOOLS).map(([k,v])=>`<button data-a="tool" data-v="${k}" class="${ui.tool==k?'on':''}" aria-pressed="${ui.tool==k}">${v}</button>`).join('');$('kind').innerHTML=O(kinds(),ui.kind);$('kind').hidden=ui.tool!='add'}
const hi=s=>esc(s).replace(/(\/\/[^\n]*)|(&#34;.*?&#34;)|\b(package|import|public|private|static|final|class|extends|return|new|if|void|boolean|int|double|null)\b|(\.\w+)(?=\()/g,(m,c,q,k,f)=>c?`<span class="m">${c}</span>`:q?`<span class="s">${q}</span>`:k?`<span class="k">${k}</span>`:`<span class="n">${f}</span>`);
function code(){const p=$('out'),a=p.scrollTop,b=p.scrollLeft;p.innerHTML=hi(gen(S,ui.view));p.scrollTop=a;p.scrollLeft=b;['full','tr'].forEach(v=>$('v-'+v).className=ui.view==v?'on':'')}
const calc=()=>{sim=simulate(S);T=min(T,sim.total)};
const draw=()=>{calc();field();timeline();code()};
const all=()=>{draw();panel();tools();buttons()};

/* actions */
const say=(el,m)=>{const o=el.textContent;el.textContent=m;setTimeout(()=>{if(el.isConnected)el.textContent=o},1600)};
const copy=(t,el)=>navigator.clipboard.writeText(t).then(()=>say(el,'הועתק'),()=>say(el,'ההעתקה נחסמה, סמן והעתק ידנית'));
const drop=f=>S.trajs.forEach(t=>{t.steps=t.steps.filter(s=>s.type!='act'||!f(s));t.after=(t.after||[]).filter(a=>!f(a))});
const first=()=>{const y=S.systems.find(y=>y.acts.length);return{sys:y.id,act:y.acts[0].id}};
const A={
 undo(){travel(past,future)},redo(){travel(future,past)},
 new(){S.start=SAMPLE().start;S.trajs=[{name:'traj1',steps:[],after:[],par:false}];pick(0,-1);T=0},
 play(){playing?stop():play()},tab(v){ui.tab=v},tool(v){ui.tool=v},view(v){ui.view=v},
 pick(v){const[t,i]=v.split(',').map(Number);const same=t==ui.t&&i==ui.i;pick(t,same&&i>=0?i:i)},
 newtr(){const n=S.trajs.length+1;S.trajs.push({name:'traj'+n,steps:[],after:[],par:false});pick(n-1,-1);if(ui.tool=='sel')ui.tool='add'},
 deltr(v){S.trajs.splice(+v,1);pick(min(+v,S.trajs.length-1),-1)},
 addact(){insert({type:'act',...first(),mode:'stop',v:0})},
 addstep(v){insert({wait:{type:'wait',sec:.5},turnTo:{type:'turnTo',deg:deg(pos().h+Math.PI/2)},tangent:{type:'tangent',deg:deg(pos().tan+Math.PI/2)}}[v])},
 up(){const a=S.trajs[ui.t].steps;[a[ui.i-1],a[ui.i]]=[a[ui.i],a[ui.i-1]];ui.i--},down(){const a=S.trajs[ui.t].steps;[a[ui.i+1],a[ui.i]]=[a[ui.i],a[ui.i+1]];ui.i++},
 dup(){insert({...S.trajs[ui.t].steps[ui.i]})},del(){if(ui.i>=0)S.trajs[ui.t].steps.splice(ui.i--,1)},
 addaft(v){(S.trajs[v].after??=[]).push(first())},delaft(v){const[t,k]=v.split(',');S.trajs[t].after.splice(k,1)},
 newsys(){S.systems.push({id:uid(),name:'System'+(S.systems.length+1),type:'servo',hw:'servo',rev:false,hw2:'',rev2:false,pow:1,acts:[{id:uid(),name:'open',val:.5,time:.3}]})},
 delsys(v){const y=S.systems.splice(+v,1)[0];drop(a=>a.sys==y.id);fix()},newact(v){const a=S.systems[v].acts;a.push({id:uid(),name:'action'+(a.length+1),val:0,time:.3})},
 delact(v){const[i,k]=v.split(','),a=S.systems[i].acts.splice(k,1)[0];drop(q=>q.act==a.id);fix()},
 mirror(v){const h=a=>deg((v=='y'?-a:v=='x'?180-a:a+180)*D),p=o=>{if('x' in o&&v!='y')o.x=-o.x;if('y' in o&&v!='x')o.y=-o.y;if('h' in o)o.h=h(o.h);if('t' in o)o.t=h(o.t)};p(S.start);
  S.trajs.forEach(t=>t.steps.forEach(s=>{p(s);if(s.type=='tangent'||s.type=='turnTo')s.deg=h(s.deg);if(s.type=='turn'&&v!='r')s.deg=-s.deg}))},
 copy(_,b){copy(gen(S,ui.view),b);return 1},copyjson(_,b){copy(cur(),b);return 1},
 import(){let o;try{o=JSON.parse($('json').value)}catch{}if(!valid(o)){$('jmsg').textContent='הטקסט אינו פרויקט תקין. הפרויקט הנוכחי לא השתנה.';return 1}S=o;pick(0,-1);T=0}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;if(!A[a](b.dataset.v,b)&&a!='play'&&a!='undo'&&a!='redo'){commit();all()}});
$('kind').addEventListener('change',e=>{ui.kind=e.target.value});
function setK(k,v){const p=k.split('.'),l=p.pop();let o=S;for(const x of p)o=o[x];
 if(l=='ref')[o.sys,o.act]=v.split('|');else if(l=='kind'){const e=pos();o.kind=v;o.x??=grid(e.x);o.y??=grid(e.y);o.h??=deg(e.h);o.t??=deg(e.tan)}else o[l]=v}
const POS=/^robot\.(l|w|vel|acc|dec|av|aa|track|lat)$/;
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
  if(w>2.2&&j-i>14){const m=i+j>>1;rec(i,m,a);rec(m,j,deg(tg(m))*D)}else out.push({type:'move',kind:'splineToConstantHeading',x,y,h:deg(b.h),t,v:0})};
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
  insert({type:'move',kind:ui.kind,x:X,y:Y,h:deg(c.h),t:deg(atan2(Y-c.y,X-c.x)),v:0});ui.tab='path';commit();all()}
 else if(drag){drag=null;commit()}};
$('field').addEventListener('pointerup',up);$('field').addEventListener('pointercancel',()=>{if(stroke){stroke=null;field()}if(drag&&!drag.tap)commit();drag=null});

const start=d=>{const l=load();S=valid(d?.S)?d.S:valid(l)?l:SAMPLE();if(d?.ui)Object.assign(ui,d.ui);saved=cur();fix();if(!d&&!l)T=1.2;all()};
const hot=window.claude?.hot;hot?.snapshot?.(()=>({S,ui}));
hot?.ready?hot.ready(start):start(hot?.data);
}
