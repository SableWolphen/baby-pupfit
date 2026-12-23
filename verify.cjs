const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');

// 1. Every inline script in every page must at least parse.
// Covers every page and every script file, so a broken page can't ship unnoticed.
const files = fs.readdirSync('.').filter(f => f.endsWith('.html')).sort();
for (const f of files)
  for (const [, js] of fs.readFileSync(f, 'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))
    new vm.Script(js, { filename: f });
for (const f of fs.readdirSync('.').filter(f => f.endsWith('.js')).sort())
  new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f });
// Every local script and stylesheet a page loads must exist.
for (const f of files)
  for (const [, ref] of fs.readFileSync(f, 'utf8').matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"#:]+?)(?:\?[^"]*)?"/g))
    assert.ok(fs.existsSync(ref), f + ' loads missing file ' + ref);
console.log('All JavaScript parses.');

// ---- DOM + storage mocks ----
function mkEl(id) {
  return {
    id, style: {}, dataset: {}, value: '', textContent: '', innerHTML: '',
    disabled: false, files: [],
    classList: { add() {}, remove() {}, toggle() {} },
    querySelectorAll: () => [], closest: () => null,
    addEventListener() {}, children: [], appendChild(node) { this.children.push(node); return node; }, append(...nodes) { this.children.push(...nodes); }, replaceChildren(...nodes) { this.children = nodes; }, before(...nodes) { this.beforeNodes = nodes; }, remove() {}, click() {},
    scrollIntoView() {}, setAttribute() {},
  };
}
function makeStorage(seed) {
  const m = new Map(Object.entries(seed || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    _map: m,
  };
}
function run(date, seed = {}) {
  const elements = new Map();
  const el = id => { if (!elements.has(id)) elements.set(id, mkEl(id)); return elements.get(id); };
  const storage = makeStorage({pupfit_split_v1:JSON.stringify("classic"),pupfit_personal_coach_v1:{mode:'balanced',minutes:60},...seed});
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [date + 'T12:00:00'])); }
    static now() { return +new FakeDate(); }
  }
  const ctx = {
    window: {}, document: { getElementById: el, querySelectorAll: () => [], addEventListener() {}, createElement: () => mkEl('x'), body: mkEl('body') },
    localStorage: storage, Date: FakeDate, alert() {}, prompt() { return ''; }, setTimeout() { return 0; }, clearTimeout() {},
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('plan.js', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync('check-in.js', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync('beginner.js','utf8'),ctx);
  vm.runInContext(fs.readFileSync('adaptive-coach.js','utf8'),ctx);
  vm.runInContext(fs.readFileSync('running-schedule.js','utf8'),ctx);
  vm.runInContext(fs.readFileSync('sprint.js','utf8'),ctx);
  vm.runInContext(fs.readFileSync('week-coach.js','utf8'),ctx);
  vm.runInContext(fs.readFileSync('personal-coach.js','utf8'),ctx);
  let js = [...fs.readFileSync('index.html', 'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];

  const anchor = "\nshow('workout',false);";
  assert.ok(js.includes(anchor), 'expected workout init anchor in index.html');
  js = js.replace(anchor, '\nwindow.__test={busyOptions,busySwap,addExtraSet,adjustLoggedReps,renderToday,renderWorkout,renderCalendar,showDay,checkIns,prescription,advice,backupData,importBackup,session,recentMissed,isMissedDay,restSeconds,getRun,pace,runLog,detectPRs,cycleSwap,today,plans,get sessions(){return sessions},get swaps(){return swaps},completeAll,toast};' + anchor);
  vm.runInContext(js, ctx);
  return { ctx, el, storage, t: ctx.window.__test };
}

// 2. All seven days render without throwing; weekend behavior correct.
const week = ['2026-09-26', '2026-09-27', '2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02'];
for (const date of week) {
  const r = run(date);
  r.t.renderToday(); r.t.renderWorkout(); r.t.renderCalendar();
  if (date === '2026-09-26') assert.match(r.el('todayCard').innerHTML, /Active Recovery/);          // Saturday light training
  if (date === '2026-09-27') assert.match(r.el('todayCard').innerHTML, /easy run|running guidance/i);      // Sunday run
  if (date === '2026-09-28') assert.match(r.el('todayCard').innerHTML, /Upper A/);       // Monday plan
}

// 3. Smart-weight prescription logic.
{
  const ex = (name, setsTarget = 3, min = 8, max = 12, size = 'big') => ({ name, setsTarget, min, max, size });
  let r = run('2026-09-28');
  assert.equal(r.t.prescription(ex('EGYM Leg Press')).load, 'EGYM calibrated');
  assert.equal(r.t.prescription(ex('Lat Pulldown')).weight,20);
  assert.equal(r.t.prescription(ex('Unlisted machine')).load,'Lowest pin or 0 lb added');
  assert.equal(r.t.prescription(ex('Horizontal Hack Squat')).weight,0);
  assert.equal(r.t.prescription(ex('ISO-Lateral Lat Pulldown')).load,'10 lb added total');
  assert.equal(r.t.prescription(ex('Glute Kickback Machine')).load,'10 lb per leg');
  assert.match(r.t.prescription(ex('EGYM Leg Press')).text,/seated weight stack.*50 lb/);
  assert.equal(r.t.prescription(ex('EGYM Leg Press')).weight,undefined);

  const doneSets = (w, reps) => Array.from({ length: 3 }, () => ({ weight: w, reps, done: true }));
  const seedSession = exercises => ({
    pupfit_workout_sessions_v2: {
      'seed|9': { id: 'seed|9', date: '2026-09-27', dow: 0, name: 'Seed', status: 'complete', exercises },
    },
  });
  // all sets at top of range + decent effort -> Increase
  r = run('2026-09-29', seedSession([{ name: 'Lat Pulldown', setsTarget: 3, setData: doneSets(50, 12), effort: 2 }]));
  assert.equal(r.t.prescription(ex('Lat Pulldown')).action, 'Increase');
  // reps below min -> Reduce
  r = run('2026-09-29', seedSession([{ name: 'Lat Pulldown', setsTarget: 3, setData: doneSets(50, 6), effort: 2 }]));
  assert.equal(r.t.prescription(ex('Lat Pulldown')).action, 'Reduce');
  // mid-range repeat
  r = run('2026-09-29', seedSession([{ name: 'Lat Pulldown', setsTarget: 3, setData: doneSets(50, 10), effort: 2 }]));
  const rx = r.t.prescription(ex('Lat Pulldown'));
  assert.equal(rx.action, 'Repeat');
  assert.match(rx.load, /50 lb/);
}

// 4. Curvy Athletic split and historical workout integrity.
{
 const r=run('2026-09-28'),p=r.t.plans;
 assert.equal(Object.keys(p).length,6);
 assert.match(p[1].name,/Upper A/);
 assert.match(p[2].name,/Lower A/);
 assert.match(p[3].name,/Upper B/);
 assert.match(p[4].name,/Lower C/);
 assert.match(p[5].name,/Light/);
 assert.match(p[6].name,/Active Recovery/);
 for(const d of [2,4]){assert.equal(p[d].ex[0][0],'Booty Builder Hip Thrust');assert.ok(p[d].ex.some(e=>e[0]==='Booty Builder Hip Abduction'));assert.ok(p[d].ex.some(e=>e[0]==='EGYM Leg Extension'));}
 for(const d of [1,3]){for(const name of ['EGYM Biceps Curl','EGYM Triceps Press','Ab Crunch Machine'])assert.ok(p[d].ex.some(e=>e[0]===name));assert.ok(!p[d].ex.some(e=>/Leg (Press|Curl|Extension)/.test(e[0])));}
 assert.ok(p[4].ex.some(e=>e[0]==='Ab Crunch Machine'));
 const saved={"2026-09-28|1":{id:'2026-09-28|1',date:'2026-09-28',dow:1,name:'Historic Upper',status:'partial',exercises:[{name:'ISO-Lateral Lat Pulldown',setsTarget:2,min:8,max:12,setData:[{weight:50,reps:9,done:true}]}]}};
 const r2=run('2026-09-28',{pupfit_workout_sessions_v2:saved});
 assert.equal(r2.t.session().name,p[1].name);
 assert.equal(r2.t.session().exercises.length,p[1].ex.length);
 assert.equal(r2.t.session().exercises.find(e=>e.name==='ISO-Lateral Lat Pulldown').setData[0].weight,50);
 const past=run('2026-09-29',{pupfit_workout_sessions_v2:saved});
 assert.equal(past.t.sessions['2026-09-28|1'].name,'Historic Upper');
 assert.equal(past.t.sessions['2026-09-28|1'].exercises.length,1);
}

// 4b. Introductory training, machine swaps, and protection for logged history.
{
  const r=run('2026-09-28');
  assert.ok(r.t.session().exercises.every(e=>e.setsTarget<=2),'intro uses no more than two sets');
  for(const k of Object.keys(r.t.plans))for(const e of r.t.plans[k].ex){
    assert.ok(r.t.swaps[e[0]].length>=2,'at least two swaps for '+e[0]);
    assert.ok(r.t.swaps[e[0]].every(n=>typeof n==='string'&&n.length>0),'valid named alternatives');
  }
  const ex=r.t.session().exercises[0],original=ex.name;
  ex.setData[0].weight=40;ex.setData[0].reps=10;ex.setData[0].done=true;
  r.t.cycleSwap(ex);assert.equal(ex.name,original,'do not swap and mix logged loads');
}

// 5. Backup collects every pupfit_* key and round-trips.
{
  const seed = {
    pupfit_workout_sessions_v2: { a: 1 },
    pupfit_progress_v1: { '2026-09-28': { sleep: 5 } },
    pupfit_run_2026: 'x',
    unrelated: 'nope',
  };
  const r = run('2026-09-28', seed);
  const b = r.t.backupData();
  assert.equal(b.v, 1);
  assert.equal(b.app, 'baby-pupfit');
  assert.ok(b.exportedAt);
  assert.deepEqual(Object.keys(b.data).sort(), ['pupfit_personal_coach_v1', 'pupfit_progress_v1', 'pupfit_run_2026', 'pupfit_split_v1', 'pupfit_workout_sessions_v2']);
  // restore into a fresh browser: seed data survives intact (app may add today's session on load)
  const r2 = run('2026-09-28', b.data);
  assert.equal(JSON.parse(r2.storage.getItem('pupfit_workout_sessions_v2')).a, 1);
  assert.deepEqual(JSON.parse(r2.storage.getItem('pupfit_progress_v1')), { '2026-09-28': { sleep: 5 } });
}

// 6. Past core days remain visible; today and light Friday/Saturday are not missed days.
{
 const r=run('2026-09-30',{pupfit_workout_sessions_v2:{'m|1':{id:'m|1',date:'2026-09-28',dow:1,name:'x',status:'complete',exercises:[]}}});
 assert.ok(r.t.recentMissed().some(x=>x.iso==='2026-09-29'));
 assert.equal(r.t.isMissedDay('2026-09-30',3),false,'today is never a missed day');
 const following=run('2026-10-01');assert.equal(following.t.isMissedDay('2026-09-30',3),true,'unlogged past Wednesday is a missed core day');
 assert.equal(r.t.isMissedDay('2026-09-29',2),true);
 const r2=run('2026-10-02'),ss=r2.t.session();
 assert.equal(ss.carriedFrom,undefined);
 assert.equal(ss.exercises.length,r2.t.plans[5].ex.length);
 assert.match(r2.el('todayCard').innerHTML,/Start workout/);
 const r3=run('2026-10-03');r3.t.renderCalendar();
 assert.match(r3.el('calendar').innerHTML,/missed/);
}

// 8. Rest timer durations, swaps, PRs, run log, PWA files.
{
  const r = run('2026-09-28');
  assert.equal(r.t.restSeconds('big'), 150);
  assert.equal(r.t.restSeconds('small'), 90);

  // Every plan exercise has swap options; cycling works and returns to base.
  const names = new Set();
  for (const k of Object.keys(r.t.plans)) for (const e of r.t.plans[k].ex) names.add(e[0]);
  for (const n of names) assert.ok((r.t.swaps[n] || []).length > 0, 'swap for ' + n);
  const s = r.t.session(), e = s.exercises[0], n0 = e.name;
  for(const alt of r.t.swaps[n0]){r.t.cycleSwap(e);assert.equal(e.name,alt);}
  r.t.cycleSwap(e);assert.equal(e.name,n0);

  // Run log: pace math, JSON + legacy 'done' values.
  const r2 = run('2026-09-28', {
    'pupfit_run_2026-09-27': JSON.stringify({ miles: 4, mins: 36, done: true }),
    'pupfit_run_2026-09-26': 'done'
  });
  assert.equal(r2.t.pace(4, 36), '9:00');
  const rl = r2.t.runLog();
  assert.equal(rl[0].date, '2026-09-27');
  assert.equal(rl[0].miles, 4);
  assert.equal(r2.t.getRun('2026-09-26').done, true);

  r2.t.showDay('2026-09-27');
  assert.match(r2.el('dayDetail').innerHTML, /Logged run: 4 mi/);
  assert.match(r2.el('dayDetail').innerHTML, /9:00 \/mi/);
  r2.t.showDay('2026-09-26');
  assert.match(r2.el('dayDetail').innerHTML, /Logged run/);
  assert.doesNotMatch(r2.el('dayDetail').innerHTML, /0 mi/);
  // PR detection: beats history, ignores EGYM (no weight) and first-timers.
  const r3 = run('2026-09-29', { pupfit_workout_sessions_v2: { 'h|1': { id: 'h|1', date: '2026-09-28', dow: 1, name: 'x', status: 'complete', exercises: [{ name: 'Lat Pulldown', skipped: false, setData: [{ weight: 50, reps: 12, done: true }] }, { name: 'EGYM Leg Press', skipped: false, setData: [{ weight: '', reps: 12, done: true }] }] } } });
  const prs = r3.t.detectPRs({ id: 'now', exercises: [
    { name: 'Lat Pulldown', skipped: false, setData: [{ weight: 55, reps: 12, done: true }] },
    { name: 'EGYM Leg Press', skipped: false, setData: [{ weight: '', reps: 12, done: true }] },
    { name: 'Cable Lateral Raise', skipped: false, setData: [{ weight: 20, reps: 12, done: true }] }
  ]});
  assert.equal(JSON.stringify(prs), JSON.stringify([{ name: 'Lat Pulldown', prev: 50, now: 55 }]));
}

// 9. PWA packaging files.
{
  for (const f of ['manifest.json', 'sw.js', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])
    assert.ok(fs.existsSync(f), f + ' exists');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('rel="manifest"'), 'manifest linked');
  assert.ok(fs.existsSync('polish.css'),'shared app stylesheet exists');

  assert.match(html,/href="workout\.css\?v=\d+"/);
  assert.deepEqual([...html.matchAll(/data-tab="(.*?)"/g)].map(m=>m[1]),['workout','calendarSec','progressSec']);
  assert.doesNotMatch(html,/<a\b(?! class="demoLink)|id="(?:growth|plan|today|personalBrief|dailyCare|stuffie|sprintHome|hybridToday|pelvicPanel)"/);
  assert.ok(html.includes('id="checkpoint"'));
  assert.ok(html.includes('id="backup"'));
  assert.ok(html.includes('class="brand-line"'),'refreshed header present');
  assert.ok(html.includes('class="progressRail"'),'home workout progress present');
  for (const page of ['progress.html','meals.html','machine-plan.html'])
    assert.ok(fs.readFileSync(page,'utf8').includes('href="polish.css"'),page+' has shared styles');
  assert.ok(html.includes("serviceWorker.register('sw.js')"), 'SW registered');
  const sw = fs.readFileSync('sw.js', 'utf8');
  assert.ok(/pupfit-v\d+/.test(sw), 'SW cache is versioned');
  assert.ok(sw.includes("mode === 'navigate'"), 'SW uses network-first for navigations');

  const cache=JSON.parse(sw.match(/const A = (\[[^;]+\])/)[1].replaceAll("'",'"'));
  for(const [,ref] of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"#]+?)"/g)){
    assert.ok(cache.includes('./'+ref),'missing offline dependency: '+ref);
  }
  for(const asset of cache)assert.ok(fs.existsSync(asset.split('?')[0]),'asset missing: '+asset);
}
{
  // Detailed weight and rep inputs belong on Workout, not the home screen.
  const r = run('2026-09-28');
  assert.doesNotMatch(r.el('todayExercises').innerHTML, /data-qw/);
  assert.doesNotMatch(r.el('todayExercises').innerHTML, /data-qr/);
  assert.match(r.el('todayExercises').innerHTML, /data-homecheck/);
}
// 12. Today progress header + per-machine checklist label.
{
  const r = run('2026-09-28');
  // Progress now lives in the Today hero card (single-hero dashboard, Dec 2026).
  let html = r.el('todayCard').innerHTML;
  assert.match(html, /Workout progress/);
  assert.match(html, /role="progressbar"/);
  // all machines done -> celebration state
  const s = r.t.session();
  s.exercises.forEach(e => { e.skipped = false; (e.setData || []).forEach(x => { x.done = true; if (!Number(x.reps)) x.reps = '8' }) });
  r.t.renderToday();
  html = r.el('todayCard').innerHTML;
  assert.match(html, /Review workout/);
  assert.ok(html.includes(s.exercises.length + ' / ' + s.exercises.length), 'N/N progress');
}

// 13. Whole-workout check-off.
{
  const r = run('2026-09-28');
  assert.match(r.el('todayCard').innerHTML,/Start workout/);
  assert.match(r.el('todayExercises').innerHTML, /TAP TO LOG SETS/);
  const s = r.t.session();
  assert.ok(s.status !== 'complete', 'starts incomplete');
  assert.equal(r.t.completeAll(s),false,'cannot fill in fake sets');
  assert.notEqual(s.status,'complete');
  for(const e of s.exercises)for(const set of e.setData||[]){set.reps=e.min;set.done=true}
  assert.equal(r.t.completeAll(s),true);
  assert.equal(s.status,'complete');
  r.t.renderToday();
  assert.match(r.el('todayCard').innerHTML,/Review workout/);
}
// Physique dashboard and updated training split
{
 const home=fs.readFileSync('index.html','utf8'),goal=fs.readFileSync('physique-goal.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
 assert.match(goal,/pupfit_physique_checkins_v1/);
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync('plan.js','utf8'),ctx);
 for(const day of [1,3])assert.equal(ctx.window.PUPFIT_PLANS[day].ex.find(x=>x[0]==='Ab Crunch Machine')[1],3);
 assert.equal(ctx.window.PUPFIT_PLANS[4].ex.find(x=>x[0]==='Ab Crunch Machine')[1],2);
}

// Weekly coach requires adequate data, resists overreacting to small samples.
{
 const context={};vm.runInNewContext(fs.readFileSync('weekly-coach.js','utf8'),context);
 const fn=context.PUPFIT_WEEKLY_COACH.evaluate;
 const empty=fn({},'2026-10-15');assert.equal(empty.qualified,false);
 const data={};for(let i=0;i<14;i++){let d=new Date('2026-10-02T12:00:00');d.setDate(d.getDate()+i);let date=d.toISOString().slice(0,10);data[date]={weight:i<7?175:174.3,calories:2100,steps:6100}}
 const good=fn(data,'2026-10-15');assert.equal(good.qualified,true);assert.match(good.status,/Keep your current approach/);
 const tooFast={};for(const [day,row] of Object.entries(data))tooFast[day]={...row,weight:row.weight<175?172:175};
 assert.match(fn(tooFast,'2026-10-15').message,/Avoid cutting calories further/);
}

// Introductory volume ends after three previously logged lifting sessions.
{
 const sessions={};
 for(let i=0;i<3;i++)sessions['intro'+i]={id:'intro'+i,date:'2026-09-'+(20+i),dow:2,name:'Lower',status:'complete',exercises:[{name:'Row',setData:[{done:true,reps:10}]}]};
 const two=run('2026-09-29',{pupfit_workout_sessions_v2:Object.fromEntries(Object.entries(sessions).slice(0,2))});
 assert.ok(two.t.session().exercises.every(e=>e.setsTarget<=2),'two prior sessions still introductory');
 const three=run('2026-09-29',{pupfit_workout_sessions_v2:sessions});
 assert.deepEqual(Array.from(three.t.session().exercises,e=>e.setsTarget),Array.from(three.t.plans[2].ex,e=>e[1]),'three prior sessions unlock the full prescribed sets for every exercise');
 assert.ok(three.t.session().exercises.some(e=>e.setsTarget===3),'at least one exercise advances beyond introductory volume');
}


// Current-day updates are automatic and idempotent; history and logged sets remain intact.
{
 const date='2026-09-29',key=date+'|2';
 const initial=run(date),p=initial.t.plans[2],s=initial.t.session();
 const original=JSON.parse(JSON.stringify(s));
 original.exercises=original.exercises.slice(0,-1);
 for(const e of original.exercises)for(const row of e.setData){row.reps=e.min;row.done=true;row.outWeight=30;row.returnWeight=40}
 original.status='complete';original.completedAt=123;
 const seed={pupfit_workout_sessions_v2:{[key]:original}};
 const updated=run(date,seed),u=updated.t.session();
 assert.deepEqual(JSON.parse(JSON.stringify(u)),original,'completed same-day session stays unchanged');
 assert.deepEqual(JSON.parse(JSON.stringify(updated.t.session())),original,'repeat rendering preserves completed session');
 const nextDay=run('2026-09-30',seed);
 assert.equal(nextDay.t.sessions[key].status,'complete','previous day is not reopened');
 assert.equal(nextDay.t.sessions[key].exercises.length,original.exercises.length);
}

// Simple-first home and direct exercise picker remain available.
{
 const html=fs.readFileSync('index.html','utf8');

 assert.ok(html.includes('<section id="workout"'));
 assert.ok(html.includes('id="todayCard"'));
 const r=run('2026-09-29');r.t.renderWorkout();
 assert.equal(r.el('exerciseJump').innerHTML.match(/<option /g).length,r.t.session().exercises.length);
 assert.match(r.el('todayExercises').innerHTML,/id="machineFold"/);
}

// Adaptive recovery, baseline and conservative volume changes.
{
 const d='2026-09-29',key='pupfit_adaptive_recovery_v1';
 const r=run(d,{[key]:{[d]:{sleep:6,fatigue:7,sore:3,pain:false}}});
 assert.match(r.el('adaptiveStatus').textContent,/Reduce/);
 assert.ok(r.t.session().exercises.every(e=>e.setsTarget===1));
 const q=run(d,{pupfit_strength_baseline_v1:{'Lat Pulldown':{weight:70,reps:10,rir:2}}});
 assert.equal(q.t.prescription({name:'Lat Pulldown',min:8,max:12,setsTarget:3,size:'big'}).load,'70 lb');
 assert.equal(q.t.prescription({name:'EGYM Leg Press',min:8,max:12,setsTarget:3,size:'big'}).load,'EGYM calibrated');
 const a=q.ctx.window.PUPFIT_ADAPTIVE;
 assert.equal(a.recovery({},d).level,'unknown');
 assert.equal(a.recovery({[d]:{sleep:8,fatigue:2,sore:2,pain:true}},d).level,'rest');
 assert.equal(a.baseline({weight:70,reps:10,rir:''},{name:'Lat Pulldown',min:8}),null);
 assert.equal(a.baseline({weight:70,reps:10,rir:2},{name:'EGYM Leg Press',min:8}),null);
}

// Coach report is local, scoped to recent logged sets; personal fields opt in.
{
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync('coach-share.js','utf8'),ctx);const build=ctx.window.PUPFIT_SHARE.build;
 const data={day:'2026-12-01',topic:'review',plans:{},sessions:{a:{date:'2026-11-30',status:'partial',exercises:[{name:'Leg Press',setData:[{done:true,weight:100,reps:12},{done:false,weight:999,reps:10}]}]},b:{date:'2026-01-01',exercises:[{name:'OLD',setData:[{done:true,reps:10}]}]}},measurements:{'2026-11-30':{waist:34}},nutrition:{'2026-11-30':{calories:2100}},recovery:{'2026-11-30':{sleep:8,pain:true}}};
 const q=build(data);assert.equal(q.count,1);assert.match(q.text,/100/);const payload=JSON.parse(q.text.slice(q.text.indexOf('\n\n')+2));assert.equal(payload.sessions.length,1);assert.equal(payload.sessions[0].exercises[0].sets.length,1);assert.equal(payload.sessions[0].exercises[0].sets[0].weight,100);for(const key of ['measurements','nutrition','recovery'])assert.equal(Object.hasOwn(payload,key),false);assert.doesNotMatch(JSON.stringify(payload.sessions),/999|OLD/);assert.match(build({...data,measure:true,recover:true}).text,/"waist": 34/);assert.match(build({...data,recover:true}).text,/"pain": true/);
 for(const [,js] of fs.readFileSync('coach.html','utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(js);
}

// Progression requires the full previous prescription, recent evidence and adequate recovery.
{
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync('adaptive-coach.js','utf8'),ctx);const a=ctx.window.PUPFIT_ADAPTIVE,d='2026-12-01',e={name:'Hip Thrust',setsTarget:2,min:8,max:12,size:'big'},row={weight:100,reps:12,done:true},p={setsTarget:3,effort:2,setData:[row,row]};
 assert.equal(a.progression(e,p,d,'2026-11-29',{level:'ready'},'steady').action,'Repeat');
 p.setData.push(row);assert.equal(a.progression(e,p,d,'2026-11-29',{level:'ready'},'steady').action,'Increase');
 assert.equal(a.progression(e,p,d,'2026-11-29',{level:'light'},'steady').action,'Repeat');
 assert.equal(a.progression(e,p,d,'2026-10-01',{level:'ready'},'steady').action,'Reduce');
 const rest=run('2026-09-29',{pupfit_adaptive_recovery_v1:{'2026-09-29':{sleep:8,fatigue:2,sore:2,pain:true}}});rest.t.renderWorkout();assert.equal(rest.el('wTitle').textContent,'Recovery day');
}

// Transformation studio: pure daily toggles, date-local review and privacy isolation.
{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('transform.js','utf8'),ctx);const t=ctx.window.PUPFIT_TRANSFORM,d='2026-12-01';let a=t.toggle({},d,'clean');assert.equal(a[d].clean,true);assert.equal(t.review(a,d).days,1);assert.equal(t.toggle(a,d,'clean')[d].clean,false);assert.equal(t.toggle(a,d,'unknown'),a);assert.equal(t.review({'2026-10-01':{clean:true}},d).days,0);new vm.Script(fs.readFileSync('transform-ui.js','utf8'));const ui=fs.readFileSync('transform-ui.js','utf8');assert.doesNotMatch(ui,/fetch\(|XMLHttpRequest|sendBeacon|pupfit_/);assert.doesNotMatch(fs.readFileSync('sw.js','utf8'),/transform\.html/);assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/href="transform\.html"/);}

{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('transform.js','utf8'),ctx);const t=ctx.window.PUPFIT_TRANSFORM;assert.equal(t.goals.length,9);assert.equal(t.normalize({face:10,voice:99}).voice,5);assert.equal(t.normalize({abs:10}).abs,10);assert.match(t.guidance({chest:10}).join(' '),/no regimen guarantees/);assert.match(fs.readFileSync('transform-ui.js','utf8'),/studio_goals_v1/);new vm.Script(fs.readFileSync('transform-ui.js','utf8'));}

{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('transform.js','utf8'),ctx);const t=ctx.window.PUPFIT_TRANSFORM;assert.equal(t.activeTasks({voice:0}).some(([k])=>k==='voice'),false);assert.equal(t.nextTask({},'2026-12-01',{})[0],'clean');assert.equal(t.ratio({a:{waist:30,hips:40}})[0].ratio,.75);assert.equal(t.ratio({a:{waist:30}}).length,0);const c={window:{}};vm.runInNewContext(fs.readFileSync('coach-share.js','utf8'),c);const build=c.window.PUPFIT_SHARE.build;const p={day:'2026-12-01',goals:{face:10,voice:6,private:'secret'}};assert.doesNotMatch(build(p).text,/"priorities"/);assert.match(build({...p,includeGoals:true}).text,/"voice": 6/);assert.doesNotMatch(build({...p,includeGoals:true}).text,/secret/);}

