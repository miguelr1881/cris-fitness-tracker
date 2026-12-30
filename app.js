import { t, getLanguage, setLanguage, locale, weekdays, languageControl } from './i18n.js';
import { VERSION, STORAGE_KEY, TYPES, SPORT_ICONS, saveSport, sportKey, dateKey, parseDate, shiftDate, periodRange, summarize, loadStore, saveStore, upsertActivity, emptyStore, validateStore, safeUrl, startWorkout } from './store.js';
import { unlockRewards } from './rewards.js';
import { createTraining } from './training.js';
import { createRewards } from './reward-ui.js';
import { createCloud } from './cloud.js';
import { CHALLENGE_GOALS, challengeDay, updateChallenge } from './store.js';

const main = document.querySelector('#main');
const sheet = document.querySelector('#sheet');
const sheetBody = document.querySelector('#sheet-body');
let number = new Intl.NumberFormat(locale());
let today = dateKey();
let data;
let cloud = null;
let blocked = false;
try { data = loadStore(); } catch { blocked = true; data = emptyStore(); }
const views = ['diary', 'routines', 'progress', 'challenge'];
let view = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'diary';
let challengeWeek = null;
let selectedDate = today;
let calendarAnchor = today;
let expandedCalendar = false;
let period = 'month';
let progressAnchor = today;
let filter = 'all';
let activityDraft = null;
let routineDraft = null;
let pendingImport = null;
let pendingExternalData = null;
let toastTimeout;
let undoAction = null;
let modalOpener = null;
let sheetDirty = false;
let shareBlob = null;
let shareFormat = 'summary';
let showingWorkout = false;
let audioContext = null;
let previousAudioType = null;
const activeTones = new Set();
const timerKey = 'cristina.diary.timer.v1';
let timer = { mode: 'rest', duration: data.settings.rest, remaining: data.settings.rest, elapsed: 0, running: false, startedAt: null, endsAt: null, finished: false };
try {
  const stored = JSON.parse(sessionStorage.getItem(timerKey) || 'null');
  if (stored && ['rest', 'exercise', 'stopwatch'].includes(stored.mode) && Number.isFinite(stored.duration) && stored.duration >= 1 && stored.duration <= 7200 && Number.isFinite(stored.remaining) && Number.isFinite(stored.elapsed) && typeof stored.running === 'boolean' && (!stored.running || (Number.isFinite(stored.startedAt) && Number.isFinite(stored.endsAt)))) timer = stored;
} catch {}

