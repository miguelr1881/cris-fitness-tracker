import { t } from './i18n.js';

export const REWARD_ICONS = {
  Detalles: {heart:'Cariño', gift:'Regalo', 'flower-2':'Flores', gem:'Joyería', 'shopping-bag':'Compras', shirt:'Ropa', 'book-open':'Libro', sparkles:'Sorpresa', watch:'Reloj', headphones:'Auriculares', palette:'Pintura', candy:'Dulces'},
  Comida: {utensils:'Cubiertos', salad:'Ensalada', soup:'Sopa', sandwich:'Sándwich', pizza:'Pizza', sushi:'Sushi', croissant:'Desayuno', coffee:'Café', cookie:'Chocolate', 'ice-cream-bowl':'Postre', 'cup-soda':'Bebida', 'cake-slice':'Pastel'},
  Citas: {clapperboard:'Cine', 'utensils-crossed':'Restaurante', bath:'Spa', wine:'Brindis', music:'Concierto', ticket:'Entradas', camera:'Fotos', 'gamepad-2':'Juegos', theater:'Teatro', popcorn:'Palomitas', bike:'Bicicleta', 'chef-hat':'Cocinar'},
  Viajes: {palmtree:'Playa', hotel:'Hotel', plane:'Avión', car:'Paseo', sailboat:'Velero', mountain:'Montaña', tent:'Camping', sunset:'Atardecer', luggage:'Equipaje', 'train-front':'Tren', sunrise:'Amanecer', 'map-pin':'Destino'}
};
export const rewardIconKeys = new Set(Object.values(REWARD_ICONS).flatMap(group => Object.keys(group)));

const GOALS = [['barre',8],['swim',2000],['gym',6],['barre',16],['swim',5000],['gym',15],['barre',30],['gymSets',150],['swim',15000],['gym',40],['barre',60],['gym',80]];
const OLD_DAYS = [8,16,25,36,48,64,80,100,125,155,190,240];
export const METRICS = { barre: 'clases de Barré / HIT', swim: 'metros nadados', gym: 'sesiones de gimnasio', gymSets: 'series completadas de gimnasio', days: 'días activos', heat: 'clases de HIIT', flex: 'sesiones de Flex', cardio: 'sesiones de Cardio' };

const LEGACY_REWARDS = [
  { id: 'cookies', name: 'Hersheys de cookies and cream', description: 'Miguel te regala un Hersheys de cookies and cream.', days: 8, icon: 'cookie' },
  { id: 'myka', name: 'Yogurt Myka', description: 'Miguel te invita a un yogurt Myka.', days: 16, icon: 'ice-cream-bowl' },
  { id: 'mazapan', name: 'Bolsita de mazapán de Giacomin', description: 'Miguel te regala una bolsita de mazapán de Giacomin.', days: 25, icon: 'gift' },
  { id: 'bubble-tea', name: 'Bubble Tea de Xing Fu Tan', description: 'Un Bubble Tea de Xing Fu Tan, invitado por Miguel.', days: 36, icon: 'cup-soda' },
  { id: 'yogs', name: 'Yogs', description: 'Miguel te invita a Yogs.', days: 48, icon: 'ice-cream-bowl' },
  { id: 'cinema', name: 'Entradas al Cine', description: 'Miguel te regala las entradas para ir juntos al cine.', days: 64, icon: 'clapperboard' },
  { id: 'nacion', name: 'Nacion Sushi', description: 'Miguel te invita a almorzar o cenar en Nacion Sushi.', days: 80, icon: 'utensils' },
  { id: 'kimchis', name: 'Kimchis', description: 'Miguel te invita a almorzar o cenar en Kimchis.', days: 100, icon: 'utensils' },
  { id: 'hikari', name: 'Hikari', description: 'Miguel te invita a almorzar o cenar en Hikari.', days: 125, icon: 'utensils' },
  { id: 'riverside', name: 'Riverside', description: 'Miguel te invita a almorzar o cenar en Riverside.', days: 155, icon: 'utensils' },
  { id: 'pf-changs', name: 'PF Changs', description: 'Miguel te invita a almorzar o cenar en PF Changs.', days: 190, icon: 'utensils' },
  { id: 'beach', name: 'Un finde en la playa', description: 'Un fin de semana en la playa con Miguel. Un regalo para disfrutar juntos.', days: 240, icon: 'palmtree' },
].map((reward, index) => ({ ...reward, metric: GOALS[index][0], days: GOALS[index][1] }));

const REWARD_ORDER = ['first-class', 'cookies', 'mazapan', 'yogs', 'bubble-tea', 'myka', 'cinema', 'kimchis', 'hikari', 'riverside', 'nacion', 'pf-changs', 'restaurant-choice', 'beach'];
export const DEFAULT_REWARDS = [
  ...LEGACY_REWARDS.map(reward => ({ ...reward, days: reward.id === 'myka' ? 5000 : reward.id === 'yogs' ? 2000 : reward.days })),
  { id: 'first-class', kind: 'welcome', name: '¡Felicidades!', description: 'Esto es solo el comienzo: a partir de ahora vienen más regalos.', metric: 'barre', days: 1, icon: 'heart' },
  { id: 'restaurant-choice', name: 'El restaurante que tú escojas', description: 'Miguel te invita a almorzar o cenar en el restaurante que tú escojas.', metric: 'gym', days: 60, icon: 'utensils' },
].sort((left, right) => REWARD_ORDER.indexOf(left.id) - REWARD_ORDER.indexOf(right.id));

