/** A choice or pair side: text, photo, or both. */
export type Media = { text: string; image?: string };

export type Scoring = {
  time: number; // seconds
  maxPoints: number; // for an instant right answer
  minPoints: number; // for a right answer at the buzzer
};

export type QuizSlide = Scoring & {
  id: string;
  type: 'quiz';
  question: string;
  image?: string;
  options: Media[];
  correct: number[];
  multiple: boolean;
  /** show options to guests in a random order (default on) */
  randomize?: boolean;
};

export type PairsSlide = Scoring & {
  id: string;
  type: 'pairs';
  question: string;
  image?: string;
  pairs: { left: Media; right: Media }[];
};

export type InfoSlide = {
  id: string;
  type: 'info';
  title: string;
  text?: string;
  image?: string;
};

export type Slide = QuizSlide | PairsSlide | InfoSlide;

/** Slide as stored in a game snapshot: pairs carry the shuffle shown to everyone. */
export type GameSlide = Slide & { shuffle?: number[] };

/** What phones and the big screen may see while a question is open. */
export type PublicSlide =
  | { type: 'quiz'; question: string; image?: string; options: Media[]; multiple: boolean; picks: number; time: number }
  | { type: 'pairs'; question: string; image?: string; left: Media[]; right: Media[]; time: number }
  | { type: 'info'; title: string; text?: string; image?: string };

export type Reveal =
  | { type: 'quiz'; correct: number[]; counts: number[]; answered: number }
  | {
      type: 'pairs';
      /** correctRight[leftIndex] = index in the shuffled right list */
      correctRight: number[];
      /** how many players matched each left item correctly */
      pairCorrect: number[];
      answered: number;
      perfect: number;
    };

export type LeaderRow = {
  id: string;
  name: string;
  score: number;
  last: number; // points on the last question
  lastFraction: number | null; // null = did not answer
  rank: number;
};

export type Phase = 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'info' | 'end';

export type PublicState = {
  rev: number;
  phase: Phase;
  title: string;
  code: string;
  index: number; // -1 in lobby
  total: number;
  slide: PublicSlide | null;
  startedAt: number | null; // server ms
  endsAt: number | null; // server ms
  reveal: Reveal | null;
  revealedAt?: number; // server ms when the answer was shown
  leaderboard: LeaderRow[];
};

export type Quiz = {
  id: string;
  title: string;
  slides: Slide[];
  created_at: string;
  updated_at: string;
};
