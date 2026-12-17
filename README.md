# Baby PupFit — Curvy Athletic

EōS machine/cable program for glute and thigh development, stronger arms and core, and balanced upper-body strength. Appearance is individual; no deadline or exact proportions guaranteed.

## Weekly prescription

_Matches the live app (plan.js). Update this section whenever the plan changes._

### Monday — 💪 Upper A • Arms + Abs
- EGYM Chest Press: 2 × 8–12
- ISO-Lateral Lat Pulldown: 3 × 8–12
- EGYM Row: 2 × 10–15
- EGYM Biceps Curl: 2 × 10–15
- EGYM Triceps Press: 2 × 10–15
- Ab Crunch Machine: 3 × 10–15

Maintain balanced chest and back strength; moderate direct arm work and weighted abs. Keep two or three reps in reserve.

### Tuesday — 🍑 Lower A • Glutes + Hamstrings
- Booty Builder Hip Thrust: 3 × 8–12
- EGYM Leg Press: 3 × 10–15
- EGYM Leg Curl: 3 × 10–15
- Booty Builder Hip Abduction: 2 × 12–20
- EGYM Leg Extension: 2 × 10–15
- Standing Calf Raise: 2 × 12–20

Tuesday primary lower-body session, after Sunday recovery. Primary glute and thigh growth session. Hip thrust and leg press first. Controlled comfortable range, 2–3 reps in reserve and 2–3 minutes rest for compounds. Calves optional if fatigued.

### Wednesday — 💪 Upper B • Arms + Core
- EGYM Row: 2 × 8–12
- EGYM Chest Press: 2 × 8–12
- Pec Fly / Rear-Delt Machine: 2 × 12–20
- Cable Lateral Raise: 2 × 12–20
- EGYM Biceps Curl: 2 × 10–15
- EGYM Triceps Press: 2 × 10–15
- Ab Crunch Machine: 3 × 10–15

Balanced upper-body maintenance and core. Use rear-delt mode, not chest-fly mode. Moderate arm volume leaves recovery for Friday.

### Thursday — 🍑 Lower C • Glute Shape + Abs
- Booty Builder Hip Thrust: 2 × 10–15
- EGYM Leg Press: 2 × 10–15
- EGYM Leg Extension: 2 × 10–15
- EGYM Leg Curl: 2 × 10–15
- Booty Builder Hip Abduction: 2 × 12–20
- Glute Kickback Machine: 2 × 12–15
- Ab Crunch Machine: 2 × 10–15

Thursday moderate lower-body session. Leave 3 reps in reserve; reduce or skip if soreness could compromise Sunday. Primary lower-body hypertrophy session. Controlled hip thrusts, leg presses and leg curls; finish with abduction, kickbacks and abs. No forced reps. Skip kickbacks if fatigued.

### Friday — 🌿 Upper C • Light + Mobility
- EGYM Row: 1 × 10–15
- EGYM Chest Press: 1 × 10–15
- Ab Crunch Machine: 1 × 10–15

Optional light upper-body and gentle mobility. Leave at least 3–4 reps in reserve. No lower-body lifting before Sunday.

### Saturday — 🌿 Upper D • Active Recovery + Core
- EGYM Row: 1 × 10–15
- Ab Crunch Machine: 1 × 10–15
- Pec Fly / Rear-Delt Machine: 1 × 12–15

Saturday gym day: 20–30 minutes total, light technique and mobility. Leave at least 4 clean reps in reserve. No heavy leg work, hard cardio, or catch-up sets before Sunday. If tired, choose gentle mobility or full rest.

Sunday: no machine lifting; optional conversational long run or walk. Four main lifting days (Monday–Thursday); Friday and Saturday are optional, light sessions that protect Sunday. Prioritize progressive overload over extra sets.

## Progression
Warm up 5–10 minutes, then lighter practice sets. Start with two working sets if adapting; the app uses introductory volume for the first three logged lifting sessions. Extend introductory volume if needed. Aim for 2–3 reps in reserve, rest 2–3 minutes for compounds and 90–120 seconds for accessories. When every set reaches the upper rep target at the same load with at least two reps left, use the smallest available increase. EGYM follows calibrated resistance; never override programmed loads. If recovery declines, reduce sets or rest. Never make up missed sets.

Weeks 1–2: establish baseline. Weeks 3–6: progress reps and loads. Week 7: assess recovery, deload if needed. Weeks 8–12: continue and reassess. Prioritize regular meals, roughly 130–160 g protein/day, sufficient carbohydrates and 7–9 hours sleep. Start near maintenance; avoid crash dieting. Optional small deficit only if appropriate after baseline review. Check strength and optional measurements every 2–4 weeks. No guaranteed six-pack or body shape.

[Dashboard](recomposition.html) · [Machine guide](machine-plan.html) · [Nutrition](physique-goal.html)

