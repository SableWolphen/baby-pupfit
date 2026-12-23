// Use a separate key per date so restoring a backup can add missing days
// without replacing newer local measurements or touching old progress pages.
(function(root){
'use strict';
const prefix='pupfit_checkin_v1_';
const fields=[
 ['protein','Protein','g',0,1000,1],['steps','Steps','steps',0,200000,1],
 ['sleep','Sleep','h',0,24,0.1],['calories','Energy','kcal',0,30000,1],['carbs','Carbs','g',0,5000,1],['fat','Fat','g',0,3000,1],
 ['weight','Weight','lb',1,2000,0.1],
 ['waist','Waist','in',1,250,0.1],['hips','Hips','in',1,250,0.1],['thigh','Mid-thigh','in',1,150,0.1]
];
function validDate(date){
 if(!/^\d{4}-\d\d-\d\d$/.test(date))return false;
 const d=new Date(date+'T12:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===date;
}
function clean(row){
 const values={};
 for(const [key,,,min,max,step] of fields){
   const n=row?.[key];
   if(Number.isFinite(n)&&n>=min&&n<=max&&Math.abs(n/step-Math.round(n/step))<1e-6)values[key]=n;
 }
 return values;
}
function summary(rows,today,shift){
 const days=Object.keys(rows).filter(d=>validDate(d)&&d<=today).sort().reverse();
 return fields.map(([key,label,unit],index)=>{
   const dates=days.filter(d=>rows[d][key]!=null);
   const latest=dates[0],value=rows[latest]?.[key];
   if(index<6){
     const recent=dates.filter(d=>d>=shift(today,-6));
     const avg=recent.length?recent.reduce((sum,d)=>sum+rows[d][key],0)/recent.length:null;
     return {key,label,unit,count:recent.length,avg:avg==null?null:Number(avg.toFixed(key==='sleep'?1:0))};
   }
   const prior=latest&&dates.find(d=>d<=shift(latest,-7));
   return {key,label,unit,latest,value,prior,change:prior?Number((value-rows[prior][key]).toFixed(1)):null};
 });
}
function overlay(data,storage,read){
 const rows={...data};
 for(let i=0;i<storage.length;i++){
   const k=storage.key(i);
   if(!k?.startsWith(prefix))continue;
   const d=k.slice(prefix.length);
   if(validDate(d))rows[d]={...rows[d],...clean(read(k))};
 }
 return rows;
}
function create({today,shift,shortDate,read}){
 const $=id=>document.getElementById(id);
 let date,original,dirty=false;
 const form=$('checkForm'),day=$('checkDate'),status=$('checkStatus');
 day.max=today;
 const input=([key,label,unit,min,max,step])=>'<label>'+label+(key==='steps'?'':' ('+unit+')')+
   '<input type="number" id="log-'+key+'" inputmode="'+(step===1?'numeric':'decimal')+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
 $('dailyFields').innerHTML=fields.slice(0,3).map(input).join('');
 $('foodFields').innerHTML=fields.slice(3,6).map(input).join('');
 $('measureFields').innerHTML=fields.slice(6).map(input).join('');
 function records(){
   const rows={};
   const merge=(d,row)=>{if(validDate(d)&&d<=today)rows[d]={...rows[d],...clean(row)}};
   for(const key of ['pupfit_progress_v1','pupfit_physique_checkins_v1','pupfit_recomp_checkins_v1']){
     for(const [d,row] of Object.entries(read(key)))merge(d,row);
   }
   for(const [d,row] of Object.entries(read('pupfit_adaptive_recovery_v1')))merge(d,{sleep:row?.sleep});
   const entries=overlay(rows,localStorage,read);
   return Object.fromEntries(Object.entries(entries).filter(([date])=>date<=today));
 }
 function render(){
   const rows=records(),stats=summary(rows,today,shift);
   $('averages').innerHTML=stats.slice(0,3).map(s=>'<div><span>'+s.label+'</span><b>'+
     (s.avg==null?'—':s.avg.toLocaleString()+(s.key==='steps'?'':' '+s.unit))+'</b><small>'+s.count+' of 7 days</small></div>').join('');
   const food=stats.slice(3,6).filter(x=>x.count);
   $('foodStats').innerHTML=food.map(x=>'<div class="stat"><span>'+x.label+' · '+x.count+' logged days</span><b>'+x.avg+' '+x.unit+'</b></div>').join('');
   const protein=rows[today]?.protein;
   $('proteinToday').textContent=protein==null?'Add today’s protein to see progress toward 130 g.':
     protein+' g today · '+(protein>=130?'130 g reference reached':(130-protein)+' g to the 130 g reference');
   const measures=stats.slice(6).filter(s=>s.latest);
   $('changes').innerHTML=measures.map(s=>{
     const delta=s.prior?(s.change>0?'+':'')+s.change+' '+s.unit+' since '+shortDate(s.prior):'Compare entries 7+ days apart';
     return '<div class="stat"><div><b>'+s.label+'</b><span class="tiny"> · '+shortDate(s.latest)+'</span><div class="tiny">'+delta+'</div></div><b>'+s.value+' '+s.unit+'</b></div>';
   }).join('')||'<p class="sub">Add any measurements below to start. Each one has its own baseline.</p>';
   const last=measures.filter(s=>s.key!=='weight').map(s=>s.latest).sort()[0];
   $('measureDue').textContent=!last?'Optional weekly check':shift(last,7)<=today?'Ready for another optional check':'Next check around '+shortDate(shift(last,7));
   const history=Object.keys(rows).filter(d=>Object.keys(rows[d]).length).sort().reverse();
   $('entryList').innerHTML=history.map(d=>'<button type="button" data-entry="'+d+'"><b>'+shortDate(d)+' · '+d.slice(0,4)+'</b><span class="tiny">'+
     fields.filter(([key])=>rows[d][key]!=null).map(([key,label,unit])=>label+' '+rows[d][key]+(key==='steps'?'':' '+unit)).join(' · ')+'</span></button>').join('')||'<p class="sub">No entries yet.</p>';
 }
 function load(d){
   day.value=date=d;
   original=localStorage.getItem(prefix+d);
   const row=records()[d]||{};
   for(const [key] of fields)$('log-'+key).value=row[key]??'';
   $('removeEntry').hidden=original===null;
   status.textContent='';
   dirty=false;
 }
 function choose(d){
   if(!validDate(d)||d>today||(dirty&&!confirm('Discard unsaved changes for '+shortDate(date)+'?'))){day.value=date;return}
   load(d);
 }
 day.onchange=()=>choose(day.value);
 $('checkToday').onclick=()=>choose(today);
 $('entryList').onclick=event=>{
   const d=event.target.closest('[data-entry]')?.dataset.entry;
   if(d){choose(d);day.focus()}
 };
 form.oninput=event=>{if(event.target!==day){dirty=true;status.textContent='Unsaved changes'}};
 function write(row){
   if(!validDate(date)||day.value!==date||date>today)return;
   try{
     if(localStorage.getItem(prefix+date)!==original){
       status.textContent='Another tab changed this entry. Reload before editing.';
       return;
     }
     if(row)localStorage.setItem(prefix+date,JSON.stringify(row));
     else localStorage.removeItem(prefix+date);
   }catch{
     status.textContent='Could not save. Check browser storage and try again.';
     return;
   }
   load(date);
   render();
   status.textContent=(row?'Saved · ':'Removed · ')+shortDate(date);
 }
 form.onsubmit=event=>{
   event.preventDefault();
   const row={};
   for(const [key] of fields){
     const v=$('log-'+key).value;
     if(v!=='')row[key]=Number(v);
   }
   if(!Object.keys(row).length){status.textContent='Add at least one value.';return}
   write(row);
 };
 $('removeEntry').onclick=()=>{
   if(confirm('Remove the check-in for '+shortDate(date)+'? Separate recovery and older progress records will stay.'))write(null);
 };
 return {open(){if(!dirty)load(date||today);render()}};
}
root.PUPFIT_CHECK={create,overlay,summary,clean,validDate,prefix};
})(window);
