import { NextResponse } from 'next/server';

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function guard<T>(fn: () => Promise<T>): Promise<T | NextResponse> {
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    const msg =
      e instanceof Error
        ? e.message
        : typeof e === 'object' && e && 'message' in e
          ? String((e as { message: unknown }).message)
          : 'Помилка сервера';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
