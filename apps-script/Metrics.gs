const METRICS = ['Sleep (h)', 'Sleep score', 'Steps', 'Activity score', 'Readiness'];
const PERIODS = ['Weekly', 'Monthly', 'Quarterly', 'Yearly'];

function normalizeOura_(sources) {
  const rows = new Map();
  function day(date) {
    if (!rows.has(date)) rows.set(date, Array(METRICS.length).fill(''));
    return rows.get(date);
  }
  for (const [source, column, field] of [
    ['daily_sleep', 0, 'score'], ['daily_activity', 1, 'steps'],
    ['daily_activity', 2, 'score'], ['daily_readiness', 3, 'score'],
  ]) {
    for (const item of sources[source]) {
      if (Number.isFinite(item[field])) day(item.day)[column + 1] = item[field];
    }
  }
  for (const item of sources.sleep) {
    if (item.type !== 'long_sleep' || !Number.isFinite(item.total_sleep_duration)) continue;
    const row = day(item.day);
    row[0] = Math.max(row[0] || 0, item.total_sleep_duration / 3600);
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
        group.set(period, { first: key, last: key, rows: 0, sums: METRICS.map(() => 0), counts: METRICS.map(() => 0) });
      }
      const entry = group.get(period);
      entry.last = key;
      entry.rows++;
      values.forEach((value, column) => {
        if (!Number.isFinite(value)) return;
        entry.sums[column] += value;
        entry.counts[column]++;
      });
    });
  }
  return groups.map(group => [...group.entries()].map(([key, entry]) => [
    key,
    ...entry.sums.map((sum, i) => entry.counts[i] ? sum / entry.counts[i] : ''),
    entry.rows, ...entry.counts, entry.first, entry.last,
  ]).reverse());
}
