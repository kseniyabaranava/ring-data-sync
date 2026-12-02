const METRICS = ['Sleep (h)', 'Sleep score', 'Steps', 'Activity score', 'Readiness'];
const EXTRA_METRICS = ['Avg sleep HR (bpm)', 'Lowest sleep HR (bpm)', 'Sleep HRV (ms)', 'Deep sleep (min)'];
const STRESS_METRICS = ['Stress (min)', 'Recovery (min)'];
const TOTAL_BURN = 'Total burn (kcal)';
const HR_METRICS = ['Daytime min HR (bpm)', 'Daytime avg HR (bpm)', 'Daytime max HR (bpm)'];
const PERIOD_EXTRA = [...EXTRA_METRICS, ...STRESS_METRICS, TOTAL_BURN, ...HR_METRICS];
const DAILY_EXTRA = [...EXTRA_METRICS, 'Bedtime (local)', 'Wake time (local)', ...STRESS_METRICS, ...HR_METRICS, TOTAL_BURN];
const PERIODS = ['Weekly', 'Monthly', 'Quarterly', 'Yearly'];

function normalizeOura_(sources) {
  const rows = new Map();
  function day(date) {
    if (!rows.has(date)) rows.set(date, Array(METRICS.length + DAILY_EXTRA.length).fill(''));
    return rows.get(date);
  }
  for (const [source, column, field] of [
    ['daily_sleep', 0, 'score'], ['daily_activity', 1, 'steps'],
    ['daily_activity', 2, 'score'], ['daily_readiness', 3, 'score'],
    ['daily_activity', 15, 'total_calories'],
  ]) {
    for (const item of sources[source]) {
      if (Number.isFinite(item[field])) day(item.day)[column + 1] = item[field];
    }
  }
  for (const item of sources.daily_stress || []) {
    for (const [i, field] of ['stress_high', 'recovery_high'].entries()) {
      if (Number.isFinite(item[field]) && item[field] >= 0) day(item.day)[11+i] = item[field] / 60;
    }
  }
  const heart = new Map();
  for (const {day: key, bpm, source} of sources.heartrate || []) {
    if (!['awake','rest','workout','live','session'].includes(source) || !Number.isFinite(bpm) || bpm <= 0) continue;
    const h = heart.get(key) || {min:bpm, max:bpm, sum:0, count:0};
    h.min = Math.min(h.min, bpm);
    h.max = Math.max(h.max, bpm);
    h.sum += bpm;
    h.count++;
    heart.set(key, h);
  }
  for (const [key, h] of heart) day(key).splice(13, 3, h.min, h.sum/h.count, h.max);
  for (const item of sources.sleep) {
    if (item.type !== 'long_sleep' || !Number.isFinite(item.total_sleep_duration)) continue;
    const row = day(item.day);
    const hours = item.total_sleep_duration / 3600;
    if (row[0] !== '' && row[0] >= hours) continue;
    row[0] = hours;
    row[5] = item.average_heart_rate ?? '';
    row[6] = item.lowest_heart_rate ?? '';
    row[7] = item.average_hrv ?? '';
    row[8] = Number.isFinite(item.deep_sleep_duration) ? item.deep_sleep_duration / 60 : '';
    row[9] = (item.bedtime_start || '').slice(11, 16);
    row[10] = (item.bedtime_end || '').slice(11, 16);
  }
  return [...rows].map(([date, values]) => [date, ...values]);
}

function mergeDaily_(existing, incoming) {
  const byDay = new Map(existing.map(row => [row[0], row]));
  for (const row of incoming) {
    const previous = byDay.get(row[0]);
    byDay.set(row[0], row.map((value, i) => value === '' && previous ? previous[i] : value));
  }
  return [...byDay.values()].sort((a, b) => a[0].localeCompare(b[0]));
}

function dateKey_(date) {
  return date.toISOString().slice(0, 10);
}

function shiftDay_(key, amount) {
  const date = new Date(key + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return dateKey_(date);
}

function validDay_(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = new Date(key + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && dateKey_(date) === key;
}

function periodKeys_(key) {
  const day = new Date(key + 'T00:00:00Z').getUTCDay();
  const quarter = Math.ceil(Number(key.slice(5, 7)) / 3);
  return [shiftDay_(key, -((day + 6) % 7)), key.slice(0, 7), key.slice(0, 4) + '-Q' + quarter, key.slice(0, 4)];
}

function summarize_(daily) {
  const groups = PERIODS.map(() => new Map());
  for (const [key, ...values] of daily) {
    periodKeys_(key).forEach((period, index) => {
      const group = groups[index];
      if (!group.has(period)) {
        group.set(period, { first: key, last: key, rows: 0, sums: [...METRICS, ...PERIOD_EXTRA].map(() => 0), counts: [...METRICS, ...PERIOD_EXTRA].map(() => 0) });
      }
      const entry = group.get(period);
      entry.last = key;
      entry.rows++;
      [...values.slice(0, 9), values[11], values[12], values[16], values[13], values[14], values[15]].forEach((value, column) => {
        if (!Number.isFinite(value)) return;
        entry.sums[column] += value;
        entry.counts[column]++;
      });
    });
  }
  return groups.map(group => [...group.entries()].map(([key, entry]) => [
    key,
    ...entry.sums.slice(0, METRICS.length).map((sum, i) => entry.counts[i] ? sum / entry.counts[i] : ''),
    entry.rows, ...entry.counts.slice(0, METRICS.length), entry.first, entry.last,
    ...PERIOD_EXTRA.map((_, i) => {
      const col = i + METRICS.length;
      return entry.counts[col] ? entry.sums[col] / entry.counts[col] : '';
    }),
  ]).reverse());
}
