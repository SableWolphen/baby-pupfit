"""Exercise the mobile app at / with an isolated browser, fixed dates and synthetic data only.

Requires Python Playwright and Chromium; see README.md. No deployed site or real profile is used.
"""
import json
import os
import threading
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'pupfit_workout_sessions_v2'


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def workout(day, exercise, status='complete'):
    weekday = datetime.fromisoformat(day).isoweekday() % 7
    return {
        'id': f'{day}|{weekday}', 'date': day, 'dow': weekday, 'name': 'Original session',
        'status': status, 'completedAt': 42, 'custom': {'kept': True}, 'exercises': [exercise],
    }


def entry(name, weight=55, reps=11):
    return {
        'name': name, 'base': name, 'setsTarget': 1, 'min': 8, 'max': 12, 'effort': 2,
        'size': 'big', 'setData': [{'weight': weight, 'reps': reps, 'done': True}],
    }


def storage(page):
    return json.loads(page.evaluate('key => localStorage.getItem(key)', KEY) or '{}')


def open_app(browser, url, errors, date, records=None, width=360, preferences=None):
    seeded = {'pupfit_split_v1': 'classic', KEY: records or {}, **(preferences or {})}
    state = {'origins': [{'origin': url, 'localStorage': [
        {'name': key, 'value': json.dumps(value)} for key, value in seeded.items() if value is not None
    ]}], 'cookies': []}
    context = browser.new_context(
        storage_state=state, locale='en-US', timezone_id='UTC',
        viewport={'width': width, 'height': 820}, has_touch=True, is_mobile=True,
    )
    context.route('**/*', lambda route: (
        route.continue_() if route.request.url.startswith(url + '/') else route.abort()
    ))
    page = context.new_page()
    page.set_default_timeout(5000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.clock.set_fixed_time(datetime.fromisoformat(date+'T12:00:00').replace(tzinfo=timezone.utc))
    page.goto(url + '/')
    assert page.locator('#todayCard').inner_text()
    assert page.locator('nav button').all_text_contents() == ['Workout', 'Calendar', 'Progress']
    assert page.locator('nav [aria-current="page"]').inner_text() == 'Workout'
    assert not page.locator('a:not(.demoLink)').count(), 'removed screens must not leak into navigation'
    return page


def select(page, tab):
    page.locator(f'nav [data-tab="{tab}"]').click()
    assert page.locator(f'#{tab}').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), tab


def history_roundtrip(browser, url, errors, directory):
    legacy = workout('2026-12-07', entry('Cable Curl'), 'partial')
    missing = workout('2026-12-03', entry('Triceps Extension Machine'))
    local = workout('2026-12-01', entry('Booty Builder Hip Thrust', 75, 12))
    local['exercises'][0]['setsTarget'] = 2
    local['exercises'][0]['setData'] *= 2
    records = {item['id']: item for item in [legacy, missing, local]}
    page = open_app(browser, url, errors, '2026-12-08', records, preferences={'studio_photos_v1': ['excluded']})
    before = page.evaluate('key => localStorage.getItem(key)', KEY)
    assert before == json.dumps(records), 'opening the app rewrote storage'
    assert 'Booty Builder Hip Thrust' in page.locator('#todayCard').inner_text()
    assert 'EGYM Leg Press' in page.locator('#todayCard').inner_text()
    assert '79 lb' in page.locator('#todayCard').inner_text(), 'earned suggestion missing'
    for tab in ('calendarSec', 'workout'):
        select(page, tab)
    select(page, 'calendarSec')
    page.locator('[data-date="2026-12-07"]').click()
    assert 'Cable Curl' in page.locator('#dayDetail').inner_text()
    assert '55 lb' in page.locator('#dayDetail').inner_text()
    assert page.evaluate('key => localStorage.getItem(key)', KEY) == before
    page.reload()
    assert storage(page) == records
    select(page, 'calendarSec')
    page.locator('[data-date="2026-12-07"]').click()
    assert 'Cable Curl' in page.locator('#dayDetail').inner_text()
    page.locator('#backup summary').filter(has_text='Data backup').click()
    with page.expect_download() as info:
        page.locator('[data-action="export"]').click()
    path = directory / 'export.json'
    info.value.save_as(path)
    exported = json.loads(path.read_text())
    assert exported['data'][KEY] == records
    assert 'studio_photos_v1' not in exported['data']
    page.context.close()

    # On a new profile one workout conflicts, one is identical, one is absent.
    replacement = workout('2026-12-01', entry('Booty Builder Hip Thrust', 70, 10))
    second = {legacy['id']: legacy, replacement['id']: replacement}
    page = open_app(browser, url, errors, '2026-12-08', second)
    dialogs = []
    page.on('dialog', lambda dialog: (dialogs.append(dialog.message), dialog.accept()))
    select(page, 'calendarSec')
    page.locator('#backup summary').filter(has_text='Data backup').click()
    with page.expect_navigation():
        page.locator('#importFile').set_input_files(path)
    expected = {**second, missing['id']: missing}
    assert dialogs and 'Existing records kept' in dialogs[-1]
    assert storage(page) == expected
    page.reload()
    assert storage(page) == expected
    page.locator('#start').click()
    assert page.locator('#exerciseJump').input_value() == '0'
    page.locator('[data-w="0"]').fill('70')
    page.locator('[data-r="0"]').fill('11')
    page.locator('[data-d="0"]').click()
    select(page, 'workout')
    assert 'Continue workout' in page.locator('#start').inner_text()
    page.reload()
    now = storage(page)
    assert now.pop('2026-12-08|2')['exercises'][0]['setData'][0]['done']
    assert now == expected
    assert 'Continue workout' in page.locator('#start').inner_text()
    page.context.close()