function escape(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

const sportPaths = {
  zumba: 'M14 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 6l4 4 5-1 5 2 4-5M12 9l-2 6-6 6m6-6 6 1 2 5M18 2v2m3-1-1 1',
  spinning: 'M3 21h6m6 0h6M6 21l3-14m-3 0h6m-3 3 8 5 1 6M11 15l5-9h5m-5 0-1-3m5 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM9 14l-2 3H5',
  padel: 'M5 21l5-5-2-2-5 5zM8 14C2 5 15-2 20 5s-3 15-10 11M12 7h.1M15 6h.1M18 8h.1M14 10h.1M11 11h.1M16 13h.1',
  tennis: 'M3 21l6-6M7 17l1-6m-1 6 6-1M10 14C4 8 15-2 20 4S16 20 10 14ZM10 8l6 6m-4-9 7 7m-9 0 8-8m-5 11 7-7',
  football: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7l5 4-2 5H9l-2-5zM12 7V2m5 9 5-1M7 11l-5-1m7 6-3 4m9-4 3 4',
  pilates: 'M2 20h20M7 14a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm1 1 5 2 6-12m-7 12 9-7M8 13h6',
  skating: 'M5 3h7l1 7 6 2q3 1 2 5H4zM5 7h7m-1 3h3m-1 3h3M9 20a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm10 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  badminton: 'M5 13 9 2l5 1 1 5 5 1 2 5-11 5zM5 13a4.3 4.3 0 0 0 6 6M7 15l8-7m-6 9 11-8',
  running: 'M18 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM5 10l4-4 5 2 3 4h4m-7-4-4 6 5 2 2 6M9 16l-3 4H2',
  boxing: 'M7 17h11v5H7zM7 17l-4-6q-1-4 3-4l2 3V5q0-3 4-3h4q5 0 5 5v4l-3 6M8 10l3 2',
  basketball: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM5 5l14 14M5 19 19 5M2 10q10 1 12 12M10 2q1 10 12 12',
};

function icon(name, className = '') {
  if (name === 'sushi') return '<svg aria-hidden="true" class="lucide" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><ellipse cx="12" cy="8" rx="9" ry="5"/><ellipse cx="12" cy="8" rx="3" ry="1.6"/><path d="M3 8v8a9 5 0 0 0 18 0V8"/></svg>';
  if (Object.hasOwn(sportPaths, name)) return `<svg aria-hidden="true" class="lucide" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${sportPaths[name]}"/></svg>`;
  return t`<i data-lucide="${name}"${className ? t` class="${className}"` : ''} aria-hidden="true"></i>`;
}

function icons() {
  globalThis.lucide?.createIcons({ attrs: { 'aria-hidden': 'true' } });
  document.querySelectorAll('.navigation svg[data-lucide]').forEach(symbol => symbol.removeAttribute('data-lucide'));
}
function formatDate(key, options) { return parseDate(key).toLocaleDateString(locale(), options); }
function monthLabel(key) { return formatDate(key, { month: 'long', year: 'numeric' }); }
function dayLabel(key) { return key === today ? t('Hoy') : formatDate(key, { weekday: 'long', day: 'numeric', month: 'short' }); }
function minutesLabel(value) { return value === null ? '' : t`${number.format(value)} min`; }
function nullable(value) { return String(value ?? '').trim() === '' ? null : Number(value); }

function commit(next) {
  try {
    if (globalThis.criLaunch?.locked) throw new Error(t('Inicia sesión para guardar en tu diario.'));
    if (blocked) throw new Error(t('El almacenamiento necesita recuperarse antes de guardar.'));
    if (pendingExternalData) throw new Error(t('Hay cambios de otra pestaña. Conserva tus notas y cierra esta edición antes de continuar.'));
    if (cloud?.loading) throw new Error(t('Espera a que termine la conexión de cuenta.'));
    data = saveStore(next, cloud?.storage || localStorage);
    return true;
  } catch (error) {
    toast(error instanceof DOMException ? t('No se pudo guardar. Conserva un respaldo antes de cerrar.') : error.message);
    return false;
  }
}

function clearUndo() {
  if (!undoAction) return;
  clearTimeout(toastTimeout);
  undoAction = null;
  document.querySelector('#toast').hidden = true;
}

function toast(message, undo = null) {
  message = t(message);
  clearTimeout(toastTimeout);
  undoAction = undo;
  const element = document.querySelector('#toast');
  element.innerHTML = t`<span>${escape(message)}</span>${undo ? t('<button data-action="undo">Deshacer</button>') : ''}`;
  element.hidden = false;
  toastTimeout = setTimeout(() => { element.hidden = true; undoAction = null; }, undo ? 12000 : 4500);
}

function heading(title, eyebrow, subtitle, button = 'activity') {
  const buttons = {
    activity: t`<button class="primary-button" data-action="new-activity" aria-label="Registrar actividad" title="Registrar actividad">${icon('plus')}<span>Registrar actividad</span></button>`,
    routine: t`<button class="primary-button" data-action="new-routine" aria-label="Nueva rutina" title="Nueva rutina">${icon('plus')}<span>Nueva rutina</span></button>`,
    share: t`<button class="secondary-button" data-action="share" aria-label="Compartir resumen" title="Compartir resumen">${icon('share-2')}<span>Compartir</span></button>`,
    challenge: t`<button class="secondary-button" data-action="challenge-edit" aria-label="Editar metas" title="Editar metas">${icon('pencil')}<span>Editar</span></button>`,
  };
  return t`<div class="page-heading"><div><p class="eyebrow">${escape(eyebrow)}</p><h1>${title}</h1><p class="subtitle">${escape(subtitle)}</p></div>${buttons[button]}</div>`;
}

function render() {
  if (blocked) {
    main.innerHTML = t`<section class="fatal"><h1>Tu diario está a salvo aquí.</h1><p>No pudimos leer el guardado local. No lo hemos reemplazado.</p><button class="secondary-button" data-action="raw-backup">${icon('download')}Rescatar archivo local</button><p class="muted-copy">Guarda el archivo antes de pedir ayuda para recuperarlo.</p></section>`;
    icons();
    return;
  }
  const hideChallenge = data.settings.hideChallenge === true;
  document.querySelector('[data-nav="challenge"]').hidden = hideChallenge;
  if (hideChallenge && view === 'challenge') {
    view = 'diary';
    challengeWeek = null;
    history.replaceState(null, '', '#diary');
    scrollTo({ top:0, behavior:'instant' });
  }
  document.querySelectorAll('[data-nav]').forEach(button => {
    const active = button.dataset.nav === view;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  document.querySelector('#data-label').textContent = data.demo ? t('Vista previa · datos de ejemplo') : t('Guardado local · sin conexión a la nube');
  document.querySelector('#app-version').textContent = t`v${VERSION}`;
  const content = { diary:diaryView, routines:routinesView, progress:progressView, challenge:challengeView };
  main.innerHTML = t`<div>${showingWorkout && data.activeWorkout ? training.view() : content[view]()}</div>`;
  const resume = data.activeWorkout && !showingWorkout ? t`<button class="resume-session" data-action="resume-workout">${icon('play')}<span>${escape(data.activeWorkout.title)}<small>Sesión en curso</small></span>${icon('arrow-right')}</button>` : '';
  if (resume) main.insertAdjacentHTML('afterbegin', resume);
  document.title = t`cristina\x27s fitness · ${{ diary:t('Mi diario'), routines:t('Mis rutinas'), progress:t('Mi progreso'), challenge:t('Reto diario') }[view]}`;
  icons();
  updateTimer();
  cloud?.renderStatus();
}

function activityRow(activity, showDate = false) {
  const type = TYPES[activity.type] || data.sports.find(sport => sport.id === activity.type);
  const details = [showDate ? formatDate(activity.date, { day: 'numeric', month: 'short' }) : null, minutesLabel(activity.minutes), activity.meters !== null ? t`${number.format(activity.meters)} m` : null].filter(Boolean).join(' · ');
  return t`<button class="activity-row" data-action="${activity.workout ? 'view-session' : 'edit-activity'}" data-id="${escape(activity.id)}" aria-label="Editar ${escape(activity.title || t(type.label))} del ${escape(activity.date)}">
    <span class="activity-symbol ${type.color || 'other'}">${icon(type.icon)}</span>
    <span class="activity-description"><strong>${escape(activity.title || t(type.label))}</strong>${details || !type.id ? `<small>${escape(details || t(type.label))}</small>` : ''}${activity.notes && !showDate ? t`<p>${escape(activity.notes.slice(0, 90))}</p>` : ''}</span>
    <span class="activity-value">${activity.calories === null ? '—' : number.format(activity.calories)}<small>${activity.calories === null ? t('sin kcal') : t('kcal totales')}</small></span>${icon('chevron-right', 'activity-chevron')}
  </button>`;
}

function calendarView() {
  const anchor = parseDate(calendarAnchor);
  let start;
  let count;
  if (expandedCalendar) {
    const first = dateKey(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    start = shiftDate(first, -((parseDate(first).getDay() + 6) % 7));
    const monthDays = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
    count = Math.ceil((((parseDate(first).getDay() + 6) % 7) + monthDays) / 7) * 7;
  } else {
    const monday = periodRange('week', calendarAnchor).start;
    start = shiftDate(monday, -7);
    count = 14;
  }
  const cells = Array.from({ length: count }, (_, index) => {
    const key = shiftDate(start, index);
    const entries = data.activities.filter(activity => activity.date === key);
    const colors = [...new Set(entries.map(activity => activity.type))].slice(0, 3);
    return t`<button class="calendar-day ${key === selectedDate ? 'selected' : ''} ${key === today ? 'today' : ''} ${expandedCalendar && parseDate(key).getMonth() !== anchor.getMonth() ? 'outside' : ''}" data-action="select-day" data-date="${key}" aria-pressed="${key === selectedDate}" aria-label="${escape(formatDate(key, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${entries.length} actividades" ${key === today ? 'aria-current="date"' : ''}><span>${parseDate(key).getDate()}</span><span class="day-dots">${colors.map(type => t`<span class="day-dot ${type}"></span>`).join('')}</span></button>`;
  }).join('');
  return t`<section class="calendar-section" aria-label="Calendario de actividades"><div class="section-top"><h2 class="calendar-title">${escape(monthLabel(calendarAnchor))}</h2><div class="calendar-controls"><button class="icon-button" data-action="calendar-prev" aria-label="Periodo anterior" title="Periodo anterior">${icon('chevron-left')}</button><button class="icon-button" data-action="calendar-next" aria-label="Periodo siguiente" title="Periodo siguiente">${icon('chevron-right')}</button></div></div><div class="weekdays" aria-hidden="true">${weekdays().map(label => t`<span>${label}</span>`).join('')}</div><div class="calendar-grid">${cells}</div><div class="calendar-bottom"><span>${expandedCalendar ? t('CALENDARIO MENSUAL') : t('DOS SEMANAS')}</span><button class="text-button" data-action="toggle-calendar" aria-expanded="${expandedCalendar}">${expandedCalendar ? t('Ver menos') : t('Ver mes')}${icon(expandedCalendar ? 'chevron-up' : 'chevron-down')}</button></div></section>`;
}

function dayView() {
  const entries = data.activities.filter(activity => activity.date === selectedDate);
  return t`<section class="day-section" aria-label="Actividades del día"><div class="section-top"><h2 class="day-title">${escape(dayLabel(selectedDate))}</h2><span class="count-label">${entries.length ? t`${entries.length} ${entries.length === 1 ? t('actividad') : t('actividades')}` : t('Sin actividades')}</span></div><div class="activity-list">${entries.length ? entries.map(activity => activityRow(activity)).join('') : t`<div class="empty-state">${icon('sun')}<h3>Sin actividades</h3><p>${selectedDate > today ? t('Fecha futura') : ''}</p><button class="text-button" data-action="new-activity">${icon('plus')}Registrar actividad</button></div>`}</div></section>`;
}

function diaryView() {
  const weekly = summarize(data, 'week', selectedDate);
  const weekStart = periodRange('week', selectedDate).start;
  const days = Array.from({ length: 7 }, (_, index) => {
    const key = shiftDate(weekStart, index);
    const daily = data.activities.filter(activity => activity.date === key);
    const segments = [...Object.keys(TYPES), ...new Set(daily.filter(entry => !TYPES[entry.type]).map(entry => entry.type))].map(type => ({ type,
      calories: daily.filter(activity => activity.type === type).reduce((sum, activity) => sum + (activity.calories ?? 0), 0),
    })).filter(segment => segment.calories > 0);
    const calories = segments.reduce((sum, segment) => sum + segment.calories, 0);
    return { key, calories, segments, hasActivity: daily.length > 0 };
  });
  const maximum = Math.max(1, ...days.map(day => day.calories));
  return t`${heading(t('Mi diario'), formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' }), '')}
    <div class="dashboard-grid"><div>${calendarView()}${dayView()}<p class="quick-title">REGISTRAR</p><div class="quick-actions">${Object.entries(TYPES).map(([key, type]) => t`<button class="quick-action" data-action="new-activity" data-type="${key}">${icon(type.icon)}<span>${escape(t(type.label))}</span></button>`).join('')}</div>
    ${data.settings.hideSports ? '' : t`<button class="other-access" data-action="sports">${icon('circle-plus')}Otras actividades</button>`}<p class="daily-note">Cristina · Diario de actividad</p></div>
    <aside class="diary-aside"><section class="week-summary"><h3 class="aside-heading">${selectedDate >= periodRange('week', today).start && selectedDate <= periodRange('week', today).end ? t('Tu semana') : t('Esa semana')}${icon('sprout')}</h3><div class="week-layout"><div><p class="weekly-number">${weekly.sessions}<span>${weekly.sessions === 1 ? t('actividad') : t('actividades')}</span></p><div class="summary-mini"><div><strong>${number.format(weekly.calories)}</strong><small>kcal${weekly.missingCalories ? t(' registradas*') : t(' totales')}</small></div><div><strong>${weekly.days}</strong><small>días activos</small></div></div></div><div class="bars" role="group" aria-label="Calorías registradas por día">${days.map((day, index) => t`
      <button type="button" class="bar-column" data-action="open-bar-day" data-bar-date="${day.key}" ${day.hasActivity ? '' : 'disabled'} aria-pressed="${day.key === selectedDate}" aria-label="${escape(formatDate(day.key, {weekday:'long', day:'numeric', month:'long'}))}: ${day.hasActivity ? t`${day.calories} kcal` : t('Sin actividades')}" title="${escape(day.key)}: ${day.calories} kcal">
        <span class="bar-track">${day.segments.map(segment => t`<span class="bar-fill ${segment.type}" style="height:${segment.calories / maximum * 100}%" title="${escape(TYPES[segment.type] ? t(TYPES[segment.type].label) : data.sports.find(sport => sport.id === segment.type).label)}: ${segment.calories} kcal"></span>`).join('')}</span>
        <span>${weekdays()[index]}</span>
      </button>`).join('')}</div></div>${weekly.missingCalories ? t('<p class="muted-copy">* Hay actividades sin calorías registradas.</p>') : ''}</section></aside></div>`;
}

function routinesView() {
  return t`${heading(t('Mis rutinas'), t('GIMNASIO'), '', 'routine')}<div class="routine-grid">${data.routines.length ? data.routines.map((routine, index) => t`<button class="routine-card" data-action="open-routine" data-id="${escape(routine.id)}"><span class="activity-symbol ${index % 2 ? 'lilac' : 'sage'}">${icon(index % 2 ? 'sprout' : 'dumbbell')}</span><h2>${escape(routine.name)}</h2><footer><span>${routine.exercises.length} ejercicios</span>${icon('arrow-up-right')}</footer></button>`).join('') : t`<div class="empty-state">${icon('layers-2')}<h3>Sin rutinas</h3><button class="text-button" data-action="new-routine">${icon('plus')}Crear rutina</button></div>`}</div><div class="routine-banner">${icon('heart-pulse')}<div><h3>Cardio</h3><p>Caminata, bicicleta o carrera.</p></div><button class="text-button" data-action="new-activity" data-type="cardio">Registrar${icon('arrow-right')}</button></div>`;
}

function progressTitle() {
  if (period === 'year') return String(parseDate(progressAnchor).getFullYear());
  if (period === 'month') return monthLabel(progressAnchor);
  const range = periodRange('week', progressAnchor);
  return t`${formatDate(range.start, { day: 'numeric', month: 'short' })} – ${formatDate(range.end, { day: 'numeric', month: 'short' })}`;
}

function challengeAnalysis(date) {
  const first = data.challenge?.plans[0].from || date;
  const current = periodRange('week', date).start;
  const start = challengeWeek && challengeWeek < current && shiftDate(challengeWeek, 6) >= first ? challengeWeek : current;
  const days = Array.from({ length:7 }, (_, index) => {
    const key = shiftDate(start, index);
    return { key, done:key >= first && key <= date ? challengeDay(data, key).done : null };
  });
  const tracked = days.filter(day => day.done);
  const total = tracked.length * Object.keys(CHALLENGE_GOALS).length;
  const completed = tracked.reduce((sum, day) => sum + day.done.length, 0);
  const shortDate = key => formatDate(key, { day:'numeric', month:'short' });
  return t`<section class="challenge-analysis" data-week="${start}">
    <div class="section-top"><h2>Mi constancia</h2><strong>${total ? Math.round(100 * completed / total) : 0}%</strong></div>
    <div class="challenge-period"><button class="icon-button" data-action="challenge-week" data-shift="-7" aria-label="Semana anterior" ${start <= first ? 'disabled' : ''}>${icon('chevron-left')}</button>
      <span>${shortDate(start)} – ${shortDate(days[6].key)}</span>
      <button class="icon-button" data-action="challenge-week" data-shift="7" aria-label="Semana siguiente" ${start === current ? 'disabled' : ''}>${icon('chevron-right')}</button></div>
    <table><thead><tr><th scope="col">${completed}/${total}</th>${days.map((day, index) => `<th scope="col" ${day.key === date ? 'aria-current="date"' : ''}>${weekdays()[index]}<small>${parseDate(day.key).getDate()}</small></th>`).join('')}</tr></thead>
    <tbody>${Object.entries(CHALLENGE_GOALS).map(([key, goal]) => `<tr class="goal-${key}"><th scope="row">${t(goal.label)}</th>${days.map(day => {
      const checked = day.done?.includes(key);
      return `<td><span class="${checked ? 'met' : day.done ? 'miss' : 'outside'}" aria-label="${checked ? t('Cumplida') : day.done ? t('Sin marcar') : t('Sin seguimiento')}">${checked ? icon('check') : day.done ? '' : '–'}</span></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></section>`;
}

function challengeCount(done) {
  const total = Object.keys(CHALLENGE_GOALS).length;
  return t`${icon(done.length === total ? 'sparkles' : 'heart')}<strong>${done.length}/${total}</strong> ${t('metas de hoy')}`;
}

function challengeView() {
  const date = dateKey();
  const { targets, done } = challengeDay(data, date);
  const goals = Object.entries(CHALLENGE_GOALS);
  return t`<div class="challenge" data-day="${date}">
    ${heading(t('Reto diario'), formatDate(date, {weekday:'long', day:'numeric', month:'long'}), '', 'challenge')}
    <div class="challenge-today"><div role="status">${challengeCount(done)}</div>
      <div class="challenge-meter" aria-hidden="true">${goals.map(([key]) => `<span class="goal-${key} ${done.includes(key) ? 'filled' : ''}"></span>`).join('')}</div>
    </div>
    <div class="challenge-list">${goals.map(([key, goal]) => `<button class="challenge-task goal-${key}" data-action="challenge-toggle" data-goal="${key}" aria-pressed="${done.includes(key)}">
      <span class="challenge-symbol">${icon(goal.icon)}</span><span>${t(goal.label)}</span>
      <small>${number.format(targets[key])} ${t(goal.unit)}</small><span class="challenge-check">${icon('check')}</span></button>`).join('')}</div>
    ${challengeAnalysis(date)}</div>`;
}

function editChallenge() {
  const { targets } = challengeDay(data, dateKey());
  openSheet(t('Editar metas'), t`<form id="challenge-form"><div class="sheet-content">
    ${Object.entries(CHALLENGE_GOALS).map(([key, goal]) => `<label class="goal-${key}"><span class="challenge-symbol">${icon(goal.icon)}</span>${t(goal.label)}
      <input required name="${key}" type="number" inputmode="${goal.step === 1 ? 'numeric' : 'decimal'}" min="${goal.step}" max="${goal.max}" step="${goal.step}" value="${targets[key]}"><small>${t(goal.unit)}</small></label>`).join('')}
    </div><footer class="sheet-footer"><button type="submit" class="primary-button">${icon('check')}Guardar desde hoy</button></footer></form>`, '', t('Reto diario'));
}

function refreshDay() {
  const current = dateKey();
  if (current === today) return;
  if (selectedDate === today) selectedDate = current;
  if (calendarAnchor === today) calendarAnchor = current;
  if (progressAnchor === today) progressAnchor = current;
  today = current;
  challengeWeek = null;
  const draftDate = sheetBody.querySelector('#activity-form [name=date]');
  if (draftDate) draftDate.max = current;
  if (!showingWorkout && view !== 'routines') render();
}

function progressView() {
  const summary = summarize(data, period, progressAnchor);
  const types = [...Object.entries(TYPES), ...(data.sports || []).map(sport => [sport.id, sport])];
  const labelFor = type => type.id ? escape(type.label) : t(type.label);
  if (!types.some(([key]) => key === filter)) filter = 'all';
  const visible = summary.entries.filter(activity => filter === 'all' || activity.type === filter).sort((left, right) => right.date.localeCompare(left.date));
  const breakdown = types.map(([key, type]) => {
    const count = summary.entries.filter(activity => activity.type === key).length;
    if (type.id && !count) return '';
    const unit = ['barre', 'heat'].includes(key) ? (count === 1 ? t('clase') : t('clases')) : (count === 1 ? t('sesión') : t('sesiones'));
    return t`<div class="breakdown-row"><span class="activity-symbol ${type.color || 'other'}">${icon(type.icon)}</span><span>${labelFor(type)}</span><div class="breakdown-bar"><span style="width:${summary.sessions ? count / summary.sessions * 100 : 0}%"></span></div><span>${count} ${unit}</span></div>`;
  }).join('');
  return t`${heading(t('Mi progreso'), t('RESUMEN'), '', 'share')}<div class="period-toolbar"><div class="segmented" role="group" aria-label="Periodo del resumen">${[['week', t('Semana')], ['month', t('Mes')], ['year', t('Año')]].map(([key, label]) => t`<button data-action="set-period" data-period="${key}" class="${period === key ? 'active' : ''}" aria-pressed="${period === key}">${label}</button>`).join('')}</div><div class="period-navigation"><button class="icon-button" data-action="progress-prev" aria-label="Resumen anterior" title="Resumen anterior">${icon('chevron-left')}</button><span class="period-label">${escape(progressTitle())}</span><button class="icon-button" data-action="progress-next" aria-label="Resumen siguiente" title="Resumen siguiente">${icon('chevron-right')}</button></div></div><div class="stat-grid"><div class="stat-block">${icon('calendar-check-2')}<strong>${summary.sessions}</strong><span>actividades</span></div><div class="stat-block">${icon('sun')}<strong>${summary.days}</strong><span>días activos</span></div><div class="stat-block">${icon('flame')}<strong>${number.format(summary.calories)}</strong><span>kcal ${summary.missingCalories ? t('registradas*') : t('totales')}</span></div><div class="stat-block">${icon('waves')}<strong>${number.format(summary.meters)}</strong><span>metros nadados</span></div></div>${summary.missingCalories ? t`<p class="muted-copy" style="margin-top:12px">* ${summary.missingCalories} actividades sin calorías. El total incluye solo las registradas.</p>` : ''}<div class="section-heading"><h2>Por actividad</h2><span class="count-label">${number.format(summary.minutes)} min registrados</span></div>
    <div class="breakdown">${breakdown}</div>
    <div class="section-heading"><h2>Historial</h2><label class="field" style="margin:0;max-width:145px"><span class="sr-only" hidden>Filtrar actividad</span><select id="history-filter" aria-label="Filtrar actividad" style="font-size:11px;padding:10px"><option value="all">Todas</option>${types.map(([key, type]) => t`<option value="${key}" ${filter === key ? 'selected' : ''}>${labelFor(type)}</option>`).join('')}</select></label></div><div class="history">${visible.length ? visible.map(activity => activityRow(activity, true)).join('') : t('<div class="empty-state"><h3>Sin actividades</h3><p>No hay actividades en este periodo.</p></div>')}</div>`;
}

function openSheet(title, content, footer = '', eyebrow = '') {
  if (!sheet.open) modalOpener = document.activeElement;
  sheetDirty = false;
  sheetBody.innerHTML = t`<header class="sheet-header"><div>${eyebrow ? t`<p class="eyebrow">${escape(eyebrow)}</p>` : ''}<h2 id="sheet-title">${escape(title)}</h2></div><button class="icon-button" data-action="close-sheet" aria-label="Cerrar" title="Cerrar">${icon('x')}</button></header>${content}${footer}`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  icons();
}

const discardDialog = document.querySelector('#discard-dialog');
let afterDiscard = null;

function closeSheet(force = false, continuation = null) {
  if (!force && (sheetDirty || document.querySelector('#activity-form'))) {
    if (!discardDialog.open) { afterDiscard = continuation; discardDialog.showModal(); }
    return false;
  }
  if (discardDialog.open) discardDialog.close();
  afterDiscard = null;
  sheet.close();
  sheetDirty = false;
  if (pendingExternalData) {
    data = pendingExternalData;
    pendingExternalData = null;
    render();
  }
  if (modalOpener?.isConnected) modalOpener.focus({preventScroll:true});
  queueMicrotask(showRewardNotification);
  return true;
}

function field(label, name, value, type = 'text', extra = '') {
  if (name === 'minutes') {
    const hours = value == null ? '' : Math.floor(value / 60);
    const minutes = value == null ? '' : value % 60;
    return t`<fieldset class="duration-field"><legend>Duración <small>opcional</small></legend><div class="duration-controls"><label class="field"><span>Horas</span><input name="hours" type="number" inputmode="numeric" min="0" max="24" step="1" placeholder="00" value="${hours}"></label><label class="field"><span>Minutos</span><input name="minutes" type="number" inputmode="numeric" min="0" max="59" step="1" placeholder="00" value="${minutes}"></label></div></fieldset>`;
  }
  return t`<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${escape(value ?? '')}" ${extra}></label>`;
}

function durationMinutes(fields) {
  const hours = fields.get('hours');
  const minutes = fields.get('minutes');
  return !hours && !minutes ? null : Number(hours) * 60 + Number(minutes);
}

function validateDuration() {
  const form = document.querySelector('#activity-form');
  const control = form?.elements.minutes;
  if (!control) return;
  const minutes = durationMinutes(new FormData(form));
  control.setCustomValidity(minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) ? t('Elige una duración entre 1 minuto y 24 horas.') : '');
}

function rankedSports() {
  const stats = new Map((data.sports || []).map(sport => [sport.id, { ...sport, count:0, latest:'' }]));
  for (const entry of data.activities) {
    const sport = stats.get(entry.type);
    if (!sport) continue;
    sport.count++;
    if (entry.date > sport.latest) sport.latest = entry.date;
  }
  return [...stats.values()].sort((first, second) => second.count - first.count || second.latest.localeCompare(first.latest));
}

function sportPicker() {
  const sports = rankedSports().filter(sport => sport.count);
  if (!sports.length) return openActivity('other');
  openSheet(t('Otras actividades'), t`<div class="sheet-content sport-list">${sports.map(sport => t`<div><button data-action="use-sport" data-id="${sport.id}">${icon(sport.icon)}<span>${escape(sport.label)}</span></button><button class="icon-button" data-action="rename-sport" data-id="${sport.id}" aria-label="Editar deporte" title="Editar deporte">${icon('pencil')}</button></div>`).join('')}<button class="secondary-button" data-action="new-sport">${icon('plus')}Nueva actividad</button></div>`);
}

function sportFields() {
  const last = ['volleyball', 'basketball', 'mountain', 'activity'];
  const used = rankedSports().filter(sport => sport.count && Object.hasOwn(SPORT_ICONS, sport.icon)).map(sport => sport.icon);
  const choices = [...new Set([...used, ...Object.keys(SPORT_ICONS)])].filter(key => !last.includes(key)).concat(last);
  return t`<fieldset class="sport-icons"><legend>Actividad</legend>${choices.map(key => t`<label><input type="radio" name="sportIcon" value="${key}" aria-label="${t(SPORT_ICONS[key])}" required><span>${icon(key)}${t(SPORT_ICONS[key])}</span></label>`).join('')}</fieldset>
    <div class="custom-sport-name" hidden>${field(t('Nombre de la actividad'), 'sportName', '', 'text', 'disabled required maxlength="48" autocomplete="off"')}</div>`;
}

function editSport(id) {
  const sport = data.sports.find(item => item.id === id);
  openSheet(t('Editar deporte'), t`<form id="sport-form" data-id="${id}"><div class="sheet-content">${field(t('Nombre de la actividad'), 'sportName', sport.label, 'text', 'required maxlength="48" autocomplete="off"')}<p class="form-error" role="alert"></p></div><footer class="sheet-footer"><button class="primary-button" type="submit">${icon('check')}Guardar cambios</button></footer></form>`);
}

function openActivity(type = 'barre', existing = null, routine = null) {
  if (!TYPES[existing?.type || type]) {
    const sport = data.sports?.find(item => item.id === (existing?.type || type));
    activityDraft = existing ? { ...existing, editing:true } : { id:crypto.randomUUID(), type, exercises:[], editing:false };
    const draft = activityDraft;
    openSheet(sport?.label || t('Nueva actividad'), t`<form id="activity-form"><div class="sheet-content">
      ${sport ? '' : sportFields()}
      ${field(t('Fecha'), 'date', draft.date || selectedDate, 'date', `required max="${today}"`)}
      <div class="field-row">${field(t('Calorías totales <small>opcional</small>'), 'calories', draft.calories, 'number', 'min="0" max="10000" step="1" inputmode="numeric"')}${field('', 'minutes', draft.minutes)}</div>
      <label class="field"><span>Notas <small>opcional</small></span><textarea name="notes" maxlength="4000">${escape(draft.notes)}</textarea></label><p id="form-error" class="form-error" role="alert"></p></div>
      <footer class="sheet-footer">${existing ? t`<button type="button" class="danger-button" data-action="delete-activity" aria-label="Eliminar actividad">${icon('trash-2')}</button>` : ''}<button type="submit" class="primary-button">${icon('check')}${existing ? t('Guardar cambios') : t('Guardar actividad')}</button></footer></form>`);
    return;
  }
  activityDraft = existing ? structuredClone(existing) : {
    id: crypto.randomUUID(), date: selectedDate, type, calories: null,
    minutes: ['barre', 'heat'].includes(type) ? 60 : null, meters: null, notes: '',
    title: routine?.name || '', exercises: structuredClone(routine?.exercises || []), updatedAt: new Date().toISOString(),
  };
  activityDraft.editing = Boolean(existing);
  activityForm();
}

function activityForm() {
  const draft = activityDraft;
  const fixed = ['barre', 'heat'].includes(draft.type);
  const content = t`<form id="activity-form"><div class="sheet-content"><label class="field"><span>Actividad</span><select name="type" id="activity-type">${Object.entries(TYPES).map(([key, type]) => t`<option value="${key}" ${draft.type === key ? 'selected' : ''}>${t(type.label)}</option>`).join('')}</select></label>${field(t('Fecha'), 'date', draft.date, 'date', t`required max="${today}"`)}${fixed ? t`<div class="fixed-duration">${icon('clock-3')}Una clase · 60 minutos</div>` : ''}<div class="field-row">${field(t('Calorías totales <small>opcional</small>'), 'calories', draft.calories, 'number', t('min="0" max="10000" step="1" inputmode="numeric" placeholder="—"'))}${fixed ? '' : field(t('Duración <small>min</small>'), 'minutes', draft.minutes, 'number', t('min="1" max="1440" step="1" inputmode="numeric" placeholder="—"'))}</div>${['swim', 'cardio'].includes(draft.type) ? field(t('Distancia <small>metros · opcional</small>'), 'meters', draft.meters, 'number', t('min="0" max="1000000" step="1" inputmode="numeric" placeholder="—"')) : ''}${['gym', 'cardio'].includes(draft.type) ? field(draft.type === 'cardio' ? t('Tipo de cardio') : t('Nombre de la sesión <small>opcional</small>'), 'title', draft.title, 'text', t`maxlength="150" placeholder="${draft.type === 'cardio' ? t('Caminata, bici…') : t('Mi sesión de hoy')}"`) : ''}${draft.type === 'gym' && data.routines.length ? t`<label class="field"><span>Rutina <small>opcional</small></span><select id="activity-routine"><option value="">${draft.exercises.length ? t`${draft.exercises.length} ejercicios guardados en esta sesión` : t('Sin rutina')}</option>${data.routines.map(routine => t`<option value="${escape(routine.id)}">${escape(routine.name)}</option>`).join('')}</select></label>` : ''}${draft.type === 'gym' && draft.exercises.length ? t`<div class="notice" style="margin-bottom:20px">${draft.exercises.map(exercise => t`${escape(exercise.name)} · ${exercise.sets} × ${escape(exercise.target)}`).join(t('<br>'))}</div>` : ''}<label class="field"><span>Notas <small>opcional</small></span><textarea name="notes" maxlength="4000" placeholder="Notas de la actividad">${escape(draft.notes)}</textarea></label><p id="form-error" class="form-error" role="alert"></p></div><footer class="sheet-footer">${draft.editing ? t`<button type="button" class="danger-button" data-action="delete-activity" aria-label="Eliminar actividad" title="Eliminar actividad">${icon('trash-2')}</button>` : ''}<button type="submit" class="primary-button">${icon('check')}${draft.editing ? t('Guardar cambios') : t('Guardar actividad')}</button></footer></form>`;
  openSheet(draft.editing ? t('Editar actividad') : t('Registrar actividad'), content, '', data.demo ? t('DATOS DE EJEMPLO') : t('MI DIARIO'));
  validateDuration();
  if (draft.workout) {
    document.querySelector('#activity-type').disabled = true;
    document.querySelector('#activity-routine')?.closest('label').remove();
  }
}

function readActivityForm() {
  const form = document.querySelector('#activity-form');
  if (!form) return;
  const fields = new FormData(form);
  const type = activityDraft.workout ? 'gym' : fields.get('type') || activityDraft.type;
  Object.assign(activityDraft, {
    date: fields.get('date'), type, calories: nullable(fields.get('calories')),
    minutes: ['barre', 'heat'].includes(type) ? 60 : durationMinutes(fields),
    meters: ['swim', 'cardio'].includes(type) ? nullable(fields.get('meters')) : null,
    title: fields.get('title') || '', notes: fields.get('notes') || '',
  });
}

function saveActivity(event) {
  event.preventDefault();
  readActivityForm();
  try {
    const { editing, ...activity } = activityDraft;
    if (activity.date > today) throw new Error(t('Elige hoy o un día pasado para registrar una actividad realizada.'));
    activity.updatedAt = new Date().toISOString();
    if (activity.workout) { activity.workout.date = activity.date; activity.workout.title = activity.title; }
    if (activity.type !== 'gym') activity.exercises = [];
    let next = data;
    if (!TYPES[activity.type]) {
      if (activity.type === 'other') {
        const fields = new FormData(event.target);
        const choice = fields.get('sportIcon');
        const name = choice === 'activity' ? fields.get('sportName') : t(SPORT_ICONS[choice]);
        const preset = Object.keys(SPORT_ICONS).find(key => key !== 'activity' && [SPORT_ICONS[key], t(SPORT_ICONS[key])].some(label => sportKey(label) === sportKey(name)));
        const saved = saveSport(data, name, preset || choice);
        next = saved.next;
        activity.type = saved.sport.id;
      }
      activity.title = next.sports.find(sport => sport.id === activity.type).label;
    }
    if (!commit(unlockRewards(upsertActivity(next, activity), today))) return;
    selectedDate = activity.date;
    calendarAnchor = selectedDate;
    closeSheet(true);
    render();
    toast(editing ? t('Cambios guardados en este dispositivo.') : t('Actividad guardada.'));
    showRewardNotification();
  } catch (error) { document.querySelector('#form-error').textContent = t(error.message); }
}

function deleteActivity() {
  const activity = data.activities.find(item => item.id === activityDraft.id);
  if (!activity) return;
  const next = structuredClone(data);
  next.activities = next.activities.filter(item => item.id !== activity.id);
  if (!commit(next)) return;
  closeSheet(true);
  render();
  toast(t('Actividad eliminada.'), () => { if (commit(upsertActivity(data, activity))) { render(); toast(t('Actividad restaurada.')); } });
}

function routineDetails(routine) {
  if (!routine) return;
  routineDraft = structuredClone(routine);
  openSheet(routine.name, t`<div class="sheet-content">${routine.exercises.map((exercise, index) => t`<section class="exercise-detail"><p class="eyebrow">EJERCICIO ${index + 1}</p><h3>${escape(exercise.name)}</h3><div class="exercise-meta">${exercise.sets} series · ${escape(exercise.target)}</div><p>${escape(exercise.note)}</p>${safeUrl(exercise.url) ? t`<a href="${escape(safeUrl(exercise.url))}" target="_blank" rel="noopener noreferrer">Ver referencia${icon('external-link')}</a>` : ''}</section>`).join('') || t('<p class="muted-copy">Aún no hay ejercicios.</p>')}</div>`, t`<footer class="sheet-footer"><button class="secondary-button" data-action="edit-routine" data-id="${escape(routine.id)}" aria-label="Editar rutina" title="Editar rutina">${icon('pencil')}</button><button class="primary-button" data-action="record-routine" data-id="${escape(routine.id)}">${icon('play')}${getLanguage() === 'en' ? 'Start workout' : 'Iniciar sesión'}</button></footer>`, t`${routine.exercises.length} EJERCICIOS`);
}

function newExercise() { return { id: crypto.randomUUID(), name: '', sets: 3, target: '', note: '', url: '' }; }

function appendRoutineHistory(routine) {
  const history = data.activities.filter(activity => activity.workout?.routineId === routine.id).sort((left, right) => right.date.localeCompare(left.date));
  document.querySelector('#sheet .sheet-content').insertAdjacentHTML('beforeend', t`<section class="routine-history"><h3>Historial · ${history.length} sesiones</h3>${history.map(activity => t`<button class="history-entry" data-action="view-session" data-id="${escape(activity.id)}"><strong>${escape(formatDate(activity.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</strong><small>${activity.workout.entries.flatMap(entry => entry.sets).filter(set => set.done).length} series completadas · ${escape(activity.workout.unit)}</small></button>`).join('') || t('<p class="muted-copy">Sin sesiones registradas.</p>')}</section>`);
}

function editRoutine(existing = null) {
  routineDraft = existing ? structuredClone(existing) : { id: crypto.randomUUID(), name: '', note: '', exercises: [newExercise()] };
  routineForm();
}

function routineForm() {
  const draft = routineDraft;
  openSheet(data.routines.some(routine => routine.id === draft.id) ? t('Editar mi rutina') : t('Nueva rutina'), t`<form id="routine-form"><div class="sheet-content">${field(t('Nombre'), 'name', draft.name, 'text', t('required maxlength="150" placeholder="Mi rutina de hoy"'))}<div id="exercise-fields">${draft.exercises.map((exercise, index) => t`<section class="exercise-editor"><div class="exercise-heading"><span>EJERCICIO ${index + 1}</span><div class="exercise-controls"><button type="button" class="icon-button" data-action="move-exercise" data-index="${index}" data-direction="-1" aria-label="Subir ejercicio ${index + 1}" title="Subir" ${index === 0 ? 'disabled' : ''}>${icon('arrow-up')}</button><button type="button" class="icon-button" data-action="move-exercise" data-index="${index}" data-direction="1" aria-label="Bajar ejercicio ${index + 1}" title="Bajar" ${index === draft.exercises.length - 1 ? 'disabled' : ''}>${icon('arrow-down')}</button><button type="button" class="icon-button" data-action="remove-exercise" data-index="${index}" aria-label="Quitar ejercicio ${index + 1}" title="Quitar">${icon('trash-2')}</button></div></div>${field(t('Ejercicio'), t`exercise-name-${index}`, exercise.name, 'text', t('required maxlength="150" placeholder="Nombre del ejercicio"'))}<div class="field-row">${field(t('Series'), t`exercise-sets-${index}`, exercise.sets, 'number', 'required min="1" max="30" step="1" inputmode="numeric"')}${field(t('Repeticiones o tiempo'), t`exercise-target-${index}`, exercise.target, 'text', t('maxlength="100" placeholder="12 reps o 30 s"'))}</div><label class="field"><span>Cómo lo hago <small>opcional</small></span><textarea name="exercise-note-${index}" maxlength="4000" placeholder="Mis indicaciones para recordarlo">${escape(exercise.note)}</textarea></label>${field(t('Enlace de referencia <small>opcional</small>'), t`exercise-url-${index}`, exercise.url, 'url', t('maxlength="2000" placeholder="https://…"'))}</section>`).join('')}</div><button type="button" class="text-button" data-action="add-exercise">${icon('plus')}Añadir ejercicio</button><p id="form-error" class="form-error" role="alert"></p></div><footer class="sheet-footer">${data.routines.some(routine => routine.id === draft.id) ? t`<button type="button" class="danger-button" data-action="delete-routine" aria-label="Eliminar rutina" title="Eliminar rutina">${icon('trash-2')}</button>` : ''}<button class="primary-button" type="submit">${icon('check')}Guardar rutina</button></footer></form>`);
}

function readRoutineForm() {
  const form = document.querySelector('#routine-form');
  if (!form) return;
  const fields = new FormData(form);
  routineDraft.name = fields.get('name') || '';
  routineDraft.exercises = routineDraft.exercises.map((exercise, index) => ({ id: exercise.id || crypto.randomUUID(), name: fields.get(t`exercise-name-${index}`) || '', sets: Number(fields.get(t`exercise-sets-${index}`)), target: fields.get(t`exercise-target-${index}`) || '', note: fields.get(t`exercise-note-${index}`) || '', url: fields.get(t`exercise-url-${index}`) || '' }));
}

function saveRoutine(event) {
  event.preventDefault();
  readRoutineForm();
  if (!routineDraft.exercises.length) { document.querySelector('#form-error').textContent = t('Añade al menos un ejercicio.'); return; }
  const next = structuredClone(data);
  const index = next.routines.findIndex(routine => routine.id === routineDraft.id);
  if (index < 0) next.routines.push(routineDraft); else next.routines[index] = routineDraft;
  if (!commit(next)) return;
  closeSheet(true);
  render();
  toast(t('Rutina guardada. Tus sesiones anteriores no cambian.'));
}

function settingsSheet() {
  openSheet(t('Ajustes'), t`<div class="sheet-content"><section class="settings-group"><div class="settings-row"><span>Cristina</span><span class="preview-tag">${data.demo ? t('Vista previa') : cloud?.account ? t('Cuenta') : 'Local'}</span></div><p class="muted-copy">${escape(cloud?.label || t('Solo en este dispositivo'))}</p><button class="text-button" data-action="cloud-account">${icon('cloud')}Mi cuenta</button></section><section class="settings-group"><h3>Mis preferencias</h3><div class="settings-row"><span>Unidad de peso</span><div class="segmented" role="group" aria-label="Unidad de peso">${['kg', 'lb'].map(unit => t`<button data-action="unit" data-unit="${unit}" class="${data.settings.unit === unit ? 'active' : ''}" aria-pressed="${data.settings.unit === unit}">${unit}</button>`).join('')}</div></div><div class="language-slot"></div></section><section class="settings-group"><h3>Mi respaldo</h3><p class="muted-copy">Guarda una copia en Archivos o iCloud antes de borrar los datos del navegador o cambiar de teléfono.</p><div class="settings-buttons"><button class="secondary-button" data-action="export-backup">${icon('download')}Exportar</button><button class="secondary-button" data-action="import-backup">${icon('upload')}Importar</button></div><input type="file" id="backup-file" accept="application/json,.json" hidden></section><section class="settings-group"><h3>Recompensas</h3><button class="text-button" data-action="manage-rewards">Editar recompensas</button></section><section class="settings-group"><h3>Sonido del temporizador</h3><p class="muted-copy">Audio multimedia, como en REAWAKEN.</p><button class="text-button" data-action="test-sound">${icon('volume-2')}Probar sonido</button></section>${data.demo ? t('<section class="settings-group"><h3>Datos de ejemplo</h3><button class="text-button" data-action="start-empty">Empezar mi diario vacío</button></section>') : ''}<p class="muted-copy" style="margin-top:20px">Cristina · versión ${VERSION}</p></div>`);
  sheetBody.querySelector('.language-slot').outerHTML = languageControl();
  sheetBody.querySelector('.settings-group').insertAdjacentHTML('afterend', t`
    <label class="settings-row sport-toggle"><span>Otras actividades</span><input type="checkbox" role="switch" id="show-sports" ${data.settings.hideSports ? '' : 'checked'}></label>
    <label class="settings-row sport-toggle"><span>Reto diario</span><input type="checkbox" role="switch" id="show-challenge" ${data.settings.hideChallenge === true ? '' : 'checked'}></label>`);
  if (cloud?.account) {
    const status = sheetBody.querySelector('.settings-group .muted-copy');
    status.insertAdjacentHTML('beforebegin', t`<p class="settings-email">${escape(cloud.account.email)}</p>`);
  }
  if (!globalThis.criLaunch?.installed()) {
    sheetBody.querySelector('.sheet-content').insertAdjacentHTML('beforeend', t`<button class="text-button" data-action="install-help">${icon('smartphone')}Añadir cristina\x27s fitness al inicio</button>`);
    icons();
  }
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function exportBackup() {
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), t`cristina-respaldo-${dateKey()}.json`);
  toast(t('Respaldo preparado para guardar.'));
}

async function importFile(file) {
  if (!file) return;
  if (data.activeWorkout) { toast(t('Finaliza o descarta la sesión en curso antes de restaurar un respaldo.')); return; }
  if (file.size > 15 * 1024 * 1024) { toast(t('El archivo supera el límite de 15 MB.')); return; }
  try {
    pendingImport = validateStore(JSON.parse(await file.text()));
    openSheet(t('Restaurar mi diario'), t`<div class="sheet-content"><p class="muted-copy">${escape(file.name)}</p><div class="backup-summary"><div><strong>${pendingImport.activities.length}</strong><small>actividades</small></div><div><strong>${pendingImport.routines.length}</strong><small>rutinas</small></div></div><p class="import-warning">Este respaldo reemplazará el diario local actual (${data.activities.length} actividades). No se mezclan datos ni se crean duplicados. Exporta una copia de lo actual antes de continuar.</p><button class="text-button" data-action="export-backup">${icon('download')}Guardar copia actual</button><p class="muted-copy">${pendingImport.demo ? t('El archivo contiene datos de ejemplo.') : t('El archivo contiene un diario personal.')}</p></div>`, t('<footer class="sheet-footer"><button class="secondary-button" data-action="close-sheet">Cancelar</button><button class="primary-button" data-action="confirm-import">Restaurar respaldo</button></footer>'));
  } catch (error) { toast(error instanceof SyntaxError ? t('No se pudo leer el archivo JSON. No se cambió nada.') : error.message); }
}

function persistTimer() {
  try { sessionStorage.setItem(timerKey, JSON.stringify(timer)); } catch {}
}

function stopSound() {
  for (const oscillator of activeTones) { try { oscillator.stop(); } catch {} }
  activeTones.clear();
  restoreAudio();
}

function restoreAudio() {
  if (previousAudioType === null) return;
  try { navigator.audioSession.type = previousAudioType; } catch {}
  previousAudioType = null;
}

async function prepareSound() {
  try {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    if (navigator.audioSession) {
      if (previousAudioType === null) previousAudioType = navigator.audioSession.type;
      navigator.audioSession.type = 'playback';
    }
    if (!audioContext || audioContext.state === 'closed') audioContext = new Context();
    if (audioContext.state !== 'running') await audioContext.resume();
  } catch { restoreAudio(); }
}

function playSound() {
  if (audioContext?.state !== 'running') { restoreAudio(); return; }
  try {
    for (let tone = 0; tone < 3; tone++) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const at = audioContext.currentTime + tone * .65;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, at);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(.06, at + .02);
      gain.gain.exponentialRampToValueAtTime(.001, at + .45);
      gain.gain.linearRampToValueAtTime(0, at + .5);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      activeTones.add(oscillator);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); if (activeTones.delete(oscillator) && !activeTones.size) restoreAudio(); };
      oscillator.start(at);
      oscillator.stop(at + .5);
    }
  } catch { stopSound(); }
}

function timerValue() {
  if (timer.mode === 'stopwatch') return timer.running ? timer.elapsed + Math.floor((Date.now() - timer.startedAt) / 1000) : timer.elapsed;
  return timer.running ? Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)) : timer.remaining;
}

function timeLabel(seconds) {
  const hours = Math.floor(seconds / 3600);
  return t`${hours ? t`${String(hours).padStart(2, '0')}:` : ''}${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function timerSheet() {
  if (!data.activeWorkout) return;
  openSheet(t('Temporizador'), t`<div class="sheet-content"><div class="segmented" role="group" aria-label="Modo de temporizador">${[['rest', t('Temporizador')], ['stopwatch', t('Cronómetro')]].map(([mode, label]) => t`<button class="${timer.mode === mode ? 'active' : ''}" data-action="timer-mode" data-mode="${mode}" aria-pressed="${timer.mode === mode}">${label}</button>`).join('')}</div><div class="timer-display" id="timer-display">${timeLabel(timerValue())}</div><p class="timer-label" id="timer-label">${timer.running ? t('En curso') : timer.finished ? t('Tiempo completado.') : t('Listo')}</p><div class="timer-actions"><button class="secondary-button" data-action="timer-reset" aria-label="Reiniciar temporizador" title="Reiniciar">${icon('rotate-ccw')}</button><button class="primary-button" data-action="timer-toggle" id="timer-toggle">${icon(timer.running ? 'pause' : 'play')}${timer.running ? t('Pausar') : t('Iniciar')}</button></div>${timer.mode !== 'stopwatch' ? t`<div class="timer-presets">${[30, 45, 60, 90].map(seconds => t`<button class="${timer.duration === seconds ? 'active' : ''}" data-action="timer-preset" data-seconds="${seconds}">${seconds} s</button>`).join('')}</div><form id="timer-custom-form"><div class="field-row" style="align-items:end">${field(t('Otro tiempo <small>segundos</small>'), 'seconds', timer.duration, 'number', 'required min="1" max="7200" step="1" inputmode="numeric"')}<button type="submit" class="secondary-button" style="margin-bottom:20px">Aplicar</button></div></form>` : ''}</div>`);
  updateTimer();
}

function updateTimer() {
  const value = timerValue();
  if (timer.running && timer.mode !== 'stopwatch' && value === 0) {
    timer.running = false;
    timer.remaining = 0;
    timer.finished = true;
    persistTimer();
    playSound();
    toast(timer.mode === 'rest' ? t('Descanso completado.') : t('Tiempo completado.'));
    if (sheet.open && document.querySelector('#timer-display')) timerSheet();
  }
  const display = document.querySelector('#timer-display');
  if (display) display.textContent = timeLabel(value);
  document.querySelector('#timer-chip-time').textContent = timeLabel(value);
  document.querySelector('#timer-chip').hidden = !timer.running || !showingWorkout || !data.activeWorkout;
}

function setTimerDuration(seconds, remember = true) {
  stopSound();
  timer.duration = seconds;
  timer.remaining = seconds;
  timer.running = false;
  timer.finished = false;
  persistTimer();
  if (timer.mode === 'rest' && remember) {
    const next = structuredClone(data);
    next.settings.rest = seconds;
    commit(next);
  }
  timerSheet();
}

async function shareSheet() {
  shareFormat = 'summary';
  openSheet(t('Compartir resumen'), t`<div class="sheet-content">
    <div class="segmented share-formats" role="group" aria-label="Formato de exportación">
      <button type="button" data-action="share-format" data-format="summary" class="active" aria-pressed="true">${icon('chart-no-axes-combined')}Resumen</button>
      <button type="button" data-action="share-format" data-format="calendar" aria-pressed="false">${icon('calendar-days')}Calendario anual</button>
    </div>
    <canvas id="share-canvas" class="share-preview" width="1080" height="1920" aria-label="Imagen de mi resumen" role="img"></canvas>
    <p class="image-size">Instagram Story · 1080 × 1920 px</p></div>`, t`<footer class="sheet-footer"><button class="secondary-button" data-action="download-share" aria-label="Guardar imagen" title="Guardar imagen">${icon('download')}</button><button class="primary-button" data-action="native-share">${icon('share-2')}Compartir imagen</button></footer>`);
  await drawShareImage('summary');
}

async function drawShareImage(format) {
  shareFormat = format;
  shareBlob = null;
  const canvas = document.querySelector('#share-canvas');
  if (!canvas) return;
  const isCalendar = format === 'calendar';
  canvas.width = 1080;
  canvas.height = isCalendar ? 1440 : 1920;
  canvas.setAttribute('aria-label', t(isCalendar ? 'Calendario anual de mi actividad' : 'Imagen de mi resumen'));
  document.querySelector('.image-size').textContent = isCalendar ? t('Calendario anual · 1080 × 1440 px') : 'Instagram Story · 1080 × 1920 px';
  document.querySelectorAll('[data-action="share-format"]').forEach(button => {
    const active = button.dataset.format === format;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  await document.fonts.ready;
  const context = canvas.getContext('2d');
  if (isCalendar) {
    drawYearCalendar(context, parseDate(progressAnchor).getFullYear());
    shareBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    return;
  }
  const summary = summarize(data, period, progressAnchor);
  context.fillStyle = '#faf8fc'; context.fillRect(0, 0, 1080, 1920);
  context.translate(0, 200);
  context.fillStyle = '#eee5f5'; context.fillRect(0, 0, 1080, 15);
  context.fillStyle = '#79618e'; context.font = '52px Georgia'; context.fillText('Cristina', 90, 145);
  context.fillStyle = '#998ca5'; context.font = '20px Manrope'; context.fillText(progressTitle().toUpperCase(), 90, 222);
  context.fillStyle = '#352e3d'; context.font = '86px Georgia'; context.fillText(t('Mi actividad.'), 90, 368);
  context.fillStyle = '#84778d'; context.font = '27px Manrope'; context.fillText(t('Resumen de actividad'), 93, 428);
  context.strokeStyle = '#ded5e6'; context.beginPath(); context.moveTo(90, 493); context.lineTo(990, 493); context.stroke();
  const cells = [[summary.sessions, t('actividades'), 90, 645], [summary.days, t('días activos'), 600, 645], [number.format(summary.calories), summary.missingCalories ? t('kcal registradas*') : t('kcal totales'), 90, 850], [number.format(summary.meters), t('metros nadados'), 600, 850]];
  for (const [value, label, left, top] of cells) {
    context.fillStyle = '#705286'; context.font = '78px Georgia'; context.fillText(String(value), left, top, 380);
    context.fillStyle = '#897e91'; context.font = '24px Manrope'; context.fillText(label, left, top + 47);
  }
  context.strokeStyle = '#ded5e6'; context.beginPath(); context.moveTo(90, 985); context.lineTo(990, 985); context.stroke();
  context.fillStyle = '#8a779c'; context.font = 'italic 37px Georgia'; context.fillText(t('Cristina · Diario de actividad'), 90, 1080, 900);
  context.fillStyle = '#a295aa'; context.font = '20px Manrope';
  context.fillText(data.demo ? t('VISTA PREVIA · DATOS DE EJEMPLO') : t('MI DIARIO DE MOVIMIENTO'), 90, 1230);
  if (summary.missingCalories) context.fillText(t('* Hay actividades sin calorías registradas.'), 90, 1280);
  shareBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

function drawYearCalendar(context, year) {
  const width = 1080;
  const height = 1440;
  const monthNames = Array.from({ length: 12 }, (_, month) => new Intl.DateTimeFormat(locale(), { month: 'long' }).format(new Date(year, month, 1)));
  const weekdaysShort = getLanguage() === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const typeColors = {
    barre: '#ad92c4',
    swim: '#87adbe',
    gym: '#91a889',
    heat: '#cd9ba8',
    flex: '#78aaa3',
    cardio: '#cbb089',
    other: '#bd82a5',
  };
  const activityLegend = [...Object.entries(TYPES), ['other', { label: 'Otras actividades' }]];
  const activitiesByDay = new Map();
  for (const activity of data.activities) {
    if (parseDate(activity.date).getFullYear() !== year) continue;
    if (!activitiesByDay.has(activity.date)) activitiesByDay.set(activity.date, []);
    activitiesByDay.get(activity.date).push(activity.type);
  }
  const activeDays = activitiesByDay.size;
  const sessions = [...activitiesByDay.values()].reduce((sum, entries) => sum + entries.length, 0);
  context.fillStyle = '#faf8fc'; context.fillRect(0, 0, width, height);
  context.fillStyle = '#79618e'; context.font = '54px Georgia'; context.textAlign = 'center';
  context.fillText(t`Mi año en movimiento · ${year}`, width / 2, 90);
  context.fillStyle = '#998ca5'; context.font = '21px Manrope';
  context.fillText(t`${activeDays} días activos · ${sessions} actividades`, width / 2, 132);

  const marginX = 54;
  const gapX = 18;
  const cardWidth = (width - marginX * 2 - gapX * 2) / 3;
  const cardHeight = 250;
  const gapY = 18;
  const startY = 168;
  for (let month = 0; month < 12; month++) {
    const column = month % 3;
    const row = Math.floor(month / 3);
    const left = marginX + column * (cardWidth + gapX);
    const top = startY + row * (cardHeight + gapY);
    context.fillStyle = '#fff';
    context.strokeStyle = '#eae3ef';
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(left, top, cardWidth, cardHeight, 20);
    context.fill();
    context.stroke();

    context.fillStyle = '#705286'; context.font = 'italic 26px Georgia'; context.textAlign = 'left';
    context.fillText(monthNames[month], left + 25, top + 38);
    context.fillStyle = '#a295aa'; context.font = '13px Manrope'; context.textAlign = 'center';
    const cellSize = 24;
    const cellGap = 5;
    const gridWidth = 7 * cellSize + 6 * cellGap;
    const gridLeft = left + (cardWidth - gridWidth) / 2;
    weekdaysShort.forEach((day, index) => context.fillText(day, gridLeft + index * (cellSize + cellGap) + cellSize / 2, top + 67));

    const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const index = firstOffset + day - 1;
      const x = gridLeft + (index % 7) * (cellSize + cellGap);
      const y = top + 79 + Math.floor(index / 7) * (cellSize + cellGap);
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const types = activitiesByDay.get(key) || [];
      const uniqueTypes = [...new Set(types)].slice(0, 3);
      context.fillStyle = '#f1eef3';
      context.beginPath();
      context.roundRect(x, y, cellSize, cellSize, 5);
      context.fill();
      if (uniqueTypes.length) {
        context.save();
        context.beginPath();
        context.roundRect(x, y, cellSize, cellSize, 5);
        context.clip();
        const stripeHeight = cellSize / uniqueTypes.length;
        uniqueTypes.forEach((type, stripe) => {
          context.fillStyle = typeColors[type] || typeColors.other;
          context.fillRect(x, y + stripe * stripeHeight, cellSize, stripeHeight + 1);
        });
        context.restore();
      }
    }
  }
  activityLegend.forEach(([type, activity], index) => {
    const left = 30 + index * 146;
    context.fillStyle = typeColors[type] || typeColors.other;
    context.beginPath();
    context.roundRect(left, 1270, 17, 17, 4);
    context.fill();
    context.fillStyle = '#7c7785';
    context.font = '12px Manrope';
    context.textAlign = 'left';
    context.fillText(t(activity.label), left + 24, 1284, 118);
  });
  context.textAlign = 'center';
  context.fillStyle = '#8a779c'; context.font = 'italic 25px Georgia';
  context.fillText(t('Cristina · Diario de actividad'), width / 2, 1370);
  context.fillStyle = '#a295aa'; context.font = '16px Manrope';
  context.fillText(data.demo ? t('VISTA PREVIA · DATOS DE EJEMPLO') : t('MI DIARIO DE MOVIMIENTO'), width / 2, 1405);
}

function selectDay(button) {
  const date = button.dataset.date;
  if (selectedDate === date) return;
  const week = periodRange('week', selectedDate);
  selectedDate = date;
  const previous = main.querySelector('.calendar-day.selected');
  previous?.classList.remove('selected');
  previous?.setAttribute('aria-pressed', 'false');
  button.classList.add('selected');
  button.setAttribute('aria-pressed', 'true');
  main.querySelector('.day-section').outerHTML = dayView();
  if (date < week.start || date > week.end) {
    const updated = document.createElement('template');
    updated.innerHTML = diaryView();
    main.querySelector('.week-summary').replaceWith(updated.content.querySelector('.week-summary'));
  } else {
    main.querySelectorAll('.bar-column').forEach(bar => bar.setAttribute('aria-pressed', String(bar.dataset.barDate === date)));
  }
  icons();
}

let barScroll = null;

function finishBarScroll() {
  if (!barScroll) return;
  clearTimeout(barScroll.timeout);
  barScroll.spacer.remove();
  barScroll = null;
}

function openBarDay(date) {
  finishBarScroll();
  const start = scrollY;
  const previousHeight = main.querySelector('.day-section').offsetHeight;
  const selector = `.calendar-day[data-date="${date}"]`;
  if (!main.querySelector(selector)) {
    calendarAnchor = date;
    refreshCalendarGrid();
  }
  const day = main.querySelector(selector);
  selectDay(day);
  const section = main.querySelector('.day-section');
  const spacer = document.createElement('div');
  spacer.style.height = `${previousHeight}px`;
  section.append(spacer);
  const naturalHeight = section.offsetHeight - previousHeight;
  const extra = Math.max(0, previousHeight - naturalHeight);
  spacer.style.height = `${extra}px`;
  const title = main.querySelector('.day-title');
  const top = title.getBoundingClientRect().top;
  const inset = parseFloat(getComputedStyle(title).scrollMarginTop) || 16;
  const bottom = matchMedia('(max-width:700px)').matches ? document.querySelector('.sidebar').getBoundingClientRect().top : innerHeight;
  const visible = top >= inset && top + 100 <= bottom;
  const target = Math.max(0, Math.min(visible ? start : start + top - inset, document.documentElement.scrollHeight - innerHeight - extra));
  if (Math.abs(target - start) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    spacer.remove();
    scrollTo({top:target, behavior:'instant'});
    return;
  }
  barScroll = { start, target, spacer, extra, timeout:setTimeout(finishBarScroll, 1200) };
  scrollTo({top:target, behavior:'smooth'});
}

function moveCalendar(direction) {
  if (expandedCalendar) {
    const date = parseDate(calendarAnchor);
    calendarAnchor = dateKey(new Date(date.getFullYear(), date.getMonth() + direction, 1));
  } else calendarAnchor = shiftDate(calendarAnchor, direction * 14);
  refreshCalendarGrid();
}

function refreshCalendarGrid() {
  const updated = document.createElement('template');
  updated.innerHTML = calendarView();
  main.querySelector('.calendar-title').textContent = updated.content.querySelector('.calendar-title').textContent;
  main.querySelector('.calendar-grid').replaceWith(updated.content.querySelector('.calendar-grid'));
}

function moveProgress(direction) {
  const date = parseDate(progressAnchor);
  progressAnchor = period === 'week' ? shiftDate(progressAnchor, direction * 7) : period === 'month' ? dateKey(new Date(date.getFullYear(), date.getMonth() + direction, 1)) : dateKey(new Date(date.getFullYear() + direction, 0, 1));
  render();
}

function bindAdaptiveNavigation() {
  const bar = document.querySelector('.sidebar');
  const mobile = matchMedia('(max-width:700px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const position = () => Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
  let viewportWidth = innerWidth;
  let previous = position();
  let travel = 0;
  let frame = 0;
  let pressing = false;
  const reset = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    bar.classList.remove('nav-compact');
    previous = position();
    travel = 0;
  };
  const update = () => {
    frame = 0;
    const current = position();
    if (barScroll) {
      const { start, target, spacer, extra } = barScroll;
      previous = current;
      travel = 0;
      if (Math.abs(current - target) < 1) finishBarScroll();
      else if (extra && mobile.matches) spacer.style.height = `${Math.ceil(extra * (current - target) / (start - target))}px`;
      return;
    }
    if (!mobile.matches || reduced.matches || sheet.open || document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea,select') || bar.querySelector(':focus-visible')) { reset(); return; }
    const delta = current - previous;
    previous = current;
    if (pressing) { travel = 0; return; }
    if (current <= 24) { reset(); return; }
    if (Math.abs(delta) < 1) return;
    travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
    if (travel > 28 && current > 96) { bar.classList.add('nav-compact'); travel = 0; }
    else if (travel < -14) { bar.classList.remove('nav-compact'); travel = 0; }
  };
  addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, {passive:true});
  addEventListener('resize', () => {
    if (innerWidth !== viewportWidth) {
      viewportWidth = innerWidth;
      reset();
    } else {
      previous = position();
      travel = 0;
    }
  }, {passive:true});
  mobile.addEventListener('change', reset);
  for (const event of ['pointerdown', 'wheel', 'keydown', 'touchmove']) {
    addEventListener(event, finishBarScroll, {passive:true});
  }
  reduced.addEventListener('change', reset);
  bar.addEventListener('pointerdown', () => { pressing = true; });
  const release = () => {
    if (!pressing) return;
    pressing = false;
    if (position() <= 24 && bar.classList.contains('nav-compact')) reset();
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  bar.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) reset(); });
  new MutationObserver(() => { if (sheet.open) reset(); }).observe(sheet, {attributes:true, attributeFilter:['open']});
  return reset;
}

const settleNavigation = bindAdaptiveNavigation();

function navigate(next) {
  if (sheet.open && !closeSheet(false, () => navigate(next))) return;
  challengeWeek = null;
  showingWorkout = false;
  view = next;
  history.replaceState(null, '', t`#${view}`);
  render();
  scrollTo({ top: 0, behavior: 'instant' });
  settleNavigation();
}

document.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.nav) {
    if (button.dataset.nav !== view || showingWorkout) navigate(button.dataset.nav);
    return;
  }
  const action = button.dataset.action;
  if (!action) return;
  if (action === 'challenge-edit') return editChallenge();
  if (action === 'challenge-toggle') {
    const date = dateKey();
    if (button.closest('.challenge').dataset.day !== date) return refreshDay();
    const key = button.dataset.goal;
    if (commit(updateChallenge(data, date, key))) {
      challengeWeek = null;
      const checked = data.challenge.days[date].includes(key);
      button.setAttribute('aria-pressed', String(checked));
      main.querySelector(`.challenge-meter .goal-${key}`).classList.toggle('filled', checked);
      main.querySelector('.challenge-today [role="status"]').innerHTML = challengeCount(data.challenge.days[date]);
      main.querySelector('.challenge-analysis').outerHTML = challengeAnalysis(date);
      icons();
      cloud?.renderStatus();
    }
    return;
  }
  if (action === 'challenge-week') {
    const section = button.closest('.challenge-analysis');
    challengeWeek = shiftDate(section.dataset.week, Number(button.dataset.shift));
    section.outerHTML = challengeAnalysis(dateKey());
    icons();
    return;
  }
  if (await training.action(action, button)) return;
  if (await rewardsUI.action(action, button)) return;
  if (await cloud.action(action, button)) return;
  switch (action) {
    case 'settings': settingsSheet(); break;
    case 'language': {
      try {
        setLanguage(button.dataset.language);
        globalThis.criLaunch?.refreshUpdates();
        number = new Intl.NumberFormat(locale());
        render();
        settingsSheet();
        sheetBody.querySelector(`[data-language="${getLanguage()}"]`).focus();
      } catch { toast(t('No se pudo guardar el idioma.')); }
      break;
    }
    case 'close-sheet': closeSheet(); break;
    case 'install-help': openSheet(t('cristina\x27s fitness en tu inicio'), t`<div class="sheet-content">${globalThis.criLaunch?.guide(icon) || t('<p>cristina\x27s fitness ya está instalada.</p>')}</div>`); break;
    case 'install-app': void globalThis.criLaunch?.install(); break;
    case 'discard-stay': discardDialog.close(); afterDiscard = null; break;
    case 'discard-leave': { const continuation = afterDiscard; closeSheet(true); continuation?.(); break; }
    case 'select-day': selectDay(button); break;
    case 'open-bar-day': if (!button.disabled) openBarDay(button.dataset.barDate); break;
    case 'calendar-prev': moveCalendar(-1); break;
    case 'calendar-next': moveCalendar(1); break;
    case 'toggle-calendar': expandedCalendar = !expandedCalendar; render(); break;
    case 'sports': sportPicker(); break;
    case 'new-sport': openActivity('other'); break;
    case 'use-sport': openActivity(button.dataset.id); break;
    case 'rename-sport': editSport(button.dataset.id); break;
    case 'new-activity': openActivity(button.dataset.type || 'barre'); break;
    case 'edit-activity': openActivity(null, data.activities.find(activity => activity.id === button.dataset.id)); break;
    case 'delete-activity': deleteActivity(); break;
    case 'show-progress': navigate('progress'); break;
    case 'set-period': period = button.dataset.period; render(); break;
    case 'progress-prev': moveProgress(-1); break;
    case 'progress-next': moveProgress(1); break;
    case 'new-routine': editRoutine(); break;
    case 'open-routine': { const routine = data.routines.find(item => item.id === button.dataset.id); routineDetails(routine); appendRoutineHistory(routine); break; }
    case 'edit-routine': editRoutine(data.routines.find(routine => routine.id === button.dataset.id)); break;
    case 'record-routine': {
      if (data.activeWorkout) { closeSheet(true); showingWorkout = true; render(); break; }
      const routine = data.routines.find(item => item.id === button.dataset.id);
      if (!routine?.exercises.length) { toast(t('Añade ejercicios a la rutina primero.')); break; }
      const next = structuredClone(data);
      next.activeWorkout = startWorkout(data, routine);
      if (commit(next)) { closeSheet(true); showingWorkout = true; view = 'routines'; render(); }
      break;
    }
    case 'add-exercise': readRoutineForm(); if (routineDraft.exercises.length >= 100) { toast(t('Máximo 100 ejercicios por rutina.')); break; } routineDraft.exercises.push(newExercise()); routineForm(); sheetDirty = true; document.querySelectorAll('.exercise-editor').item(routineDraft.exercises.length - 1)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); break;
    case 'remove-exercise': readRoutineForm(); routineDraft.exercises.splice(Number(button.dataset.index), 1); routineForm(); sheetDirty = true; break;
    case 'move-exercise': {
      readRoutineForm();
      const index = Number(button.dataset.index);
      const target = index + Number(button.dataset.direction);
      if (target >= 0 && target < routineDraft.exercises.length) [routineDraft.exercises[index], routineDraft.exercises[target]] = [routineDraft.exercises[target], routineDraft.exercises[index]];
      routineForm(); sheetDirty = true; break;
    }
    case 'delete-routine': {
      const routine = data.routines.find(item => item.id === routineDraft.id);
      const next = structuredClone(data);
      next.routines = next.routines.filter(item => item.id !== routine.id);
      if (!commit(next)) break;
      closeSheet(true); render();
      toast(t('Rutina eliminada. Las sesiones se conservan.'), () => { const restored = structuredClone(data); restored.routines.push(routine); if (commit(restored)) { render(); toast(t('Rutina restaurada.')); } });
      break;
    }
    case 'unit': { const next = structuredClone(data); next.settings.unit = button.dataset.unit; if (commit(next)) settingsSheet(); break; }
    case 'export-backup': exportBackup(); break;
    case 'import-backup': document.querySelector('#backup-file')?.click(); break;
    case 'confirm-import': if (pendingImport && commit(pendingImport)) { pendingImport = null; closeSheet(true); render(); toast(t('Respaldo restaurado, sin duplicados.')); } break;
    case 'start-empty': openSheet(t('Empezar un diario vacío'), t('<div class="sheet-content"><p class="muted-copy">Se quitarán los datos de ejemplo y cualquier cambio que hayas hecho en esta vista previa. Tus preferencias se conservan.</p><button class="text-button" data-action="export-backup">Guardar una copia antes</button></div>'), t('<footer class="sheet-footer"><button class="secondary-button" data-action="close-sheet">Cancelar</button><button class="primary-button" data-action="confirm-empty">Empezar vacío</button></footer>')); break;
    case 'confirm-empty': if (data.activeWorkout) { toast(t('Finaliza o descarta la sesión antes de vaciar el diario.')); break; } if (commit(emptyStore(data.settings))) { closeSheet(true); navigate('diary'); toast(t('Diario vacío creado.')); } break;
    case 'undo': { const undo = undoAction; undoAction = null; if (undo) undo(); break; }
    case 'raw-backup': { try { download(new Blob([localStorage.getItem(STORAGE_KEY) || ''], { type: 'application/json' }), 'cristina-recuperacion-local.json'); } catch { toast(t('El navegador no permite leer el almacenamiento.')); } break; }
    case 'timer': if (!data.activeWorkout || !showingWorkout) break; if (sheetDirty && !confirm(t('¿Descartar los cambios y abrir el temporizador?'))) break; timerSheet(); break;
    case 'timer-mode': stopSound(); timer = { ...timer, mode: button.dataset.mode, running: false, elapsed: 0, remaining: timer.duration, finished: false }; persistTimer(); timerSheet(); break;
    case 'timer-preset': setTimerDuration(Number(button.dataset.seconds)); break;
    case 'timer-reset': stopSound(); timer.running = false; timer.remaining = timer.duration; timer.elapsed = 0; timer.finished = false; persistTimer(); timerSheet(); break;
    case 'timer-toggle': {
      if (timer.running) {
        if (timer.mode === 'stopwatch') timer.elapsed = timerValue(); else timer.remaining = timerValue();
        timer.running = false; stopSound();
      } else {
        if (timer.mode !== 'stopwatch') { if (timer.remaining === 0) timer.remaining = timer.duration; void prepareSound(); }
        timer.startedAt = Date.now(); timer.endsAt = Date.now() + timer.remaining * 1000; timer.running = true; timer.finished = false;
      }
      persistTimer(); timerSheet(); break;
    }
    case 'test-sound': stopSound(); await prepareSound(); playSound(); break;
    case 'share': shareBlob = null; await shareSheet(); break;
    case 'share-format': await drawShareImage(button.dataset.format === 'calendar' ? 'calendar' : 'summary'); break;
    case 'download-share': if (shareBlob) download(shareBlob, shareFormat === 'calendar' ? `cristina-calendario-${parseDate(progressAnchor).getFullYear()}.png` : t`cristina-${period}-${progressAnchor}.png`); else toast(t('La imagen aún se está preparando.')); break;
    case 'native-share': {
      if (!shareBlob) { toast(t('La imagen aún se está preparando.')); break; }
      const file = new File([shareBlob], shareFormat === 'calendar' ? `cristina-calendario-${parseDate(progressAnchor).getFullYear()}.png` : t`cristina-${progressAnchor}.png`, { type: 'image/png' });
      try {
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: t(shareFormat === 'calendar' ? 'Mi año en movimiento' : 'Mi resumen') });
        else { download(shareBlob, file.name); toast(t('Imagen preparada para guardar y compartir.')); }
      } catch (error) { if (error.name !== 'AbortError') toast(t('No se pudo compartir. Puedes guardar la imagen.')); }
      break;
    }
  }
});

