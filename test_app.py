import json
import base64
import tempfile
import unittest
import re
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from datetime import date, timedelta
from pathlib import Path
from types import SimpleNamespace

from playwright.sync_api import sync_playwright


URL = "http://127.0.0.1:60150/"
SCREENSHOTS = Path(tempfile.gettempdir()) / "cristina-preview-checks"


class DiaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(channel="msedge")
        SCREENSHOTS.mkdir(exist_ok=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={"width": 402, "height": 874}, device_scale_factor=1, reduced_motion="reduce", service_workers='block')
        self.page = self.context.new_page()
        self.errors = []
        self.dialogs = []
        self.accept_dialogs = True
        self.page.on("dialog", self.handle_dialog)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.goto(URL)
        self.page.locator('#launch-screen').wait_for(state='hidden')
        self.page.locator('#cloud-login-form').wait_for()
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.wait_for_selector(".calendar-day")
        self.page.evaluate("""async () => {
            const model = await import('./store.js');
            const state = model.validateStore(model.makeDemo()); state.rewards = []; state.rewardAwards = [];
            model.saveStore(state);
        }""")
        self.page.reload()
        self.page.wait_for_selector(".calendar-day")

    def tearDown(self):
        self.context.close()
        self.assertEqual(self.errors, [])

    def stored(self):
        return self.page.evaluate("JSON.parse(localStorage.getItem('cristina.diary.preview.v1'))")

    def handle_dialog(self, dialog):
        self.dialogs.append(dialog.message)
        if self.accept_dialogs:
            dialog.accept()
        else:
            dialog.dismiss()

    def start_routine(self):
        self.page.locator('[data-nav="routines"]').click()
        self.page.locator('.routine-card').first.click()
        self.page.get_by_role('button', name='Iniciar sesión', exact=True).click()
        self.page.wait_for_selector('.workout')

    def test_week_bars_use_activity_colors_and_calories(self):
        self.page.evaluate("""async () => {
            const model = await import('./store.js');
            const state = model.loadStore();
            const start = model.periodRange('week', model.dateKey()).start;
            const entries = [[0,'gym',250],[1,'barre',180],[2,'swim',150],[3,'heat',300],
                [4,'cardio',100],[5,'gym',200],[5,'swim',100],[5,'gym',100],
                [5,'flex',100],[5,'cardio',0],[5,'cardio',null],[6,'gym',null]];
            state.activities = entries.map(([offset,type,calories],index) => ({
                ...state.activities[0], id:`bar-test-${index}`, type, minutes:60,
                date:model.shiftDate(start,offset), calories, notes:''
            }));
            model.saveStore(state);
        }""")
        before = self.stored()
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        columns = self.page.locator('.bar-column')
        self.assertEqual(columns.count(), 7)
        for index, activity_type in enumerate(['gym','barre','swim','heat','cardio']):
            with self.subTest(activity_type=activity_type):
                fill = columns.nth(index).locator('.bar-fill')
                self.assertEqual(fill.count(), 1)
                self.assertIn(activity_type, fill.get_attribute('class').split())
                expected = self.page.locator(f'.day-dot.{activity_type}').first.evaluate('element => getComputedStyle(element).backgroundColor')
                self.assertEqual(fill.evaluate('element => getComputedStyle(element).backgroundColor'), expected)
        mixed = columns.nth(5)
        self.assertEqual(mixed.locator('.bar-fill').count(), 3)
        self.assertAlmostEqual(mixed.locator('.bar-fill.gym').evaluate('element => parseFloat(element.style.height)'), 60)
        self.assertAlmostEqual(mixed.locator('.bar-fill.swim').evaluate('element => parseFloat(element.style.height)'), 20)
        self.assertAlmostEqual(mixed.locator('.bar-fill.flex').evaluate('element => parseFloat(element.style.height)'), 20)
        self.assertEqual(mixed.locator('.bar-fill.flex').evaluate('element => getComputedStyle(element).backgroundColor'), 'rgb(120, 170, 163)')
        self.assertIn('500 kcal', mixed.get_attribute('title'))
        self.assertIn('300 kcal', mixed.locator('.bar-fill.gym').get_attribute('title'))
        self.assertAlmostEqual(columns.first.locator('.bar-fill').evaluate('element => parseFloat(element.style.height)'), 50)
        self.assertEqual(columns.nth(6).locator('.bar-fill').count(), 0)
        calendar = self.page.locator('.calendar-section').element_handle()
        summary = self.page.locator('.week-summary').element_handle()
        self.page.locator('.calendar-day').nth(12).click()
        self.assertTrue(summary.evaluate('element => element.isConnected'))
        self.page.locator('.calendar-day').first.click()
        self.assertEqual(columns.locator('.bar-fill').count(), 0)
        self.assertTrue(calendar.evaluate('element => element.isConnected'))
        self.page.locator('.calendar-day').nth(12).click()
        self.assertIn('500 kcal', mixed.get_attribute('title'))
        for width in [320,402,1440]:
            self.page.set_viewport_size({'width':width,'height':874})
            self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth > innerWidth'))
        self.assertEqual(self.stored(), before)

    def test_week_bars_open_day_in_place(self):
        self.page.evaluate('''async () => {
            const model = await import('./store.js');
            const state = model.loadStore();
            const start = model.periodRange('week', model.dateKey()).start;
            state.activities = [250, null, 0].map((calories, index) => ({
                ...state.activities[0], id:`day-test-${index}`, type:'gym', minutes:30,
                date:model.shiftDate(start,index), calories
            }));
            model.saveStore(state);
        }''')
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        before = self.stored()
        self.page.set_viewport_size({'width':440,'height':740})
        bars = self.page.locator('button.bar-column')
        self.assertEqual(bars.count(), 7)
        dates = self.page.locator('.calendar-day').evaluate_all('buttons => buttons.slice(-7).map(button => button.dataset.date)')
        summary = self.page.locator('.week-summary').element_handle()
        self.page.locator('[data-action="calendar-prev"]').click()
        self.assertEqual(self.page.locator('.bar-column:disabled').count(), 4)
        for index in [0, 1, 2, 2]:
            self.page.evaluate("scrollTo({top:document.body.scrollHeight,behavior:'instant'})")
            bars.nth(index).click()
            self.assertEqual(self.page.locator('.calendar-day.selected').get_attribute('data-date'), dates[index])
            self.assertEqual(bars.nth(index).get_attribute('aria-pressed'), 'true')
            self.assertEqual(self.page.locator('.bar-column[aria-pressed=true]').count(), 1)
            self.assertTrue(self.page.locator('.day-title').evaluate('element => element.getBoundingClientRect().top >= 0'))
            self.assertTrue(summary.evaluate('element => element.isConnected'))
        bars.last.evaluate("element => element.scrollIntoView({block:'center', behavior:'instant'})")
        position = self.page.evaluate('scrollY')
        bounds = bars.last.bounding_box()
        self.assertLess(bounds['y'] + bounds['height'], self.page.locator('.sidebar').bounding_box()['y'])
        self.page.mouse.click(bounds['x'] + bounds['width']/2, bounds['y'] + bounds['height']/2)
        self.assertEqual(self.page.evaluate('scrollY'), position)
        self.assertEqual(self.page.locator('.calendar-day.selected').get_attribute('data-date'), dates[2])
        self.page.locator('.calendar-day').last.click()
        self.assertEqual(self.page.locator('.calendar-day.selected').get_attribute('data-date'), dates[6])
        self.assertTrue(bars.last.is_disabled())
        self.assertEqual(self.stored(), before)

    def test_daily_challenge_visibility(self):
        page = self.page
        tab = page.locator('[data-nav="challenge"]')
        tab.click()
        page.locator('[data-goal="water"]').click()
        before = self.stored()['challenge']
        page.locator('.mobile-settings').click()
        toggle = page.get_by_role('switch', name='Reto diario')
        toggle.uncheck()
        self.assertTrue(tab.is_hidden())
        self.assertTrue(page.url.endswith('#diary'))
        self.assertTrue(page.locator('#show-sports').is_checked())
        page.locator('#sheet [data-action="close-sheet"]').click()
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        page.evaluate("location.hash = 'challenge'")
        page.wait_for_url('**/#diary')
        self.assertEqual(page.locator('.nav-button:visible').count(), 3)
        page.locator('[data-nav="progress"]').click()
        self.assertTrue(page.locator('.navigation').evaluate('''nav => {
            const lens = getComputedStyle(nav, '::before');
            const active = nav.querySelector('.active').getBoundingClientRect();
            return Math.abs(parseFloat(lens.width) - active.width) < 1 && Math.abs(nav.getBoundingClientRect().left + parseFloat(lens.left) - active.left) < 1;
        }'''))
        page.locator('.mobile-settings').click()
        toggle.check()
        page.locator('#sheet [data-action="close-sheet"]').click()
        tab.click()
        self.assertEqual(page.locator('[data-goal="water"]').get_attribute('aria-pressed'), 'true')
        self.assertEqual(self.stored()['challenge'], before)

    def test_daily_challenge_language(self):
        page = self.page
        tab = page.locator('[data-nav="challenge"]')
        tab.click()
        page.locator('[data-goal="reading"]').click()
        before = self.stored()
        for code, title, action in [('en', 'Daily Challenge', 'Save from today'), ('es', 'Reto diario', 'Guardar desde hoy')]:
            page.locator('.mobile-settings').click()
            page.locator(f'[data-language="{code}"]').click()
            page.locator('#sheet [data-action="close-sheet"]').click()
            self.assertEqual(tab.text_content().strip(), title)
            self.assertEqual(page.locator('.challenge h1').text_content(), title)
            self.assertTrue(page.title().endswith(title))
            page.locator('[data-action="challenge-edit"]').click()
            self.assertEqual(page.locator('#sheet .eyebrow').text_content(), title)
            self.assertEqual(page.locator('#challenge-form button').text_content().strip(), action)
            page.locator('#sheet [data-action="close-sheet"]').click()
            self.assertEqual(self.stored(), before)

    def test_diary_midnight_keeps_draft_and_refreshes_today(self):
        page = self.page
        page.clock.install(time=page.evaluate('new Date(2026,11,31,23,59,30).toISOString()'))
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        page.locator('.quick-action[data-type="flex"]').click()
        date = page.locator('#activity-form [name=date]')
        notes = page.locator('#activity-form [name=notes]')
        notes.fill('Antes de medianoche')
        page.clock.fast_forward(40000)
        self.assertEqual(date.input_value(), '2026-12-31')
        self.assertEqual(notes.input_value(), 'Antes de medianoche')
        self.assertEqual(date.get_attribute('max'), '2027-01-01')
        page.locator('#sheet [data-action=close-sheet]').click()
        page.get_by_role('button', name='Salir sin guardar', exact=True).click()
        page.locator('.quick-action[data-type="flex"]').click()
        self.assertEqual(date.input_value(), '2027-01-01')

    def test_daily_challenge_midnight_history_and_targets(self):
        page = self.page
        page.clock.install(time=page.evaluate('new Date(2026,11,21,23,59,30).toISOString()'))
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        page.locator('[data-nav="challenge"]').click()
        self.assertEqual(page.locator('.challenge-task small').all_inner_texts(), ['45 min','2 L','8 h','10.000 pasos','20 páginas'])
        self.assertEqual(page.locator('.challenge-task[aria-pressed=true]').count(), 0)
        page.locator('[data-goal="water"]').click()
        self.assertEqual(page.locator('.challenge-analysis strong').inner_text(), '20%')
        page.clock.fast_forward(40000)
        self.assertEqual(page.locator('.challenge').get_attribute('data-day'), '2026-12-22')
        self.assertEqual(page.locator('.challenge-task[aria-pressed=true]').count(), 0)
        self.assertEqual(page.locator('.challenge-analysis strong').inner_text(), '10%')
        page.locator('[data-action="challenge-edit"]').click()
        page.locator('#challenge-form [name="water"]').fill('2.5')
        page.locator('#challenge-form button').click()
        page.locator('[data-goal="sleep"]').click()
        page.locator('[data-goal="sleep"]').click()
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        self.assertEqual(page.locator('[data-goal="water"] small').inner_text(), '2,5 L')
        self.assertEqual(page.locator('.challenge-analysis .met').count(), 1)
        self.assertEqual(page.evaluate('''async () => {
            const model = await import('./store.js');
            const data = model.loadStore();
            return [21,22,23].map(day => {
                const result = model.challengeDay(data, `2026-12-${day}`);
                return [result.targets.water, result.done];
            });
        }'''), [[2,['water']], [2.5,[]], [2.5,[]]])
        page.clock.fast_forward(7 * 86400000)
        page.locator('[data-shift="-7"]').click()
        self.assertEqual(page.locator('.challenge-analysis .met').count(), 1)
        self.assertTrue(page.locator('[data-shift="-7"]').is_disabled())
        for task in page.locator('.challenge-task').all():
            task.click()
        self.assertEqual(page.locator('.challenge-today .lucide-sparkles').count(), 1)
        page.locator('[data-goal="water"]').click()
        self.assertEqual(page.locator('.challenge-today .lucide-heart').count(), 1)

    def test_week_bar_shrinking_day_scroll(self):
        page = self.page
        page.evaluate('''async () => {
            const model = await import('./store.js');
            const state = model.loadStore();
            const start = model.periodRange('week', model.dateKey()).start;
            state.activities = Array.from({length:5}, (_, index) => ({...state.activities[0],
                id:String(index), date:index ? model.shiftDate(start, 1) : start, calories:110}));
            model.saveStore(state);
        }''')
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        page.locator('.bar-column').nth(1).click()
        page.emulate_media(reduced_motion='no-preference')
        page.evaluate("scrollTo({top:0,behavior:'instant'})")
        page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
        page.locator('.bar-column').first.evaluate("node => node.scrollIntoView({block:'center',behavior:'instant'})")
        page.wait_for_selector('.nav-compact', state='attached', timeout=3000)
        positions = page.locator('.bar-column').first.evaluate('''node => new Promise(resolve => {
            const positions = [scrollY];
            node.click();
            function sample() {
                positions.push(scrollY);
                if (positions.length < 100 && document.querySelector('.day-section > div[style]')) requestAnimationFrame(sample);
                else resolve(positions);
            }
            requestAnimationFrame(sample);
        })''')
        self.assertGreater(len(set(positions)), 2)
        self.assertEqual(positions, sorted(positions, reverse=True))
        self.assertGreaterEqual(page.locator('.day-title').bounding_box()['y'], 0)
        self.assertEqual(page.locator('.nav-compact').count(), 1)

    def test_other_sports_reuse_history_and_visibility(self):
        page = self.page
        page.evaluate('''async () => {
            const model = await import('./store.js');
            const state = model.loadStore();
            state.activities = [{...state.activities[0], date:model.dateKey(), calories:320}];
            model.saveStore(state);
        }''')
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        self.assertEqual(page.locator('.quick-action').count(), 6)
        page.locator('.other-access').click()
        self.assertEqual(page.locator('.sport-icons svg').count(), 15)
        self.assertEqual(page.locator('.sport-icons label').all_inner_texts(), [
            'Pádel', 'Tenis', 'Fútbol', 'Caminata', 'Pilates', 'Yoga', 'Baile', 'Zumba',
            'Spinning', 'Bádminton', 'Carrera', 'Voleibol', 'Baloncesto', 'Senderismo', 'Otra'])
        for width, height in [(320,568), (874,402), (402,874)]:
            page.set_viewport_size({'width':width, 'height':height})
            self.assertTrue(page.locator('#sheet').evaluate('node => node.scrollWidth <= node.clientWidth'))
        name = page.locator('[name="sportName"]')
        self.assertTrue(name.is_hidden())
        page.locator('[value="activity"]').check()
        name.fill('Escalada')
        page.locator('[value="padel"]').check()
        self.assertTrue(name.is_hidden())
        self.assertTrue(name.is_disabled())
        page.locator('[name="calories"]').fill('425')
        page.locator('#activity-form [type="submit"]').click()
        self.assertIn('745 kcal', page.locator('.bar-column[aria-pressed=true]').get_attribute('aria-label'))
        self.assertEqual(self.stored()['sports'][0]['label'], 'Pádel')
        self.assertEqual(self.stored()['sports'][0]['icon'], 'padel')
        page.reload()
        page.locator('#launch-screen').wait_for(state='hidden')
        page.locator('.other-access').click()
        page.locator('[data-action="use-sport"]').click()
        self.assertEqual(page.locator('[name="calories"]').input_value(), '')
        page.locator('[name="calories"]').fill('100')
        page.locator('#activity-form [type="submit"]').click()
        page.locator('.other-access').click()
        page.locator('[data-action="new-sport"]').click()
        page.locator('[value="activity"]').check()
        page.locator('[name="sportName"]').fill(' padel ')
        page.locator('#activity-form [type="submit"]').click()
        self.assertEqual(len(self.stored()['sports']), 1)
        page.locator('.other-access').click()
        page.locator('[data-action="rename-sport"]').click()
        page.locator('[name="sportName"]').fill('Pádel <club>')
        page.locator('#sport-form [type="submit"]').click()
        page.locator('[data-action="settings"]:visible').click()
        page.locator('#show-sports').uncheck()
        page.get_by_role('button', name='Cerrar', exact=True).click()
        self.assertEqual(page.locator('.other-access').count(), 0)
        page.locator('[data-nav="progress"]').click()
        self.assertEqual(page.locator('.stat-block strong').all_inner_texts()[:3], ['4','1','845'])
        self.assertIn('Pádel <club>', page.locator('.breakdown-row').last.inner_text())
        page.locator('#history-filter').select_option(label='Pádel <club>')
        self.assertEqual(page.locator('.history .activity-row').count(), 3)
        self.assertEqual(page.locator('club').count(), 0)
        self.assertTrue(page.evaluate('''async () => {
            const model = await import('./store.js');
            const state = model.loadStore();
            const restored = model.validateStore(JSON.parse(JSON.stringify(state)));
            return restored.activities.slice(1).every(entry => entry.type === restored.sports[0].id && entry.title === 'Pádel <club>');
        }'''))

    def test_six_activity_shortcuts_and_flex_persistence(self):
        expected = ['barre','swim','gym','heat','flex','cardio']
        before_rewards = self.stored()['rewards']
        for language in ['es','en']:
            self.page.evaluate('language => localStorage.setItem("cristina.language.v1",language)', language)
            self.page.reload()
            self.page.locator('#launch-screen').wait_for(state='hidden')
            self.assertEqual(self.page.locator('.quick-action').evaluate_all('buttons => buttons.map(button => button.dataset.type)'), expected)
            self.assertEqual(self.page.locator('.quick-action svg').count(), 6)
            self.assertEqual(self.page.locator('.quick-action[data-type="heat"]').inner_text(), 'HIIT')
            self.page.mouse.move(0, 0)
            self.assertEqual(self.page.locator('.quick-action').evaluate_all('buttons => buttons.map(button => getComputedStyle(button).backgroundColor)'), ['rgb(255, 255, 255)'] * 6)
            self.assertEqual(self.page.locator('.quick-action svg').evaluate_all('icons => icons.map(icon => getComputedStyle(icon).color)'), ['rgb(160, 135, 181)', 'rgb(125, 159, 181)', 'rgb(130, 156, 134)', 'rgb(176, 126, 140)', 'rgb(131, 166, 160)', 'rgb(178, 143, 100)'])
            self.assertEqual(self.page.locator('.quick-action').first.evaluate('button => getComputedStyle(button).fontWeight'), '400')
            for width in [320,402,440,1440]:
                self.page.set_viewport_size({'width':width,'height':874})
                bounds = self.page.locator('.quick-action').evaluate_all('buttons => buttons.map(button => {const rect=button.getBoundingClientRect();return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,overflow:button.scrollWidth>button.clientWidth};})')
                self.assertEqual(len({round(item['y']) for item in bounds}), 2)
                for column in range(3):
                    self.assertAlmostEqual(bounds[column]['y'], bounds[0]['y'])
                    self.assertAlmostEqual(bounds[column+3]['y'], bounds[3]['y'])
                    self.assertAlmostEqual(bounds[column]['x'], bounds[column+3]['x'])
                self.assertTrue(all(item['height'] >= 44 and not item['overflow'] for item in bounds))
                self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth > innerWidth'))
                self.page.locator('.quick-actions').screenshot(path=str(SCREENSHOTS / f'six-actions-{language}-{width}.png'))
            self.page.set_viewport_size({'width':402,'height':874})
            for activity_type in expected:
                self.page.locator(f'.quick-action[data-type="{activity_type}"]').click()
                self.assertEqual(self.page.locator('#activity-type').input_value(), activity_type)
                self.assertEqual(self.page.locator('#activity-type option').count(), 6)
                self.assertEqual(self.page.locator('#activity-type option[value="heat"]').inner_text(), 'HIIT')
                self.page.get_by_role('button', name='Cerrar' if language == 'es' else 'Close', exact=True).click()
                if self.page.locator('#discard-dialog').is_visible():
                    self.page.locator('[data-action="discard-leave"]').click()
                self.page.locator('#sheet').wait_for(state='hidden')
        self.page.locator('.quick-action[data-type="flex"]').click()
        self.page.locator('[name="hours"]').fill('1')
        self.page.locator('[name="minutes"]').fill('35')
        self.page.locator('[name="notes"]').fill('Flex de prueba')
        self.page.get_by_role('button', name='Save activity', exact=True).click()
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        saved = next(activity for activity in self.stored()['activities'] if activity['type'] == 'flex')
        self.assertEqual((saved['minutes'], saved['notes']), (95, 'Flex de prueba'))
        self.assertEqual(self.stored()['rewards'], before_rewards)
        self.page.locator(f'[data-action="edit-activity"][data-id="{saved["id"]}"]').click()
        self.assertEqual(self.page.locator('[name="hours"]').input_value(), '1')
        self.assertEqual(self.page.locator('[name="minutes"]').input_value(), '35')
        self.page.locator('[name="hours"]').fill('2')
        self.page.locator('[name="minutes"]').fill('45')
        self.page.get_by_role('button', name='Save changes', exact=True).click()
        self.assertEqual(next(activity for activity in self.stored()['activities'] if activity['id'] == saved['id'])['minutes'], 165)

    def test_duration_hours_minutes_limits_and_layout(self):
        for language in ['es', 'en']:
            self.page.evaluate('language => localStorage.setItem("cristina.language.v1", language)', language)
            self.page.reload()
            self.page.locator('#launch-screen').wait_for(state='hidden')
            self.page.locator('.quick-action[data-type="flex"]').click()
            self.assertEqual(self.page.locator('[name="hours"]').input_value(), '')
            self.assertEqual(self.page.locator('[name="minutes"]').input_value(), '')
            self.assertEqual(self.page.locator('.duration-controls .field > span').all_text_contents(), ['Horas', 'Minutos'] if language == 'es' else ['Hours', 'Minutes'])
            self.assertEqual(self.page.locator('.duration-controls select').count(), 0)
            self.assertEqual(self.page.locator('.duration-controls input[inputmode="numeric"]').count(), 2)
            self.page.locator('[name="hours"]').fill('1')
            self.page.locator('[name="hours"]').press('Tab')
            self.assertTrue(self.page.locator('[name="minutes"]').evaluate('input => input === document.activeElement'))
            self.page.locator('[name="minutes"]').fill('20')
            self.page.locator('[name="notes"]').fill('Duracion de prueba')
            for width in [320, 402, 440, 1440]:
                self.page.set_viewport_size({'width': width, 'height': 874})
                bounds = self.page.locator('.duration-controls input').evaluate_all('controls => controls.map(control => {const rect=control.getBoundingClientRect();return {left:rect.left,right:rect.right,top:rect.top,height:rect.height,overflow:control.scrollWidth>control.clientWidth}})')
                self.assertAlmostEqual(bounds[0]['top'], bounds[1]['top'])
                self.assertLess(bounds[0]['right'], bounds[1]['left'])
                self.assertTrue(all(control['height'] >= 44 and not control['overflow'] for control in bounds))
                self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth > innerWidth'))
                self.page.locator('#sheet').screenshot(path=str(SCREENSHOTS / f'duration-{language}-{width}.png'))
            self.page.set_viewport_size({'width': 402, 'height': 874})
            for activity_type in ['swim', 'gym', 'cardio', 'flex']:
                self.page.locator('#activity-type').select_option(activity_type)
                self.assertEqual(self.page.locator('[name="hours"]').input_value(), '1')
                self.assertEqual(self.page.locator('[name="minutes"]').input_value(), '20')
                self.assertEqual(self.page.locator('[name="notes"]').input_value(), 'Duracion de prueba')
            for activity_type in ['barre', 'heat']:
                self.page.locator('#activity-type').select_option(activity_type)
                self.assertEqual(self.page.locator('.duration-controls').count(), 0)
                self.assertIn('60', self.page.locator('.fixed-duration').inner_text())
            self.page.locator('#activity-type').select_option('flex')
            self.assertEqual(self.page.locator('[name="hours"]').input_value(), '')
            self.page.locator('[name="minutes"]').fill('1')
            for invalid_hours in ['-1', '1.5', '25']:
                self.page.locator('[name="hours"]').fill(invalid_hours)
                self.assertFalse(self.page.locator('#activity-form').evaluate('form => form.checkValidity()'))
            self.page.locator('[name="hours"]').fill('0')
            for invalid_minutes in ['-1', '1.5', '60']:
                self.page.locator('[name="minutes"]').fill(invalid_minutes)
                self.assertFalse(self.page.locator('#activity-form').evaluate('form => form.checkValidity()'))
            self.page.locator('[name="minutes"]').fill('0')
            self.assertFalse(self.page.locator('#activity-form').evaluate('form => form.checkValidity()'))
            self.page.locator('[name="minutes"]').fill('1')
            self.assertTrue(self.page.locator('#activity-form').evaluate('form => form.checkValidity()'))
            self.page.locator('[name="hours"]').fill('24')
            self.assertFalse(self.page.locator('#activity-form').evaluate('form => form.checkValidity()'))
            self.page.locator('[name="minutes"]').fill('0')
            self.assertTrue(self.page.locator('#activity-form').evaluate('form => form.checkValidity()'))
            self.page.get_by_role('button', name='Guardar actividad' if language == 'es' else 'Save activity', exact=True).click()
            saved = next(activity for activity in self.stored()['activities'] if activity['type'] == 'flex' and activity['minutes'] == 1440)
            self.page.reload()
            self.page.locator('#launch-screen').wait_for(state='hidden')
            self.page.locator(f'[data-action="edit-activity"][data-id="{saved["id"]}"]').click()
            self.assertEqual(self.page.locator('[name="hours"]').input_value(), '24')
            self.assertEqual(self.page.locator('[name="minutes"]').input_value(), '0')
            self.page.locator('[name="hours"]').fill('')
            self.page.locator('[name="minutes"]').fill('')
            self.page.get_by_role('button', name='Guardar cambios' if language == 'es' else 'Save changes', exact=True).click()
            self.assertIsNone(next(activity for activity in self.stored()['activities'] if activity['id'] == saved['id'])['minutes'])

    def test_custom_heat_flex_cardio_reward_goals(self):
        result = self.page.evaluate("""async () => {
            const model = await import('./store.js');
            const rewards = await import('./rewards.js');
            const state = model.validateStore(model.emptyStore());
            const original = JSON.stringify(state.rewards);
            const template = model.makeDemo('2026-09-24').activities[0];
            state.activities = ['barre','heat','heat','flex','flex','cardio'].map((type,index) => ({...template,id:`goal-${index}`,type}));
            state.activities.push({...template,id:'future-flex',type:'flex',date:'2030-01-01'});
            const counts = ['barre','heat','flex','cardio'].map(metric => rewards.rewardCount(state,{metric},'2026-09-24'));
            const defaultsUnchanged = original === JSON.stringify(model.validateStore(state).rewards);
            state.rewards = ['heat','flex','cardio'].map(metric => ({id:metric,name:`Personal ${metric}`,description:'Texto personal',metric,days:2,icon:'gift'}));
            const earned = rewards.unlockRewards(state,'2026-09-24');
            const repeated = rewards.unlockRewards(earned,'2026-09-24');
            const restored = model.validateStore(JSON.parse(JSON.stringify(earned)));
            restored.rewards[0].metric = 'cardio';
            return {counts,defaultsUnchanged,defaultCount:rewards.DEFAULT_REWARDS.length,earned:earned.rewardAwards.map(award=>award.id),once:repeated.rewardAwards.length,roundtrip:JSON.stringify(restored.activities)===JSON.stringify(earned.activities),awardMetric:restored.rewardAwards[0].metric};
        }""")
        self.assertEqual(result, {'counts':[3,2,2,1], 'defaultsUnchanged':True, 'defaultCount':14, 'earned':['heat','flex'], 'once':2, 'roundtrip':True, 'awardMetric':'heat'})
        before = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.get_by_role('button', name='Editar recompensas', exact=True).click()
        self.page.locator('[name="pin"]').fill('1318')
        self.page.get_by_role('button', name='Desbloquear', exact=True).click()
        for metric in ['cardio','heat','flex']:
            self.page.get_by_role('button', name='Añadir recompensa', exact=True).click()
            self.page.locator('[name="name"]').fill(f'Regalo {metric}')
            self.page.locator('[name="metric"]').select_option(metric)
            self.assertEqual(self.page.locator('[name="metric"] option[value="heat"]').inner_text(), 'clases de HIIT')
            self.page.locator('[name="days"]').fill('100')
            self.page.get_by_role('button', name='Guardar recompensa', exact=True).click()
            saved = next(reward for reward in self.stored()['rewards'] if reward['metric'] == metric)
            self.page.locator(f'[data-action="edit-reward"][data-id="{saved["id"]}"]').click()
            self.assertEqual(self.page.locator('[name="metric"]').input_value(), metric)
            self.page.locator('[name="days"]').fill('101')
            self.page.get_by_role('button', name='Guardar recompensa', exact=True).click()
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        self.assertEqual([(reward['metric'],reward['days']) for reward in self.stored()['rewards']], [('cardio',101),('heat',101),('flex',101)])
        self.assertEqual(self.stored()['activities'], before['activities'])
        self.assertEqual(self.stored()['rewardAwards'], before['rewardAwards'])

    def test_domain_edit_and_summary(self):
        result = self.page.evaluate("""async () => {
          const model = await import('./store.js');
                    if (model.TYPES.gym.label !== 'Gimnasio') throw Error('Gym label must be Gimnasio');
          let state = model.makeDemo('2026-09-24');
          const rewards = await import('./rewards.js');
          if (model.TYPES.heat.label !== 'HIIT') throw Error('HIIT label missing');
          const legacy = model.validateStore({...state, activities:state.activities.filter(activity => activity.type === 'heat')});
          if (rewards.rewardCount(legacy, {metric:'barre'}, '2026-09-24') !== 2) throw Error('Legacy HIT records lost');
          if (rewards.rewardGoal({metric:'barre', days:1}) !== '1 clase de Barré / HIT' || rewards.rewardGoal({metric:'barre', days:8}) !== '8 clases de Barré / HIT') throw Error('HIT goal labels missing');
          const before = model.summarize(state, 'month', '2026-09-24');
          const activity = { ...state.activities[0], calories: 999, date: '2026-08-24' };
          state = model.upsertActivity(state, activity);
          const after = model.summarize(state, 'month', '2026-09-24');
          const august = model.summarize(state, 'month', '2026-08-24');
          const invalid = structuredClone(state);
          invalid.activities[0].calories = -1;
          let rejected = false;
          try { model.validateStore(invalid); } catch { rejected = true; }
          return { count: state.activities.length, before: before.calories, after: after.calories,
            august: august.calories, rejected, invalidDate: model.validDate('2026-02-30'),
            week: model.periodRange('week', '2026-01-01'),
            badUrl: model.safeUrl('javascript:alert(1)'),
            duplicateRejected: (() => { const dup = structuredClone(state); dup.activities.push(dup.activities[0]); try { model.validateStore(dup); return false; } catch { return true; } })() };
        }""")
        self.assertEqual(result["count"], 12)
        self.assertEqual(result["before"] - result["after"], 284)
        self.assertEqual(result["august"], 999)
        self.assertTrue(result["rejected"])
        self.assertFalse(result["invalidDate"])
        self.assertTrue(result["duplicateRejected"])
        self.assertEqual(result["badUrl"], "")
        self.assertEqual(result["week"], {"start": "2025-12-29", "end": "2026-01-04"})

    def test_edit_past_and_reload_delete_undo(self):
        today = self.page.locator('.calendar-day[aria-current="date"]').get_attribute('data-date')
        past_date = (date.fromisoformat(today) - timedelta(days=28)).isoformat()
        original = self.page.locator('.activity-list .activity-row').first
        original.click()
        self.page.locator('[name="date"]').fill(past_date)
        self.page.locator('[name="calories"]').fill('432')
        self.page.locator('[name="notes"]').fill('Corrección de prueba')
        self.page.get_by_role('button', name='Guardar cambios').click()
        state = self.stored()
        self.assertEqual(len(state['activities']), 12)
        changed = next(activity for activity in state['activities'] if activity['id'] == 'demo-0')
        self.assertEqual(changed['calories'], 432)
        self.assertEqual(changed['date'], past_date)
        self.page.reload()
        self.page.wait_for_selector('.calendar-day')
        self.assertEqual(self.stored(), state)
        self.assertEqual(self.page.locator(f'[data-date="{past_date}"]').count(), 0)
        self.page.locator('[data-action="calendar-prev"]').click()
        self.page.locator('[data-action="calendar-prev"]').click()
        self.page.locator(f'[data-date="{past_date}"]').click()
        self.page.locator('[data-action="edit-activity"][data-id="demo-0"]').click()
        self.page.get_by_role('button', name='Eliminar actividad', exact=True).click()
        self.assertEqual(len(self.stored()['activities']), 11)
        self.page.get_by_role('button', name='Deshacer', exact=True).click()
        self.assertEqual(len(self.stored()['activities']), 12)
        self.assertCountEqual(self.stored()['activities'], state['activities'])

    def test_swim_cardio_and_optional_calories(self):
        self.page.locator('.quick-action[data-type="swim"]').click()
        self.page.locator('[name="meters"]').fill('1250')
        self.page.locator('[name="minutes"]').fill('40')
        self.page.get_by_role('button', name='Guardar actividad').click()
        state = self.stored()
        self.assertEqual(state['activities'][-1]['meters'], 1250)
        self.assertIsNone(state['activities'][-1]['calories'])
        self.page.locator('[data-nav="routines"]').click()
        self.page.locator('[data-type="cardio"]').click()
        self.page.locator('[name="title"]').fill('Bici')
        self.page.locator('[name="minutes"]').fill('20')
        self.page.get_by_role('button', name='Guardar actividad').click()
        self.assertEqual(self.stored()['activities'][-1]['type'], 'cardio')

    def test_language_persistence_and_personal_content(self):
        self.page.evaluate("""async () => {
            const model = await import('./store.js');
            const { DEFAULT_REWARDS } = await import('./rewards.js');
            const state = model.loadStore();
            state.routines[0].name = 'Guardar cambios';
            state.rewards = [{...DEFAULT_REWARDS[0], days:1000, name:'Mis rutinas', description:'Guardar cambios'}];
            model.saveStore(state);
        }""")
        self.page.reload()
        before = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.get_by_role('button', name='English', exact=True).click()
        self.assertEqual(self.page.get_by_role('button', name='English', exact=True).get_attribute('aria-pressed'), 'true')
        self.assertTrue(self.page.get_by_role('group', name='Language', exact=True).is_visible())
        self.page.get_by_role('button', name='Close', exact=True).click()
        self.assertEqual(self.page.locator('.mobile-brand').inner_text(), 'cristina.')
        self.assertEqual(self.page.locator('.mobile-brand > span').evaluate('element => getComputedStyle(element).color'), 'rgb(169, 145, 191)')
        self.assertEqual(self.page.locator('#main h1').inner_text(), 'My diary')
        self.assertEqual(self.page.locator('.weekdays').inner_text().split(), ['M','T','W','T','F','S','S'])
        self.page.get_by_role('button', name='My rewards', exact=True).click()
        self.assertEqual(self.page.locator('.next-reward h3').inner_text(), 'Mis rutinas')
        self.assertEqual(self.page.locator('.reward-description').inner_text(), 'Guardar cambios')
        self.assertEqual(self.page.locator('[data-action="preview-celebration"]').count(), 0)
        self.page.get_by_role('button', name='Close', exact=True).click()
        self.page.locator('[data-nav="routines"]').click()
        self.assertEqual(self.page.locator('.routine-card h2').first.inner_text(), 'Guardar cambios')
        self.assertEqual(self.stored(), before)
        self.page.reload()
        self.assertEqual(self.page.locator('html').get_attribute('lang'), 'en')
        self.assertEqual(self.page.locator('#main h1').inner_text(), 'My routines')
        self.page.locator('.routine-card').first.click()
        self.page.get_by_role('button', name='Start workout', exact=True).click()
        self.page.locator('[data-workout-input="weight"]').first.fill('12.5')
        active = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.get_by_role('button', name='Español', exact=True).click()
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.assertEqual(self.page.locator('html').get_attribute('lang'), 'es')
        self.assertEqual(self.page.locator('.workout h1').inner_text(), 'Guardar cambios')
        self.assertEqual(self.stored(), active)
        self.assertEqual(self.page.locator('[data-workout-input="weight"]').first.input_value(), '12.5')

    def test_language_offline_and_responsive(self):
        context = self.browser.new_context(viewport={'width':402,'height':874}, reduced_motion='reduce')
        try:
            context.add_init_script("localStorage.setItem('cristina.language.v1','en'); sessionStorage.setItem('cristina.login-prompt.v1','shown');")
            visit = context.new_page()
            visit.goto(URL)
            visit.locator('#launch-screen').wait_for(state='hidden')
            visit.evaluate('navigator.serviceWorker.ready.then(() => true)')
            visit.reload()
            context.set_offline(True)
            visit.reload()
            visit.locator('#launch-screen').wait_for(state='hidden')
            self.assertEqual(visit.locator('#main h1').inner_text(), 'My diary')
            self.assertEqual(visit.locator('#launch-screen img,#launch-screen picture,#launch-screen h1').count(), 0)
            self.assertTrue(visit.evaluate("caches.match(new URL('./i18n.js',location.href).href).then(Boolean)"))
            for width in [320,402,440,768,1440]:
                visit.set_viewport_size({'width':width,'height':960})
                visit.locator('.mobile-settings' if width < 768 else '.profile-button').click()
                self.assertTrue(visit.get_by_role('group', name='Language', exact=True).is_visible())
                self.assertFalse(visit.locator('#sheet').evaluate('element => element.scrollWidth > element.clientWidth'))
                visit.screenshot(path=str(SCREENSHOTS / f'english-settings-{width}.png'))
                visit.get_by_role('button', name='Close', exact=True).click()
                for view in ['diary','routines','progress']:
                    visit.locator(f'[data-nav="{view}"]').click()
                    self.assertFalse(visit.evaluate('document.documentElement.scrollWidth > innerWidth'))
        finally:
            context.close()

    def test_routine_editor_snapshot_and_safe_text(self):
        self.page.locator('[data-nav="routines"]').click()
        self.page.get_by_role('button', name='Nueva rutina', exact=True).click()
        self.page.locator('[name="name"]').fill('Mi rutina de prueba')
        self.page.locator('[name="exercise-name-0"]').fill('Plancha <script>alert(1)</script>')
        self.page.locator('[name="exercise-target-0"]').fill('30 segundos')
        self.page.locator('[name="exercise-note-0"]').fill('Respirar con calma.')
        self.page.get_by_role('button', name='Guardar rutina', exact=True).click()
        self.page.get_by_role('button', name='Mi rutina de prueba', exact=False).click()
        self.page.get_by_role('button', name='Iniciar sesión').click()
        self.page.locator('.set-check').first.click()
        self.page.get_by_role('button', name='Finalizar sesión', exact=True).click()
        self.page.get_by_role('button', name='Guardar sesión', exact=True).click()
        state = self.stored()
        snapshot = state['activities'][-1]['exercises']
        self.page.get_by_role('button', name='Mi rutina de prueba', exact=False).click()
        self.page.get_by_role('button', name='Editar rutina', exact=True).click()
        self.page.locator('[name="exercise-name-0"]').fill('Plancha lateral')
        self.page.get_by_role('button', name='Guardar rutina', exact=True).click()
        self.assertEqual(self.stored()['activities'][-1]['exercises'], snapshot)
        self.assertEqual(self.stored()['routines'][-1]['exercises'][0]['name'], 'Plancha lateral')

    def test_backup_import_repeated_invalid_atomic(self):
        backup = self.page.evaluate("async () => (await import('./store.js')).makeDemo('2026-09-24')")
        backup['activities'][0]['calories'] = 777
        for _ in range(2):
            self.page.locator('.mobile-settings').click()
            self.page.locator('#backup-file').set_input_files({"name": "test.json", "mimeType": "application/json", "buffer": json.dumps(backup).encode()})
            self.page.get_by_role('button', name='Restaurar respaldo', exact=True).click()
            self.assertEqual(len(self.stored()['activities']), 12)
            self.assertEqual(self.stored()['activities'][0]['calories'], 777)
        before = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.locator('#backup-file').set_input_files({"name": "bad.json", "mimeType": "application/json", "buffer": b'{"version":999}'})
        self.page.get_by_role('status').filter(has_text='respaldo compatible').wait_for()
        self.assertEqual(self.stored(), before)
        with self.page.expect_download() as pending:
            self.page.get_by_role('button', name='Exportar', exact=True).click()
        download = pending.value
        exported = json.loads(Path(download.path()).read_text(encoding='utf-8'))
        self.assertEqual(exported, before)
        self.assertNotIn('access_token', json.dumps(exported))

    def test_timer_countdown_pause_and_reload(self):
        self.start_routine()
        self.page.get_by_role('button', name='Abrir temporizador', exact=True).click()
        self.page.locator('[name="seconds"]').fill('2')
        self.page.get_by_role('button', name='Aplicar', exact=True).click()
        self.page.get_by_role('button', name='Iniciar', exact=True).click()
        self.page.get_by_text('Tiempo completado.', exact=True).wait_for(timeout=6000)
        self.assertEqual(self.page.locator('#timer-display').inner_text(), '00:00')
        self.page.get_by_role('button', name='Cronómetro', exact=True).click()
        self.page.get_by_role('button', name='Iniciar', exact=True).click()
        self.page.wait_for_function("document.querySelector('#timer-display').textContent !== '00:00'")
        self.page.get_by_role('button', name='Pausar', exact=True).click()
        elapsed = self.page.locator('#timer-display').inner_text()
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.reload()
        self.page.locator('[data-action="resume-workout"]').click()
        self.page.get_by_role('button', name='Abrir temporizador', exact=True).click()
        self.assertEqual(self.page.locator('#timer-display').inner_text(), elapsed)

    def test_external_restore_cancels_stale_undo(self):
        other = self.context.new_page()
        other.goto(URL)
        other.wait_for_selector('.calendar-day')
        original = next(item for item in self.stored()['activities'] if item['id'] == 'demo-0')
        original['calories'] = 888
        row = self.page.locator('.activity-list [data-id="demo-0"]')
        row.click()
        self.page.get_by_role('button', name='Eliminar actividad', exact=True).click()
        self.assertTrue(self.page.locator('[data-action=undo]').is_visible())
        other.evaluate('''async item => {
            const model = await import('./store.js');
            model.saveStore(model.upsertActivity(model.loadStore(),item));
        }''', original)
        row.wait_for()
        self.assertFalse(self.page.locator('[data-action=undo]').is_visible())
        self.assertIn(original, self.stored()['activities'])
        other.close()

    def test_external_change_preserves_unsaved_draft(self):
        self.page.locator('.activity-list .activity-row').first.click()
        self.page.locator('[name="notes"]').fill('Borrador que no debe perderse')
        other = self.context.new_page()
        other.goto(URL)
        other.wait_for_selector('.calendar-day')
        other.evaluate("""async () => {
          const model = await import('./store.js');
          const state = model.loadStore();
          state.activities[0].calories = 888;
          model.saveStore(state);
        }""")
        self.page.get_by_role('status').filter(has_text='Tu borrador sigue aquí').wait_for()
        self.assertEqual(self.page.locator('[name="notes"]').input_value(), 'Borrador que no debe perderse')
        self.page.get_by_role('button', name='Guardar cambios').click()
        self.assertEqual(self.stored()['activities'][0]['calories'], 888)
        self.assertTrue(self.page.locator('#sheet').is_visible())
        other.close()

    def test_share_pixels_and_download(self):
        self.page.evaluate("""async () => {
            const model = await import('./store.js');
            const state = model.loadStore();
            state.activities.push({...state.activities[0], id:'calendar-color-flex', type:'flex'});
            model.saveStore(state);
        }""")
        self.page.locator('[data-nav="progress"]').click()
        self.page.get_by_role('button', name='Compartir resumen', exact=True).click()
        self.page.wait_for_function("document.querySelector('#share-canvas').getContext('2d').getImageData(0,0,1,1).data[3] === 255")
        pixels = self.page.locator('#share-canvas').evaluate("canvas => { const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data; const colors = new Set(); for(let index=0; index<data.length; index+=128) colors.add(`${data[index]},${data[index+1]},${data[index+2]}`); return colors.size; }")
        self.assertGreater(pixels, 30)
        self.assertEqual(self.page.locator('#share-canvas').get_attribute('height'), '1920')
        with self.page.expect_download() as pending:
            self.page.get_by_role('button', name='Guardar imagen', exact=True).click()
        self.assertTrue(pending.value.suggested_filename.endswith('.png'))
        self.page.get_by_role('button', name='Calendario anual', exact=True).click()
        self.page.wait_for_function("document.querySelector('#share-canvas').getContext('2d').getImageData(0,0,1,1).data[3] === 255")
        self.assertEqual(self.page.locator('#share-canvas').get_attribute('height'), '1440')
        self.assertEqual(self.page.locator('#share-canvas').get_attribute('aria-label'), 'Calendario anual de mi actividad')
        palette = ['173,146,196','135,173,190','145,168,137','205,155,168','120,170,163','203,176,137']
        calendar_colors = self.page.locator('#share-canvas').evaluate("""(canvas, palette) => {
            const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
            const expected = new Set(palette);
            const found = new Set();
            for (let index = 0; index < data.length; index += 4) {
                const color = `${data[index]},${data[index+1]},${data[index+2]}`;
                if (expected.has(color)) found.add(color);
            }
            return [...found];
        }""", palette)
        self.assertEqual(set(calendar_colors), set(palette))
        mixed_day_colors = self.page.locator('#share-canvas').evaluate("""canvas => {
            const year = Number(document.querySelector('.period-label').textContent.trim()) || new Date().getFullYear();
            const day = new Date().getDate();
            const firstOffset = (new Date(year, 11, 1).getDay() + 6) % 7;
            const cellIndex = firstOffset + day - 1;
            const cardLeft = 54 + 2 * (312 + 18);
            const gridLeft = cardLeft + (312 - (7 * 24 + 6 * 5)) / 2;
            const x = gridLeft + (cellIndex % 7) * 29;
            const y = 168 + 3 * 268 + 79 + Math.floor(cellIndex / 7) * 29;
            const context = canvas.getContext('2d');
            return [context.getImageData(Math.floor(x + 12), Math.floor(y + 5), 1, 1).data.slice(0,3),
                context.getImageData(Math.floor(x + 12), Math.floor(y + 19), 1, 1).data.slice(0,3)].map(color => [...color].join(','));
        }""")
        self.assertEqual(mixed_day_colors, ['173,146,196','120,170,163'])
        with self.page.expect_download() as pending:
            self.page.get_by_role('button', name='Guardar imagen', exact=True).click()
        self.assertRegex(pending.value.suggested_filename, r'cristina-calendario-\d{4}\.png$')

    def test_update_notice_waiting_guards_multitab_and_offline(self):
        root = Path(__file__).resolve().parent
        worker_source = (root / 'sw.js').read_text(encoding='utf-8')
        store_source = (root / 'store.js').read_text(encoding='utf-8')
        app_version = re.search(r"export const VERSION = '([^']+)';", store_source).group(1)
        worker_version = re.search(r"const VERSION = '([^']+)';", worker_source).group(1)
        self.assertEqual(worker_version, app_version)
        self.assertIn(f'v={app_version}', (root / 'index.html').read_text(encoding='utf-8'))
        manifest = json.loads((root / 'manifest.webmanifest').read_text(encoding='utf-8'))
        self.assertTrue(all(f'v={app_version}' in asset['src'] for asset in manifest['icons']))
        revision = ['first']
        class Handler(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                if self.path.split('?')[0] == '/sw.js':
                    source = re.sub(r"const VERSION = '[^']+';", "const VERSION = 'probe-%s';" % revision[0], worker_source).encode()
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/javascript')
                    self.send_header('Cache-Control', 'no-store')
                    self.end_headers()
                    self.wfile.write(source)
                else:
                    super().do_GET()

        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(root)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        context = self.browser.new_context(viewport={'width': 440, 'height': 956})
        page = context.new_page()
        page.on('pageerror', lambda error: self.errors.append(str(error)))
        origin = f'http://127.0.0.1:{server.server_port}/'
        try:
            page.goto(origin)
            page.locator('#launch-screen').wait_for(state='hidden')
            page.get_by_role('button', name='Cerrar', exact=True).click()
            page.evaluate('navigator.serviceWorker.ready.then(() => true)')
            page.wait_for_function('!!navigator.serviceWorker.controller')
            self.assertTrue(page.locator('.update-notice').is_hidden())
            page.evaluate("async () => {const model=await import('./store.js');const state=model.makeDemo();state.rewards=[];state.rewardAwards=[];model.saveStore(state);}")
            page.reload()
            page.locator('#launch-screen').wait_for(state='hidden')
            revision[0] = 'second'
            page.evaluate('navigator.serviceWorker.getRegistration().then(reg => reg.update()).then(() => true)')
            page.locator('#update-apply').wait_for()
            page.wait_for_function("document.querySelector('.update-notice').getAnimations().every(animation => animation.playState === 'finished')")
            for language in ['en', 'es']:
                page.evaluate("async language => {const i18n=await import('./i18n.js');i18n.setLanguage(language);criLaunch.refreshUpdates();}", language)
                self.assertEqual(page.locator('#update-apply').inner_text(), 'Update' if language == 'en' else 'Actualizar')
                for width in [320, 440, 1440]:
                    page.set_viewport_size({'width': width, 'height': 956})
                    self.assertFalse(page.evaluate('document.documentElement.scrollWidth > innerWidth'))
                    notice = page.locator('.update-notice')
                    self.assertEqual(notice.evaluate('element => getComputedStyle(element).position'), 'fixed')
                    bounds = notice.bounding_box()
                    self.assertGreater(bounds['y'], 956 / 2)
                    if width <= 700:
                        self.assertLessEqual(bounds['y'] + bounds['height'], page.locator('.sidebar').bounding_box()['y'])
                    for button in notice.locator('button').all():
                        self.assertGreaterEqual(button.bounding_box()['height'], 44)
            page.screenshot(path=str(SCREENSHOTS / 'update-notice-desktop.png'))
            page.set_viewport_size({'width': 440, 'height': 956})
            page.screenshot(path=str(SCREENSHOTS / 'update-notice-mobile.png'))
            page.locator('#update-later').click()
            self.assertTrue(page.locator('.update-notice').is_hidden())
            page.evaluate("dispatchEvent(new Event('online'))")
            page.locator('#update-apply').wait_for()
            page.locator('[data-nav="routines"]').click()
            page.locator('.routine-card').first.click()
            page.get_by_role('button', name='Iniciar sesión', exact=True).click()
            page.locator('#update-apply').click()
            self.assertIn('Termina', page.locator('.update-notice').inner_text())
            self.assertTrue(page.evaluate('navigator.serviceWorker.getRegistration().then(reg => !!reg.waiting)'))
            page.evaluate("async () => {const model=await import('./store.js');const state=model.loadStore();state.activeWorkout=null;model.saveStore(state);}")
            page.reload()
            page.locator('#launch-screen').wait_for(state='hidden')
            other = context.new_page()
            other.on('pageerror', lambda error: self.errors.append(str(error)))
            other.goto(origin)
            other.locator('#launch-screen').wait_for(state='hidden')
            if other.locator('#cloud-login-form').is_visible():
                other.get_by_role('button', name='Cerrar', exact=True).click()
            other.locator('.quick-action[data-type="flex"]').click()
            other.locator('[name="notes"]').fill('Draft survives an update in another tab')
            other.locator('#update-apply').evaluate('button => button.click()')
            self.assertTrue(other.evaluate('navigator.serviceWorker.getRegistration().then(reg => !!reg.waiting)'))
            other.evaluate("globalThis.updateWitness = true; navigator.serviceWorker.addEventListener('controllerchange', () => globalThis.updateChanged = true)")
            before = page.evaluate("localStorage.getItem('cristina.diary.preview.v1')")
            with page.expect_navigation():
                page.locator('#update-apply').click()
            page.locator('#launch-screen').wait_for(state='hidden')
            other.wait_for_function('globalThis.updateChanged === true')
            self.assertTrue(other.evaluate('globalThis.updateWitness'))
            self.assertEqual(other.locator('[name="notes"]').input_value(), 'Draft survives an update in another tab')
            self.assertTrue(page.locator('.update-notice').is_hidden())
            self.assertEqual(page.evaluate("localStorage.getItem('cristina.diary.preview.v1')"), before)
            context.set_offline(True)
            page.reload()
            page.locator('#launch-screen').wait_for(state='hidden')
            self.assertTrue(page.locator('.routine-card').first.is_visible())
        finally:
            context.close()
            server.shutdown()
            server.server_close()

    def test_diary_interactions_keep_view_still(self):
        self.page.emulate_media(reduced_motion='no-preference')
        self.page.set_viewport_size({'width':440, 'height':740})
        self.page.evaluate("scrollTo({top:80,behavior:'instant'})")
        for selector in ['.calendar-day:not(.selected)', '[data-action="calendar-prev"]',
                         '[data-action="calendar-next"]', '[data-action="toggle-calendar"]',
                         '[data-nav="diary"]']:
            self.page.locator(selector).first.click()
            self.assertEqual(self.page.evaluate('scrollY'), 80, selector)
            animations = self.page.evaluate('''() => document.querySelector('main').getAnimations({subtree:true})
                .map(animation => animation.animationName)''')
            self.assertNotIn('view-enter', animations, selector)
            self.assertNotIn('bar-reveal', animations, selector)

    def test_navigation_frames(self):
        self.page.emulate_media(reduced_motion='no-preference')
        self.page.set_viewport_size({'width':440, 'height':740})
        self.page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
        self.page.evaluate("scrollTo({top:400,behavior:'instant'})")
        bar = self.page.locator('.sidebar')
        self.page.wait_for_selector('.nav-compact', timeout=3000)
        bar.evaluate('element => Promise.all(element.getAnimations({subtree:true}).map(animation => animation.finished))')
        frames = bar.evaluate('''async element => {
            const nav = element.querySelector('.navigation');
            const target = nav.querySelector('.nav-button:not([hidden]):last-of-type');
            const samples = [];
            function measure(time) {
                const lens = getComputedStyle(nav,'::before');
                const bounds = nav.getBoundingClientRect();
                const button = target.getBoundingClientRect();
                const offset = lens.transform === 'none' ? 0 : new DOMMatrix(lens.transform).m41;
                const width = parseFloat(lens.width);
                const center = bounds.left + parseFloat(lens.left) + offset + width/2;
                const goal = button.left + button.width/2;
                const previous = samples.at(-1);
                const velocity = previous ? (center-previous.center)/Math.max(1,time-previous.time) : 0;
                samples.push({time,center,goal,width,bar:bounds.width,error:goal-center,velocity});
            }
            const start = await new Promise(requestAnimationFrame);
            measure(start);
            target.click();
            do { measure(await new Promise(requestAnimationFrame)); } while (samples.at(-1).time-start < 600);
            return samples;
        }''')
        moving = [frame for frame in frames if frame['bar'] > frames[0]['bar'] + 1]
        self.assertTrue(moving)
        self.assertLess(abs(frames[-1]['error']), 1)
        self.assertGreater(moving[0]['error'], frames[0]['error'] * .5, frames[-5:])
        self.assertTrue(all(frame['velocity'] >= -.05 for frame in frames), frames[-5:])
        self.assertTrue(all(abs(frame['error']) < 1 for frame in frames if frame['time']-frames[0]['time'] > 320), frames[-5:])
        self.assertTrue(all(abs(frame['width'] * 4 + 24 - frame['bar']) < 1 for frame in frames))
        reversal = bar.evaluate('''async element => {
            const nav = element.querySelector('.navigation');
            const left = () => parseFloat(getComputedStyle(nav,'::before').left);
            const start = left();
            nav.querySelector('[data-nav=diary]').click();
            let middle = left();
            for (let frame = 0; frame < 12 && middle >= start - 20; frame++) {
                await new Promise(requestAnimationFrame);
                middle = left();
            }
            nav.querySelector('[data-nav=challenge]').click();
            const resumed = left();
            await Promise.all(nav.getAnimations({subtree:true}).map(animation => animation.finished));
            return [start,middle,resumed,left()];
        }''')
        start, middle, resumed, end = reversal
        self.assertTrue(6 < middle < start, reversal)
        self.assertAlmostEqual(middle, resumed, delta=1)
        self.assertAlmostEqual(start, end, delta=1)

    def test_navigation_scroll_compacts_and_restores(self):
        before = self.stored()
        self.page.emulate_media(reduced_motion='no-preference')
        for width in [320, 375, 390, 402, 440]:
            self.page.set_viewport_size({'width':width, 'height':740})
            self.page.evaluate("scrollTo({top:0,behavior:'instant'})")
            self.page.wait_for_function("!document.querySelector('.sidebar').classList.contains('nav-compact')")
            self.page.wait_for_function("document.querySelector('.sidebar').getAnimations({subtree:true}).every(animation => animation.playState === 'finished')")
            expanded = self.page.locator('.sidebar').bounding_box()
            expanded_shadow = self.page.locator('.sidebar').evaluate('element => getComputedStyle(element).boxShadow')
            self.page.evaluate("scrollTo({top:240,behavior:'instant'})")
            self.page.wait_for_function("document.querySelector('.sidebar').classList.contains('nav-compact')")
            self.page.wait_for_function("document.querySelector('.sidebar').getAnimations({subtree:true}).every(animation => animation.playState === 'finished')")
            compact = self.page.locator('.sidebar').bounding_box()
            compact_shadow = self.page.locator('.sidebar').evaluate('element => getComputedStyle(element).boxShadow')
            self.assertLess(compact['width'], expanded['width'])
            self.assertLess(compact['height'], expanded['height'])
            self.assertAlmostEqual(compact['x'] + compact['width']/2, width/2, delta=1)
            for button in self.page.locator('.nav-button').all():
                bounds = button.bounding_box()
                self.assertGreaterEqual(bounds['height'], 44)
                self.assertGreaterEqual(bounds['width'], 44)
                self.assertFalse(button.evaluate('element => element.scrollWidth > element.clientWidth'))
            self.page.screenshot(path=str(SCREENSHOTS / f'nav-compact-{width}.png'))
            self.page.set_viewport_size({'width':width, 'height':784})
            self.page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            self.assertIn('nav-compact', self.page.locator('.sidebar').get_attribute('class'))
            self.page.set_viewport_size({'width':width, 'height':740})
            self.page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            self.assertIn('nav-compact', self.page.locator('.sidebar').get_attribute('class'))
            self.page.evaluate("scrollBy({top:-6,behavior:'instant'})")
            self.page.evaluate('() => new Promise(requestAnimationFrame)')
            self.assertIn('nav-compact', self.page.locator('.sidebar').get_attribute('class'))
            self.page.evaluate("scrollBy({top:-40,behavior:'instant'})")
            self.page.wait_for_function("!document.querySelector('.sidebar').classList.contains('nav-compact')")
            midpoint = self.page.locator('.sidebar').evaluate('''element => {
                const animations = element.getAnimations({subtree:true});
                for (const animation of animations) {
                    animation.pause();
                    animation.currentTime = animation.effect.getTiming().duration / 2;
                }
                const bounds = element.getBoundingClientRect();
                return {width:bounds.width, height:bounds.height,
                    shadow:getComputedStyle(element).boxShadow,
                    padding:parseFloat(getComputedStyle(element.querySelector('.nav-button')).paddingTop)};
            }''')
            self.page.screenshot(path=str(SCREENSHOTS / f'nav-expanding-{width}.png'))
            self.page.locator('.sidebar').evaluate('element => element.getAnimations({subtree:true}).forEach(animation => animation.finish())')
            width_progress = (midpoint['width'] - compact['width']) / (expanded['width'] - compact['width'])
            height_progress = (midpoint['height'] - compact['height']) / (expanded['height'] - compact['height'])
            self.assertAlmostEqual(width_progress, height_progress, delta=.06)
            self.assertNotEqual(midpoint['shadow'], compact_shadow)
            self.assertNotEqual(midpoint['shadow'], expanded_shadow)
            self.assertGreater(midpoint['padding'], 3)
            self.assertLess(midpoint['padding'], 6)
            self.page.wait_for_function("document.querySelector('.sidebar').getAnimations({subtree:true}).every(animation => animation.playState === 'finished')")
            self.page.screenshot(path=str(SCREENSHOTS / f'nav-expanded-{width}.png'))
        self.page.evaluate("scrollTo({top:400,behavior:'instant'})")
        self.page.wait_for_function("document.querySelector('.sidebar').classList.contains('nav-compact')")
        bar = self.page.locator('.sidebar')
        bar.evaluate('element => Promise.all(element.getAnimations({subtree:true}).map(animation => animation.finished))')
        compact_width = bar.bounding_box()['width']
        bar.dispatch_event('pointerdown')
        self.page.evaluate("scrollTo({top:0,behavior:'instant'})")
        self.page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
        self.assertAlmostEqual(bar.bounding_box()['width'], compact_width, delta=1)
        bar.dispatch_event('pointercancel')
        self.page.wait_for_function("!document.querySelector('.sidebar').classList.contains('nav-compact')")
        for destination in ['challenge', 'routines']:
            width, active, retained = bar.evaluate('''async (element, destination) => {
                const icons = [...element.querySelectorAll('.nav-button svg')];
                element.querySelector(`[data-nav="${destination}"]`).click();
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                return [element.getBoundingClientRect().width, element.querySelector('.active').dataset.nav, icons.filter(icon => icon.isConnected).length];
            }''', destination)
            self.assertGreaterEqual(width, compact_width-1)
            self.assertLessEqual(width, expanded['width']+1)
            self.assertEqual(active, destination)
            self.assertEqual(retained, 4)
        bar.evaluate('element => Promise.all(element.getAnimations({subtree:true}).map(animation => animation.finished))')
        self.assertAlmostEqual(bar.bounding_box()['width'], expanded['width'], delta=1)
        self.assertEqual(self.page.locator('[data-nav="routines"]').get_attribute('aria-current'), 'page')
        self.page.locator('[data-nav="diary"]').click()
        self.page.emulate_media(reduced_motion='reduce')
        self.page.evaluate("scrollTo({top:240,behavior:'instant'})")
        self.page.evaluate('() => new Promise(requestAnimationFrame)')
        self.assertNotIn('nav-compact', self.page.locator('.sidebar').get_attribute('class'))
        self.assertEqual(self.stored(), before)

    def test_liquid_glass_navigation_and_sheets(self):
        before = self.stored()
        for width in [320, 402, 440, 700, 768, 1440]:
            self.page.set_viewport_size({'width': width, 'height': 956})
            for index, view in enumerate(['diary', 'routines', 'progress', 'challenge']):
                self.page.locator(f'[data-nav="{view}"]').click()
                self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth > innerWidth'))
                if width <= 700:
                    geometry = self.page.locator('.navigation').evaluate('''element => {
                        const lens = getComputedStyle(element, '::before');
                        const active = element.querySelector('.active').getBoundingClientRect();
                        const rect = element.getBoundingClientRect();
                        return {index: getComputedStyle(element).getPropertyValue('--nav-index').trim(),
                            x: rect.x + parseFloat(lens.left), width: parseFloat(lens.width),
                            activeX: active.x, activeWidth: active.width, bottom: rect.bottom,
                            transition: lens.transitionDuration};
                    }''')
                    self.assertEqual(geometry['index'], str(index))
                    self.assertAlmostEqual(geometry['x'], geometry['activeX'], delta=1)
                    self.assertAlmostEqual(geometry['width'], geometry['activeWidth'], delta=1)
                    self.assertLess(geometry['bottom'], 956)
                    self.assertEqual(geometry['transition'], '0s')
            self.page.locator('[data-nav="diary"]').click()
        self.page.set_viewport_size({'width': 440, 'height': 956})
        glass = "element => {const style=getComputedStyle(element);return style.backdropFilter || style.webkitBackdropFilter;}"
        self.assertIn('blur(24px)', self.page.locator('.sidebar').evaluate(glass))
        self.page.screenshot(path=str(SCREENSHOTS / 'glass-diary-440.png'), full_page=True)
        self.page.locator('.quick-action[data-type="flex"]').click()
        self.assertEqual(self.page.locator('.sidebar').evaluate(glass), 'none')
        self.assertIn('blur(18px)', self.page.locator('.sheet-header').evaluate(glass))
        self.assertFalse(self.page.locator('#sheet').evaluate('element => element.scrollWidth > element.clientWidth'))
        self.page.screenshot(path=str(SCREENSHOTS / 'glass-sheet-440.png'))
        self.page.emulate_media(contrast='more')
        self.assertEqual(self.page.locator('.sheet-header').evaluate(glass), 'none')
        self.assertEqual(self.page.locator('.navigation').evaluate("element => getComputedStyle(element,'::before').display"), 'none')
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.get_by_role('button', name='Salir sin guardar', exact=True).click()
        self.assertEqual(self.page.locator('.sidebar').evaluate(glass), 'none')
        self.page.emulate_media(contrast='no-preference', reduced_motion='no-preference')
        self.assertEqual(self.page.locator('.navigation').evaluate("element => getComputedStyle(element,'::before').transitionDuration"), '0.25s')
        self.assertEqual(self.page.locator('.navigation').evaluate("element => getComputedStyle(element,'::before').transitionProperty"), 'left')
        self.page.locator('[data-nav="routines"]').click()
        self.page.locator('[data-nav="progress"]').click()
        self.page.locator('[data-nav="diary"]').click()
        self.page.wait_for_function("document.querySelector('.navigation').getAnimations({subtree:true}).every(animation => animation.playState === 'finished')")
        self.assertEqual(self.page.locator('[data-nav="diary"]').get_attribute('class'), 'nav-button active')
        self.assertEqual(self.stored(), before)

    def test_responsive_views_and_screenshots(self):
        self.assertIn("cristina's fitness", self.page.title())
        self.assertIn('kcal totales', self.page.locator('.week-summary').inner_text())
        self.assertEqual(self.page.locator('meta[name="apple-mobile-web-app-title"]').get_attribute('content'), "cristina's fitness")
        manifest = self.page.request.get(URL + 'manifest.webmanifest').json()
        self.assertEqual((manifest['name'], manifest['short_name']), ("cristina's fitness", "cristina's fitness"))
        self.assertEqual((manifest['start_url'], manifest['scope']), ('./', './'))
        for width, height in [(320, 740), (402, 874), (768, 1024), (1440, 960)]:
            self.page.set_viewport_size({"width": width, "height": height})
            for view in ['diary', 'routines', 'progress']:
                self.page.locator(f'[data-nav="{view}"]').click()
                self.page.evaluate('document.fonts.ready')
                overflow = self.page.evaluate('document.documentElement.scrollWidth > innerWidth')
                self.assertFalse(overflow, f'{width}/{view}: horizontal overflow')
                self.assertNotIn('activas', self.page.locator('main').inner_text())
                self.assertGreater(self.page.locator('svg.lucide').count(), 5)
                self.page.screenshot(path=str(SCREENSHOTS / f'{view}-{width}.png'), full_page=True)
            self.page.locator('[data-nav="diary"]').click()
            self.page.locator('.quick-action[data-type="barre"]').click()
            self.assertTrue(self.page.get_by_label('Calorías totales opcional').is_visible())
            self.assertTrue(self.page.get_by_role('button', name='Guardar actividad').is_visible())
            self.assertFalse(self.page.locator('#sheet').evaluate('element => element.scrollWidth > element.clientWidth'))
            self.page.screenshot(path=str(SCREENSHOTS / f'editor-{width}.png'))
            self.page.get_by_role('button', name='Cerrar', exact=True).click()
            self.page.get_by_role('button', name='Salir sin guardar', exact=True).click()

    def test_unsaved_activity_cancel_escape_and_new_activity(self):
        before = self.stored()
        self.page.locator('.quick-action[data-type="barre"]').click()
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.assertTrue(self.page.locator('#sheet').is_visible())
        self.assertTrue(self.page.get_by_role('dialog', name='¿Salir sin guardar?', exact=True).is_visible())
        self.assertEqual(self.dialogs, [])
        self.page.get_by_role('button', name='Seguir editando', exact=True).click()
        self.page.locator('[name="calories"]').fill('321')
        self.page.keyboard.press('Escape')
        self.assertTrue(self.page.locator('#discard-dialog').is_visible())
        self.page.keyboard.press('Escape')
        self.assertFalse(self.page.locator('#discard-dialog').is_visible())
        self.assertTrue(self.page.locator('#sheet').is_visible())
        self.assertEqual(self.page.locator('[name="calories"]').input_value(), '321')
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.screenshot(path=str(SCREENSHOTS / 'unsaved-dialog-402.png'))
        self.page.get_by_role('button', name='Salir sin guardar', exact=True).click()
        self.assertFalse(self.page.locator('#sheet').is_visible())
        self.assertEqual(self.stored(), before)

    def test_workout_autosave_history_and_unit_conversion(self):
        self.assertEqual(self.page.locator('[data-action="timer"]:visible').count(), 0)
        self.start_routine()
        self.page.locator('[data-workout-input="weight"]').first.fill('10')
        self.page.locator('[data-workout-input="amount"]').first.fill('12')
        self.page.locator('.set-check').first.click()
        saved = self.stored()['activeWorkout']
        self.assertTrue(saved['entries'][0]['sets'][0]['done'])
        self.assertEqual(saved['entries'][0]['sets'][0]['weight'], 10)
        self.page.reload()
        self.page.locator('[data-action="resume-workout"]').click()
        self.assertEqual(self.page.locator('[data-workout-input="weight"]').first.input_value(), '10')
        self.assertEqual(self.page.locator('.set-check').first.get_attribute('aria-pressed'), 'true')
        self.page.get_by_role('button', name='Finalizar sesión', exact=True).click()
        self.page.get_by_role('button', name='Guardar sesión', exact=True).click()
        self.assertIsNone(self.stored()['activeWorkout'])
        self.assertEqual(self.stored()['activities'][-1]['workout']['entries'][0]['sets'][0]['amount'], 12)
        self.page.locator('.routine-card').first.click()
        self.page.locator('.routine-history .history-entry').click()
        self.page.locator('[name="weight-0-0"]').fill('15')
        self.page.get_by_role('button', name='Guardar series', exact=True).click()
        self.assertEqual(self.stored()['activities'][-1]['workout']['entries'][0]['sets'][0]['weight'], 15)
        self.page.locator('.mobile-settings').click()
        self.page.get_by_role('button', name='lb', exact=True).click()
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.start_routine()
        self.assertAlmostEqual(float(self.page.locator('[data-workout-input="weight"]').first.input_value()), 33.07, places=2)
        self.assertEqual(self.page.locator('.set-check').first.get_attribute('aria-pressed'), 'false')
        self.assertEqual(self.stored()['activities'][-1]['workout']['unit'], 'kg')
        self.page.get_by_role('button', name='Historial de Dead bug', exact=True).click()
        self.assertIn('15 kg', self.page.locator('.history-entry').inner_text())

    def test_rewards_unique_days_hidden_and_notifications(self):
        self.page.evaluate("""async () => {
          const model = await import('./store.js');
          const state = model.emptyStore();
          state.rewards = [
            {id:'first', name:'Chocolate de prueba', days:1, icon:'cookie'},
            {id:'next', name:'Siguiente sorpresa', days:3, icon:'gift'},
            {id:'secret', name:'Secreto no visible', days:8, icon:'palmtree'}
          ];
          model.saveStore(state);
        }""")
        self.page.reload()
        self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
        self.assertIn('Chocolate de prueba', self.page.locator('#sheet').inner_text())
        self.assertIn('Siguiente sorpresa', self.page.locator('.following-reward').inner_text())
        self.assertNotIn('Secreto no visible', self.page.locator('#sheet').inner_text())
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.locator('.quick-action[data-type="barre"]').click()
        self.page.get_by_role('button', name='Guardar actividad', exact=True).click()
        self.page.get_by_role('heading', name='Recompensa desbloqueada', exact=True).wait_for()
        self.assertEqual(len(self.stored()['rewardAwards']), 1)
        self.assertTrue(self.stored()['rewardAwards'][0]['seen'])
        self.page.screenshot(path=str(SCREENSHOTS / 'reward-unlocked-402.png'))
        self.page.locator('[data-action="share-award"]').click()
        self.page.wait_for_function("document.querySelector('#reward-canvas').getContext('2d').getImageData(0,0,1,1).data[3] === 255")
        self.assertEqual(self.page.locator('#reward-canvas').get_attribute('height'), '1920')
        with self.page.expect_download() as pending:
            self.page.get_by_role('button', name='Guardar foto', exact=True).click()
        self.assertTrue(pending.value.suggested_filename.endswith('story.png'))
        pending.value.save_as(SCREENSHOTS / 'reward-story.png')
        self.assertEqual(self.page.locator('[data-action="reward-format"]').count(), 0)
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.reload()
        self.assertFalse(self.page.locator('#sheet').is_visible())
        self.page.locator('.quick-action[data-type="barre"]').click()
        self.page.get_by_role('button', name='Guardar actividad', exact=True).click()
        self.assertEqual(len(self.stored()['rewardAwards']), 1)
        self.assertFalse(self.page.locator('#sheet').is_visible())
        self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
        self.assertIn('Siguiente sorpresa', self.page.locator('#sheet').inner_text())
        self.assertIn('Secreto no visible', self.page.locator('.following-reward').inner_text())

    def test_reward_season_editor(self):
        self.page.evaluate('''async () => {
            const model = await import('./store.js');
            const state = model.validateStore(model.emptyStore());
            state.rewards.find(item => item.id === 'myka').name = 'Yogurt Yogs';
            state.rewards.find(item => item.id === 'yogs').name = 'Yogurt Myka';
            state.rewardAwards = state.rewards.slice(0,5).map((item,index) => ({...item,earnedAt:'2026-09-24',redeemed:index===1,seen:true}));
            model.saveStore(state);
        }''')
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        before = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.locator('[data-action=manage-rewards]').click()
        self.page.locator('[name=pin]').fill('1318')
        self.page.locator('#reward-pin-form button').click()
        self.page.locator('[data-action=season-preview]').click()
        self.assertEqual(self.stored(), before)
        self.page.locator('[data-action=season-activate]').click()
        active = self.stored()
        self.assertEqual(active['rewardAwards'], before['rewardAwards'])
        self.assertEqual(self.page.locator('.reward-admin button:disabled').count(), 5)
        self.assertEqual(len(active['rewards']), 20)
        self.assertEqual(active['rewards'][5]['name'], before['rewards'][5]['name'])
        self.assertEqual([len(item['rewards']) for item in active['seasons']['future']], [19])
        for season in active['seasons']['future']:
            self.assertFalse(any(item.get('kind') == 'welcome' for item in season['rewards']))
            self.assertEqual([item['name'] for item in season['rewards']], [item['name'] for item in active['rewards'][1:]])
        pending = active['rewards'][5:]
        self.assertEqual([item['icon'] for item in pending[1::2]], ['clapperboard'] + ['utensils']*6)
        self.assertEqual(pending[-1]['icon'], 'palmtree')
        self.assertEqual(active['rewards'][:5], before['rewards'][:5])
        self.page.locator('#season-choice').select_option('1')
        listing = self.page.locator('.season-editor')
        frame = self.page.locator('#sheet').bounding_box()
        background = self.page.evaluate('scrollY')
        top = listing.evaluate('node => { node.scrollTop = node.scrollHeight; return node.scrollTop }')
        self.assertGreater(top, 0)
        self.page.locator('[data-action=edit-reward]').last.click()
        self.assertEqual(self.page.locator('#sheet').bounding_box(), frame)
        self.page.locator('[data-action=reward-back]').click()
        self.assertEqual(listing.evaluate('node => node.scrollTop'), top)
        self.assertEqual(self.page.evaluate('scrollY'), background)
        listing.evaluate('node => node.scrollTop = 0')
        self.page.locator('[data-action=edit-reward]').first.click()
        self.page.locator('[data-action=reward-copy]').click()
        self.page.locator('#reward-form [name=name]').fill('Una copia')
        self.page.locator('[name=days]').fill('57')
        self.page.locator('[name=position]').select_option(value='3')
        self.assertEqual(self.page.locator('.reward-icons svg').count(), 48)
        self.assertEqual(self.page.locator('[data-icons=Comida] input').first.get_attribute('value'), 'utensils')
        for group in ['Detalles','Comida','Citas','Viajes']:
            self.page.locator('#reward-category').select_option(value=group)
            self.assertEqual(self.page.locator('.reward-icons svg:visible').count(), 12)
        self.page.locator('[name=icon][value=plane]').check()
        self.page.locator('#reward-form [type=submit]').click()
        edited = self.stored()
        self.assertEqual(edited['rewards'], active['rewards'])
        self.assertEqual(edited['seasons']['future'][1:], active['seasons']['future'][1:])
        self.assertEqual(edited['seasons']['future'][0]['rewards'][2]['name'], 'Una copia')
        self.assertEqual(edited['seasons']['future'][0]['rewards'][2]['icon'], 'plane')
        self.assertEqual(edited['seasons']['future'][0]['rewards'][0], active['seasons']['future'][0]['rewards'][0])
        self.assertEqual(edited['rewardAwards'], before['rewardAwards'])
        self.page.locator('[data-action=season-copy]').click()
        self.assertEqual(self.page.locator('#sheet').bounding_box(), frame)
        self.assertEqual(self.page.locator('[name=source]').input_value(), '1')
        self.page.locator('#season-copy-form [type=submit]').click()
        self.assertEqual(self.page.locator('#season-choice').input_value(), '2')
        self.assertEqual(self.stored()['seasons']['future'][-1]['rewards'][2]['name'], 'Una copia')
        self.page.locator('[data-action=season-options]').click()
        self.page.locator('[data-action=season-delete]').click()
        self.assertEqual(self.stored(), edited)

    def test_keep_custom_seasons(self):
        self.page.evaluate('''async () => {
            const logic = await import('./rewards.js');
            const model = await import('./store.js');
            const state = logic.prepareSeasons(model.validateStore(model.emptyStore()));
            state.rewards[1].name = 'Solo T1';
            state.rewards[3].days = 3456;
            state.rewardAwards = [{...state.rewards[1],earnedAt:'2026-09-24',seen:true,redeemed:true}];
            const future = state.seasons.future;
            future[0].rewards[0].name = 'Solo T2';
            while (future.length < 4) future.push(logic.copySeason(future[0].rewards));
            model.saveStore(state);
        }''')
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        expected = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.locator('[data-action=manage-rewards]').click()
        self.page.locator('[name=pin]').fill('1318')
        self.page.locator('#reward-pin-form button').click()
        self.page.locator('[data-action=season-options]').click()
        self.accept_dialogs = False
        self.page.locator('[data-action=season-trim]').click()
        self.assertEqual(self.stored(), expected)
        self.accept_dialogs = True
        self.page.locator('[data-action=season-trim]').click()
        del expected['seasons']['future'][1:]
        self.assertEqual(self.stored(), expected)
        self.assertIn('155', self.page.locator('.reward-admin button').first.inner_text())
        self.page.locator('#season-choice').select_option('0')
        self.page.locator('[data-action=season-copy]').click()
        self.assertEqual(self.page.locator('[name=source]').input_value(), '1')
        row = self.page.locator('#season-copy-form .earned-reward').first.inner_text()
        self.assertIn('Solo T2', row)
        self.assertIn('305', row)
        self.assertEqual(self.stored(), expected)

    def test_season_swim_baseline(self):
        for meters, date in [(27000, '2026-10-02'), (27000, '2026-10-01'), (999000, '2026-10-02'), (27000.5, '2026-10-02')]:
            with self.subTest(meters=meters, date=date):
                self.check_swim_seasons(meters, date)

    def check_swim_seasons(self, meters, date):
        expected = [meters, meters+2500, 1, meters+2500, 2500, meters+5000]
        self.assertEqual(expected, self.page.evaluate('''async ([meters,date]) => {
            const logic = await import('./rewards.js');
            const model = await import('./store.js');
            const data = logic.prepareSeasons(model.validateStore(model.emptyStore()));
            data.rewards = [{...data.rewards.at(-1),metric:'swim',days:23000}];
            const second = data.seasons.future[0];
            second.rewards = [second.rewards[1]];
            data.seasons.future.push(logic.copySeason(second.rewards));
            const swim = {...model.makeDemo().activities[0],type:'swim',meters,date:'2026-10-01'};
            data.activities = [swim];
            const next = model.validateStore(logic.unlockRewards(data,swim.date));
            const progress = logic.rewardProgress(next,swim.date);
            next.activities.push({...swim,id:'more',meters:2500,date});
            const third = model.validateStore(logic.unlockRewards(next,date));
            const copy = logic.copySeason(third.rewardAwards.slice(-1));
            return [progress.count,progress.next.days,next.rewardAwards.length,third.rewardAwards.at(-1).days,
                copy.rewards[0].days,logic.rewardProgress(third,date).next.days];
        }''', [meters, date]))

    def test_season_final_and_next_reward(self):
        result = self.page.evaluate('''async () => {
            const model = await import('./store.js');
            const logic = await import('./rewards.js');
            const data = logic.prepareSeasons(model.validateStore(model.emptyStore()));
            const example = model.makeDemo().activities[0];
            data.rewards = [{...data.rewards[1],days:1},{...data.rewards.at(-1),days:1}];
            data.activities = [{...example, type:'cardio', date:'2026-10-01'}];
            const blocked = logic.unlockRewards(data,'2026-10-01');
            blocked.activities.push({...example,id:'next-class',date:'2026-10-02',type:'barre'});
            const completed = logic.unlockRewards(blocked,'2026-10-02');
            const progress = logic.rewardProgress(completed,'2026-10-02');
            completed.activities.push({...example,id:'another-class',date:'2026-10-03',type:'barre'});
            const saved = logic.unlockRewards(completed,'2026-10-03');
            saved.rewardAwards.forEach(item => item.seen = true);
            model.saveStore(saved);
            const restored = model.loadStore();
            return [blocked.rewardAwards.length,progress.count,logic.rewardProgress(restored,'2026-10-03').count,
                restored.activities.length,restored.rewardAwards.length,restored.seasons.past.length,restored.seasons.future.length];
        }''')
        self.assertEqual(result, [0,2,3,3,2,1,0])
        self.page.reload()
        self.page.locator('#launch-screen').wait_for(state='hidden')
        self.page.locator('[data-action=rewards]:visible').first.click()
        self.assertIn('Temporada 2', self.page.locator('.season-summary').inner_text())
        self.assertEqual(self.page.locator('.next-reward h3').inner_text(), self.stored()['rewards'][0]['name'])
        self.page.locator('.season-history summary').click()
        self.page.locator('.season-history [data-id=beach]').click()
        self.page.locator('[data-action=redeem-reward]').click()
        self.assertTrue(self.stored()['rewardAwards'][-1]['redeemed'])
        self.assertEqual(self.page.locator('#sheet-title').inner_text(), 'Temporada 1 completada')
        self.page.locator('[data-action=share-award]').click()
        image = self.page.locator('#reward-canvas')
        self.page.wait_for_function("document.querySelector('#reward-canvas')?.getAttribute('aria-label').includes('Empieza la temporada 2')", timeout=4000)
        self.assertIn('Temporada 1 completada. 2 de 2 recompensas', image.get_attribute('aria-label'))
        with self.page.expect_download() as download:
            self.page.locator('[data-action=save-reward-image]').click()
        download.value.save_as(SCREENSHOTS / 'season-final.png')
        self.page.locator('[data-action=close-sheet]').first.click()
        self.page.locator('.mobile-settings').click()
        self.page.locator('[data-action=manage-rewards]').click()
        self.page.locator('[name=pin]').fill('1318')
        self.page.locator('#reward-pin-form button').click()
        self.page.locator('[data-action=season-copy]').click()
        self.page.locator('[name=source]').select_option(value='0')
        self.page.locator('#season-copy-form [type=submit]').click()
        restored = self.stored()
        copied = restored['seasons']['future'][-1]['rewards']
        self.assertEqual(len(copied), 2)
        self.assertEqual(copied[-1]['icon'], 'palmtree')
        self.assertNotEqual(copied[-1]['id'], 'beach')
        self.assertFalse({'seen','redeemed','earnedAt'}.intersection(copied[-1]))
        self.assertTrue(restored['rewardAwards'][-1]['redeemed'])

    def test_reward_config_backup_and_retroactive_days(self):
        result = self.page.evaluate("""async () => {
          const model = await import('./store.js');
          const rewards = await import('./rewards.js');
          let state = model.validateStore(model.makeDemo('2026-09-24'));
          state = rewards.unlockRewards(state, '2026-09-24');
          const first = state.rewardAwards.length;
          state = rewards.unlockRewards(state, '2026-09-24');
          const again = state.rewardAwards.length;
          state.activities.push({...state.activities[0],id:'same-day'});
          const days = rewards.activeDays(state,'2026-09-24');
          state.activities.push({...state.activities[0],id:'future',date:'2030-01-01'});
          const noFuture = rewards.activeDays(state,'2026-09-24');
          state.activities = [];
          state = rewards.unlockRewards(state,'2026-09-24');
          const preserved = model.validateStore(state).rewardAwards.length;
          const old = model.makeDemo('2026-09-24');
          const migrated = model.validateStore(old);
          return {first,again,days,noFuture,preserved,rewards:migrated.rewards.length,active:migrated.activeWorkout};
        }""")
        self.assertEqual(result, {'first':2,'again':2,'days':12,'noFuture':12,'preserved':2,'rewards':14,'active':None})
        self.page.locator('.mobile-settings').click()
        self.page.get_by_role('button', name='Editar recompensas', exact=True).click()
        self.page.locator('[name="pin"]').fill('0000')
        self.page.get_by_role('button', name='Desbloquear', exact=True).click()
        self.assertEqual(self.page.locator('#pin-error').inner_text(), 'PIN incorrecto')
        self.assertEqual(self.page.locator('[data-action="new-reward"]').count(), 0)
        self.page.locator('[name="pin"]').fill('1318')
        self.page.get_by_role('button', name='Desbloquear', exact=True).click()
        self.page.get_by_role('button', name='Añadir recompensa', exact=True).click()
        self.page.locator('[name="metric"]').dispatch_event('pointerdown', {'button':0})
        self.page.locator('#sheet').dispatch_event('click', {'clientX':0,'clientY':0})
        self.assertTrue(self.page.locator('#reward-form').is_visible())
        self.assertFalse(self.page.locator('#discard-dialog').is_visible())
        self.page.locator('[name="name"]').fill('Una sorpresa nueva')
        self.page.get_by_role('textbox', name='Descripción del regalo', exact=True).fill('Miguel te invita a Bubble Tea de Xing Fu Tan.')
        self.page.locator('[name="days"]').fill('30')
        self.page.locator('[name="metric"]').select_option('gym')
        self.page.get_by_role('button', name='Guardar recompensa', exact=True).click()
        self.assertEqual(self.stored()['rewards'][0]['name'], 'Una sorpresa nueva')
        self.assertEqual(self.stored()['rewards'][0]['days'], 30)
        self.assertEqual(self.stored()['rewards'][0]['metric'], 'gym')
        self.assertEqual(self.stored()['rewards'][0]['description'], 'Miguel te invita a Bubble Tea de Xing Fu Tan.')
        self.page.locator('[data-action="edit-reward"]').click()
        self.page.evaluate("""() => {
          const incoming = JSON.parse(localStorage.getItem('cristina.diary.preview.v1'));
          incoming.settings.rest = 61;
          dispatchEvent(new StorageEvent('storage', {key:'cristina.diary.preview.v1',newValue:JSON.stringify(incoming)}));
        }""")
        self.assertTrue(self.page.locator('#reward-form').is_visible())
        self.assertEqual(self.page.locator('[name="name"]').input_value(), 'Una sorpresa nueva')
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.assertFalse(self.page.locator('#sheet').is_visible())
        self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
        self.page.mouse.click(1, 1)
        self.assertFalse(self.page.locator('#sheet').is_visible())

    def test_training_and_rewards_geometry(self):
        self.page.evaluate("""async () => {
          const model = await import('./store.js');
          const { DEFAULT_REWARDS } = await import('./rewards.js');
          const state = model.loadStore();
          state.activities = [];
          state.rewards = structuredClone(DEFAULT_REWARDS);
          model.saveStore(state);
        }""")
        self.page.reload()
        self.start_routine()
        for width, height in [(320, 740), (402, 874), (1440, 960)]:
            self.page.set_viewport_size({'width':width,'height':height})
            self.assertFalse(self.page.evaluate('document.documentElement.scrollWidth > innerWidth'))
            self.page.screenshot(path=str(SCREENSHOTS / f'workout-{width}.png'), full_page=True)
            self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
            self.assertFalse(self.page.locator('#sheet').evaluate('element => element.scrollWidth > element.clientWidth'))
            self.assertIn('¡Felicidades!', self.page.locator('.next-reward').inner_text())
            self.assertIn('Hersheys', self.page.locator('.following-reward').inner_text())
            self.assertIn('12 sorpresas por descubrir', self.page.locator('.secret-rewards').inner_text())
            self.page.screenshot(path=str(SCREENSHOTS / f'rewards-{width}.png'))
            self.page.get_by_role('button', name='Cerrar', exact=True).click()


    def test_reward_queue_and_long_image_title(self):
        self.page.evaluate("""async () => {
          const model = await import('./store.js');
          const state = model.validateStore(model.makeDemo(model.dateKey()));
          state.rewards = [1,2,3].map(days => ({id:`reward-${days}`,name:days === 3 ? 'Una salida de fin de semana con almuerzo y una sorpresa especial para celebrar todos los entrenamientos registrados durante estos meses' : `Premio ${days}`,days,icon:'gift'}));
          state.rewardAwards = [];
          model.saveStore(state);
        }""")
        self.page.reload()
        for count in [1, 2, 3]:
            self.page.get_by_role('heading', name='Recompensa desbloqueada', exact=True).wait_for()
            self.assertEqual(sum(award['seen'] for award in self.stored()['rewardAwards']), count)
            if count < 3:
                self.page.get_by_role('button', name='Cerrar', exact=True).first.click()
        self.page.locator('[data-action="share-award"]').click()
        self.assertEqual(self.page.locator('#reward-canvas').get_attribute('height'), '1920')
        self.page.wait_for_function("document.querySelector('#reward-canvas').getContext('2d').getImageData(0,0,1,1).data[3] === 255")
        with self.page.expect_download() as pending:
            self.page.get_by_role('button', name='Guardar foto', exact=True).click()
        pending.value.save_as(SCREENSHOTS / 'reward-long-title.png')
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.reload()
        self.assertFalse(self.page.locator('#sheet').is_visible())
        self.assertEqual(len(self.stored()['rewardAwards']), 3)

    def test_cloud_account_isolation_pending_and_conflict(self):
        result = self.page.evaluate("""async () => {
          const { createSync } = await import('./sync.js');
          const { emptyStore, validateStore } = await import('./store.js');
          const { prepareSeasons } = await import('./rewards.js');
          const records = new Map();
          const storage = { getItem:key => records.get(key) || null, setItem:(key,value) => records.set(key,value) };
          const remote = new Map();
          let identity = 'account-a';
          let offline = false;
          let active;
          const client = {
            auth:{getSession:async () => ({data:{session:{user:{id:identity}}}})},
            from:() => ({select:() => ({eq:(_, owner) => ({maybeSingle:async () => offline ? {error:{code:'network'}} : {data:remote.get(owner) || null}})})}),
            rpc:async (_, args) => {
              if (offline) return {error:{code:'network'}};
              const old = remote.get(identity);
              if ((old?.revision || 0) !== args.p_expected_revision) return {error:{code:'40001'}};
              const row = {payload:structuredClone(args.p_payload),revision:(old?.revision || 0)+1,mutation_id:args.p_mutation_id};
              remote.set(identity,row);
              return {data:[row]};
            }
          };
          const sync = createSync({client,storage,apply:value => active=value});
          await sync.activate({user:{id:identity}});
          const newAccount = sync.confirmed && !sync.hasRemoteCopy;
          active = prepareSeasons(active);
          active.settings.rest = 61;
          sync.adapter.setItem('',JSON.stringify(active));
          await sync.flush();
          const first = remote.get(identity).payload.settings.rest;
          const savedAccount = sync.confirmed && sync.hasRemoteCopy;
          offline = true;
          active.settings.rest = 62;
          active.seasons.future[0].name = 'Offline';
          sync.adapter.setItem('',JSON.stringify(active));
          await sync.flush();
          const pending = sync.pending;
          sync.detach();
          await sync.activate({user:{id:identity}});
          const localCopyOnly = !sync.confirmed && sync.pending && sync.hasRemoteCopy;
          sync.detach();
          identity = 'account-b';
          offline = false;
          await sync.activate({user:{id:identity}});
          const second = active.settings.rest;
          sync.detach();
          identity = 'account-a';
          await sync.activate({user:{id:identity}});
          const resumed = active.settings.rest;
          remote.get(identity).revision += 1;
          remote.get(identity).payload.settings.rest = 90;
          remote.get(identity).payload.seasons.future[0].name = 'Remote';
          await sync.flush();
          const conflict = sync.conflict;
          const intact = remote.get(identity).payload.settings.rest;
          await sync.resolve(false);
          const recovered = active.settings.rest;
          const backup = JSON.parse(sync.recovery()).payload.settings.rest;
          if (active.seasons.future[0].name !== 'Remote' || JSON.parse(sync.recovery()).payload.seasons.future[0].name !== 'Offline') throw Error('Season conflict lost');
          let demoRejected = false;
          try { sync.adapter.setItem('',JSON.stringify({...active,demo:true})); } catch { demoRejected=true; }
          sync.detach();
          return {first,pending,second,resumed,conflict,intact,recovered,backup,demoRejected,newAccount,savedAccount,localCopyOnly};
        }""")
        self.assertEqual(result, {'first':61,'pending':True,'second':45,'resumed':62,'conflict':True,'intact':90,'recovered':90,'backup':62,'demoRejected':True,'newAccount':True,'savedAccount':True,'localCopyOnly':True})

    def test_specific_reward_goals(self):
        result = self.page.evaluate("""async () => {
          const model = await import('./store.js');
          const rewards = await import('./rewards.js');
                    const assert = (value, message) => { if (!value) throw new Error(message); };
                      const firstVisit = model.loadStore({getItem:() => null});
                      assert(!firstVisit.demo && firstVisit.activities.length === 0 && firstVisit.routines.length === 0 && firstVisit.rewardAwards.length === 0 && firstVisit.rewards.length === 14, 'Fresh diary empty except rewards');
                    const fresh = model.validateStore(model.emptyStore());
                    assert(fresh.rewards.map(reward => reward.id).join(',') === 'first-class,cookies,mazapan,yogs,bubble-tea,myka,cinema,kimchis,hikari,riverside,nacion,pf-changs,restaurant-choice,beach', 'Requested order');
                    const old = structuredClone(fresh);
                    old.rewards = old.rewards.filter(reward => !['first-class','restaurant-choice'].includes(reward.id));
                    const yogurt = old.rewards.find(reward => reward.id === 'myka');
                    yogurt.name = 'Yogurt Yogs'; yogurt.description = 'Texto personalizado de Yogs'; yogurt.days = 2000;
                    const myka = old.rewards.find(reward => reward.id === 'yogs');
                    myka.name = 'Yogurt Myka'; myka.description = 'Texto personalizado de Myka'; myka.days = 5000;
                    old.rewards.find(reward => reward.id === 'cookies').days = 9;
                    old.rewardAwards = [{...yogurt,earnedAt:'2026-09-24',seen:true,redeemed:true}];
                    const migratedOrder = model.validateStore(old);
                    assert(migratedOrder.rewards[3].id === 'myka' && migratedOrder.rewards[5].id === 'yogs', 'Keep renamed yogurt identities');
                    assert(migratedOrder.rewards[3].description === yogurt.description && migratedOrder.rewards[3].days === 2000 && migratedOrder.rewards[5].days === 5000 && migratedOrder.rewards[1].days === 9, 'Keep customized copy and goals');
                    assert(JSON.stringify(migratedOrder.rewardAwards) === JSON.stringify(old.rewardAwards), 'Keep earned snapshots');
                    assert(JSON.stringify(model.validateStore(migratedOrder)) === JSON.stringify(migratedOrder), 'Idempotent migration');
                    assert(model.validateStore({...old,rewards:[]}).rewards.length === 0, 'Do not repopulate custom empty lists');
                    fresh.activities = [{...model.makeDemo('2026-09-24').activities[0],id:'first-class-test'}];
                    const welcomed = rewards.unlockRewards(fresh,'2026-09-24');
                    assert(welcomed.rewardAwards.length === 1 && welcomed.rewardAwards[0].kind === 'welcome', 'One class unlocks only the kiss');
                    assert(rewards.unlockRewards(welcomed,'2026-09-24').rewardAwards.length === 1, 'Welcome once');
                    assert(rewards.rewardProgress(welcomed,'2026-09-24').following.id === 'mazapan', 'Next two follow configured order');
          const state = model.validateStore(model.makeDemo('2026-09-24'));
          const counts = Object.keys(rewards.METRICS).map(metric => rewards.rewardCount(state, {metric}, '2026-09-24'));
          state.rewards = ['barre','swim','gym','gymSets'].map(metric => ({id:metric,name:metric,description:'',metric,days:metric === 'swim' ? 3000 : 3,icon:'gift'}));
          state.activities = state.activities.filter(activity => activity.type === 'swim');
          state.activities.push({...state.activities[0],id:'future',date:'2030-01-01',meters:50000});
          const before = rewards.unlockRewards(state,'2026-09-24').rewardAwards.length;
          state.activities.push({...state.activities[0],id:'more-swim',meters:200});
          const earned = rewards.unlockRewards(state,'2026-09-24').rewardAwards.map(award => award.id);
          const original = rewards.DEFAULT_REWARDS.find(reward => reward.id === 'myka');
          const migrated = rewards.migrateRewardGoal({...original,metric:undefined,days:16});
          const custom = rewards.migrateRewardGoal({...original,metric:undefined,days:17});
          const awarded = model.validateStore({...state,rewardAwards:[{...original,metric:undefined,days:16,earnedAt:'2026-09-24',seen:true,redeemed:true}]}).rewardAwards[0];
          let invalid = false;
          try { model.validateStore({...state,rewards:[{...original,metric:'invalid'}]}); } catch { invalid = true; }
          const workout = model.validateStore(model.makeDemo('2026-09-24'));
          workout.activeWorkout = model.startWorkout(workout, workout.routines[0], '2026-09-24');
          const active = rewards.rewardCount(workout, {metric:'gym'}, '2026-09-24');
          return {counts,before,earned,migrated:[migrated.metric,migrated.days],custom:[custom.metric,custom.days],award:[awarded.days,awarded.redeemed],invalid,active};
        }""")
        self.assertEqual(result['counts'], [6, 2800, 2, 0, 12, 2, 0, 1])
        self.assertEqual(result['before'], 0)
        self.assertEqual(result['earned'], ['swim'])
        self.assertEqual(result['migrated'], ['swim', 2000])
        self.assertEqual(result['custom'], ['days', 17])
        self.assertEqual(result['award'], [16, True])
        self.assertTrue(result['invalid'])
        self.assertEqual(result['active'], 2)

    def test_celebration_motion_and_download(self):
        self.page.evaluate("""async () => {
            const model = await import('./store.js');
            const { DEFAULT_REWARDS } = await import('./rewards.js');
            const state = model.loadStore();
            state.rewardAwards = [{...DEFAULT_REWARDS.find(reward => reward.id === 'bubble-tea'), earnedAt:model.dateKey(), seen:true, redeemed:false}];
            model.saveStore(state);
        }""")
        self.page.reload()
        before = self.stored()
        self.page.emulate_media(reduced_motion='no-preference')
        self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
        self.assertEqual(self.page.locator('[data-action="preview-celebration"]').count(), 0)
        self.page.locator('[data-action="show-award"]').click()
        self.assertFalse(self.page.locator('[data-action="share-award"]').is_visible())
        self.assertGreater(self.page.locator('.celebration-stage').evaluate('element => element.getAnimations().length'), 0)
        self.page.locator('[data-action="share-award"]').wait_for(state='visible')
        self.assertIn('Felicidades', self.page.locator('.celebration-congrats').inner_text())
        self.assertIn('Bubble Tea', self.page.locator('.celebration h3').inner_text())
        for width, height in [(320,740),(402,874),(1440,960)]:
            self.page.set_viewport_size({'width':width,'height':height})
            self.assertFalse(self.page.locator('#sheet').evaluate('element => element.scrollWidth > element.clientWidth'))
            self.page.screenshot(path=str(SCREENSHOTS / f'celebration-specific-{width}.png'))
        self.page.set_viewport_size({'width':402,'height':874})
        with self.page.expect_download() as pending:
            self.page.locator('[data-action="save-award"]').click()
        pending.value.save_as(SCREENSHOTS / 'personal-preview-story.png')
        self.assertEqual(self.page.locator('#reward-canvas').get_attribute('height'), '1920')
        self.assertIn('Xing Fu Tan', self.page.locator('#reward-canvas').get_attribute('aria-label'))
        self.assertEqual(self.stored(), before)
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
        self.page.locator('[data-action="show-award"]').click()
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.page.get_by_role('button', name='Mis recompensas', exact=True).click()
        self.assertEqual(self.page.locator('.celebration-actions').count(), 0)
        self.assertEqual(self.stored(), before)

    def test_live_weight_and_workout_backup_integrity(self):
        self.start_routine()
        self.page.locator('[data-workout-input="weight"]').first.fill('7.5')
        self.assertEqual(self.stored()['activeWorkout']['entries'][0]['sets'][0]['weight'], 7.5)
        self.page.reload()
        self.page.locator('[data-action="resume-workout"]').click()
        self.assertEqual(self.page.locator('[data-workout-input="weight"]').first.input_value(), '7.5')
        result = self.page.evaluate("""async () => {
          const model = await import('./store.js');
          const state = model.loadStore();
          const valid = model.validateStore(JSON.parse(JSON.stringify(state)));
          const invalid = structuredClone(state);
          invalid.activeWorkout.entries[0].sets[0].weight = -1;
          let rejected = false;
          try { model.validateStore(invalid); } catch { rejected = true; }
          return {same:JSON.stringify(valid) === JSON.stringify(state),rejected};
        }""")
        self.assertTrue(result['same'])
        self.assertTrue(result['rejected'])
        self.page.locator('[data-action="exercise-timer"]').first.click()
        self.assertEqual(self.stored()['settings']['rest'], 45)


    def test_cloud_login_sync_restore_and_logout(self):
        account_id = '11111111-1111-4111-8111-111111111111'
        account_key = f'cristina.diary.account.v1.{account_id}'
        database = {'row': None, 'offline': False}
        claims = {'sub': account_id, 'role': 'authenticated', 'exp': 4102444800}
        encoded = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
        token = f'eyJhbGciOiJIUzI1NiJ9.{encoded}.fixture'
        user = {'id':account_id,'aud':'authenticated','role':'authenticated','email':'cristina@example.test','created_at':'2026-09-24T00:00:00Z','app_metadata':{},'user_metadata':{}}
        def respond(route):
            if database['offline']:
                route.abort()
                return
            request = route.request
            headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
            if request.method == 'OPTIONS':
                route.fulfill(status=204, headers=headers)
                return
            if '/auth/v1/token' in request.url:
                route.fulfill(json={'access_token':token,'refresh_token':'fixture-only','expires_in':3600,'token_type':'bearer','user':user}, headers=headers)
            elif '/auth/v1/logout' in request.url:
                route.fulfill(json={}, headers=headers)
            elif '/rest/v1/cris_diaries' in request.url:
                route.fulfill(json=[database['row']] if database['row'] else [], headers=headers)
            elif '/rest/v1/rpc/cris_save_diary' in request.url:
                payload = request.post_data_json
                previous = database['row']
                revision = previous['revision'] if previous else 0
                if payload['p_expected_revision'] != revision:
                    route.fulfill(status=409, json={'code':'40001','message':'Conflict'}, headers=headers)
                else:
                    database['row'] = {'payload':payload['p_payload'],'revision':revision + 1,'mutation_id':payload['p_mutation_id']}
                    route.fulfill(json=[database['row']], headers=headers)
            else:
                route.fulfill(status=404, json={'message':'Unexpected mocked request'}, headers=headers)
        self.context.route('https://izneyvdlthcwalpdzton.supabase.co/**', respond)
        original = self.stored()
        self.page.locator('.mobile-settings').click()
        self.page.get_by_role('button', name='Mi cuenta', exact=True).click()
        self.page.get_by_role('textbox', name='Correo', exact=True).fill('cristina@example.test')
        self.page.get_by_role('textbox', name='Contraseña', exact=True).fill('fixture-only')
        self.page.get_by_role('button', name='Iniciar sesión', exact=True).click()
        self.page.locator('.cloud-email').wait_for()
        self.assertIn('Ya estás lista para iniciar tu diario', self.page.locator('#cloud-guidance').inner_text())
        self.page.screenshot(path=str(SCREENSHOTS / 'cloud-new-account-402.png'))
        self.assertEqual(self.stored(), original)
        self.page.get_by_role('button', name='Ir a mi diario', exact=True).click()
        self.page.locator('[data-nav="challenge"]').click()
        self.page.locator('[data-goal="reading"]').click()
        self.page.wait_for_function('key => JSON.parse(localStorage.getItem(key)).dirty === false', arg=account_key)
        self.page.locator('[data-nav="diary"]').click()
        self.page.locator('.quick-action[data-type="barre"]').click()
        self.page.locator('[name="calories"]').fill('234')
        self.page.get_by_role('button', name='Guardar actividad', exact=True).click()
        self.page.wait_for_function('key => JSON.parse(localStorage.getItem(key)).dirty === false', arg=account_key)
        self.assertEqual(database['row']['payload']['activities'][0]['calories'], 234)
        self.assertFalse(database['row']['payload']['demo'])
        self.page.get_by_role('heading', name='Tu primer logro', exact=True).wait_for()
        self.assertEqual(self.page.locator('.celebration-congrats').inner_text(), '¡Felicidades!')
        self.assertIn('a partir de ahora vienen más regalos', self.page.locator('.celebration .reward-description').inner_text())
        self.assertEqual(self.page.locator('[data-action="redeem-reward"]').count(), 0)
        self.page.screenshot(path=str(SCREENSHOTS / 'first-class-kiss-402.png'))
        self.page.get_by_role('button', name='Cerrar', exact=True).click()
        self.assertEqual(self.stored(), original)
        fresh = self.browser.new_context(viewport={'width':402,'height':874}, reduced_motion='reduce')
        try:
            def mock_fetch(source, request):
                reply = {}
                respond(SimpleNamespace(request=SimpleNamespace(url=request['url'], method=request['method'], post_data_json=json.loads(request['body']) if request['body'] else None), fulfill=lambda **values: reply.update(values), abort=lambda: reply.update(aborted=True)))
                return reply
            fresh.expose_binding('crisMockFetch', mock_fetch)
            fresh.add_init_script("""(() => {
              const originalFetch = globalThis.fetch.bind(globalThis);
              globalThis.fetch = async (input, options) => {
                const request = new Request(input, options);
                if (!request.url.startsWith('https://izneyvdlthcwalpdzton.supabase.co/')) return originalFetch(input, options);
                const response = await globalThis.crisMockFetch({url:request.url,method:request.method,body:await request.text()});
                if (response.aborted) throw new TypeError('Fixture offline');
                return new Response(JSON.stringify(response.json), {status:response.status || 200,headers:{'Content-Type':'application/json',...response.headers}});
              };
            })();""")
            fresh.add_init_script("Object.defineProperty(navigator, 'standalone', {get:() => true});")
            fresh.route('https://izneyvdlthcwalpdzton.supabase.co/**', respond)
            blank = {'format':'cristina-diary','version':1,'demo':False,'settings':{'unit':'kg','rest':45},'activities':[],'routines':[]}
            fresh.add_init_script("localStorage.setItem('cristina.diary.preview.v1', " + json.dumps(json.dumps(blank)) + ");")
            other = fresh.new_page()
            other.goto(URL)
            other.locator('#cloud-login-form').wait_for()
            other.get_by_role('textbox', name='Correo', exact=True).fill('cristina@example.test')
            other.get_by_role('textbox', name='Contraseña', exact=True).fill('fixture-only')
            other.get_by_role('button', name='Iniciar sesión', exact=True).click()
            other.locator('.cloud-email').wait_for()
            self.assertIn('Tu diario está sincronizado', other.locator('#cloud-guidance').inner_text())
            recovered = other.evaluate('key => JSON.parse(localStorage.getItem(key))', account_key)
            self.assertEqual(recovered['payload']['activities'][0]['calories'], 234)
            self.assertEqual(recovered['revision'], 2)
            self.assertEqual(list(recovered['payload']['challenge']['days'].values()), [['reading']])
            for width, height in [(320,740),(402,874),(1440,960)]:
                other.set_viewport_size({'width':width,'height':height})
                self.assertFalse(other.locator('#sheet').evaluate('element => element.scrollWidth > element.clientWidth'))
                other.screenshot(path=str(SCREENSHOTS / f'cloud-account-{width}.png'))
            other.reload()
            other.locator('#launch-screen').wait_for(state='hidden')
            self.assertEqual(other.locator('#cloud-login-form').count(), 0)
            self.assertIn('Guardado en la nube', other.locator('#data-label').inner_text())
            other.evaluate('async () => { await navigator.serviceWorker.ready; }')
            other.wait_for_function('!!navigator.serviceWorker.controller')
            cached = other.evaluate('async () => (await Promise.all((await caches.keys()).map(async name => (await (await caches.open(name)).keys()).map(request => request.url)))).flat()')
            self.assertTrue(cached)
            self.assertTrue(all(address.startswith(URL) for address in cached))
            database['offline'] = True
            fresh.set_offline(True)
            other.reload()
            other.locator('#launch-screen').wait_for(state='hidden')
            self.assertEqual(other.locator('#cloud-login-form').count(), 0)
            self.assertIn('Sin conexión', other.locator('#data-label').inner_text())
            other.set_viewport_size({'width':402,'height':874})
            other.locator('[data-nav="challenge"]').click()
            self.assertEqual(other.locator('[data-goal="reading"]').get_attribute('aria-pressed'), 'true')
            other.locator('[data-goal="water"]').click()
            other.locator('[data-nav="diary"]').click()
            other.locator('.mobile-settings').click()
            other.locator('[data-action=manage-rewards]').click()
            other.locator('[name=pin]').fill('1318')
            other.locator('#reward-pin-form button').click()
            other.locator('[data-action=season-preview]').click()
            other.locator('[data-action=season-activate]').click()
            other.locator('#season-choice').select_option('1')
            other.locator('[data-action=season-copy]').click()
            other.locator('#season-copy-form [type=submit]').click()
            self.assertEqual(other.locator('#season-choice').input_value(), '2')
            other.locator('[data-action=season-options]').click()
            other.locator('[name=seasonName]').fill('Prueba sin conexión')
            other.locator('#season-form [type=submit]').click()
            other.locator('[data-action=edit-reward]').first.click()
            other.locator('#reward-form [name=name]').fill('Regalo de prueba')
            other.locator('#reward-category').select_option(value='Comida')
            other.locator('[name=icon][value=sushi]').check()
            other.locator('[name=days]').fill('7')
            other.locator('#reward-form [type=submit]').click()
            other.locator('[data-action=close-sheet]').first.click()
            other.locator('.quick-action[data-type="barre"]').click()
            other.locator('[name="calories"]').fill('456')
            other.get_by_role('button', name='Guardar actividad', exact=True).click()
            other.wait_for_function("document.querySelector('#data-label').textContent.includes('reintentar')")
            other.reload()
            other.locator('#launch-screen').wait_for(state='hidden')
            pending_copy = other.evaluate('key => JSON.parse(localStorage.getItem(key))', account_key)
            self.assertTrue(pending_copy['dirty'])
            self.assertEqual(pending_copy['payload']['activities'][-1]['calories'], 456)
            database['offline'] = False
            fresh.set_offline(False)
            other.wait_for_function('key => JSON.parse(localStorage.getItem(key)).dirty === false', arg=account_key)
            self.assertEqual(database['row']['payload']['activities'][-1]['calories'], 456)
            self.assertEqual(list(database['row']['payload']['challenge']['days'].values()), [['reading','water']])
            self.assertEqual(database['row']['payload'], pending_copy['payload'])
            future = database['row']['payload']['seasons']['future']
            self.assertEqual(len(future), 2)
            self.assertEqual(future[-1]['name'], 'Prueba sin conexión')
            gift = future[-1]['rewards'][0]
            self.assertEqual((gift['name'],gift['icon'],gift['days']), ('Regalo de prueba','sushi',7))
            self.assertNotEqual(future[0]['rewards'][0]['id'], gift['id'])
            self.assertLess(len(json.dumps(pending_copy['payload'],ensure_ascii=False).encode()), 5242880)
            self.page.reload()
            self.page.wait_for_function('([key, revision]) => JSON.parse(localStorage.getItem(key)).revision === revision', arg=[account_key,database['row']['revision']], timeout=8000)
            restored = self.page.evaluate('key => JSON.parse(localStorage.getItem(key))', account_key)
            self.assertFalse(restored['dirty'])
            self.assertEqual(restored['payload'], pending_copy['payload'])
            other.locator('.mobile-settings').click()
            other.get_by_role('button', name='Mi cuenta', exact=True).click()
            other.get_by_role('button', name='Cerrar sesión', exact=True).click()
            other.locator('#entry-screen #cloud-login-form').wait_for()
            self.assertIsNone(other.evaluate("localStorage.getItem('cristina.last-account.v1')"))
            fresh.set_offline(True)
            other.reload()
            other.locator('#entry-screen #cloud-login-form').wait_for()
            self.assertTrue(other.locator('.app-shell').evaluate('element => element.inert'))
        finally:
            fresh.close()
        self.page.locator('.mobile-settings').click()
        self.assertEqual(self.page.locator('.settings-email').inner_text(), 'cristina@example.test')
        self.page.get_by_role('button', name='Mi cuenta', exact=True).click()
        self.page.get_by_role('button', name='Cerrar sesión', exact=True).click()
        self.page.wait_for_function("!localStorage.getItem('cristina.auth.v1')")
        self.assertEqual(self.stored(), original)
        self.assertIsNotNone(self.page.evaluate('key => localStorage.getItem(key)', account_key))


    def test_launch_uses_skeleton_without_repeating_native_brand(self):
        from PIL import Image, ImageChops
        for width, height in [(320,740),(402,874),(440,956),(874,402),(956,440),(1440,960)]:
            with self.subTest(width=width, height=height):
                context = self.browser.new_context(viewport={'width':width,'height':height}, device_scale_factor=3, reduced_motion='reduce', service_workers='block')
                try:
                    context.add_init_script("Object.defineProperty(navigator, 'standalone', {get:() => true});")
                    visit = context.new_page()
                    pending = []
                    visit.route('**/app.js', lambda route: pending.append(route), times=1)
                    visit.goto(URL, wait_until='commit')
                    visit.wait_for_function('!!globalThis.criLaunch')
                    visit.evaluate("""() => {
                        const finish = globalThis.criLaunch.finish;
                        globalThis.criLaunch.finish = () => new Promise(resolve => {
                            globalThis.releaseLaunch = async () => { await finish(); resolve(); };
                        });
                    }""")
                    pending[0].continue_()
                    visit.wait_for_function('typeof globalThis.releaseLaunch === "function"')
                    skeleton = visit.locator('.launch-skeleton')
                    self.assertTrue(skeleton.is_visible())
                    self.assertEqual(visit.locator('#launch-screen img,#launch-screen picture,#launch-screen h1').count(), 0)
                    self.assertEqual(visit.locator('link[rel="apple-touch-startup-image"]').count(), 4)
                    self.assertFalse(visit.locator('.launch-state').is_visible())
                    before = skeleton.bounding_box()
                    self.assertGreaterEqual(before['x'], 0)
                    self.assertLessEqual(before['x'] + before['width'], width)
                    self.assertEqual(skeleton.get_attribute('aria-hidden'), 'true')
                    self.assertEqual(skeleton.locator('> div').first.evaluate("element => getComputedStyle(element,'::after').animationName"), 'none')
                    capture = Image.open(BytesIO(visit.screenshot(path=str(SCREENSHOTS / f'skeleton-{width}-{height}.png'), timeout=10000))).convert('RGB')
                    self.assertIsNotNone(ImageChops.difference(capture, Image.new('RGB', capture.size, '#faf9fc')).getbbox())
                    visit.evaluate('document.fonts.ready')
                    self.assertEqual(skeleton.bounding_box(), before)
                    visit.set_viewport_size({'width':width,'height':height - 62})
                    self.assertEqual(skeleton.bounding_box(), before)
                    self.assertEqual(visit.locator('#launch-status').text_content(), '')
                    visit.evaluate('globalThis.releaseLaunch()')
                    visit.locator('#launch-screen').wait_for(state='hidden')
                    self.assertTrue(visit.locator('#cloud-login-form').is_visible())
                finally:
                    context.close()

    def test_install_metadata_refreshes_stale_name_and_works_offline(self):
        context = self.browser.new_context(viewport={'width':402,'height':874}, reduced_motion='reduce')
        try:
            context.add_init_script("sessionStorage.setItem('cristina.login-prompt.v1','shown');")
            visit = context.new_page()
            visit.goto(URL)
            visit.locator('#launch-screen').wait_for(state='hidden')
            visit.evaluate('navigator.serviceWorker.ready.then(() => true)')
            visit.reload()
            visit.wait_for_function('!!navigator.serviceWorker.controller')
            before = visit.evaluate("localStorage.getItem('cristina.diary.preview.v1')")
            result = visit.evaluate("""async () => {
                const manifestURL = document.querySelector('link[rel="manifest"]').href;
                const cacheName = (await caches.keys()).find(key => key.startsWith('cri-shell-0.11.0-'));
                const cache = await caches.open(cacheName);
                await cache.put(manifestURL, new Response(JSON.stringify({name:'Cri',short_name:'Cri'}), {headers:{'Content-Type':'application/manifest+json'}}));
                const old = await (await cache.match(manifestURL)).json();
                const current = await (await fetch(manifestURL)).json();
                return {old:old.name, current, manifestURL, appleTitle:document.querySelector('meta[name="apple-mobile-web-app-title"]').content};
            }""")
            self.assertEqual(result['old'], 'Cri')
            self.assertEqual(result['current']['name'], "cristina's fitness")
            self.assertEqual(result['current']['short_name'], "cristina's fitness")
            self.assertEqual(result['appleTitle'], "cristina's fitness")
            self.assertEqual(result['current']['id'], './')
            self.assertEqual(result['current']['start_url'], './')
            self.assertEqual(result['current']['scope'], './')
            context.set_offline(True)
            offline = visit.evaluate('async url => (await fetch(url)).json()', result['manifestURL'])
            self.assertEqual(offline, result['current'])
            cached = visit.evaluate("""async () => {
                const sources = [...document.querySelectorAll('link[rel="apple-touch-startup-image"],link[rel="apple-touch-icon"]')].map(link=>link.href);
                return await Promise.all(sources.map(async source => (await fetch(source)).ok));
            }""")
            self.assertEqual(cached, [True] * 5)
            self.assertEqual(visit.evaluate("localStorage.getItem('cristina.diary.preview.v1')"), before)
        finally:
            context.close()

    def test_launch_transition_has_no_overlapping_screens(self):
        for language in ['es', 'en']:
            for standalone, width in [(False, 320), (True, 402), (True, 440)]:
                with self.subTest(language=language, standalone=standalone, width=width):
                    context = self.browser.new_context(viewport={'width':width,'height':874}, reduced_motion='no-preference', service_workers='block', user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')
                    try:
                        context.add_init_script(f"localStorage.setItem('cristina.language.v1', '{language}'); Object.defineProperty(navigator, 'standalone', {{get:() => {str(standalone).lower()}}});")
                        context.add_init_script("""(() => {
                            globalThis.launchFrames = [];
                            function sample() {
                                const screen = document.querySelector('#launch-screen');
                                if (!screen) { requestAnimationFrame(sample); return; }
                                const visible = selector => {
                                    const element = document.querySelector(selector);
                                    return !!element && element.checkVisibility({visibilityProperty:true, opacityProperty:true});
                                };
                                const title = document.querySelector('.launch-skeleton');
                                const bounds = title.getBoundingClientRect();
                                launchFrames.push({launch:visible('#launch-screen'), entry:visible('#entry-screen'), app:visible('.app-shell'), opacity:Number(getComputedStyle(screen).opacity), count:document.querySelectorAll('#launch-screen').length, clipped:bounds.left < 0 || bounds.right > innerWidth || title.scrollWidth > title.clientWidth});
                                if (!screen.hidden) requestAnimationFrame(sample);
                            }
                            requestAnimationFrame(sample);
                        })();""")
                        visit = context.new_page()
                        for reload in [False, True]:
                            if reload:
                                visit.reload()
                            else:
                                visit.goto(URL)
                            visit.locator('#launch-screen').wait_for(state='hidden')
                            visit.wait_for_function('launchFrames.some(frame => !frame.launch)')
                            frames = visit.evaluate('launchFrames')
                            self.assertTrue(any(frame['launch'] and 0 < frame['opacity'] < 1 for frame in frames))
                            self.assertFalse(any(frame['launch'] and (frame['entry'] or frame['app'] or frame['clipped']) for frame in frames))
                            self.assertTrue(all(frame['count'] == 1 for frame in frames))
                            self.assertTrue(visit.locator('#entry-screen').is_visible())
                            self.assertEqual(visit.locator('#launch-screen img,#launch-screen picture,#launch-screen h1').count(), 0)
                            self.assertEqual(visit.locator('.mobile-brand').text_content(), 'cristina.')
                            self.assertEqual(visit.locator('.brand > span:last-child').evaluate('element => element.firstChild.textContent'), 'cristina.')
                    finally:
                        context.close()

    def test_first_open_install_and_loading(self):
        for standalone in [False, True]:
            context = self.browser.new_context(viewport={'width':402,'height':874}, reduced_motion='reduce', service_workers='block', user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')
            try:
                if standalone:
                    context.add_init_script("Object.defineProperty(navigator, 'standalone', {get:() => true});")
                visit = context.new_page()
                if standalone:
                    visit.clock.install()
                pending = []
                visit.route('**/app.js', lambda route: pending.append(route), times=1)
                visit.goto(URL, wait_until='commit')
                visit.locator('#launch-screen').wait_for()
                self.assertTrue(visit.locator('.launch-skeleton').is_visible())
                self.assertEqual(visit.locator('#launch-screen img,#launch-screen picture,#launch-screen h1').count(), 0)
                self.assertTrue(visit.locator('.app-shell').evaluate('element => element.inert'))
                if self.browser.browser_type.name != 'webkit':
                    visit.screenshot(path=str(SCREENSHOTS / f'launch-{standalone}-402.png'))
                self.assertEqual(len(pending), 1)
                if standalone:
                    visit.wait_for_function('!!globalThis.criLaunch')
                    visit.clock.fast_forward(31000)
                    self.assertTrue(visit.locator('#launch-retry').is_visible())
                    self.assertIn('Comprueba tu conexión', visit.locator('#launch-status').inner_text())
                pending[0].continue_()
                visit.locator('#launch-screen').wait_for(state='hidden')
                visit.locator('#entry-screen').wait_for()
                self.assertEqual(visit.locator('.entry-brand h1').inner_text(), 'Bienvenida, Cristina' if standalone else "cristina's fitness")
                self.assertFalse(visit.locator('#launch-screen').is_visible())
                self.assertTrue(visit.locator('.app-shell').evaluate('element => element.inert'))
                self.assertEqual(visit.locator('#cloud-login-form').count(), 1 if standalone else 0)
                self.assertEqual(visit.locator('.install-guide').count(), 0 if standalone else 1)
                if not standalone:
                    self.assertEqual(visit.locator('.install-guide li').count(), 3)
                for width, height in [(320,740),(402,874),(1440,960)]:
                    visit.set_viewport_size({'width':width,'height':height})
                    self.assertFalse(visit.evaluate('document.documentElement.scrollWidth > innerWidth'))
                    visit.screenshot(path=str(SCREENSHOTS / f'entry-{standalone}-{width}.png'))
                state = visit.evaluate("async () => (await import('./store.js')).loadStore()")
                self.assertEqual((state['demo'], len(state['activities']), len(state['routines']), len(state['rewardAwards']), len(state['rewards'])), (False,0,0,0,14))
                manifest = visit.request.get(URL + 'manifest.webmanifest').json()
                self.assertEqual(len(manifest['icons']), 2)
                for asset in manifest['icons']:
                    dimensions = visit.evaluate("async source => { const image = new Image(); image.src = source; await image.decode(); return [image.naturalWidth,image.naturalHeight]; }", asset['src'])
                    expected = int(asset['sizes'].split('x')[0])
                    self.assertEqual(dimensions, [expected, expected])
                version = visit.evaluate("async () => (await import('./store.js')).VERSION")
                self.assertEqual(visit.locator('link[rel="apple-touch-icon"]').get_attribute('href'), f'apple-touch-icon.png?v={version}')
                self.assertEqual(visit.locator('link[rel="apple-touch-startup-image"]').count(), 4)
                self.assertEqual(visit.get_by_role('button', name='Cerrar', exact=True).count(), 0)
                visit.keyboard.press('Escape')
                self.assertTrue(visit.locator('#entry-screen').is_visible())
                self.assertEqual(visit.locator('.routine-card,.activity-row').count(), 0)
                visit.reload()
                visit.locator('#launch-screen').wait_for(state='hidden')
                self.assertFalse(visit.locator('#sheet').is_visible())
                self.assertTrue(visit.locator('#entry-screen').is_visible())
            finally:
                context.close()


if __name__ == '__main__':
    unittest.main(verbosity=2)