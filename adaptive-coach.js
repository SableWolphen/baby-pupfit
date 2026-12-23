/* Local, conservative machine-specific training recommendations. */
(function(root){
'use strict';
const number=v=>v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
const valid=(v,min,max)=>{const n=number(v);return n!==null&&n>=min&&n<=max?n:null};
const shift=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
function recovery(records,day){
 const r=records&&records[day]||{},sleep=valid(r.sleep,0,24),fatigue=valid(r.fatigue,0,10),sore=valid(r.sore,0,10),pain=r.pain===true;
 const severe=pain||sleep!==null&&sleep<5||fatigue!==null&&fatigue>=8||sore!==null&&sore>=8;
 const caution=severe||sleep!==null&&sleep<7||fatigue!==null&&fatigue>=6||sore!==null&&sore>=6;
 const complete=sleep!==null&&fatigue!==null&&sore!==null;
 return {pain,level:severe?'rest':caution?'light':complete?'ready':'unknown',message:pain?'Stop painful movements; seek care if pain persists or is severe.':severe?'Take a recovery day. If choosing to train, keep it very easy and stop if symptoms worsen.':caution?'Reduce unlogged sets and avoid increasing resistance today.':complete?'Follow the planned session if you feel well.':'Log sleep, fatigue and soreness to personalize today’s session.'};
}
function history(sessions,name,day){
 return Object.values(sessions||{}).filter(s=>s&&!s.technique&&s.date<day&&s.date>=shift(day,-42)&&['complete','partial'].includes(s.status)).sort((a,b)=>b.date.localeCompare(a.date)).flatMap(s=>{
 const e=(s.exercises||[]).find(x=>x.name===name&&!x.skipped);if(!e)return [];
 const smart=/^EGYM /.test(name),rows=(e.setData||[]).filter(x=>!x.extra&&x.done&&number(x.reps)>0&&(smart?number(x.outWeight)>0&&number(x.returnWeight)>0:number(x.weight)>0));
 if(!rows.length)return [];
 const score=Math.max(...rows.map(x=>(smart?number(x.outWeight):number(x.weight))*(1+Math.min(20,number(x.reps))/30)));
 return [{date:s.date,score,rows,effort:number(e.effort),target:e.setsTarget,smart}];
 });
}
function trend(sessions,name,day){
 const h=history(sessions,name,day);if(h.length<2)return {count:h.length,state:'baseline',pct:null};
 // Smart-machine resistance modes are not necessarily comparable; never use them for automatic load/volume increases.
 if(h[0].smart)return {count:h.length,state:'smart',pct:null};
 const pct=100*(h[0].score/h[1].score-1);
 return {count:h.length,state:pct>3?'up':pct<-5?'down':'steady',pct};
}
function performance(d,sessions,day,state,intro=false){
 const cap=d[1],base=intro?Math.min(2,cap):cap,h=history(sessions,d[0],day),last=h[0],t=trend(sessions,d[0],day);
 if(state.level==='rest')return {sets:Math.min(1,base),reason:'Recovery day'};
 if(state.level==='light'||t.state==='down')return {sets:Math.max(1,base-1),reason:'Reduced for recovery or declining performance'};
 if(!last||last.smart)return {sets:base,reason:last?.smart?'EGYM calibration stays in control':'Establish working sets'};
 const target=Math.min(cap,Math.max(1,Number(last.target)||base)),core=last.rows.filter(x=>!x.extra).slice(0,target);
 if(!core.length)return {sets:base,reason:'Need completed working sets'};
 if(last.effort===0||core.some(x=>number(x.reps)<d[2]))return {sets:Math.max(1,Math.min(base,target)-1),reason:'Last session was challenging; rebuild clean reps'};
 if(core.length<target)return {sets:Math.min(base,target),reason:'Repeat target before adding volume'};
 if(h.length>=2&&state.level==='ready'&&h.slice(0,2).every(v=>v.effort>=2&&v.rows.filter(x=>!x.extra).length>=Math.min(cap,Math.max(1,Number(v.target)||base))&&v.rows.filter(x=>!x.extra).every(x=>number(x.reps)>=d[2])))return {sets:Math.min(base,target+1),reason:'Two consistent sessions; gradually restore planned volume'};
 return {sets:Math.min(base,target),reason:'Repeat working-set target'};
}
function sets(d,sessions,day,recoveryState,intro){
 return performance(d,sessions,day,recoveryState,intro).sets;
}
function progression(ex,previous,day,priorDate,state,trendState){
 const rows=(previous?.setData||[]).filter(x=>!x.extra&&x.done&&number(x.reps)>0&&number(x.weight)>0);
 if(!rows.length)return null;
 const weights=rows.map(x=>number(x.weight)),last=weights[weights.length-1],effort=number(previous.effort);
 const required=Math.max(1,previous.setsTarget||ex.setsTarget||1);
 const stale=!priorDate||priorDate<shift(day,-21);
 const tooHard=rows.some(x=>number(x.reps)<ex.min)||effort===0;
 const canIncrease=!stale&&rows.length>=required&&weights.every(w=>w===last)&&rows.every(x=>number(x.reps)>=ex.max)&&effort!==null&&effort>=2&&['ready','unknown'].includes(state.level)&&trendState!=='down';
 const factor=tooHard||stale?.95:canIncrease?(ex.size==='big'?1.05:1.025):1;
 const load=Math.max(.5,Math.round(last*factor*2)/2);
 return {load,action:tooHard||stale?'Reduce':canIncrease&&load>last?'Increase':'Repeat',stale};
}
function baseline(entry,ex){
 if(!entry||/^EGYM /.test(ex.name))return null;
 const w=valid(entry.weight,0.5,2000),reps=valid(entry.reps,1,30),rir=valid(entry.rir,0,5);
 if(w===null||reps===null||rir===null)return null;
 const load=Math.max(.5,Math.floor(w*(reps<ex.min||rir<2?.95:1)*2)/2);
 return {load:load+' lb',action:'Baseline',text:'Based on your entered working set, start around '+load+' lb or the next lower available stack setting. Use clean reps and leave 2–3 in reserve.'};
}
root.PUPFIT_ADAPTIVE={recovery,history,trend,sets,performance,baseline,progression};
})(typeof window!=='undefined'?window:globalThis);
