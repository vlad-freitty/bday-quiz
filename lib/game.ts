import type { GameSlide, LeaderRow, Media, PublicSlide, Reveal, Scoring, Slide } from './types';

export const GRACE_MS = 1500;
/** 3-2-1 on screen before each question opens. */
export const COUNTDOWN_MS = 3000;
export const DEFAULT_SCORING: Scoring = { time: 20, maxPoints: 1000, minPoints: 500 };
export const LIMITS = { minTime: 5, maxTime: 600, maxPoints: 10000 };

export function shuffleIndices(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // never show pairs already lined up
  if (n > 1 && a.every((v, i) => v === i)) return shuffleIndices(n);
  return a;
}

const media = (m: unknown): Media =>
  typeof m === 'string' ? { text: m } : { text: String((m as Media)?.text ?? ''), image: (m as Media)?.image || undefined };

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Upgrades slides saved by older versions (string options, single `correct`, no points). */
export function normalizeSlide(raw: Slide): Slide {
  const r = raw as unknown as Record<string, unknown>;
  if (raw.type === 'info') return raw;
  const scoring: Scoring = {
    time: num(r.time, raw.type === 'pairs' ? 45 : DEFAULT_SCORING.time),
    maxPoints: num(r.maxPoints, DEFAULT_SCORING.maxPoints),
    minPoints: num(r.minPoints, DEFAULT_SCORING.minPoints),
  };
  if (raw.type === 'quiz') {
    const correct = Array.isArray(r.correct) ? (r.correct as number[]) : typeof r.correct === 'number' ? [r.correct] : [0];
    return {
      ...raw,
      ...scoring,
      options: ((r.options as unknown[]) ?? []).map(media),
      correct,
      // guests always pick one option; any option marked right counts
      multiple: false,
      randomize: r.randomize !== false,
    };
  }
  return {
    ...raw,
    ...scoring,
    pairs: ((r.pairs as { left: unknown; right: unknown }[]) ?? []).map((p) => ({ left: media(p.left), right: media(p.right) })),
  };
}

