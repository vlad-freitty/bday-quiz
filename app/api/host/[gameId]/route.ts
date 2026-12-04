import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase-server';
import { fail, guard } from '@/lib/http';
import { applyAction, loadGame, saveState, type HostAction } from '@/lib/server-game';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ gameId: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return guard(async () => {
    const { gameId } = await params;
    const loaded = await loadGame(gameId);
    if (!loaded) return fail('Гру не знайдено', 404);
    const { state } = loaded;
    const [p, a] = await Promise.all([
      db().from('players').select('id, name').eq('game_id', gameId).order('joined_at'),
      state.index >= 0
        ? db().from('answers').select('player_id').eq('game_id', gameId).eq('slide_index', state.index)
        : Promise.resolve({ data: [] as { player_id: string }[], error: null }),
    ]);
    if (p.error) throw p.error;
    if (a.error) throw a.error;
    return NextResponse.json(
      { state, players: p.data, answered: (a.data ?? []).length, now: Date.now() },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  });
}

export async function POST(req: Request, { params }: Ctx) {
  return guard(async () => {
    const { gameId } = await params;
    const { action, rev } = (await req.json().catch(() => ({}))) as { action?: HostAction; rev?: number };
    const loaded = await loadGame(gameId);
    if (!loaded) return fail('Гру не знайдено', 404);
    const { game, state } = loaded;
    if (typeof rev === 'number' && rev !== state.rev) return NextResponse.json({ state, stale: true });
    const next = await applyAction(game, state, action ?? 'next');
    if (!next) return NextResponse.json({ state, noop: true });
    const ok = await saveState(gameId, state, next);
    const fresh = ok ? { ...next, rev: state.rev + 1 } : (await loadGame(gameId))?.state;
    return NextResponse.json({ state: fresh, stale: !ok });
  });
}