def week(browser, url, errors):
    for number in range(7, 14):
        day = f'2026-12-{number:02}'
        page = open_app(browser, url, errors, day, width=320)
        select(page, 'workout')
        hero = page.locator('#todayCard')
        text = hero.inner_text().lower()
        if number in (7, 9):
            assert 'upper' in text and 'core' in text
        elif number in (8, 10):
            assert text.index('hip thrust') < text.index('leg press')
        elif number in (11, 12):
            assert 'optional' in text and 'rest today' in text
        else:
            assert 'conversational' in text and not page.locator('#start').count()
        select(page, 'calendarSec')
        assert page.locator('[data-date]').count() == 31
        assert page.locator('#calendar [aria-current=date]').get_attribute('data-date') == day
        for optional in (11, 12):
            if optional >= number:
                page.locator(f'[data-date="2026-12-{optional}"]').click()
                assert 'optional' in page.locator('#dayDetail').inner_text().lower()
        select(page, 'workout')
        if number == 8:
            page.locator('#adaptivePanel > summary').click()
            page.locator('#coachMinutes').select_option('15')
            page.locator('#coachModeSave').click()
            assert page.locator('#workout').is_visible()
            assert '0 / 3' in hero.inner_text()
            assert storage(page) == {}
            page.reload()
            assert '0 / 3' in hero.inner_text()
        elif number in (11, 12):
            page.locator('#restInstead').click()
            page.reload()
            assert 'Rest today' in hero.inner_text() and not page.locator('#start').count()
            assert storage(page) == {}
        elif number == 13:
            page.locator('#runMiles').fill('2.5')
            page.locator('#runMins').fill('30')
            page.locator('#runDone').click()
            page.reload()
            assert '2.5 mi' in hero.inner_text() and not page.locator('#runDone').count()
        page.context.close()


def review_and_recovery(browser, url, errors):
    day = '2026-12-10'
    done = workout(day, entry('Biceps Curl Machine'))
    records = {done['id']: done}
    page = open_app(browser, url, errors, day, records)
    assert 'Review workout' in page.locator('#start').inner_text()
    page.locator('#start').click()
    assert not page.locator('#exerciseCard input, #exerciseCard button').count()
    assert '55 lb' in page.locator('#exerciseCard').inner_text()
    select(page, 'calendarSec')
    assert 'Biceps Curl Machine' in page.locator('#dayDetail').inner_text()
    page.reload()
    assert storage(page) == records
    page.context.close()

    page = open_app(browser, url, errors, day)
    page.locator('#adaptivePanel > summary').click()
    page.locator('#adaptivePanel details summary').click()
    for field, value in [('adSleep', '8'), ('adFatigue', '2'), ('adSore', '1')]:
        page.locator('#'+field).fill(value)
    page.locator('#adPain').check()
    page.locator('#adSave').click()
    assert 'Rest today' in page.locator('#todayCard').inner_text()
    assert not page.locator('#start').count()
    select(page, 'workout')
    assert not page.locator('#exerciseCard input').count()
    page.context.close()