/** Random permutation; may leave items in place (unlike shuffleIndices). */
function permutation(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Freezes the order guests will see: quiz options and both pair columns are mixed once per game. */
export function snapshotSlides(slides: Slide[]): GameSlide[] {
  return slides.map((s) => {
    if (s.type === 'quiz' && s.randomize !== false && s.options.length > 1) {
      const order = permutation(s.options.length);
      return {
        ...s,
        options: order.map((i) => s.options[i]),
        correct: s.correct.map((c) => order.indexOf(c)).sort((a, b) => a - b),
      };
    }
    if (s.type === 'pairs') {
      const pairs = permutation(s.pairs.length).map((i) => s.pairs[i]);
      return { ...s, pairs, shuffle: shuffleIndices(pairs.length) };
    }
    return { ...s };
  });
}

export function publicSlide(s: GameSlide): PublicSlide {
  if (s.type === 'quiz') {
    return {
      type: 'quiz',
      question: s.question,
      image: s.image,
      options: s.options,
      multiple: s.multiple,
      picks: s.correct.length,
      time: s.time,
    };
  }
  if (s.type === 'pairs') {
    const shuffle = s.shuffle ?? s.pairs.map((_, i) => i);
    return {
      type: 'pairs',
      question: s.question,
      image: s.image,
      left: s.pairs.map((p) => p.left),
      right: shuffle.map((orig) => s.pairs[orig].right),
      time: s.time,
    };
  }
  return { type: 'info', title: s.title, text: s.text, image: s.image };
}

/** Fraction 0..1 of the answer that is right. */
export function scoreFraction(s: GameSlide, answer: unknown): number {
  if (s.type === 'quiz') {
    if (!s.multiple) return typeof answer === 'number' && s.correct.includes(answer) ? 1 : 0;
    if (!Array.isArray(answer)) return 0;
    const picked = new Set(answer.filter((x): x is number => typeof x === 'number'));
    let hits = 0;
    let misses = 0;
    picked.forEach((i) => (s.correct.includes(i) ? hits++ : misses++));
    // every wrong pick cancels a right one
    return Math.max(0, (hits - misses) / s.correct.length);
  }
  if (s.type === 'pairs') {
    if (!Array.isArray(answer)) return 0;
    const shuffle = s.shuffle ?? s.pairs.map((_, i) => i);
    let right = 0;
    s.pairs.forEach((_, left) => {
      const shown = answer[left];
      if (typeof shown === 'number' && shuffle[shown] === left) right++;
    });
    return right / s.pairs.length;
  }
  return 0;
}

/** Faster right answers earn more: maxPoints at once, minPoints at the buzzer. */
export function points(fraction: number, elapsedMs: number, limitMs: number, sc: Pick<Scoring, 'maxPoints' | 'minPoints'>): number {
  if (fraction <= 0) return 0;
  const t = Math.min(Math.max(elapsedMs / limitMs, 0), 1);
  const max = Math.max(sc.maxPoints, sc.minPoints);
  const min = Math.min(sc.maxPoints, sc.minPoints);
  return Math.round(fraction * (max - (max - min) * t));
}

export function correctRight(s: GameSlide): number[] {
  if (s.type !== 'pairs') return [];
  const shuffle = s.shuffle ?? s.pairs.map((_, i) => i);
  return s.pairs.map((_, left) => shuffle.indexOf(left));
}

type AnswerRow = { player_id: string; slide_index: number; answer: unknown; score_fraction: number; points: number };

export function buildReveal(s: GameSlide, index: number, answers: AnswerRow[]): Reveal | null {
  const here = answers.filter((a) => a.slide_index === index);
  if (s.type === 'quiz') {
    const counts = s.options.map(() => 0);
    for (const a of here) {
      const picks = Array.isArray(a.answer) ? a.answer : [a.answer];
      for (const p of new Set(picks)) if (typeof p === 'number' && counts[p] !== undefined) counts[p]++;
    }
    return { type: 'quiz', correct: s.correct, counts, answered: here.length };
  }
  if (s.type === 'pairs') {
    const cr = correctRight(s);
    const pairCorrect = s.pairs.map(() => 0);
    let perfect = 0;
    for (const a of here) {
      if (!Array.isArray(a.answer)) continue;
      cr.forEach((want, left) => {
        if ((a.answer as unknown[])[left] === want) pairCorrect[left]++;
      });
      if (a.score_fraction >= 1) perfect++;
    }
    return { type: 'pairs', correctRight: cr, pairCorrect, answered: here.length, perfect };
  }
  return null;
}

export function buildLeaderboard(
  players: { id: string; name: string }[],
  answers: AnswerRow[],
  lastIndex: number,
): LeaderRow[] {
  const rows = players.map((p) => {
    const mine = answers.filter((a) => a.player_id === p.id);
    const last = mine.find((a) => a.slide_index === lastIndex);
    return {
      id: p.id,
      name: p.name,
      score: mine.reduce((sum, a) => sum + a.points, 0),
      last: last?.points ?? 0,
      lastFraction: last ? last.score_fraction : null,
      rank: 0,
    };
  });
  rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

const empty = (): Media => ({ text: '' });

export function blankSlide(type: Slide['type'], scoring: Partial<Scoring> = {}): Slide {
  if (type === 'quiz')
    return {
      id: newId(),
      type,
      question: '',
      options: [empty(), empty(), empty(), empty()],
      correct: [0],
      multiple: false,
      randomize: true,
      ...DEFAULT_SCORING,
      ...scoring,
    };
  if (type === 'pairs')
    return {
      id: newId(),
      type,
      question: "З'єднайте пари",
      pairs: [
        { left: empty(), right: empty() },
        { left: empty(), right: empty() },
        { left: empty(), right: empty() },
      ],
      ...DEFAULT_SCORING,
      time: 45,
      ...scoring,
    };
  return { id: newId(), type: 'info', title: '', text: '' };
}

export const filled = (m: Media) => Boolean(m.text.trim() || m.image);

/** Returns a problem description for the editor, or null if the slide is playable. */
export function slideProblem(s: Slide): string | null {
  if (s.type === 'info') return !s.title.trim() && !s.image ? 'Додай заголовок або картинку' : null;
  if (!(s.time >= LIMITS.minTime && s.time <= LIMITS.maxTime)) return `Час від ${LIMITS.minTime} до ${LIMITS.maxTime} с`;
  if (!(s.maxPoints >= 0 && s.maxPoints <= LIMITS.maxPoints)) return `Макс. бали від 0 до ${LIMITS.maxPoints}`;
  if (!(s.minPoints >= 0 && s.minPoints <= s.maxPoints)) return 'Мін. бали мають бути від 0 до макс.';
  if (s.type === 'quiz') {
    if (!s.question.trim() && !s.image) return 'Немає питання';
    if (s.options.filter(filled).length < 2) return 'Потрібно хоча б 2 варіанти';
    if (!s.correct.length) return 'Познач правильну відповідь';
    if (s.correct.some((i) => !s.options[i] || !filled(s.options[i]))) return 'Правильний варіант порожній';
    return null;
  }
  if (s.pairs.length < 2) return 'Потрібно хоча б 2 пари';
  if (s.pairs.some((p) => !filled(p.left) || !filled(p.right))) return 'Є порожня пара';
  return null;
}

/** Drop empty quiz options while keeping the right answers pointing at the same choices. */
export function cleanSlide(s: Slide): Slide {
  if (s.type !== 'quiz') return s;
  const keep = s.options.map((o, i) => ({ o: { text: o.text.trim(), image: o.image }, i })).filter((x) => filled(x.o));
  const correct = keep.map((x, j) => (s.correct.includes(x.i) ? j : -1)).filter((j) => j >= 0);
  return { ...s, options: keep.map((x) => x.o), correct, multiple: false };
}