export function migrateRewardOrder(rewards) {
  if (!LEGACY_REWARDS.every(original => rewards.some(reward => reward.id === original.id)) || rewards.some(reward => reward.id === 'first-class')) return rewards;
  const ordered = rewards.map(reward => {
    const original = LEGACY_REWARDS.find(item => item.id === reward.id);
    if (['myka', 'yogs'].includes(reward.id) && reward.name === original.name && reward.description === original.description && reward.metric === original.metric && reward.days === original.days) {
      return { ...reward, days: DEFAULT_REWARDS.find(item => item.id === reward.id).days };
    }
    return reward;
  });
  for (const identity of ['first-class', 'restaurant-choice']) {
    if (!ordered.some(reward => reward.id === identity)) ordered.push({ ...DEFAULT_REWARDS.find(reward => reward.id === identity) });
  }
  const rank = reward => {
    const identity = ['myka', 'yogs'].includes(reward.id) ? (/\bmyka\b/i.test(reward.name) ? 'myka' : /\byogs\b/i.test(reward.name) ? 'yogs' : reward.id) : reward.id;
    const index = REWARD_ORDER.indexOf(identity);
    return index < 0 ? REWARD_ORDER.length : index;
  };
  return ordered.sort((left, right) => rank(left) - rank(right));
}

const LEGACY_NAMES = {
  cookies: 'Hershey’s Cookies & Cream', myka: 'Yogurt Myka', mazapan: 'Mazapán de Giacomin',
  'bubble-tea': 'Bubble Tea de Xing Fu Tan', yogs: 'Yogs', cinema: 'Entradas al cine',
  nacion: 'Una salida a Nación Sushi', kimchis: 'Una salida a Kimchis', hikari: 'Una salida a Hikari',
  riverside: 'Una salida a Riverside', 'pf-changs': 'Una salida a P.F. Chang’s', beach: 'Un finde en la playa',
};

export function migrateRewardCopy(reward) {
  if (!reward || typeof reward !== 'object') return reward;
  if (reward.id === 'first-class' && !reward.earnedAt && reward.name === 'Un beso' && reward.description === 'Un beso de Miguel por tu primera clase. Esto es solo el comienzo: a partir de ahora vienen más regalos.') {
    return { ...reward, name:'¡Felicidades!', description:'Esto es solo el comienzo: a partir de ahora vienen más regalos.' };
  }
  const original = DEFAULT_REWARDS.find(item => item.id === reward.id);
  if (reward.description === undefined && original && reward.name === LEGACY_NAMES[reward.id]) {
    return { ...reward, name: original.name, description: original.description };
  }
  return { ...reward, description: reward.description ?? '' };
}

export function activeDays(data, today) {
  return new Set(data.activities.filter(activity => activity.date <= today).map(activity => activity.date)).size;
}

const seasonGoals = [
  ['first-class','barre',1], ['cookies','barre',8], ['mazapan','gym',6], ['yogs','swim',2000], ['bubble-tea','barre',16],
  ['myka','swim',8500], ['cinema','days',55], ['cookies','gym',10], ['nacion','barre',37], ['bubble-tea','days',77],
  ['kimchis','barre',44], ['yogs','swim',16500], ['hikari','days',98], ['mazapan','gym',17], ['riverside','barre',60],
  ['bubble-tea','days',120], ['pf-changs','swim',23000], ['myka','barre',70], ['restaurant-choice','days',140], ['beach','days',150]
];

export function copySeason(rewards) {
  return { name:'', rewards:rewards.filter(item => item.kind !== 'welcome').map(({name, description, days, increment, metric, icon}) => ({
    id:crypto.randomUUID(), name, description, days:increment ?? days, metric:metric ?? 'days', icon
  })) };
}

export function prepareSeasons(data) {
  const next = structuredClone(data);
  const earned = new Set(data.rewardAwards.map(item => item.id));
  const used = new Set();
  const yogurts = data.rewards.filter(item => ['yogs','myka'].includes(item.id));
  const firstYogurt = yogurts.find(item => earned.has(item.id)) || yogurts.find(item => item.name.toLowerCase().includes('yogs')) || yogurts.find(item => item.id === 'yogs');
  const yogurtSlots = new Map();
  if (yogurts.length === 2) {
    yogurtSlots.set('yogs',firstYogurt);
    yogurtSlots.set('myka',yogurts.find(item => item !== firstYogurt));
  }
  const plan = seasonGoals.map(([key, metric, days]) => {
    const original = yogurtSlots.get(key) || data.rewards.find(item => item.id === key);
    const source = original || DEFAULT_REWARDS.find(item => item.id === key);
    if (used.has(source.id)) return { ...source, id:crypto.randomUUID(), metric, days };
    used.add(source.id);
    return earned.has(source.id) ? source : { ...source, metric, days };
  });
  plan.splice(-1, 0, ...data.rewards.filter(item => !used.has(item.id)));
  if (data.seasons || earned.has(plan.at(-1).id) || plan.length > 100) throw new Error('No se puede aplicar esta plantilla.');
  next.rewards = plan;
  const template = copySeason(plan).rewards;
  Object.assign(template[0], {metric:'days',days:5});
  Object.assign(template[1], {metric:'swim',days:2500});
  Object.assign(template[2], {metric:'barre',days:12});
  Object.assign(template[3], {metric:'days',days:32});
  next.seasons = {name:'', past:[], future:[copySeason(template)]};
  return next;
}

