'use client';

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { 'Content-Type': 'application/json', ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Помилка ${res.status}`);
  return data;
}

/** Shrinks a photo to at most 1600px on the long side so uploads stay small and fast. */
export async function shrinkImage(file: File, max = 1600): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), type, 0.86));
}

export async function uploadImage(file: File): Promise<string> {
  const blob = await shrinkImage(file);
  const form = new FormData();
  form.append('file', blob, file.name);
  const { url } = await api<{ url: string }>('/api/admin/upload', { method: 'POST', body: form });
  return url;
}

/** Server clock offset so every phone counts down to the same moment. */
export async function measureOffset(): Promise<number> {
  const samples: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const { now } = await api<{ now: number }>('/api/time');
    const t1 = Date.now();
    samples.push(now - (t0 + t1) / 2);
  }
  samples.sort((a, b) => a - b);
  return samples[1];
}
