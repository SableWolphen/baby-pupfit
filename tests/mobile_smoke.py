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
    seeded = {KEY: records or {}, **(preferences or {})}
    state = {'origins': [{'origin': url, 'localStorage': [
        {'name': key, 'value': json.dumps(value)} for key, value in seeded.items()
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
    return page


def select(page, tab):
    page.locator(f'nav [data-tab="{tab}"]').click()
    assert page.locator(f'#{tab}').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), tab


def history_roundtrip(browser, url, errors, directory):
    legacy = workout('2026-12-07', entry('Cable Curl'), 'partial')
    missing = workout('2026-12-03', entry('Triceps Extension Machine'))
    local = workout('2026-12-01', entry('Booty Builder Hip Thrust', 75, 12))
    records = {item['id']: item for item in [legacy, missing, local]}
    page = open_app(browser, url, errors, '2026-12-08', records, preferences={'studio_photos_v1': ['excluded']})
    before = page.evaluate('key => localStorage.getItem(key)', KEY)
    assert before == json.dumps(records), 'opening the app rewrote storage'
    assert 'Booty Builder Hip Thrust' in page.locator('#todayCard').inner_text()
    assert 'EGYM Leg Press' in page.locator('#todayCard').inner_text()
    assert '79 lb' in page.locator('#todayCard').inner_text(), 'earned suggestion missing'
    for tab in ('calendarSec', 'growth', 'plan', 'today'):
        select(page, tab)
    select(page, 'calendarSec')
    page.locator('[data-date="2026-12-07"]').click()
    assert 'Cable Curl' in page.locator('#dayDetail').inner_text()
    assert '55 lb' in page.locator('#dayDetail').inner_text()
    assert page.evaluate('key => localStorage.getItem(key)', KEY) == before
    page.reload()
    assert storage(page) == records
    select(page, 'plan')
    page.locator('[data-plan-date="2026-12-07"] summary').click()
    assert 'Cable Curl' in page.locator('[data-plan-date="2026-12-07"]').inner_text()
    page.locator('#plan summary').filter(has_text='Data backup').click()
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
    select(page, 'plan')
    page.locator('#plan summary').filter(has_text='Data backup').click()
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
    select(page, 'today')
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
        select(page, 'today')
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
        select(page, 'plan')
        assert page.locator('[data-plan-date]').count() == 7
        for optional in (11, 12):
            assert 'optional' in page.locator(f'[data-plan-date="2026-12-{optional}"]').inner_text().lower()
        assert page.locator('#planList [aria-current=date]').get_attribute('data-plan-date') == day
        select(page, 'today')
        if number == 8:
            page.locator('#todayExercises summary').filter(has_text='Change today').click()
            page.locator('#editTraining').click()
            page.locator('#coachMinutes').select_option('15')
            page.locator('#coachModeSave').click()
            assert page.locator('#today').is_visible()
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
    select(page, 'plan')
    assert 'Biceps Curl Machine' in page.locator('#planList [aria-current=date]').first.inner_text()
    page.reload()
    assert storage(page) == records
    page.context.close()

    page = open_app(browser, url, errors, day)
    page.locator('#adaptivePanel summary').click()
    for field, value in [('adSleep', '8'), ('adFatigue', '2'), ('adSore', '1')]:
        page.locator('#'+field).fill(value)
    page.locator('#adPain').check()
    page.locator('#adSave').click()
    assert 'Rest today' in page.locator('#todayCard').inner_text()
    assert not page.locator('#start').count()
    select(page, 'workout')
    assert not page.locator('#exerciseCard input').count()
    page.context.close()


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
                    history_roundtrip(browser, url, errors, Path(temp))
                    week(browser, url, errors)
                    review_and_recovery(browser, url, errors)
                finally:
                    browser.close()
        finally:
            server.shutdown()
    assert not errors, errors
    print('PASS: seven days, mobile navigation, relaunch, saved sets, recovery, export and merge restore.')


if __name__ == '__main__':
    main()
