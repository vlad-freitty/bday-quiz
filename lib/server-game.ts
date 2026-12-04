import 'server-only';
import { db } from './supabase-server';
import { buildLeaderboard, buildReveal, COUNTDOWN_MS, publicSlide } from './game';
import type { GameSlide, PublicState } from './types';

export type GameRow = { id: string; code: string; quiz_id: string | null; slides: GameSlide[] };

export async function loadGame(gameId: string): Promise<{ game: GameRow; state: PublicState } | null> {
  const [g, s] = await Promise.all([
    db().from('games').select('id, code, quiz_id, slides').eq('id', gameId).maybeSingle(),
    db().from('game_state').select('state').eq('game_id', gameId).maybeSingle(),
  ]);
  if (g.error) throw g.error;
  if (s.error) throw s.error;
  if (!g.data || !s.data) return null;
  return { game: g.data as GameRow, state: s.data.state as PublicState };
}

/** Writes the next state only if nobody else moved the game since `prev` was read. */
export async function saveState(gameId: string, prev: PublicState, next: PublicState): Promise<boolean> {
  const { data, error } = await db()
    .from('game_state')
    .update({ state: { ...next, rev: prev.rev + 1 }, updated_at: new Date().toISOString() })
    .eq('game_id', gameId)
    .eq('state->>rev', String(prev.rev))
    .select('game_id');
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

async function results(gameId: string) {
  const [p, a] = await Promise.all([
    db().from('players').select('id, name').eq('game_id', gameId),
    db().from('answers').select('player_id, slide_index, answer, score_fraction, points').eq('game_id', gameId),
  ]);
  if (p.error) throw p.error;
  if (a.error) throw a.error;
  return { players: p.data ?? [], answers: a.data ?? [] };
}

async function goTo(game: GameRow, state: PublicState, index: number): Promise<PublicState> {
  if (index >= game.slides.length) {
    const { players, answers } = await results(game.id);
    return { ...state, phase: 'end', slide: null, reveal: null, startedAt: null, endsAt: null, leaderboard: buildLeaderboard(players, answers, state.index) };
  }
  const s = game.slides[index];
  const now = Date.now();
  if (s.type === 'info') {
    return { ...state, phase: 'info', index, slide: publicSlide(s), reveal: null, startedAt: null, endsAt: null };
  }
  return {
    ...state,
    phase: 'question',
    index,
    slide: publicSlide(s),
    reveal: null,
    // answers open after the 3-2-1 countdown
    startedAt: now + COUNTDOWN_MS,
    endsAt: now + COUNTDOWN_MS + s.time * 1000,
  };
}

async function reveal(game: GameRow, state: PublicState): Promise<PublicState> {
  const s = game.slides[state.index];
  const { players, answers } = await results(game.id);
  return {
    ...state,
    phase: 'reveal',
    endsAt: Math.min(state.endsAt ?? Date.now(), Date.now()),
    revealedAt: Date.now(),
    reveal: buildReveal(s, state.index, answers),
    leaderboard: buildLeaderboard(players, answers, state.index),
  };
}

export type HostAction = 'start' | 'next' | 'skip' | 'reveal' | 'end' | 'restart-question';

export async function applyAction(game: GameRow, state: PublicState, action: HostAction): Promise<PublicState | null> {
  switch (action) {
    case 'start':
      return state.phase === 'lobby' ? goTo(game, state, 0) : null;
    case 'reveal':
      return state.phase === 'question' ? reveal(game, state) : null;
    case 'next':
      if (state.phase === 'lobby') return goTo(game, state, 0);
      if (state.phase === 'question') return reveal(game, state);
      // no leaderboard between questions: the table shows only at the end
      if (state.phase === 'reveal') return goTo(game, state, state.index + 1);
      if (state.phase === 'leaderboard' || state.phase === 'info') return goTo(game, state, state.index + 1);
      return null;
    case 'skip':
      return state.phase === 'reveal' || state.phase === 'leaderboard' || state.phase === 'info'
        ? goTo(game, state, state.index + 1)
        : null;
    case 'restart-question': {
      if (state.phase !== 'question' && state.phase !== 'reveal') return null;
      await db().from('answers').delete().eq('game_id', game.id).eq('slide_index', state.index);
      return goTo(game, state, state.index);
    }
    case 'end':
      return goTo(game, state, game.slides.length);
  }
}
