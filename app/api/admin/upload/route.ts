import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/supabase-server';
import { fail, guard } from '@/lib/http';

export async function POST(req: Request) {
  return guard(async () => {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return fail('Файл не отримано');
    if (file.size > 4 * 1024 * 1024) return fail('Файл більший за 4 МБ');
    const ext =
      file.type === 'image/png' ? 'png' : file.type === 'image/gif' ? 'gif' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${new Date().toISOString().slice(0, 10)}/${randomBytes(8).toString('hex')}.${ext}`;
    const { error } = await db()
      .storage.from('images')
      .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
    if (error) throw error;
    const { data } = db().storage.from('images').getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl });
  });
}