{const r=run('2026-09-28'),p=r.t.plans;const sum=d=>p[d].ex.reduce((n,e)=>n+e[1],0);assert.equal(sum(6),3);assert.equal(sum(5),3);assert.equal(p[2].ex.find(e=>e[0]==='Booty Builder Hip Thrust')[1],3);}

{const ctx={window:{},localStorage:makeStorage({})};vm.runInNewContext(fs.readFileSync('running-schedule.js','utf8'),ctx);const r=ctx.window.PUPFIT_RUNNING,s={enabled:true,start:'2026-12-01',base:3,weekly:8,approved:0};assert.equal(r.target('2026-12-03',s),null);assert.match(r.target('2026-12-02',s).title,/After-work/);assert.equal(r.target('2026-12-06',s).miles,3);assert.equal(r.target('2026-12-06',s,{level:'rest'}).hold,true);assert.equal(r.target('2026-12-06',{enabled:true}).hold,true);assert.match(r.target('2026-12-06',{...s,race:'2026-12-12'}).title,/taper/);for(const [,js] of fs.readFileSync('half-marathon.html','utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(js);}


{const r=run('2026-12-02',{pupfit_hybrid_v1:{enabled:true,start:'2026-12-01',base:3,weekly:8,approved:0},'pupfit_run_2026-12-01':{miles:2,mins:25,done:true}});
 assert.match(r.el('todayCard').innerHTML,/Upper B/);
 assert.equal(r.t.getRun('2026-12-01').miles,2);
 r.t.showDay('2026-12-01');
 assert.match(r.el('dayDetail').innerHTML,/Logged run: 2 mi/);}

{const ctx={window:{},localStorage:makeStorage({})};vm.runInNewContext(fs.readFileSync('running-schedule.js','utf8'),ctx);vm.runInNewContext(fs.readFileSync('plan.js','utf8'),ctx);const r=ctx.window.PUPFIT_RUNNING,p=ctx.window.PUPFIT_PLANS,s={enabled:true,base:6,weekly:15,start:'2026-12-01'};assert.equal(r.strength('2026-12-04',p,s).ex[0][1],1);assert.match(r.strength('2026-12-04',p,s).note,/Recovery-adjusted/);assert.equal(r.strength('2026-12-07',p,s,6).ex[0][1],p[1].ex[0][1]-1);assert.equal(r.strength('2026-12-02',p,s),p[3]);assert.equal(r.strength('2026-12-04',p,{...s,race:'2026-12-04'}),null);assert.equal(r.target('2026-12-06',s,{level:'rest'}).hold,true);assert.equal(r.target('2026-12-06',{enabled:false},{level:'rest'}).hold,true);for(const path of ['reminders.html','coach.html','half-marathon.html'])for(const [,js] of fs.readFileSync(path,'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(js);}

{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('sprint.js','utf8'),ctx);const s=ctx.window.PUPFIT_SPRINT,d={start:'2026-12-01',checks:{}};assert.equal(s.status(d,'2026-12-01').day,1);assert.equal(s.status(d,'2026-12-29').finished,true);assert.equal(s.toggle(d,'2026-12-01','fuel').checks['2026-12-01'].fuel,true);assert.equal(s.toggle(d,'2026-12-29','fuel'),d);assert.equal(s.summary(d,'2026-12-05',{},[{date:'2026-12-02',done:true,miles:3}],{}).miles,3);assert.equal(s.review(d,'2026-12-05',{}),null);for(const [,js] of fs.readFileSync('sprint.html','utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(js);}

{const r=run('2026-12-02',{pupfit_runs_extra_v1:{'2026-12-01':[{id:'x',miles:2,minutes:24}]}});
 assert.equal(r.t.runLog().filter(x=>x.extra).length,1);
 r.t.showDay('2026-12-01');
 assert.match(r.el('dayDetail').innerHTML,/2 mi · 24 min/);}
{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('week-coach.js','utf8'),ctx);vm.runInNewContext(fs.readFileSync('plan.js','utf8'),ctx);const W=ctx.window.PUPFIT_WEEK,p=ctx.window.PUPFIT_PLANS,scheduled=d=>p[new Date(d+'T12:00:00Z').getUTCDay()]||null;const x=W.build({date:'2026-12-03',plans:p,scheduled,sessions:{},hybrid:true});assert.ok(x.changes.some(c=>c.to==='2026-12-03'&&c.type==='lower'));assert.equal(x.map['2026-12-06'].plan,null);assert.ok(x.map['2026-12-04'].plan.ex.reduce((n,e)=>n+e[1],0)<=p[5].ex.reduce((n,e)=>n+e[1],0));const r=run('2026-12-03');assert.match(r.t.session().note,/Weekly adjustment/);}

{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('personal-coach.js','utf8'),ctx);vm.runInNewContext(fs.readFileSync('plan.js','utf8'),ctx);const C=ctx.window.PUPFIT_PERSONAL,p=ctx.window.PUPFIT_PLANS[1];assert.equal(C.adjust(p,{mode:'balanced',minutes:60}),p);assert.equal(C.adjust(p,{mode:'busy',minutes:15}).ex.length,3);assert.ok(C.adjust(p,{mode:'recovery'}).ex.every(e=>e[1]===1));const r=run('2026-12-07',{pupfit_personal_coach_v1:{mode:'busy',minutes:15}});assert.equal(r.el('coachMode').value,'busy');assert.equal(r.t.session().exercises.length,3);}

{const r=run('2026-12-07'),s=r.t.session(),e=s.exercises[0],n=e.setData.length;e.setData[0].reps=12;e.setData[0].done=true;r.t.adjustLoggedReps(s,e,0,1);assert.equal(e.setData[0].reps,13);r.t.addExtraSet(s,e);assert.equal(e.setData.length,n+1);assert.equal(r.t.session().exercises[0].setData.length,n+1);assert.equal(r.t.session().exercises[0].setData[0].reps,13);assert.match(r.el('exerciseCard').innerHTML,/Log an extra set/);}

{const r=run('2026-12-07');r.t.renderWorkout();assert.match(r.el('exerciseCard').innerHTML,/class="repAdjust"/);assert.match(r.el('exerciseCard').innerHTML,/Adjust reps/);assert.match(fs.readFileSync('workout.css','utf8'),/\.repAdjust \{grid-column:1\/-1/);}
{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('adaptive-coach.js','utf8'),ctx);const A=ctx.window.PUPFIT_ADAPTIVE,d=['Booty Builder Hip Thrust',3,8,12,'big'],day='2026-12-07',mk=(date,reps,effort,target=2)=>({date,status:'complete',exercises:[{name:d[0],setsTarget:target,effort,setData:[{weight:80,reps,done:true},{weight:80,reps,done:true},{weight:90,reps:3,done:true,extra:true}]}]});const bad={a:mk('2026-12-04',6,0)},good={a:mk('2026-12-04',12,2),b:mk('2026-12-01',12,2)};assert.equal(A.performance(d,bad,day,{level:'ready'}).sets,1);assert.equal(A.performance(d,good,day,{level:'ready'}).sets,3);assert.equal(A.progression({name:d[0],setsTarget:3,min:8,max:12,size:'big'},good.a.exercises[0],day,'2026-12-04',{level:'ready'},'steady').action,'Repeat','hold load when adding a set');assert.equal(A.performance(d,good,day,{level:'light'}).sets,2);const r=run(day);assert.match(run('2026-12-08').el('todayCard').innerHTML,/Booty Builder Hip Thrust/);}
{const r=run('2026-12-08'),s=r.t.session(),e=s.exercises[0];assert.ok(r.t.busyOptions(s,e).includes('Glute Kickback Machine'));assert.equal(r.t.busySwap(s,e,'Glute Kickback Machine'),true);assert.equal(r.t.session().exercises[0].name,'Glute Kickback Machine');assert.equal(e.min,12);assert.equal(e.max,15);const friday=run('2026-12-04'),fs=friday.t.session();assert.ok(!friday.t.busyOptions(fs,fs.exercises[0]).includes('Glute Kickback Machine'));}

{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('personal-coach.js','utf8'),ctx);vm.runInNewContext(fs.readFileSync('plan.js','utf8'),ctx);const C=ctx.window.PUPFIT_PERSONAL,p=ctx.window.PUPFIT_PLANS;assert.equal(C.config().mode,'shape');const a=C.adjust(p[2],{mode:'shape',minutes:60}),b=C.adjust(p[1],{mode:'shape',minutes:60});assert.equal(a.ex[0][0],'Booty Builder Hip Thrust');assert.equal(b.ex.find(e=>e[0]==='EGYM Chest Press')[1],1);assert.ok(a.ex.reduce((s,e)=>s+e[1],0)<=p[2].ex.reduce((s,e)=>s+e[1],0)+3);assert.equal(C.adjust(p[1],{mode:'balanced',minutes:60}),p[1]);}

{const ctx={window:{}};vm.runInNewContext(fs.readFileSync('personal-coach.js','utf8'),ctx);vm.runInNewContext(fs.readFileSync('plan.js','utf8'),ctx);const C=ctx.window.PUPFIT_PERSONAL,p=ctx.window.PUPFIT_PLANS,c={mode:'shape',minutes:60};const w=C.adjust(p[6],c),f=C.adjust(p[4],c);assert.equal(w.ex.reduce((n,e)=>n+e[1],0),3);assert.ok(f.ex.some(e=>e[0]==='Hip Adduction Machine'));assert.ok(f.ex.reduce((n,e)=>n+e[1],0)<=16);assert.equal(C.adjust(p[5],{mode:'balanced',minutes:60}),p[5]);}

{const html=fs.readFileSync('index.html','utf8');const start=html.indexOf('function exerciseMachineGuide(name)'),end=html.indexOf('function renderWorkout()',start);const c={window:{}};vm.runInNewContext(fs.readFileSync('plan.js','utf8'),c);vm.runInNewContext(fs.readFileSync('beginner.js','utf8'),c);const guide=vm.runInNewContext(html.slice(start,end)+';exerciseMachineGuide',{window:c.window,mixed:false,move:()=>null});const names=[...Object.values(c.window.PUPFIT_PLANS).flatMap(p=>p.ex.map(e=>e[0])),...Object.values(c.window.PUPFIT_SWAPS).flat(),'Hip Adduction Machine'];for(const name of names){const x=guide(name),beginner=!!c.window.PUPFIT_BEGINNER.get(name);assert.match(x,beginner?/Beginner movement guide/:/How to do this exercise/,name);assert.doesNotMatch(x,/TARGET · Machine technique/,name);assert.match(x,beginner?/Setup:/:/Set up:/,name);assert.match(x,/Avoid:/,name);}assert.match(guide('EGYM Leg Press'),/slightly wider/);assert.match(guide('EGYM Leg Press'),/role="img"/);assert.match(guide('Hip Adduction Machine'),/Pads inside thighs/);}

{const c={window:{}};vm.runInNewContext(fs.readFileSync('personal-coach.js','utf8'),c);vm.runInNewContext(fs.readFileSync('plan.js','utf8'),c);const P=c.window.PUPFIT_PERSONAL,p=c.window.PUPFIT_PLANS,o={mode:'shape',minutes:60};assert.ok(P.adjust(p[2],o).ex.some(e=>e[0]==='Hip Adduction Machine'));assert.ok(P.adjust(p[4],o).ex.some(e=>e[0]==='Hip Adduction Machine'));assert.equal(P.finisher(2,{level:'ready'},o).minutes,10);assert.equal(P.finisher(0,{level:'ready'},o),null);assert.equal(P.finisher(4,{level:'rest'},o),null);assert.equal(P.finisher(3,{level:'light'},o).minutes,0);}

{const c={window:{}};vm.runInNewContext(fs.readFileSync('plan.js','utf8'),c);vm.runInNewContext(fs.readFileSync('personal-coach.js','utf8'),c);const p=c.window.PUPFIT_PLANS;assert.equal(Object.keys(p).length,6);assert.ok(p[6].ex.every(e=>e[1]===1));assert.ok(p[6].ex.every(e=>!/leg|hip thrust|kickback/i.test(e[0])));assert.equal(p[0],undefined);assert.equal(c.window.PUPFIT_PERSONAL.finisher(6,{level:'ready'},{mode:'shape',minutes:60}).minutes,5);assert.equal(c.window.PUPFIT_PERSONAL.finisher(6,{level:'rest'},{mode:'shape',minutes:60}),null);}

// A single guided workout uses actual exercise order, intro volume and saved preferences.
{
  const d='2026-12-08', r=run(d,{pupfit_personal_coach_v1:{mode:'shape',minutes:60}});

  const home=r.el('todayCard').innerHTML;
  r.t.renderCalendar();
  const plan=r.el('dayDetail').innerHTML;
  assert.match(home,/Booty Builder Hip Thrust[\s\S]*2 sets × 8–12 reps[\s\S]*EGYM Leg Press/);
  assert.match(plan,/Booty Builder Hip Thrust[\s\S]*2 sets × 8–12 reps/);
  assert.equal((home.match(/id="start"/g)||[]).length,1);
  assert.match(r.el('calendar').innerHTML,/aria-current="date"/);
  for(const d of ['2026-12-11','2026-12-12']){
    r.t.showDay(d);
    assert.match(r.el('dayDetail').innerHTML,/Optional workout/);
  }
  assert.equal(r.storage.getItem('pupfit_workout_sessions_v2'),null,'preview is not a logged workout');
  const current=r.t.session(), first=current.exercises[0];
  first.setData[0]={done:true,reps:'10',weight:'65'};
  r.t.renderToday();
  assert.match(r.el('todayCard').innerHTML,/Set 2 of 2[\s\S]*Continue workout/);
  const alternate=run(d,{pupfit_machine_preferences_v1:{'Booty Builder Hip Thrust':'Cable Glute Kickback'}});
  assert.match(alternate.el('todayCard').innerHTML,/Cable Glute Kickback/);
  assert.doesNotMatch(alternate.el('todayCard').innerHTML,/Booty Builder Hip Thrust/);
  for(const date of ['2026-12-11','2026-12-12']){
    const day=run(date);
    assert.match(day.el('todayCard').innerHTML,/Optional recovery[\s\S]*Rest today/);
    day.el('restInstead').onclick();
    assert.doesNotMatch(day.el('todayCard').innerHTML,/id="start"/);
    assert.equal(day.storage.getItem('pupfit_workout_sessions_v2'),null);
  }
  const rest=run(d,{pupfit_adaptive_recovery_v1:{[d]:{pain:true}}});
  assert.doesNotMatch(rest.el('todayCard').innerHTML,/id="start"|Hip Thrust/);
  assert.match(rest.el('todayCard').innerHTML,/Rest today/);
  const sunday=run('2026-12-13',{pupfit_hybrid_v1:{enabled:true}});
  assert.match(sunday.el('todayCard').innerHTML,/baseline/);
  assert.doesNotMatch(sunday.el('todayCard').innerHTML,/runDone|id="start"/);
}

// Opening, rerendering and reviewing must not modify legacy fields or saved IDs.
{
  const key='pupfit_workout_sessions_v2',date='2026-12-08';
  const legacy={
    id:'2026-12-07|1',date:'2026-12-07',dow:1,name:'From the old plan',status:'partial',
    exercises:[
      {name:'Cable Curl',setData:[{outWeight:17,returnWeight:21,reps:8,done:true}]},
      {name:'Triceps Extension Machine',setData:[{weight:45,reps:10,done:true}]},
    ],
    custom:{note:'retain'},
  };
  const done={...legacy,id:date+'|2',date,dow:2,status:'complete',completedAt:123};
  const data={ [legacy.id]:legacy, [done.id]:done };
  const original=JSON.stringify(data,null,2);
  const r=run(date,{[key]:original});
  assert.equal(r.t.prescription({name:'EGYM Biceps Curl'}).load,'17 out / 21 return');
  assert.equal(r.t.prescription({name:'EGYM Triceps Press'}).load,'EGYM calibrated');
  r.t.renderWorkout();r.t.renderToday();r.t.renderCalendar();
  assert.match(r.el('exerciseCard').innerHTML,/Read only[\s\S]*45 lb/);
  assert.doesNotMatch(r.el('exerciseCard').innerHTML,/extraSet|data-repplus/);
  const s=r.t.session(),e=s.exercises[0];
  r.t.addExtraSet(s,e);
  r.t.adjustLoggedReps(s,e,0,1);
  assert.equal(r.storage.getItem(key),original);
  assert.deepEqual(JSON.parse(JSON.stringify(r.t.sessions)),data);
  const older=run(date,{[key]:{[legacy.id]:legacy}});
  legacy.custom.note='A quote " with punctuation: }],[,{ and slash \\';
  const bytes=JSON.stringify(legacy,null,2);
  older.storage.setItem(key,'{'+JSON.stringify(legacy.id)+': '+bytes+'}');
  older.t.addExtraSet(older.t.session(),older.t.session().exercises[0]);
  assert.ok(older.storage.getItem(key).includes(bytes),'new log preserves raw older records');
  older.t.adjustLoggedReps(older.t.session(),older.t.session().exercises[0],0,1);
  assert.ok(older.storage.getItem(key).includes(bytes),'repeated edits preserve raw older records');
  assert.deepEqual(JSON.parse(older.storage.getItem(key))[legacy.id],legacy,'new work preserves old records');
  legacy.custom.note='retain';
  const broken=run(date,{[key]:'{bad json'});
  assert.equal(broken.storage.getItem(key),'{bad json');
  assert.match(broken.el('storageWarning').textContent,/Saving is paused/);
  assert.doesNotMatch(broken.el('todayCard').innerHTML,/id="start"/);
  const other=run(date,{[key]:{[legacy.id]:legacy}});
  other.storage.setItem(key,original); // Another tab saved a finished workout.
  other.t.addExtraSet(other.t.session(),other.t.session().exercises[0]);
  assert.equal(other.storage.getItem(key),original);
  assert.match(other.el('storageWarning').textContent,/another tab/);

  const restore=run(date,{[key]:{[done.id]:done}});
  let reloaded=false;
  restore.ctx.location={reload(){ reloaded=true }};
  restore.ctx.FileReader=class {readAsText(file){this.result=file;this.onload()}};
  const backup=r.t.backupData();
  backup.data[key][done.id].name='Older conflicting copy';
  restore.t.importBackup(JSON.stringify(backup));
  assert.equal(reloaded,true);
  assert.deepEqual(JSON.parse(restore.storage.getItem(key)),data,'restore missing old ID and keep local conflict');
  const raw=restore.storage.getItem(key);
  reloaded=false;
  restore.t.importBackup(JSON.stringify({data:{pupfit_extraneous:'test',[key]:{invalid:{exercises:'not an array'}}}}));
  assert.equal(restore.storage.getItem(key),raw);
  assert.equal(restore.storage.getItem('pupfit_extraneous'),null);
  assert.equal(reloaded,false);
  const reopened=run(date,{[key]:restore.storage.getItem(key)});
  assert.deepEqual(JSON.parse(reopened.storage.getItem(key)),data);
}

// Four weeks by local calendar date; use actual working sets, never a future result,
// a skipped/extra set, or a made-up combination of heaviest weight and most reps.
{
 const sessions={};
 for(const [day,weight,reps] of [
   ['2026-11-15',400,20],['2026-11-17',70,8],['2026-12-01',70,10],['2026-12-08',75,9],['2026-12-10',100,12]
 ]){
   sessions[day]={date:day,status:'complete',exercises:[
     {name:'Booty Builder Hip Thrust',setData:[{weight:300,reps:8,done:true,extra:true},{weight,reps,done:true},{weight:60,reps:15,done:true}]},
     {name:'EGYM Leg Press',setData:[{outWeight:120,returnWeight:135,reps:11,done:true}]}
   ]};
 }
 const r=run('2026-12-08',{pupfit_workout_sessions_v2:sessions});
 const {slots,sessionsByLift}=r.t.checkIns();
 assert.deepEqual(Array.from(slots),['2026-11-16','2026-11-23','2026-11-30','2026-12-07']);
 assert.deepEqual(Array.from(sessionsByLift[0].byWeek,x=>x.length),[1,0,1,1]);
 assert.match(r.el('liftHistory').innerHTML,/70 lb × 8 reps[\s\S]*75 lb × 9 reps/);
 assert.match(r.el('liftHistory').innerHTML,/120\/135 × 11 reps/);
 assert.doesNotMatch(r.el('liftHistory').innerHTML,/400 lb|300 lb|100 lb|15 reps/);
 assert.match(r.el('phases').innerHTML,/Week 4/);
}
// The current five-day default protects Thursday and treats Wednesday as practice.
{
 const prefs={pupfit_split_v1:'"machines"',pupfit_personal_coach_v1:{mode:'shape',minutes:60}};
 const r=run('2026-12-09',prefs),p=r.t.plans,s=r.t.session();
 assert.deepEqual(Object.keys(p),['1','2','3','4','5']);
 assert.equal(s.technique,true);
 assert.ok(s.exercises.every(e=>e.size==='small'&&e.setsTarget<=2));
 assert.equal(r.t.prescription(s.exercises[0]).action,'Technique');
 assert.equal(r.t.prescription(s.exercises[0]).weight,10);
 assert.ok(p[4].ex.some(([n])=>n==='Horizontal Hack Squat'));
 assert.ok(p[4].ex.some(([n])=>n==='Glute Kickback Machine'));
 assert.match(p[5].name,/Upper/);
 assert.ok(!p[5].ex.some(([n])=>/leg|hip|squat/i.test(n)));
 assert.ok(r.t.swaps['Horizontal Hack Squat'].includes('EGYM Leg Press'));
 for(const day of Object.values(p))for(const [name] of day.ex){
   assert.ok(fs.readFileSync('README.md','utf8').includes(name));
   assert.doesNotMatch((r.t.swaps[name]||[]).join(' '),/Goblet|Dumbbell|Step-Up|Floor|Dead Bug|Side-Lying/);
 }
 const alternating=run('2026-12-10',{...prefs,pupfit_split_v1:'"alternating"'}).t.session();
 alternating.exercises[0].setData[0]={weight:50,reps:10,done:true};
 alternating.status='partial';
 const kept=run('2026-12-10',{...prefs,pupfit_workout_sessions_v2:{[alternating.id]:alternating}});
 assert.equal(JSON.stringify(kept.t.session()),JSON.stringify(alternating));
 const history={};
 for(let i=0;i<3;i++)history[i]={date:'2026-12-0'+(i+1),status:'complete',exercises:[{name:'Skipped',skipped:true,setData:[]}]};
 s.status='complete';
 s.exercises[0].setData[0]={weight:20,reps:20,done:true};
 history[s.id]=s;
 const next=run('2026-12-14',{...prefs,pupfit_workout_sessions_v2:history});
 assert.ok(next.t.session().exercises.every(e=>e.setsTarget<=2));
 assert.equal(next.t.prescription(next.t.session().exercises[3]).weight,20);
 assert.equal(next.ctx.window.PUPFIT_ADAPTIVE.history(history,s.exercises[0].name,'2026-12-14').length,0);
 const check=r.ctx.window.PUPFIT_CHECK;
 const stats=check.summary({
   '2026-11-25':{waist:34,hips:40},'2026-11-26':{waist:33.5},'2026-12-02':{protein:95},
   '2026-12-03':{protein:130},'2026-12-09':{protein:140,waist:33},'2026-12-10':{protein:200}
 },'2026-12-09',r.ctx.window.PUPFIT_RUNNING.shift);
 assert.equal(stats[0].avg,135);
 assert.equal(stats[0].count,2);
 assert.equal(stats.find(x=>x.key==='waist').change,-0.5);
 assert.equal(stats.find(x=>x.key==='hips').change,null);
 assert.equal(check.validDate('2026-02-29'),false);
 assert.deepEqual(Object.keys(check.clean({sleep:25,thigh:-1,protein:140,steps:'hidden'})),['protein']);
}
// The recommendation changes independently of the record of work performed.
{
 const date='2026-12-10',base={pupfit_split_v1:'"machines"'},name='Booty Builder Hip Thrust';
 const key='pupfit_load_v1_work_'+encodeURIComponent(name);
 const setup={step:5,trial:{day:date,weight:80,reps:12,rir:2}};
 const r=run(date,{...base,[key]:setup});
 const e=r.t.session().exercises[0],a=r.ctx.window.PUPFIT_ADAPTIVE;
 assert.equal(r.t.prescription(e).load,'80 lb');
 assert.match(r.el('todayCard').innerHTML,/2 sets × 10–15 reps · Starting weight · 80 lb/);
 assert.match(r.el('todayExercises').innerHTML,/80 lb/);
 assert.match(r.el('todayExercises').innerHTML,/reps per leg/);
 assert.equal(r.storage.getItem('pupfit_workout_sessions_v2'),null);
 assert.equal(a.nextLoad(80,1,5,'big'),85);
 assert.equal(a.nextLoad(80,-1,5,'big'),75);
 assert.equal(a.nextLoad(20,1,10,'small'),20);
 assert.equal(a.nextLoad(5,-1,5,'small'),null);
 assert.equal(a.nextLoad(0,0,5,'big'),0);
 e.setData[0]={weight:80,reps:7,done:true};
 assert.equal(r.t.prescription(e).load,'75 lb');
 e.setData[0].reps=12;
 assert.equal(r.t.prescription(e).load,'80 lb');
 assert.equal(r.t.prescription(r.t.session().exercises[1]).setup,true);
 const wed=run('2026-12-09',{...base,'pupfit_load_v1_practice_Booty%20Builder%20Hip%20Abduction':{step:5,trial:{day:'2026-12-09',weight:50,reps:20,rir:4}}});
 assert.equal(wed.t.prescription(wed.t.session().exercises[0]).load,'50 lb');
 const old={date:'2026-12-07',status:'complete',exercises:[
   {name,effort:2,setsTarget:2,setData:[{weight:80,reps:15,done:true},{weight:80,reps:15,done:true}]},
   {name:'EGYM Leg Curl',setData:[{outWeight:80,returnWeight:90,reps:12,done:true},{outWeight:200,returnWeight:220,reps:8,done:true,extra:true}]}]};
 const prefs={...base,pupfit_workout_sessions_v2:{old},[key]:{step:5}};
 const full=run(date,prefs);
 assert.equal(full.t.prescription(full.t.session().exercises[0]).load,'85 lb');
 assert.match(full.el('todayExercises').innerHTML,/80 out \/ 90 return/);
 const light=run(date,{...prefs,pupfit_adaptive_recovery_v1:{[date]:{sleep:6,fatigue:6,sore:2}}});
 assert.equal(light.t.prescription(light.t.session().exercises[0]).load,'80 lb');
 const rest=run(date,{...prefs,pupfit_adaptive_recovery_v1:{[date]:{pain:true}}});
 assert.equal(rest.t.prescription(e).load,'Rest today');
}
// Mixed plan, including the previous default preference and each alternative.
{
 const demos=new Set();
 for(let d=1;d<=5;d++){
   const r=run('2026-12-'+String(6+d).padStart(2,'0'),{pupfit_split_v1:d===1?'"five"':'"mixed"'});
   const s=r.t.session(),w=r.ctx.window;
   assert.match(s.name,/Mixed/);
   assert.equal(s.exercises.length,[0,5,6,5,6,6][d]);
   for(const e of s.exercises){
     assert.ok(e.setsTarget<=2);
     const url=w.PUPFIT_DEMO(e.name),move=w.PUPFIT_MOVES[e.name];
     assert.match(url,/^https:\/\/(?:www\.youtube\.com\/watch\?v=[\w-]{11}|www\.muscleandstrength\.com\/exercises\/hip-adduction-machine\.html)$/);
     assert.ok(move[1].length>40);
     demos.add(url);
     const rx=r.t.prescription(e);
     if(move[2]!=null)assert.equal(rx.weight,move[2],e.name);
     else assert.equal(rx.weight,undefined,e.name);
     for(const alternative of r.t.busyOptions(s,e))assert.ok(w.PUPFIT_DEMO(alternative));
   }
   if(d===4){
     s.exercises[0].setData[0].weight='0';
     const switched=run(s.date,{pupfit_split_v1:'"machines"',pupfit_workout_sessions_v2:{[s.id]:s}});
     assert.equal(JSON.stringify(switched.t.session()),JSON.stringify(s));
   }
 }
 assert.equal(demos.size,26);
}
{
 const r=run('2026-12-10',{pupfit_split_v1:'"mixed"'});
 const a=r.ctx.window.PUPFIT_ADAPTIVE;
 const ex={name:'Booty Builder Hip Thrust',min:10,max:12,size:'big',setsTarget:2};
 const prev={...ex,effort:2,setData:[12,12].map(reps=>({done:true,reps,weight:20}))};
 const rx={weight:20,largeJump:true,action:'Repeat'},state={level:'ready'};
 const goals=(data,light=false)=>Array.from(a.targets(ex,data,rx,state,light));
 assert.deepEqual(goals(prev),[13,12]);
 assert.deepEqual(goals(prev,true),[12,12]);
 assert.deepEqual(goals({...prev,effort:null}),[12,12]);
 assert.deepEqual(goals({...prev,setData:prev.setData.map(x=>({...x,reps:14}))}),[14,14]);
 assert.deepEqual(goals({...prev,setData:[prev.setData[0],{...prev.setData[1],reps:10}]}),[12,11]);
 const sessions=['2026-11-19','2026-11-26','2026-12-03','2026-12-07'].map(date=>({date,status:'complete',exercises:[prev]}));
 assert.ok(a.stalled(sessions,ex.name,'2026-12-10'));
 assert.ok(!a.stalled(sessions.slice(1),ex.name,'2026-12-10'));
 sessions.push({date:'2026-12-09',technique:true,exercises:[prev]});
 sessions.push({date:'2026-12-10',exercises:[{...prev,name:'Horizontal Hack Squat',setData:[...prev.setData,{done:true,reps:3,extra:true}]},{...prev,skipped:true}]});
 const vol=a.volume(sessions,'2026-12-07','2026-12-10');
 assert.deepEqual([vol.direct,vol.compound,vol.practice,vol.extras,vol.days],[2,2,2,1,3]);
 const rest=run('2026-12-10',{pupfit_split_v1:'"mixed"','pupfit_checkin_v1_2026-12-10':{sleep:4}});
 assert.match(rest.el('todayCard').innerHTML,/Rest today/);
}
console.log('All regression checks passed.');
