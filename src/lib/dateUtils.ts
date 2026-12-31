export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysUntil(isoDate: string): number {
  if (!isoDate) return 0;
  const todayStr = getTodayIso();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [y, m, d] = isoDate.split('-').map(Number);
  const tMs = new Date(ty, tm - 1, td).getTime();
  const dMs = new Date(y, m - 1, d).getTime();
  return Math.round((dMs - tMs) / (1000 * 60 * 60 * 24));
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '—';
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return hhmm;
  const period = hRaw >= 12 ? 'PM' : 'AM';
  const h = hRaw % 12 || 12;
  return `${h}:${String(mRaw).padStart(2, '0')} ${period}`;
}

export function formatAgeFromBirthday(birthday: string): string {
  if (!birthday) return 'Age not set';
  const [y, m, d] = birthday.split('-').map(Number);
  if (!y || !m || !d) return 'Age not set';
  const birth = new Date(y, m - 1, d);
  const now = new Date();
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) return 'New arrival';
  if (months < 12) return `${months} ${months === 1 ? 'mo' : 'mos'}`;
  const yrs = Math.floor(months / 12);
  const rem = months % 12;
  if (rem === 0) return `${yrs} ${yrs === 1 ? 'yr' : 'yrs'}`;
  return `${yrs}y ${rem}m`;
}

export function formatCountdownLabel(diffDays: number): {
  label: string;
  tone: 'overdue' | 'today' | 'soon' | 'ok';
} {
  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return { label: `Overdue by ${abs} ${abs === 1 ? 'day' : 'days'}`, tone: 'overdue' };
  }
  if (diffDays === 0) {
    return { label: 'Due today', tone: 'today' };
  }
  if (diffDays === 1) {
    return { label: 'Due tomorrow', tone: 'soon' };
  }
  if (diffDays <= 3) {
    return { label: `In ${diffDays} days`, tone: 'soon' };
  }
  return { label: `In ${diffDays} days`, tone: 'ok' };
}

export function getMinutesOfDayNow(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}