document.addEventListener('submit', event => {
  if (event.target.id === 'challenge-form') {
    event.preventDefault();
    const targets = Object.fromEntries(Object.keys(CHALLENGE_GOALS).map(key => [key, event.target.elements.namedItem(key).valueAsNumber]));
    if (commit(updateChallenge(data, dateKey(), targets))) {
      challengeWeek = null;
      closeSheet(true);
      render();
      toast(t('Metas actualizadas desde hoy.'));
    }
    return;
  }
  if (training.submit(event) || rewardsUI.submit(event) || cloud.submit(event)) return;
  if (event.target.id === 'sport-form') {
    event.preventDefault();
    const fields = new FormData(event.target);
    try {
      const sport = data.sports.find(item => item.id === event.target.dataset.id);
      const saved = saveSport(data, fields.get('sportName'), sport.icon, sport.id);
      if (commit(saved.next)) { closeSheet(true); render(); }
    } catch (error) { event.target.querySelector('.form-error').textContent = t(error.message); }
  }
  if (event.target.id === 'activity-form') saveActivity(event);
  else if (event.target.id === 'routine-form') saveRoutine(event);
  else if (event.target.id === 'timer-custom-form') { event.preventDefault(); const seconds = Number(new FormData(event.target).get('seconds')); if (Number.isInteger(seconds) && seconds >= 1 && seconds <= 7200) setTimerDuration(seconds); }
});