def keyboard_and_offline(browser, url, errors, server):
    date = '2026-12-10'
    records = {}
    for day, reps in [('2026-11-24', 8), ('2026-12-01', 10)]:
        w = workout(day, entry('Booty Builder Hip Thrust', 65, reps))
        records[w['id']] = w
    prefs = {'pupfit_run_2026-12-06': {'miles': 3, 'mins': 33, 'done': True},
             'pupfit_runs_extra_v1': {'2026-12-06': [{'miles': 1, 'minutes': 12}]}}
    page = open_app(browser, url, errors, date, records, width=320, preferences=prefs)
    select(page, 'progressSec')
    page.locator('#checkpoint summary').press('Enter')
    history = page.locator('#liftHistory').inner_text()
    assert '65 lb × 8 reps' in history and '65 lb × 10 reps' in history
    assert '+2 reps at 65 lb' in history
    assert 'Week 4' in page.locator('#phases').inner_text()
    page.locator('#checkpoint summary').press('Enter')
    select(page, 'workout')
    page.locator('#start').press('Enter')
    assert page.locator('#logger').is_visible()
    assert page.locator('#wTitle').evaluate('el => el === document.activeElement')
    page.locator('[data-w="0"]').fill('65')
    page.locator('[data-r="0"]').fill('11')
    page.locator('[data-d="0"]').press('Enter')
    assert page.locator('[data-d="0"]').get_attribute('aria-pressed') == 'true'
    page.locator('#restSkip').press('Enter')
    page.locator('#next').press('Enter')
    assert page.locator('#movement').inner_text() == 'EGYM Leg Press'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-out="0"]').fill('110')
    page.locator('[data-ret="0"]').fill('130')
    page.locator('[data-r="0"]').fill('12')
    page.locator('[data-d="0"]').press('Enter')
    page.locator('#restSkip').press('Enter')
    page.locator('#partial').press('Enter')
    assert page.locator('#overview').is_visible()
    saved = storage(page)
    assert saved[date+'|4']['exercises'][1]['setData'][0]['returnWeight'] == '130'
    assert all(saved[k] == v for k, v in records.items())
    page.locator('nav [data-tab="calendarSec"]').press('Enter')
    assert '65 lb' in page.locator('#dayDetail').inner_text()
    assert page.locator('[data-date="2026-12-10"]').get_attribute('aria-pressed') == 'true'
    page.locator('[data-date="2026-12-07"]').press('ArrowLeft')
    assert '3 mi' in page.locator('#dayDetail').inner_text()
    assert '1 mi' in page.locator('#dayDetail').inner_text()
    assert page.locator('[data-date="2026-12-06"]').evaluate('el => el === document.activeElement')
    page.locator('[data-date="2026-12-01"]').press('ArrowLeft')
    assert page.locator('#calTitle').inner_text() == 'November 2026'
    page.locator('#calNext').press('Enter')
    assert page.locator('#calTitle').inner_text() == 'December 2026'
    assert page.locator('[data-date="2026-12-10"]').get_attribute('aria-pressed') == 'true'
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    assert page.evaluate('caches.keys()') == ['pupfit-v65']
    # Chromium can still send service-worker fetches despite browser offline emulation.
    # This is deliberately the final test: take the origin completely offline.
    server.shutdown()
    server.server_close()
    page.context.set_offline(True)
    page.reload()
    assert 'Continue workout' in page.locator('#start').inner_text()
    assert page.locator('.nav').evaluate("el => getComputedStyle(el).position") == 'fixed'
    select(page, 'calendarSec')
    assert '110 out / 130 return' in page.locator('#dayDetail').inner_text()
    assert storage(page) == saved
    page.context.close()


def five_day(browser, url, errors):
    for index, heading in enumerate(['Glute strength', 'Back, arms + abs', 'Outer hips + inner thighs',
                                     'Glutes + thighs', 'Upper body + core', 'Easy cardio or rest', 'Easy run or walk']):
        page = open_app(browser, url, errors, f'2026-12-{7+index:02}', preferences={'pupfit_split_v1': None})
        assert heading in page.locator('#todayCard').inner_text()
        page.locator('#weeklyGuide > summary').click()
        assert page.locator('#weekList details').count() == 5
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if index == 0:
            page.locator('#start').click()
            page.locator('[data-w="0"]').fill('40')
            page.locator('[data-r="0"]').fill('10')
            page.locator('[data-d="0"]').click()
            page.reload()
            assert 'Continue workout' in page.locator('#start').inner_text()
            page.locator('#adaptivePanel > summary').click()
            page.locator('#split').select_option('classic')
            page.locator('#applySplit').click()
            page.wait_for_function("document.querySelector('#weeklyGuide').hidden")
            assert 'Glute strength' in page.locator('#todayCard').inner_text()
            assert storage(page)['2026-12-07|1']['exercises'][0]['setData'][0]['done']
        page.context.close()