Existing workout history remains in browser-local storage. Export a backup before changing devices. Do not store personal photos in this public repository.

Live: https://sablewolphen.github.io/baby-pupfit/

## Using the app

**Today** shows one session with the next two exercises, current targets, and a start, continue, or review button. **All exercises** jumps to a specific movement. **Change today’s plan** opens time and focus settings or lets you take a recovery day before logging. Friday and Saturday can be skipped. On Sunday the run, walk, or recovery guidance follows your running settings.

**Plan** shows saved sets on past days and provisional targets on future days. Today uses the same actual session as Workout, including introductory volume, substitutions, and recovery adjustments. Completed sessions are read-only. Active sessions may update unlogged slots, never completed sets.

**Plan → Data backup & restore** exports the existing `pupfit_*` data. Import restores missing workout IDs and keeps local copies when the same ID exists. Opening a screen is not a save: a preview doesn’t overwrite a workout or create a new stored ID. Older arm exercise names stay intact; compatible smart settings are recognized when read. If another tab changed the same session, reload to review its saved copy before editing.

### Regression checks

- `node verify.cjs` runs the dependency-free suite used by GitHub Actions.
- Optional browser test: install Python Playwright and Chromium (`python -m pip install playwright`, `python -m playwright install chromium`), then run `python tests/mobile_smoke.py`. Set `PUPFIT_CHROMIUM` to use an existing Chromium executable. This starts a loopback server, uses isolated profiles with synthetic records, exercises the app’s home page across a week, and checks a real download/import round-trip. No live app account or device logs are used.

## Adaptive coach
Daily recovery check reduces unlogged set targets when sleep, fatigue or soreness suggest caution. Pain prompts rest/assessment. Recent same-machine strength trends can reduce volume and block increases. Optional conventional-machine working-set baselines are used until actual logs exist. EGYM stays calibrated by its own system. No maximal tests, automatic calorie cuts, or guaranteed physique outcomes. All inputs remain browser-local.

## Free ChatGPT handoff
Open Ask ChatGPT from Today or Progress. Prepare an editable report of recent working sets, optionally include measurements/nutrition and recovery, copy and paste into ChatGPT. No paid API or external storage; sharing is explicit and manual. Existing ChatGPT access limits apply. Advice is not auto-applied.

Progression safety: complete the full previous prescription before increasing load, use lighter recalibration after a gap longer than 21 days, and pause lifting on severe recovery flags or pain. No automatic increases in weekly volume beyond the base plan.

Transformation studio: daily care, goal modes, 14-day consistency review, up to 20 resized local progress photos and optional clinician-guided health journal. Studio records use separate local keys and are excluded from workout backup and coach export. Local storage is not encrypted; clearing browser data deletes it. No automatic medical dosing or photo-based predictions.

Hybrid mode: enable in the half-marathon page, enter current longest run and typical weekly mileage. Optional Monday and Wednesday easy runs after work, Sunday long run, and optional light recovery work on Friday and Saturday. Mileage advances only by explicit approval and is capped; race-week taper and recent Sunday run may reduce gym volume. No automatic race-readiness claims. Existing logs retained.

Unified dashboard: Today shows weekly gym and running logs, Plan combines all seven days, Calendar includes actual run history. Running settings remain on the dedicated configuration page. Existing browser storage keys unchanged.

Unified follow-up: hybrid recovery and taper adjustments use the shared strength scheduler, race day and following day have no scheduled lifting, calendar reminders include separate evening and Sunday run times, and optional coach exports include run history. Local data is not transmitted automatically.

28-day focus sprint: optional local progress layer with four weekly phases, real gym/run totals, daily care checkboxes and measurement comparisons. No changes to underlying strength or race prescriptions, no body-shape guarantee, no automatic upload.

Unified daily-first refresh: Today prioritizes today's training and recovery, direct care checkboxes share Studio storage, optional routines are collapsed, Progress summarizes real running and measurements, and both existing run log formats contribute to totals. No change to EGYM calibration or training volume.

Adaptive week coach: reviews missed core strength sessions in the current calendar week, consolidates priority exercises into compatible remaining sessions without adding sets, respects logged work and protected Sunday running. Manual recovery no longer moves or overwrites dated session records. Optional switch in Plan.

Personal coach: five local modes and 15/30/45/60-minute approximate lifting options, daily guidance, early strength trend review and appearance guide. Existing nutrition review and hybrid running baseline remain authoritative; no automatic calorie or mileage changes. All preferences stay local.

Performance coaching: completed conventional working sets and effort guide future set targets and weight recommendations, with conservative restoration to the existing plan cap. Extra sets remain optional; EGYM remains calibrated by the machine. Today includes a transparent per-machine explanation.

Machine Busy picker offers unused alternatives, preserves logged sets, and optionally remembers preferences. Kickback substitutions use 12–15 reps per leg without increasing set budget; reset preferences in Plan.
