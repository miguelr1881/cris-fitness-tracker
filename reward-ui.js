import { t } from './i18n.js';
import { dateKey } from './store.js';
import { DEFAULT_REWARDS, METRICS, REWARD_ICONS, copySeason, prepareSeasons, rewardCount, rewardGoal, rewardProgress, seasonBase, cumulativeGoal, unlockRewards } from './rewards.js';

export function createRewards(api) {
  const { getData, commit, escape, icon, openSheet, returnToRewards, render, toast, download } = api;
  let listPosition = null;
  let rewardDraft = null;
  let shareAward = null;
  let imageBlob = null;
  let editorOpen = false;
  let selected = 0;
  let preview = null;

  function seasonTitle(season, number) {
    return `${t('Temporada')} ${number}${season.name ? ' · ' + escape(season.name) : ''}`;
  }

  function seasonSummary(data, progress) {
    if (!data.seasons) return '';
    const {past, future} = data.seasons;
    const upcoming = future[0]?.rewards[0];
    return t`<section class="season-summary"><div><strong>${seasonTitle(data.seasons, past.length + 1)}</strong><b>${progress.done} / ${data.rewards.length}</b></div>
      <progress max="${data.rewards.length}" value="${progress.done}" aria-label="Recompensas ganadas"></progress>
      <small>${!progress.next ? t('Temporada completada') : future.length ? t('Tu progreso se acumula de una temporada a otra.') : t('El premio final requiere todos los regalos anteriores.')}</small>
      ${upcoming && progress.done === data.rewards.length - 1 ? t`<small>${t('Próxima temporada')} · ${escape(upcoming.name)} · +${escape(rewardGoal(upcoming))}</small>` : ''}</section>`;
  }

  function awardHistory(data) {
    const row = award => t`<button class="earned-reward" data-action="show-award" data-id="${escape(award.id)}"><span class="activity-symbol lilac">${icon(award.icon)}</span><span><strong>${escape(award.name)}</strong><small>${award.kind === 'welcome' ? t('Primer logro') : award.redeemed ? t('Disfrutada') : t('Pendiente de disfrutar')} · ${escape(award.earnedAt)}</small></span>${icon('chevron-right')}</button>`;
    const past = data.seasons?.past || [];
    const archived = new Set(past.flatMap(season => season.ids));
    const awards = [...data.rewardAwards].reverse();
    const current = awards.filter(item => !archived.has(item.id));
    return t`<h3 class="reward-section-label">Desbloqueadas · ${current.length}</h3>${current.map(row).join('') || t('<p class="muted-copy">Aún no hay recompensas desbloqueadas.</p>')}
      ${past.map((season, index) => t`<details class="season-history"><summary>${seasonTitle(season,index+1)} · ${season.ids.length}</summary>${awards.filter(item => season.ids.includes(item.id)).map(row).join('')}</details>`).reverse().join('')}`;
  }

  function show() {
    editorOpen = false;
    const data = getData();
    const progress = rewardProgress(data, dateKey());
    openSheet(t('Mis recompensas'), t`<div class="sheet-content rewards-content">
    ${seasonSummary(data, progress)}
    ${progress.next ? t`<section class="next-reward"><p class="eyebrow">${progress.next.kind === 'welcome' ? t('TU PRIMER LOGRO') : t('SIGUIENTE RECOMPENSA')}</p><span class="reward-emblem">${icon(progress.next.icon)}</span><h3>${escape(progress.next.name)}</h3><p class="reward-description">${escape(progress.next.description || t('Un regalo de Miguel para Cristina.'))}</p><p>${escape(rewardGoal(progress.next))}</p><div class="progress-track"><span style="width:${Math.min(100, progress.count / progress.next.days * 100)}%"></span></div><span class="reward-count">${progress.count} / ${escape(rewardGoal(progress.next))}</span></section>` : t('<p class="muted-copy">Todas las recompensas están desbloqueadas.</p>')}
    ${progress.following ? t`<section class="following-reward"><span class="activity-symbol lilac">${icon(progress.following.icon)}</span><div><p class="eyebrow">DESPUÉS</p><h3>${escape(progress.following.name)}</h3><p>${escape(rewardGoal(progress.following))}</p><span class="reward-count">${progress.followingCount} / ${progress.following.days}</span></div></section>` : ''}
    ${progress.hidden ? t`<div class="secret-rewards">${icon('lock-keyhole')}<span>${progress.hidden} sorpresas por descubrir</span></div>` : ''}
    ${awardHistory(data)}
    </div>`);
  }

  function seasonFinish(data, award) {
    if (!data.seasons || award.preview) return null;
    const {past} = data.seasons;
    const index = past.findIndex(season => season.ids.at(-1) === award.id);
    if (index < 0 && data.rewards.at(-1)?.id !== award.id) return null;
    const number = index < 0 ? past.length + 1 : index + 1;
    const count = index < 0 ? data.rewards.length : past[index].ids.length;
    return {title:t`Temporada ${number} completada`, total:t`${count} de ${count} recompensas`, next:index < 0 ? '' : t`Empieza la temporada ${number+1}`};
  }

  async function celebrate(award) {
    editorOpen = false;
    const next = structuredClone(getData());
    const saved = next.rewardAwards.find(item => item.id === award.id);
    if (saved && !saved.seen) { saved.seen = true; if (!commit(next)) return; }
    shareAward = structuredClone(award);
    const progress = award.preview ? { next: DEFAULT_REWARDS.find(reward => reward.metric === award.metric && reward.days > award.days), count: award.days } : rewardProgress({ ...next, rewardAwards: [...next.rewardAwards, award] }, dateKey());
    openSheet(award.kind === 'welcome' ? t('Tu primer logro') : t('Recompensa desbloqueada'), t`<div class="sheet-content celebration"><div class="celebration-stage"><div class="celebration-confetti" aria-hidden="true">${Array.from({length:24}, (_, index) => t`<i style="--angle:${index * 15}deg;--travel:${85 + index % 4 * 12}px;--delay:${index % 4 * 45}ms;--color:${['#b492ce','#97b9a3','#e4b58f','#c1c9e5'][index % 4]}"></i>`).join('')}</div><div class="reward-emblem">${icon(award.icon)}</div></div><p class="celebration-congrats">¡Felicidades, Cristina!</p><p class="reward-threshold">${escape(rewardGoal(award))}</p><h3>${escape(award.name)}</h3><p class="reward-description">${escape(award.description || t('Un regalo de Miguel para Cristina.'))}</p>${getData().demo || award.preview ? t('<span class="preview-tag">Celebración de ejemplo</span>') : award.kind === 'welcome' ? '' : t`<button class="text-button" data-action="redeem-reward" data-id="${escape(award.id)}">${icon(award.redeemed ? 'check-check' : 'check')}${award.redeemed ? t('Disfrutada · marcar pendiente') : t('Marcar como disfrutada')}</button>`}${progress.next ? t`<div class="celebration-next"><small>SIGUIENTE RECOMPENSA</small><strong>${escape(progress.next.name)}</strong><span>${escape(rewardGoal(progress.next))} · ${progress.count} / ${progress.next.days}</span></div>` : ''}<button class="text-button" data-action="replay-celebration">${icon('rotate-ccw')}Volver a ver</button></div>`, t`<footer class="sheet-footer celebration-actions" style="visibility:hidden"><button class="secondary-button" data-action="save-award" data-id="${escape(award.id)}">${icon('download')}Guardar foto</button><button class="primary-button" data-action="share-award" data-id="${escape(award.id)}">${icon('share-2')}Compartir</button></footer>`, '');
    const stage = document.querySelector('.celebration-stage');
    const finish = seasonFinish(next, award);
    if (finish) {
      document.querySelector('#sheet-title').textContent = finish.title;
      document.querySelector('.celebration-congrats').textContent = finish.total;
      const following = document.querySelector('.celebration-next small');
      if (following && finish.next && next.seasons.past.at(-1)?.ids.at(-1) === award.id) following.textContent = finish.next;
    }
    if (award.kind === 'welcome') {
      document.querySelector('.celebration-congrats').textContent = t('¡Felicidades!');
      document.querySelector('.celebration h3').remove();
    }
    const actions = document.querySelector('.celebration-actions');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const animation = stage.animate([{opacity:0,transform:'scale(.65)'},{opacity:1,transform:'scale(1.07)',offset:.45},{opacity:1,transform:'scale(1)'}], {duration:1500,easing:'cubic-bezier(.2,.7,.2,1)'});
      await animation.finished.catch(() => {});
    }
    if (stage.isConnected) { actions.style.visibility = 'visible'; actions.animate([{opacity:0},{opacity:1}], {duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300}); }
  }

  const listFor = data => selected ? data.seasons.future[selected-1].rewards : data.rewards;
  const seasonFor = data => selected ? data.seasons.future[selected-1] : data.seasons;
  const earnedIds = data => new Set(data.rewardAwards.map(item => item.id));

  function estimate(data, list) {
    const today = dateKey();
    const dates = data.activities.map(item => item.date).filter(date => date <= today).sort();
    if (!dates.length) return '';
    const elapsed = 1 + (Date.parse(today) - Date.parse(dates[0])) / 86400000;
    const earned = earnedIds(data);
    const base = seasonBase(data,0,today);
    let days = 0;
    for (const item of list) {
      if (earned.has(item.id)) continue;
      const remaining = selected ? item.days : cumulativeGoal(item,base).days - rewardCount(data,item,today);
      if (remaining <= 0) continue;
      const total = rewardCount(data,item,today);
      if (!total) return t('Sin datos para estimar todas las metas');
      days = Math.max(days, remaining * elapsed / total);
    }
    return days ? `${selected ? t('Duración estimada') : t('Tiempo restante estimado')}: ${Math.ceil(days/7)} ${t('semanas')}` : '';
  }

  function manage() {
    if (!editorOpen) return;
    const data = preview || getData();
    const seasons = data.seasons;
    if (!seasons || selected > seasons.future.length) selected = 0;
    const list = listFor(data);
    const earned = earnedIds(data);
    const base = seasonBase(data,selected,dateKey());
    const rows = list.map((reward,index) => {
      const locked = earned.has(reward.id);
      const final = seasons && index === list.length - 1;
      const status = locked ? t('Ganada') : final ? t('Premio final') : '';
      return t`<button class="earned-reward" ${locked || preview ? 'disabled' : `data-action="edit-reward" data-id="${escape(reward.id)}"`}>
        <span class="activity-symbol lilac">${icon(locked ? 'check' : reward.icon)}</span><span><strong>${escape(reward.name)}</strong><small>${status ? status+' · ' : ''}${selected ? '≈ ' : ''}${escape(rewardGoal(cumulativeGoal(reward,base)))}${selected ? ` (+${reward.days})` : ''}</small></span>${locked || preview ? '' : icon('chevron-right')}</button>`;
    }).join('');
    const toolbar = seasons ? t`<div class="season-picker"><select id="season-choice" aria-label="Temporada">${[seasons,...seasons.future].map((season,index) => t`<option value="${index}" ${selected === index ? 'selected' : ''}>${seasonTitle(season,seasons.past.length+index+1)}${index ? '' : ' · '+t('Actual')}</option>`).join('')}</select>
      ${preview ? '' : t`<button class="icon-button" data-action="season-options" title="Editar temporada" aria-label="Editar temporada">${icon('pencil')}</button>
      <button class="icon-button" data-action="season-copy" title="Copiar temporada" aria-label="Copiar temporada">${icon('copy')}</button>`}</div>
      <p class="muted-copy">${estimate(data,list)}</p>${selected ? t`<p class="muted-copy">Las metas se ajustan al total real al inicio de la temporada.</p>` : ''}` : t`<button class="secondary-button" data-action="season-preview">${icon('layers')}Preparar 2 temporadas</button>`;
    openSheet(preview ? t('Vista previa') : t('Editar recompensas'), t`<div class="sheet-content season-editor">${toolbar}
      ${preview ? t`<p class="notice">Se ajustarán las metas pendientes. Los regalos ganados no cambian.</p>` : ''}
      <div class="reward-admin">${rows}</div></div>`, t`<footer class="sheet-footer">${preview ? t`<button class="secondary-button" data-action="season-cancel">Volver</button><button class="primary-button" data-action="season-activate">Activar temporadas</button>` : t`<button class="primary-button" data-action="new-reward" ${list.length >= 100 || (seasons && earned.has(list.at(-1).id)) ? 'disabled' : ''}>${icon('plus')}Añadir recompensa</button>`}</footer>`);
    const listView = document.querySelector('.season-editor');
    if (listPosition?.season === selected) listView.scrollTop = listPosition.top;
    listPosition = null;
    document.querySelector('#season-choice')?.addEventListener('change', event => { selected = Number(event.target.value); manage(); });
  }

  function saveChanges(next, destination = selected) {
    const updated = unlockRewards(next, dateKey());
    if (updated.rewardAwards.length > next.rewardAwards.length && !confirm(t('Hay metas cumplidas. ¿Desbloquear los regalos ahora?'))) return;
    if (!commit(updated)) return;
    selected = preview || next.seasons?.past.length !== updated.seasons?.past.length ? 0 : destination;
    preview = null;
    render();
    const unseen = getData().rewardAwards.find(award => !award.seen);
    if (unseen) celebrate(unseen); else manage();
  }

  function seasonSources(data) {
    const {past, name, future} = data.seasons;
    const awards = new Map(data.rewardAwards.map(item => [item.id,item]));
    return [...past.map(season => ({name:season.name, rewards:season.ids.map(id => awards.get(id))})), {name,rewards:data.rewards}, ...future];
  }

  function chooseSeason(data) {
    const sources = seasonSources(data);
    const current = data.seasons.past.length;
    openSheet(t('Copiar temporada'), t`<form id="season-copy-form"><div class="sheet-content">
      <label class="field"><span>Copiar de</span><select name="source">${sources.map((season,index) => t`<option value="${index}" ${index===sources.length-1?'selected':''}>${seasonTitle(season,index+1)}${index===current?' · '+t('Actual'):''}</option>`).join('')}</select></label>
      <p class="muted-copy">Las metas se ajustan al total real al inicio de la temporada.</p>
      <div class="reward-admin"></div>
      </div>${editorFooter(`${t('Crear temporada')} ${sources.length+1}`)}</form>`);
    const form = document.querySelector('#season-copy-form');
    const base = seasonBase(data,data.seasons.future.length+1,dateKey());
    const refresh = () => {
      const items = copySeason(sources[Number(form.elements.source.value)].rewards).rewards;
      form.querySelector('.reward-admin').innerHTML = items.map(item => `<div class="earned-reward"><span class="activity-symbol lilac">${icon(item.icon)}</span><span><strong>${escape(item.name)}</strong><small>≈ ${escape(rewardGoal(cumulativeGoal(item,base)))} (+${item.days})</small></span></div>`).join('');
      api.icons();
    };
    form.elements.source.addEventListener('change',refresh);
    refresh();
  }

  function seasonOptions() {
    const data = getData();
    openSheet(t('Editar temporada'), t`<form id="season-form"><div class="sheet-content">
      <label class="field"><span>Nombre de temporada</span><input maxlength="60" name="seasonName" placeholder="Opcional" value="${escape(seasonFor(data).name)}"></label>
      ${!selected && !data.seasons.past.length && data.seasons.future.length === 4 ? t`<button type="button" class="text-button season-delete" data-action="season-trim">${icon('trash-2')}Conservar solo T1 y T2</button>` : ''}
      ${selected ? t`<button type="button" class="text-button season-delete" data-action="season-delete">${icon('trash-2')}Eliminar temporada</button>` : ''}
      </div>${editorFooter(t('Guardar'))}</form>`);
  }

  function editorFooter(label) {
    return t`<footer class="sheet-footer"><button type="button" class="icon-button" data-action="reward-back" title="Volver" aria-label="Volver">${icon('arrow-left')}</button><button class="primary-button" type="submit">${label}</button></footer>`;
  }

  function edit(reward = null, copy = null) {
    if (!editorOpen || preview) return;
    const data = getData();
    const list = listFor(data);
    const earned = earnedIds(data);
    if (reward && earned.has(reward.id)) return;
    const position = reward ? list.indexOf(reward) : data.seasons ? list.length-1 : list.length;
    rewardDraft = reward ? structuredClone(reward) : { name: '', description: '', days: 10, metric: 'barre', icon: 'gift', ...copy, id:crypto.randomUUID() };
    const slots = list.length + (reward ? 0 : 1);
    openSheet(reward ? t('Editar recompensa') : t('Nueva recompensa'), t`<form id="reward-form"><div class="sheet-content">
      <label class="field"><span>Nombre del regalo o lugar</span><input name="name" required maxlength="150" value="${escape(rewardDraft.name)}"></label>
      <label class="field"><span>Objetivo</span><select name="metric">${Object.entries(METRICS).map(([key, label]) => t`<option value="${key}" ${rewardDraft.metric === key ? 'selected' : ''}>${escape(t(label))}</option>`).join('')}</select></label>
      <div class="season-fields"><label class="field"><span>${selected || data.seasons?.past.length ? t('Incremento') : t('Meta acumulada')}</span><input name="days" required type="number" inputmode="numeric" min="1" max="1000000" step="1" value="${rewardDraft.days}"></label>
      <label class="field"><span>Posición</span><select name="position">${Array.from({length:slots},(_,index)=>t`<option value="${index+1}" ${index===position?'selected':''} ${earned.has(list[index]?.id)?'disabled':''}>${index+1}${data.seasons && index===slots-1?' · '+t('Premio final'):''}</option>`).join('')}</select></label></div>
      ${selected || data.seasons?.past.length ? '<p class="muted-copy" id="goal-total" aria-live="polite"></p>' : ''}
      <fieldset class="reward-icons"><legend>${t('Icono')}</legend>
        <select aria-label="Categoría de iconos" id="reward-category">${Object.entries(REWARD_ICONS).map(([group,items]) => t`<option value="${group}" ${Object.hasOwn(items,rewardDraft.icon) ? 'selected' : ''}>${t(group)}</option>`).join('')}</select>
        ${Object.entries(REWARD_ICONS).map(([group,items]) => t`<div data-icons="${group}" ${Object.hasOwn(items,rewardDraft.icon) ? '' : 'hidden'}>${Object.entries(items).map(([key,label]) => t`<label title="${t(label)}"><input type="radio" name="icon" value="${key}" aria-label="${t(label)}" ${rewardDraft.icon === key ? 'checked' : ''}>${icon(key)}</label>`).join('')}</div>`).join('')}
      </fieldset>
      <label class="field"><span>Descripción del regalo</span><textarea name="description" maxlength="320" placeholder="Miguel te invita a…">${escape(rewardDraft.description || '')}</textarea></label>
      ${reward ? t`<div class="season-tools"><button class="text-button" type="button" data-action="reward-copy" ${list.length>=100?'disabled':''}>${icon('copy')}Duplicar</button>
      <button class="text-button season-delete" type="button" data-action="reward-delete" ${data.seasons && position===list.length-1?'disabled':''}>${icon('trash-2')}Eliminar</button></div>` : ''}
      </div>${editorFooter(t('Guardar recompensa'))}</form>`);
    const output = document.querySelector('#goal-total');
    if (output) {
      const form = output.closest('form');
      const base = seasonBase(data,selected,dateKey());
      const refresh = () => {
        const item = {metric:form.elements.metric.value,days:Number(form.elements.days.value)};
        output.textContent = `${t('Meta acumulada')}: ${selected ? '≈ ' : ''}${rewardGoal(cumulativeGoal(item,base))}`;
      };
      form.elements.metric.addEventListener('change',refresh);
      form.elements.days.addEventListener('input',refresh);
      refresh();
    }
    document.querySelector('#reward-category').addEventListener('change', event => {
      for (const group of event.target.form.querySelectorAll('[data-icons]')) group.hidden = group.dataset.icons !== event.target.value;
    });
  }

  function textLines(context, text, maxWidth) {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const candidate = line ? t`${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
    return lines;
  }

  async function share(award, save = false) {
    shareAward = structuredClone(award);
    imageBlob = null;
    const height = 1920;
    openSheet(t('Compartir recompensa'), t`<div class="sheet-content"><canvas id="reward-canvas" class="reward-canvas" width="1080" height="1920" role="img" aria-label="${escape(award.name)}. ${escape(award.description || t('Un regalo de Miguel para Cristina.'))}"></canvas><p class="image-size">Instagram Story · 1080 × 1920 px</p></div>`, t`<footer class="sheet-footer"><button class="secondary-button" data-action="save-reward-image">${icon('download')}Guardar foto</button><button class="primary-button" data-action="share-reward-image">${icon('share-2')}Compartir</button></footer>`);
    await document.fonts.ready;
    const canvas = document.querySelector('#reward-canvas');
    if (!canvas) return;
    const context = canvas.getContext('2d');
    const finish = seasonFinish(getData(), award);
    if (finish) canvas.setAttribute('aria-label', [finish.title, finish.total, canvas.getAttribute('aria-label'), finish.next].filter(Boolean).join('. '));
    context.fillStyle = '#f9f6fc'; context.fillRect(0, 0, 1080, height);
    context.fillStyle = '#e0d2ec'; context.fillRect(0, 0, 1080, 24);
    context.strokeStyle = '#e6ddeb'; context.lineWidth = 1;
    context.strokeRect(56, 100, 968, 1720);
    context.textAlign = 'center'; context.fillStyle = '#7e658f'; context.font = '44px Georgia'; context.fillText('Cristina', 540, 285);
    if (finish) {
      context.fillStyle = '#543b68'; context.font = '58px Georgia'; context.fillText(finish.title, 540, 375, 860);
      context.fillStyle = '#79578f'; context.font = '28px Manrope'; context.fillText(finish.total, 540, 434);
      context.fillStyle = '#efe5f6'; context.beginPath(); context.arc(540, 615, 123, 0, Math.PI*2); context.fill();
      if (finish.next) {
        context.font = '42px Georgia'; context.fillStyle = '#73558d'; context.fillText(finish.next, 540, 1695, 820);
      }
    } else {
      context.font = '19px Manrope'; context.fillStyle = '#9987a5'; context.fillText(award.kind === 'welcome' ? t('MI PRIMER LOGRO') : t('RECOMPENSA DESBLOQUEADA'), 540, 358);
    }
    const middle = 615;
    context.strokeStyle = '#d2bce3'; context.lineWidth = 2;
    context.beginPath(); context.arc(540, middle, 123, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.arc(540, middle, 114, 0, Math.PI * 2); context.stroke();
    context.fillStyle = '#73558d'; context.font = t`${String(award.days).length > 3 ? 58 : 88}px Georgia`; context.fillText(String(award.days), 540, middle + 12, 190);
    const metric = award.metric || 'days';
    const unit = metric === 'days' && award.days === 1 ? t('día activo') : t(METRICS[metric]);
    context.font = '18px Manrope'; context.fillText(unit.toUpperCase(), 540, middle + 58, 200);
    context.font = '21px Manrope'; context.fillStyle = '#947aa5'; context.fillText(t('DE MIGUEL, PARA TI'), 540, 852);
    const fitText = (text, top, availableHeight, initialSize, family, color) => {
      let size = initialSize;
      let lines;
      do {
        context.font = t`${size}px ${family}`;
        lines = textLines(context, text, 800);
        if (lines.length * size * 1.35 <= availableHeight) break;
        size -= 1;
      } while (size > 20);
      context.fillStyle = color;
      lines.forEach((line, index) => context.fillText(line, 540, top + index * size * 1.35, 800));
    };
    fitText(award.name, 965, 210, 70, 'Georgia', '#44334f');
    fitText(award.description || t('Un regalo de Miguel para Cristina.'), 1220, 240, 32, 'Manrope', '#85718e');
    context.strokeStyle = '#dbd0e3'; context.beginPath(); context.moveTo(415, 1510); context.lineTo(665, 1510); context.stroke();
    context.font = '22px Manrope'; context.fillStyle = '#8d7a9b'; context.fillText(award.earnedAt.split('-').reverse().join(' . '), 540, 1570);
    if (getData().demo || award.preview) { context.font = '18px Manrope'; context.fillText(t('VISTA PREVIA · DATOS DE EJEMPLO'), 540, 1640); }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (document.querySelector('#reward-canvas') === canvas) { imageBlob = blob; if (save && blob) download(blob, t`cristina-recompensa-${award.id}-story.png`); }
  }

  function readReward(form) {
    const fields = new FormData(form);
    return { ...rewardDraft, name: fields.get('name').trim(), description: fields.get('description').trim(), days: Number(fields.get('days')), metric: fields.get('metric'), icon: fields.get('icon') };
  }

  function editorAction(name, button) {
    if (name === 'season-cancel') { preview = null; selected = 0; manage(); return; }
    if (name === 'season-activate' && preview) { saveChanges(preview); return; }
    if (preview) return;
    const next = structuredClone(getData());
    const list = listFor(next);
    if (name === 'season-trim' && !selected && !next.seasons.past.length && next.seasons.future.length === 4) {
      if (!confirm(t('¿Eliminar las temporadas 3, 4 y 5 con sus cambios? Se conservan la 1 y la 2.'))) return;
      next.seasons.future.splice(1);
      if (commit(next)) { selected = 1; render(); manage(); }
    } else if (name === 'season-preview') {
      try { preview = prepareSeasons(next); manage(); } catch (error) { toast(error.message); }
    } else if (name === 'season-options') seasonOptions();
    else if (name === 'reward-back') {
      returnToRewards(manage);
    } else if (name === 'season-copy') chooseSeason(next);
    else if (name === 'season-delete' && selected && confirm(t('¿Eliminar esta temporada futura y sus regalos?'))) {
      next.seasons.future.splice(selected-1,1);
      saveChanges(next, 0);
    } else if (name === 'reward-copy') {
      const copy = readReward(button.form);
      delete copy.kind;
      edit(null,copy);
      document.querySelector('#reward-form [name="name"]').dispatchEvent(new Event('input', {bubbles:true}));
    } else if (name === 'reward-delete') {
      const index = list.findIndex(item => item.id === rewardDraft.id);
      if (index < 0 || earnedIds(next).has(rewardDraft.id) || (next.seasons && index === list.length-1)) return;
      if (!confirm(`${t('Eliminar')} «${list[index].name}»?`)) return;
      list.splice(index,1);
      saveChanges(next);
    }
  }

  async function action(name, button) {
    if (name === 'manage-rewards') { preview = null; selected = 0; rewardDraft = null; listPosition = null; }
    if (editorOpen && ['edit-reward','new-reward','season-options','season-copy'].includes(name)) {
      listPosition = {season:selected, top:document.querySelector('.season-editor').scrollTop};
    }
    if (editorOpen && (name?.startsWith('season-') || ['reward-back','reward-copy','reward-delete'].includes(name))) { editorAction(name,button); return true; }
    if (name === 'rewards') { show(); return true; }
    if (name === 'manage-rewards') { editorOpen = false; openSheet(t('Acceso a recompensas'), t('<form id="reward-pin-form"><div class="sheet-content"><label class="field"><span>PIN de Miguel</span><input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label><p id="pin-error" role="alert"></p></div><footer class="sheet-footer"><button type="submit" class="primary-button">Desbloquear</button></footer></form>')); return true; }
    if (name === 'replay-celebration') { celebrate(shareAward); return true; }
    if (name === 'new-reward') { edit(); return true; }
    if (name === 'edit-reward') { edit(listFor(getData()).find(reward => reward.id === button.dataset.id)); return true; }
    if (name === 'show-award') { celebrate(getData().rewardAwards.find(award => award.id === button.dataset.id)); return true; }
    if (name === 'share-award' || name === 'save-award') { await share(getData().rewardAwards.find(award => award.id === button.dataset.id) || shareAward, name === 'save-award'); return true; }
    if (name === 'redeem-reward') {
      const next = structuredClone(getData());
      const award = next.rewardAwards.find(item => item.id === button.dataset.id);
      if (!award || award.kind === 'welcome') return true;
      award.redeemed = !award.redeemed;
      if (commit(next)) celebrate(award);
      return true;
    }
    if (['save-reward-image', 'share-reward-image'].includes(name)) {
      if (!imageBlob) { toast(t('La imagen se está preparando.')); return true; }
      const filename = t`cristina-recompensa-${shareAward.days}-story.png`;
      const file = new File([imageBlob], filename, { type: 'image/png' });
      try {
        if (name === 'share-reward-image' && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: shareAward.name });
        else download(imageBlob, filename);
      } catch (error) { if (error.name !== 'AbortError') toast(t('No se pudo compartir. Puedes guardar la foto.')); }
      return true;
    }
    return false;
  }

  function submit(event) {
    if (event.target.id === 'reward-pin-form') {
      event.preventDefault();
      if (new FormData(event.target).get('pin') === '1318') { editorOpen = true; manage(); }
      else { document.querySelector('#pin-error').textContent = t('PIN incorrecto'); event.target.elements.pin.value = ''; event.target.elements.pin.focus(); }
      return true;
    }
    if (!['reward-form','season-form','season-copy-form'].includes(event.target.id)) return false;
    event.preventDefault();
    if (!editorOpen || preview) return true;
    const next = structuredClone(getData());
    if (event.target.id === 'season-copy-form') {
      const source = seasonSources(next)[Number(event.target.elements.source.value)];
      const copy = copySeason(source.rewards);
      copy.name = source.name;
      next.seasons.future.push(copy);
      saveChanges(next, next.seasons.future.length);
      return true;
    }
    if (event.target.id === 'season-form') {
      seasonFor(next).name = event.target.elements.seasonName.value.trim();
      saveChanges(next);
      return true;
    }
    const reward = readReward(event.target);
    const earned = earnedIds(next);
    if (earned.has(reward.id)) return true;
    const list = listFor(next);
    const index = list.findIndex(item => item.id === reward.id);
    const position = Number(event.target.elements.position.value) - 1;
    if (index >= 0) list.splice(index,1);
    list.splice(position,0,reward);
    if (next.seasons && earned.has(list.at(-1).id)) { toast(t('Elige un premio final pendiente.')); return true; }
    saveChanges(next);
    return true;
  }
  return { show, celebrate, action, submit };
}