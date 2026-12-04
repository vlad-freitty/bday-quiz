import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase-server';
import { fail, guard } from '@/lib/http';
import { cleanSlide, normalizeSlide, slideProblem, snapshotSlides } from '@/lib/game';
import type { PublicState, Slide } from '@/lib/types';

export async function POST(req: Request) {
  return guard(async () => {
    const { quizId } = (await req.json().catch(() => ({}))) as { quizId?: string };
    const { data: quiz, error } = await db()
      .from('quizzes')
      .select('id, title, slides')
      .eq('id', quizId ?? '')
      .maybeSingle();
    if (error) throw error;
    if (!quiz) return fail('Квіз не знайдено', 404);
    const slides = (quiz.slides as Slide[]).map(normalizeSlide).map(cleanSlide);
    if (!slides.length) return fail('У квізі немає слайдів');
    const bad = slides.findIndex((s) => slideProblem(s));
    if (bad >= 0) return fail(`Слайд ${bad + 1}: ${slideProblem(slides[bad])}`);

    const since = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
    const { data: recent } = await db().from('games').select('code').gte('created_at', since);
    const taken = new Set((recent ?? []).map((r) => r.code));
    let code = '';
    for (let i = 0; i < 50 && (!code || taken.has(code)); i++) code = String(1000 + Math.floor(Math.random() * 9000));

    const { data: game, error: e2 } = await db()
      .from('games')
      .insert({ code, quiz_id: quiz.id, slides: snapshotSlides(slides) })
      .select('id')
      .single();
    if (e2) throw e2;
    const state: PublicState = {
      rev: 0,
      phase: 'lobby',
      title: quiz.title,
      code,
      index: -1,
      total: slides.length,
      slide: null,
      startedAt: null,
      endsAt: null,
      reveal: null,
      leaderboard: [],
    };
    const { error: e3 } = await db().from('game_state').insert({ game_id: game.id, state });
    if (e3) throw e3;
    return NextResponse.json({ gameId: game.id, code });
  });
}
