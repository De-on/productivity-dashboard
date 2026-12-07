// Tiny, zero-cost streak counter (no AI). A streak = consecutive days ending
// today where `hit(dayKey)` is true. Today is allowed to be "not done yet": if
// today isn't a hit but yesterday is, the run ending yesterday still counts, so
// the flame only dies after you actually miss a whole day.
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function streakCount(todayKey, hit, maxBack = 400) {
  const d = new Date(todayKey + "T00:00:00");
  if (isNaN(d)) return 0;
  if (!hit(keyOf(d))) d.setDate(d.getDate() - 1); // today still open → measure up to yesterday
  let count = 0;
  while (count < maxBack && hit(keyOf(d))) { count += 1; d.setDate(d.getDate() - 1); }
  return count;
}

// Did `todayKey` itself count? (used to show "✓ today" vs "keep it alive").
export const hitToday = (todayKey, hit) => hit(todayKey);
