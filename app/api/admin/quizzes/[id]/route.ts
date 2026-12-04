import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase-server';
import { fail, guard } from '@/lib/http';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  return guard(async () => {
    const { id } = await params;
    const { data, error } = await db().from('quizzes').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) return fail('Квіз не знайдено', 404);
    return NextResponse.json({ quiz: data });
  });
}

export async function PUT(req: Request, { params }: Ctx) {
  return guard(async () => {
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { title?: string; slides?: unknown[] };
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.title === 'string') patch.title = body.title;
    if (Array.isArray(body.slides)) patch.slides = body.slides;
    const { error } = await db().from('quizzes').update(patch).eq('id', id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return guard(async () => {
    const { id } = await params;
    const { error } = await db().from('quizzes').delete().eq('id', id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  });
}