document.addEventListener('change', event => {
  if (training.change(event)) return;
  if (event.target.id === 'show-sports' || event.target.id === 'show-challenge') {
    sheetDirty = false;
    const preference = event.target.id === 'show-challenge' ? 'hideChallenge' : 'hideSports';
    const next = structuredClone(data);
    next.settings[preference] = !event.target.checked;
    if (commit(next)) render();
    event.target.checked = !data.settings[preference];
  }
  if (event.target.name === 'sportIcon') {
    const input = event.target.form.elements.sportName;
    input.disabled = event.target.value !== 'activity';
    input.closest('.custom-sport-name').hidden = input.disabled;
    if (!input.disabled) input.focus();
  }
  if (event.target.matches('#activity-form [name="hours"], #activity-form [name="minutes"]')) validateDuration();
  if (event.target.id === 'activity-type') {
    const before = activityDraft.type;
    readActivityForm();
    if (['barre', 'heat'].includes(before) && !['barre', 'heat'].includes(activityDraft.type)) activityDraft.minutes = null;
    activityForm(); sheetDirty = true;
  } else if (event.target.id === 'activity-routine' && event.target.value) {
    const routine = data.routines.find(item => item.id === event.target.value);
    readActivityForm(); activityDraft.exercises = structuredClone(routine.exercises); activityDraft.title = routine.name; activityForm(); sheetDirty = true;
  } else if (event.target.id === 'history-filter') { filter = event.target.value; render(); }
  else if (event.target.id === 'backup-file') { void importFile(event.target.files[0]); event.target.value = ''; }
});

