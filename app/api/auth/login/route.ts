import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminToken } from '@/lib/auth';
import { fail } from '@/lib/http';

export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const token = await adminToken();
  if (!token) return fail('На сервері не заданий ADMIN_PASSWORD', 500);
  if (!password || password !== process.env.ADMIN_PASSWORD) return fail('Невірний пароль', 401);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 60,
  });
  return res;
}
