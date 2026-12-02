(function(root){'use strict';
const KEY='pupfit_week_replan_v1',shift=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)},dow=d=>new Date(d+'T12:00:00Z').getUTCDay(),monday=d=>shift(d,-((dow(d)+6)%7)),kind=p=>/lower/i.test(p?.name||'')?'lower':/upper/i.test(p?.name||'')?'upper':null;
const actual=s=>!!s&&(s.exercises||[]).some(e=>(e.setData||[]).some(x=>x.done&&Number(x.reps)>0)||e.run?.done);
const touched=s=>!!s&&(s.exercises||[]).some(e=>e.skipped||e.effort!=null||e.run?.done||(e.setData||[]).some(x=>x.done||[x.weight,x.outWeight,x.returnWeight,x.reps].some(v=>v!==undefined&&v!==null&&v!=='')));
function build({date,plans,sessions={},scheduled,enabled=true,hybrid=false,restDays={},recovery={},race=null}){
const mon=monday(date),dates=Array.from({length:7},(_,i)=>shift(mon,i)),byDate={},missed=[],changes=[],map={};for(const s of Object.values(sessions))if(s?.date&&(!byDate[s.date]||touched(s)))byDate[s.date]=s;
for(const d of dates){const p=scheduled(d),s=byDate[d];map[d]={plan:p,locked:touched(s),rest:!!restDays[d],actual:actual(s),source:d};if(restDays[d]&&!touched(s))map[d].plan=null;if(d<date&&p&&[1,2,4,5].includes(dow(d))&&!actual(s)&&!restDays[d]&&!s?.exercises?.every(e=>e.skipped))missed.push({date:d,plan:p});else if(d<date&&p&&[1,2,4,5].includes(dow(d))&&!actual(s)&&!restDays[d]&&(!s||!s.exercises?.length)) {if(!missed.some(x=>x.date===d))missed.push({date:d,plan:p})}}
if(!enabled)return{map,missed,changes};
for(const m of missed){const type=kind(m.plan);if(!type)continue;const candidate=dates.find(d=>{const x=map[d],day=dow(d);if(d<date||x.locked||x.rest||!x.plan||kind(x.plan)!==type||![1,2,4,5].includes(day)||recovery[d]?.pain===true)return false;return true});if(!candidate)continue;
const x=map[candidate];if(x.adjusted)continue;const original=x.plan;const have=new Set(original.ex.map(e=>e[0]));const missing=m.plan.ex.find(e=>e[4]==='big'&&!have.has(e[0]));let ex=original.ex.map(e=>[...e]);if(missing){const i=ex.findIndex(e=>e[4]==='small'&&e[0]!=='Ab Crunch Machine');if(i>=0){const n=ex[i][1];ex[i]=[missing[0],Math.min(2,n),...missing.slice(2)]}}
x.plan={...original,ex,note:original.note+' Weekly adjustment: missed '+type+' session; prioritize key movements without extra sets.'};x.adjusted=true;changes.push({from:m.date,to:candidate,type,mode:'consolidated'});
}
return {map,missed,changes}}
root.PUPFIT_WEEK={KEY,build,monday,shift,actual,touched};
})(window);