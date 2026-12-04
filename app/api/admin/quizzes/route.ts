import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase-server';
import { guard } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  return guard(async () => {
    const { data, error } = await db()
      .from('quizzes')
      .select('id, title, slides, created_at, updated_at')
      .order('updated_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ quizzes: data });
  });
}

export async function POST(req: Request) {
  return guard(async () => {
    const body = (await req.json().catch(() => ({}))) as { title?: string; slides?: unknown[] };
    const { data, error } = await db()
      .from('quizzes')
      .insert({ title: body.title?.trim() || 'Квіз на ДН', slides: Array.isArray(body.slides) ? body.slides : [] })
      .select('id')
      .single();
    if (error) throw error;
    return NextResponse.json({ id: data.id });
  });
}
