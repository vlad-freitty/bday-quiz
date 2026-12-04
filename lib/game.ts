import type { GameSlide, LeaderRow, PublicSlide, Reveal, Slide } from './types';

export const MAX_POINTS = 1000;
export const GRACE_MS = 1500;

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

export function snapshotSlides(slides: Slide[]): GameSlide[] {
  return slides.map((s) => (s.type === 'pairs' ? { ...s, shuffle: shuffleIndices(s.pairs.length) } : { ...s }));
}

export function publicSlide(s: GameSlide): PublicSlide {
  if (s.type === 'quiz') {
    return { type: 'quiz', question: s.question, image: s.image, options: s.options, time: s.time };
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
  if (s.type === 'quiz') return answer === s.correct ? 1 : 0;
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

/** Faster right answers earn more: 1000 at once, 500 at the buzzer. */
export function points(fraction: number, elapsedMs: number, limitMs: number): number {
  if (fraction <= 0) return 0;
  const t = Math.min(Math.max(elapsedMs / limitMs, 0), 1);
  return Math.round(fraction * MAX_POINTS * (1 - t / 2));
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
    for (const a of here) if (typeof a.answer === 'number' && counts[a.answer] !== undefined) counts[a.answer]++;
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

export function blankSlide(type: Slide['type']): Slide {
  if (type === 'quiz') return { id: newId(), type, question: '', options: ['', '', '', ''], correct: 0, time: 20 };
  if (type === 'pairs')
    return {
      id: newId(),
      type,
      question: "З'єднайте пари",
      pairs: [
        { left: '', right: '' },
        { left: '', right: '' },
        { left: '', right: '' },
      ],
      time: 45,
    };
  return { id: newId(), type: 'info', title: '', text: '' };
}

/** Returns a problem description for the editor, or null if the slide is playable. */
export function slideProblem(s: Slide): string | null {
  if (s.type === 'quiz') {
    if (!s.question.trim()) return 'Немає тексту питання';
    if (s.options.filter((o) => o.trim()).length < 2) return 'Потрібно хоча б 2 варіанти';
    if (!s.options[s.correct]?.trim()) return 'Правильний варіант порожній';
    return null;
  }
  if (s.type === 'pairs') {
    if (s.pairs.length < 2) return 'Потрібно хоча б 2 пари';
    if (s.pairs.some((p) => !p.left.trim() || !p.right.trim())) return 'Є порожня пара';
    return null;
  }
  if (!s.title.trim() && !s.image) return 'Додай заголовок або картинку';
  return null;
}

/** Drop empty quiz options while keeping the right answer pointing at the same text. */
export function cleanSlide(s: Slide): Slide {
  if (s.type !== 'quiz') return s;
  const keep = s.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
  return { ...s, options: keep.map((x) => x.o), correct: Math.max(0, keep.findIndex((x) => x.i === s.correct)) };
}