document.addEventListener('input', event => {
  if (event.target.matches('[data-workout-input]')) training.change(event);
  if (event.target.matches('#activity-form [name="hours"], #activity-form [name="minutes"]')) validateDuration();
});
discardDialog.addEventListener('cancel', event => { event.preventDefault(); discardDialog.close(); afterDiscard = null; });
sheet.addEventListener('input', event => { if (event.target.closest('form:not(#timer-custom-form)')) sheetDirty = true; });
sheet.addEventListener('change', event => { if (event.target.closest('form:not(#timer-custom-form)')) sheetDirty = true; });
sheet.addEventListener('cancel', event => { event.preventDefault(); closeSheet(); });
let backdropPressed = false;
const outsideSheet = event => {
  const bounds = sheet.getBoundingClientRect();
  return event.target === sheet && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom);
};
sheet.addEventListener('pointerdown', event => { backdropPressed = event.button === 0 && outsideSheet(event); });
sheet.addEventListener('pointercancel', () => { backdropPressed = false; });
sheet.addEventListener('close', () => { backdropPressed = false; });
sheet.addEventListener('click', event => { const dismiss = backdropPressed && outsideSheet(event); backdropPressed = false; if (dismiss) closeSheet(); });
addEventListener('hashchange', () => { const next = location.hash.slice(1); if (views.includes(next)) navigate(next); });
addEventListener('storage', event => {
  if (event.key !== (cloud?.key() || STORAGE_KEY) || !event.newValue) return;
  try {
    const decoded = JSON.parse(event.newValue);
    const incoming = validateStore(cloud?.account ? decoded.payload : decoded);
    if (JSON.stringify(incoming) === JSON.stringify(data)) { cloud?.renderStatus(); return; }
    if (sheet.open && (sheetDirty || sheet.querySelector('form, .reward-admin'))) {
      pendingExternalData = incoming;
      toast(t('El diario cambió en otra pestaña. Tu borrador sigue aquí; conserva tus notas antes de cerrar.'));
      return;
    }
    clearUndo();
    data = incoming;
    if (sheet.open) { toast(t('El diario cambió en otra pestaña. Cierra y vuelve a abrir antes de editar.')); closeSheet(true); }
    render();
  } catch { toast(t('No se pudo leer un cambio de otra pestaña.')); }
});
addEventListener('beforeunload', event => { if (sheetDirty || (sheet.open && document.querySelector('#activity-form'))) { event.preventDefault(); event.returnValue = ''; } });
function scheduleDayChange() {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  setTimeout(() => { refreshDay(); scheduleDayChange(); }, Math.max(100, midnight.getTime() - Date.now()));
}
scheduleDayChange();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { updateTimer(); refreshDay(); } });
addEventListener('pageshow', refreshDay);
setInterval(updateTimer, 200);
function stopWorkoutTimer() {
  stopSound(); timer.running = false; timer.remaining = timer.duration; timer.elapsed = 0; timer.finished = false; persistTimer();
}