def check_ins(browser, url, errors, directory):
    date = '2026-12-10'
    key = 'pupfit_checkin_v1_' + date
    prefs = {'pupfit_split_v1': None, 'pupfit_recomp_checkins_v1': {'2026-11-26': {'hips': 40, 'waist': 34}}}
    page = open_app(browser, url, errors, date, width=320, preferences=prefs)
    assert 'Horizontal Hack Squat' in page.locator('#todayCard').inner_text()
    page.locator('[data-week="2026-12-11"]').click()
    assert 'Upper body + core' in page.locator('#dayDetail').inner_text()
    select(page, 'progressSec')
    assert 'Glute training' in page.locator('#weekCoach').inner_text()
    page.locator('.nutrition summary').click()
    for field, value in [('carbs','210'),('calories','2200'),('fat','75'),('hips', '40.5'), ('waist', '33'), ('thigh', '21'), ('protein', '130'), ('sleep', '7.5')]:
        page.locator('#log-'+field).fill(value)
    submit = page.locator('#checkForm button[type=submit]')
    submit.click()
    assert '2200 kcal' in page.locator('#foodStats').inner_text()
    assert '130 g today' in page.locator('#proteinToday').inner_text()
    assert '+0.5 in since Nov 26' in page.locator('#changes').inner_text()
    assert '-1 in since Nov 26' in page.locator('#changes').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.reload()
    select(page, 'progressSec')
    assert page.locator('#log-sleep').input_value() == '7.5'
    page.locator('#log-sleep').fill('25')
    submit.click()
    assert page.evaluate('key=>JSON.parse(localStorage.getItem(key)).sleep', key) == 7.5
    page.locator('#log-sleep').fill('8')
    submit.click()
    select(page, 'workout')
    assert page.locator('#adSleep').input_value() == '8'
    select(page, 'calendarSec')
    page.locator('#backup summary').click()
    with page.expect_download() as info:
        page.locator('[data-action=export]').click()
    path = directory / 'progress.json'
    info.value.save_as(path)
    assert json.loads(path.read_text())['data'][key]['hips'] == 40.5
    page.context.close()

    page = open_app(browser, url, errors, date, preferences={'pupfit_checkin_v1_2026-12-09': {'protein': 140}})
    page.on('dialog', lambda dialog: dialog.accept())
    select(page, 'calendarSec')
    page.locator('#backup summary').click()
    with page.expect_navigation():
        page.locator('#importFile').set_input_files(path)
    select(page, 'progressSec')
    assert page.locator('#log-carbs').input_value() == '210'
    assert '135 g' in page.locator('#averages').inner_text()
    assert page.locator('#log-hips').input_value() == '40.5'
    page.locator('#removeEntry').click()
    assert page.evaluate('key=>localStorage.getItem(key)', key) is None
    assert '40 in' in page.locator('#changes').inner_text()
    page.context.close()


def guides(browser, url, errors):
    page = open_app(browser, url, errors, '2026-12-10', preferences={'pupfit_split_v1': None})
    for path in ('recomposition', 'physique-goal', 'half-marathon'):
        page.goto(url + '/' + path + '.html')
        assert 'Glutes + thighs' in page.locator('#selectedWeek tr').nth(3).inner_text()
    page.goto(url + '/machine-plan.html')
    assert 'Thursday • Lower C' in page.locator('#days').inner_text()
    page.goto(url + '/reminders.html')
    assert page.locator('#days input:checked').count() == 5
    with page.expect_download() as info:
        page.locator('#download').click()
    calendar = Path(info.value.path()).read_text()
    assert 'Glutes + thighs' in calendar and 'Outer hips + inner thighs' in calendar
    page.goto(url + '/sprint.html')
    page.goto(url + '/coach.html')
    page.locator('#prepare').click()
    assert 'Horizontal Hack Squat' in page.locator('#report').input_value()
    page.context.close()


