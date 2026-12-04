import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase-server';
import { fail, guard } from '@/lib/http';
import { GRACE_MS, points, scoreFraction } from '@/lib/game';
import { loadGame } from '@/lib/server-game';

export async function POST(req: Request) {
  return guard(async () => {
    const now = Date.now();
    const body = (await req.json().catch(() => ({}))) as {
      gameId?: string;
      playerId?: string;
      token?: string;
      index?: number;
      answer?: unknown;
    };
    if (!body.gameId || !body.playerId || !body.token || typeof body.index !== 'number') return fail('Неповний запит');
    const { data: player, error } = await db()
      .from('players')
      .select('id, token')
      .eq('id', body.playerId)
      .eq('game_id', body.gameId)
      .maybeSingle();
    if (error) throw error;
    if (!player || player.token !== body.token) return fail('Гравця не знайдено', 403);
    const loaded = await loadGame(body.gameId);
    if (!loaded) return fail('Гру не знайдено', 404);
    const { game, state } = loaded;
    if (state.phase !== 'question' || state.index !== body.index || !state.startedAt || !state.endsAt)
      return fail('Час на відповідь вийшов', 409);
    if (now < state.startedAt - 500) return fail('Питання ще не відкрилось', 409);
    if (now > state.endsAt + GRACE_MS) return fail('Час на відповідь вийшов', 409);
    const slide = game.slides[body.index];
    if (!slide || slide.type === 'info') return fail('На цей слайд не відповідають', 409);
    const fraction = scoreFraction(slide, body.answer);
    const pts = points(fraction, now - state.startedAt, state.endsAt - state.startedAt, slide);
    const { error: e2 } = await db().from('answers').insert({
      game_id: game.id,
      player_id: player.id,
      slide_index: body.index,
      answer: body.answer ?? null,
      score_fraction: fraction,
      points: pts,
    });
    if (e2 && e2.code !== '23505') throw e2;
    return NextResponse.json({ ok: true, already: e2?.code === '23505' });
  });
}