function showRewardNotification() {
  if (sheet.open || blocked || data.activeWorkout || globalThis.criLaunch?.locked) return;
  const award = data.rewardAwards.find(item => !item.seen);
  if (!award) return;
  rewardsUI.celebrate(award);
}

const training = createTraining({ getData: () => data, commit, escape, icon, icons, openSheet, closeSheet, render, toast,
  setShowing: value => { showingWorkout = value; }, isShowing: () => showingWorkout,
  stopTimer: stopWorkoutTimer, notifyRewards: showRewardNotification,
  openTimer: seconds => { if (seconds) { timer.mode = 'rest'; setTimerDuration(seconds, false); } else timerSheet(); },
  openActivity,
});
function returnToRewards(manage) {
  if ((sheetDirty || pendingExternalData) && !closeSheet(false, manage)) return;
  manage();
}

const rewardsUI = createRewards({ getData: () => data, commit, escape, icon, icons, openSheet, returnToRewards, render, toast, download });
cloud = createCloud({ getData: () => data, escape, icon, icons, openSheet, closeSheet, toast, download, goDiary: () => navigate('diary'),
  canSwitch: () => !sheet.open && !data.activeWorkout && !timer.running && !blocked,
  apply: incoming => { clearUndo(); data = incoming; showingWorkout = false; pendingExternalData = null; stopWorkoutTimer(); render(); },
});
if (!data.activeWorkout) stopWorkoutTimer();
globalThis.criLaunch?.updates(() => !blocked && !sheet.open && !sheetDirty && !document.querySelector('dialog[open]') && !data.activeWorkout && !timer.running && !cloud?.loading && !pendingExternalData && !undoAction && !globalThis.criLaunch?.locked);
if (!blocked) {
  const earned = unlockRewards(data, today);
  if (earned.rewardAwards.length > data.rewardAwards.length) commit(earned);
}
render();
void Promise.allSettled([globalThis.criLaunch?.installOnly() ? Promise.resolve() : cloud.start()]).then(async () => {
  if (globalThis.criLaunch?.installOnly()) { globalThis.criLaunch.tutorial(icon); icons(); }
  else if (globalThis.criLaunch?.installed() && !cloud.account) await cloud.action('cloud-account');
  await globalThis.criLaunch?.finish();
  if (globalThis.criLaunch?.locked) return;
  if (!cloud.account && !blocked && !sheet.open && !data.activeWorkout && !timer.running && globalThis.criLaunch?.shouldAskLogin()) void cloud.action('cloud-account');
  else showRewardNotification();
});