def weight_targets(browser, url, errors):
    page = open_app(browser, url, errors, '2026-12-10', width=320, preferences={'pupfit_split_v1': 'machines'})
    page.locator('#start').click()
    assert '20 lb added total' in page.locator('.loadPlan').inner_text()
    page.locator('#applyWeight').click()
    assert page.locator('[data-w="0"]').input_value() == '20'
    assert page.locator('[data-d="0"]').get_attribute('aria-pressed') == 'false'
    page.locator('[data-w="0"]').fill('')
    page.locator('#getLoad').click()
    assert 'Enter' in page.locator('#loadError').inner_text()
    page.locator('#trialWeight').fill('80')
    page.locator('#trialReps').fill('12')
    page.locator('#trialRir').select_option('2')
    page.locator('#loadStep').fill('5')
    page.locator('#getLoad').click()
    assert page.locator('[data-d="0"]').get_attribute('aria-pressed') == 'false'
    assert '2 sets × 10–15 reps' in page.locator('.loadPlan').inner_text()
    assert 'Set 1 goal · 10 reps' in page.locator('.loadPlan').inner_text()
    assert '80 lb' in page.locator('#applyWeight').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.reload()
    assert '80 lb' in page.locator('#todayExercises').inner_text()
    select(page, 'calendarSec')
    page.locator('[data-date="2026-12-14"]').click()
    assert '80 lb' in page.locator('#dayDetail').inner_text()
    select(page, 'workout')
    page.locator('#start').click()
    page.locator('#applyWeight').click()
    assert page.locator('[data-w="0"]').input_value() == '80'
    assert page.locator('[data-r="0"]').input_value() == ''
    assert page.locator('[data-d="0"]').get_attribute('aria-pressed') == 'false'
    page.locator('[data-r="0"]').fill('7')
    page.locator('[data-d="0"]').click()
    page.locator('#restSkip').click()
    assert '75 lb' in page.locator('#applyWeight').inner_text()
    page.locator('#applyWeight').click()
    assert page.locator('[data-w="1"]').input_value() == '75'
    assert page.locator('[data-w="0"]').input_value() == '80'
    page.locator('#next').click()
    assert '0 lb added total' in page.locator('.loadPlan').inner_text()
    page.locator('#applyWeight').click()
    assert page.locator('[data-w="0"]').input_value() == '0'
    page.locator('#next').click()
    assert 'EGYM' in page.locator('.loadPlan').inner_text()
    assert not page.locator('#applyWeight').count()
    page.context.close()


def mixed_demos(browser, url, errors):
    seen = set()
    for i in range(5):
        page = open_app(browser, url, errors, f'2026-12-{7+i:02}', width=320, preferences={'pupfit_split_v1': None})
        assert page.locator('#split').input_value() == 'mixed'
        assert page.locator('#weekList a.demoLink').count() == 28
        page.locator('#start').click()
        for j in range(page.locator('#exerciseJump option').count()):
            page.locator('#exerciseJump').select_option(str(j))
            demo = page.locator('#exerciseCard .demoLink')
            assert demo.is_visible() and demo.get_attribute('target') == '_blank'
            seen.add(demo.get_attribute('href'))
            page.locator('.formHelp summary').click()
            assert page.locator('.formHelp p').first.is_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            name = page.locator('#movement').inner_text()
            if name == 'Dumbbell Romanian Deadlift':
                assert '10 lb per hand' in page.locator('.loadPlan').inner_text()
                page.locator('#applyWeight').click()
                assert page.locator('[data-w="0"]').input_value() == '10'
            if name in ('Forearm Plank', 'Incline Treadmill Walk'):
                unit, value = ('sec', '30') if name == 'Forearm Plank' else ('min', '20')
                assert not page.locator('[data-w]').count()
                assert value + ' ' + unit in page.locator('.loadPlan').inner_text()
                page.locator('[data-r="0"]').fill(value)
                page.locator('[data-d="0"]').click()
                if page.locator('#restSkip').is_visible():
                    page.locator('#restSkip').click()
                page.reload()
                page.locator(f'[data-homecheck="{j}"]').click()
                assert page.locator('[data-r="0"]').input_value() == value
                assert page.locator('[data-d="0"]').get_attribute('aria-pressed') == 'true'
        page.context.close()
    assert len(seen) == 26


def main():
    errors = []
    handler = partial(QuietHandler, directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, TemporaryDirectory() as temp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = 'http://127.0.0.1:%s' % server.server_port
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.environ.get("PUPFIT_CHROMIUM"))
                try:
                    mixed_demos(browser, url, errors)
                    history_roundtrip(browser, url, errors, Path(temp))
                    check_ins(browser, url, errors, Path(temp))
                    guides(browser, url, errors)
                    weight_targets(browser, url, errors)
                    five_day(browser, url, errors)
                    week(browser, url, errors)
                    review_and_recovery(browser, url, errors)
                    keyboard_and_offline(browser, url, errors, server)
                finally:
                    browser.close()
        finally:
            server.shutdown()
    assert not errors, errors
    print('PASS: weight guidance, check-ins, guides, calendar export, seven days, mobile navigation, relaunch, saved sets, recovery, export, conflict-safe restore, keyboard and offline reload.')


if __name__ == '__main__':
    main()
