(function(root){'use strict';
const tasks=[['clean','Gentle cleanser'],['moist','Moisturizer'],['spf','Morning sunscreen SPF 30+'],['evening','Evening cleanse and moisturize'],['protein','Meet personal protein target'],['water','Drink according to thirst and activity'],['creatine','Creatine if appropriate and chosen'],['recovery','Recovery check']];
function day(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function read(s,k,fallback={}){try{return JSON.parse(s.getItem(k))||fallback}catch{return fallback}}
function toggle(data,date,key){if(!tasks.some(t=>t[0]===key))return data;return {...data,[date]:{...data[date],[key]:!data[date]?.[key]}}}
function review(data,date){const d=new Date(date+'T12:00:00');let days=0,done=0;for(let i=0;i<14;i++){const row=data[day(d)]||{};if(tasks.some(([k])=>row[k]))days++;done+=tasks.filter(([k])=>row[k]).length;d.setDate(d.getDate()-1)}return {days,done}}
root.PUPFIT_TRANSFORM={tasks,day,read,toggle,review};
})(typeof window!=='undefined'?window:globalThis);