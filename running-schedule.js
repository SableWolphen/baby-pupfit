(function(root){'use strict';
const KEY='pupfit_hybrid_v1';
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function shift(date,n){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)}
function read(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}}
function number(v){return v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null}
function validDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))}
function days(a,b){return Math.round((Date.parse(a)-Date.parse(b))/86400000)}
function weekFor(date){const s=read();return validDate(s.start)?Math.max(0,Math.floor(days(date,s.start)/7)):0}
function target(date,s=read(),state={level:'unknown'}){if(!validDate(date))return null;const d=new Date(date+'T12:00:00').getDay(),hybrid=s.enabled===true,race=validDate(s.race)?days(s.race,date):null;
if(state.level==='rest')return{title:'Recovery first',description:'Rest today; do not make up missed mileage.',hold:true};
if(!hybrid){if(d===0)return{title:'Sunday optional easy run',description:'20–35 minutes conversational or rest.',miles:null};if(d===2||d===4)return{title:'Optional easy cardio',description:'15–25 minutes conversational; skip if fatigued.'};return null}
if(race===-1)return{title:'Post-race recovery',description:'Rest or gentle movement if comfortable; no catch-up workouts.',hold:true};
if(race===0)return{title:'Race day',description:'Half-marathon only if prepared and well; no automatic race readiness guarantee.',hold:true};
if(d!==0&&d!==2&&d!==3)return null;
if(state.level==='light')return{title:'Recovery option',description:'Rest or gentle walking if comfortable; skip running if fatigued.',hold:true};

const base=number(s.base),weekly=number(s.weekly),ready=base!==null&&base>0&&weekly!==null&&weekly>=base&&weekly>0;
if(!ready)return{title:d===0?'Sunday easy run / walk': 'After-work easy run / walk',description:'Enter your recent running baseline first. Until then, keep any activity within your familiar comfortable duration.',hold:true};
if(race!==null&&race>=0&&race<=7)return{title:'Race-week taper',description:'Short easy running or rest; reduce lifting and avoid hard efforts. Follow your clinician or coach if needed.',minutes:d===0?'15–20':'15–20'};
const w=validDate(s.start)?Math.max(0,Math.floor(days(date,s.start)/7)):0;
const approved=Math.max(0,Math.min(w,Math.floor(number(s.approved)||0))),step=Math.min(.5,base*.1,weekly*.05),build=base+Math.floor((approved+1)*.75)*step,cut=approved>0&&(approved+1)%4===0;
const miles=Math.floor(Math.min(10,weekly*.6,cut?build*.8:build)*10)/10;
return d===0?{title:'Sunday long easy run',description:'Conversational pace; walk breaks welcome. Repeat a week if recovery suffers.',miles:miles>0?miles:null}:{title:'After-work easy run',description:'Conversational pace. Keep within recent weekly mileage; walk or shorten as needed.',minutes:weekly<6?'10–15':weekly<12?'15–25':'20–30'};
}
function strength(date,plans,cfg=read(),priorMiles=0){const d=new Date(date+'T12:00:00').getDay(),p=plans[d];if(!p||cfg.enabled!==true)return p||null;if(d===3)return null;const race=validDate(cfg.race)?days(cfg.race,date):null;if(race===0||race!==null&&race>=-1&&race<0)return null;const sun=target(shift(date,2),cfg),base=number(cfg.base),taper=race!==null&&race>=0&&race<=7,friday=d===5&&(sun?.miles>=5||base>=5||sun?.title==='Race day'),monday=d===1&&priorMiles>=5;if(!taper&&!friday&&!monday)return p;return {...p,note:p.note+' Recovery-adjusted: fewer sets, no forced reps; follow EGYM calibration.',ex:p.ex.map(e=>[e[0],Math.max(1,e[1]-1),...e.slice(2)])}}
function forDate(date){return target(date)}
root.PUPFIT_RUNNING={forDate,weekFor,target,strength,read,shift,days,KEY};
})(window);