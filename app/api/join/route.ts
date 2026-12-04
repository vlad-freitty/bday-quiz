import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/supabase-server';
import { fail, guard } from '@/lib/http';

export async function POST(req: Request) {
  return guard(async () => {
    const body = (await req.json().catch(() => ({}))) as { code?: string; name?: string };
    const code = String(body.code ?? '').replace(/\D/g, '');
    const name = String(body.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!code) return fail('Введи код гри');
    if (!name) return fail("Введи ім'я");
    const since = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
    const { data: game, error } = await db()
      .from('games')
      .select('id')
      .eq('code', code)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!game) return fail('Гру з таким кодом не знайдено', 404);
    const token = randomBytes(18).toString('base64url');
    const { data: player, error: e2 } = await db()
      .from('players')
      .insert({ game_id: game.id, name, token })
      .select('id')
      .single();
    if (e2) throw e2;
    return NextResponse.json({ gameId: game.id, playerId: player.id, token, name, now: Date.now() });
  });
}
