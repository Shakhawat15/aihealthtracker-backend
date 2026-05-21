import {
  format,
  subDays,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
} from "date-fns";

export const toDateKey = (date) => format(date, "yyyy-MM-dd");

export const todayKey = () => toDateKey(new Date());

export const last90Days = () => {
  const today = new Date();
  const startDate = subDays(today, 89);
  return eachDayOfInterval({ start: startDate, end: today }).map(toDateKey);
};

export const currentWeekKeys = () => {
  const today = new Date();
  const start = startOfWeek(today, { weekStartsOn: 1 });
  const end = endOfWeek(today, { weekStartsOn: 1 });
  return eachDayOfInterval({ start, end }).map(toDateKey);
};

export const lastNDays = (n) => {
  const today = new Date();
  const startDate = subDays(today, n - 1);
  return eachDayOfInterval({ start: startDate, end: today }).map(toDateKey);
};

export const calcStreak = (sortedDateKeys) => {
  if (!sortedDateKeys.length) return { current: 0, longest: 0 };

  const set = new Set(sortedDateKeys);
  const today = todayKey();
  const yesterday = toDateKey(subDays(new Date(), 1));

  let current = 0;
  let cursor = new Date();

  if (!set.has(today) && !set.has(yesterday)) {
    current = 0;
  } else {
    if (!set.has(today)) cursor = subDays(cursor, 1);

    while (set.has(toDateKey(cursor))) {
      current++;
      cursor = subDays(cursor, 1);
    }
  }

  const sortedAsc = [...sortedDateKeys].sort();
  let longest = 0;
  let run = 0;
  let prev = null;

  for (const key of sortedAsc) {
    if (prev) {
      const d = new Date(key);
      const p = new Date(prev);
      const diff = Math.round((d - p) / (1000 * 60 * 60 * 24));
      if (diff === 1) {
        run++;
      } else {
        run = 1;
      }
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prev = key;
  }

  return { current, longest };
};
