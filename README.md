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

## Using the app

[Open Baby PupFit](https://sablewolphen.github.io/baby-pupfit/). The app has two destinations.

- **Workout:** start or continue today’s exercises. Use **All exercises** to jump to a machine. Log real reps and loads, mark sets done, or save early. Completed sessions are read-only. **Adjust workout** changes available time or focus and offers a recovery check. Logged sets stay intact. Stop if something hurts; no catch-up sets.
- **Calendar:** pick a date for a saved workout, prior runs, or a preview. Arrow keys move between dates. Tap the header date to jump back to today. Ends of weeks are optional recovery, not missed sessions.

### 4-week strength check

Tuesday and Thursday start with hip thrust and leg press, subject to substitutions and recovery. Start with comfortable working sets. Progress clean reps, then use the smallest appropriate load increase when eligible. Use the fourth week to compare first working sets on the same machine. Workout shows the current calendar week plus three earlier weeks. It excludes unfinished, skipped, extra and future sets. The check is a strength and consistency review, not a prediction of appearance. Smart machines show out and return resistance separately.

### Local history

**Calendar → Data backup & restore** exports existing `pupfit_*` data. Keep it private. Back up before changing devices or clearing site storage. Import adds missing sessions and keeps existing IDs. Opening or reviewing a workout does not write it. Old names and separate run records are preserved. Completed sessions remain read-only. If another tab saved the same workout, reload to review that copy before editing.

The two-screen shell does not load legacy tracking panels or change their storage. Standalone pages remain in the repository for compatibility; Studio photos are not in a workout export.

### Regression checks

- `node verify.cjs` runs the dependency-free suite used by GitHub Actions.
- With Python Playwright and Chromium installed (`python -m pip install playwright` and `python -m playwright install chromium`), run `python tests/mobile_smoke.py`. Set `PUPFIT_CHROMIUM` for an existing executable. A loopback server and disposable profiles test seven days, mobile widths, keyboard navigation, offline reload, saved sets, recovery, and an export/import round trip with conflict protection. No live account or device logs are used.