function totalsAt(data, date) {
  return Object.fromEntries(Object.keys(METRICS).map(metric => [metric,rewardCount(data,{metric},date)]));
}

export function seasonBase(data, index, today) {
  const last = data.seasons?.past.at(-1);
  const base = {...(last?.totals ?? (last ? totalsAt(data,last.end) : {}))};
  if (!index) return base;
  const totals = totalsAt(data,today);
  for (let position = 0; position < index; position++) {
    const list = position ? data.seasons.future[position-1].rewards : data.rewards;
    const targets = {...base};
    for (const {metric = 'days',days} of list) targets[metric] = Math.max(targets[metric] || 0,(base[metric] || 0)+days);
    const duration = Math.max(0,...Object.keys(totals).map(metric => totals[metric] ? ((targets[metric] || 0)-(position ? base[metric] : totals[metric]))/totals[metric] : 0));
    for (const [metric,count] of Object.entries(totals)) {
      base[metric] = Math.max(targets[metric] || 0,(position ? base[metric] : count)+Math.round(count*duration));
    }
  }
  return base;
}

export function cumulativeGoal(item, base) {
  return {...item, days:item.days+(base[item.metric || 'days'] || 0)};
}

export function rewardProgress(data, today) {
  const earned = new Set(data.rewardAwards.map(award => award.id));
  const base = seasonBase(data,0,today);
  const pending = data.rewards.filter(reward => !earned.has(reward.id)).map(item => cumulativeGoal(item,base));
  const current = data;
  return { done:data.rewards.length - pending.length, count: pending.length ? rewardCount(current, pending[0], today) : 0, next: pending[0] || null, following: pending[1] || null, followingCount: pending[1] ? rewardCount(current, pending[1], today) : 0, hidden: Math.max(0, pending.length - 2) };
}

export function unlockRewards(data, today) {
  const next = structuredClone(data);
  const earned = new Set(next.rewardAwards.map(award => award.id));
  const base = seasonBase(next,0,today);
  const final = next.seasons && next.rewards.at(-1);
  for (const reward of next.rewards) {
    if (reward === final && next.rewards.some(item => item !== final && !earned.has(item.id))) break;
    const target = cumulativeGoal(reward,base);
    if (!earned.has(reward.id) && rewardCount(next, reward, today) >= target.days) {
      if (target.days !== reward.days) target.increment = reward.days;
      next.rewardAwards.push({ ...target, earnedAt: today, seen: false, redeemed: false });
      earned.add(reward.id);
    }
  }
  if (final && earned.has(final.id) && next.seasons.future.length) {
    const {name, past, future} = next.seasons;
    const end = next.rewardAwards.find(item => item.id === final.id).earnedAt;
    past.push({name, end, totals:totalsAt(next,end), ids:next.rewards.map(item => item.id)});
    const following = future.shift();
    next.seasons.name = following.name;
    next.rewards = following.rewards;
  }
  return next;
}

export function migrateRewardGoal(reward) {
  const index = LEGACY_REWARDS.findIndex(item => item.id === reward.id);
  if (reward.metric === undefined && index >= 0 && reward.days === OLD_DAYS[index] && reward.name === LEGACY_REWARDS[index].name && reward.description === LEGACY_REWARDS[index].description) {
    return { ...reward, metric: LEGACY_REWARDS[index].metric, days: LEGACY_REWARDS[index].days };
  }
  return { ...reward, metric: reward.metric ?? 'days' };
}

export function rewardCount(data, reward, today) {
  const activities = data.activities.filter(activity => activity.date <= today);
  if (reward.metric === 'barre') return activities.filter(activity => ['barre', 'heat'].includes(activity.type)).length;
  if (reward.metric === 'swim') return activities.filter(activity => activity.type === 'swim').reduce((total, activity) => total + (activity.meters || 0), 0);
  if (['gym', 'heat', 'flex', 'cardio'].includes(reward.metric)) return activities.filter(activity => activity.type === reward.metric).length;
  if (reward.metric === 'gymSets') return activities.filter(activity => activity.type === 'gym').reduce((total, activity) => total + (activity.workout?.entries || []).reduce((sum, entry) => sum + entry.sets.filter(set => set.done).length, 0), 0);
  return activeDays(data, today);
}

export function rewardGoal(reward) {
  if (reward.metric === 'barre' && reward.days === 1) return t('1 clase de Barré / HIT');
  return `${reward.days} ${t(METRICS[reward.metric || 'days'])}`;
}