'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Cake, Copy, PencilSimple, Play, Plus, SignOut, Trash } from '@phosphor-icons/react';
import { api } from '@/lib/client';
import type { Quiz } from '@/lib/types';
import { plural } from '@/lib/format';
import { ThemeToggle } from '@/components/ThemeToggle';
import styles from './admin.module.css';

export default function AdminHome() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    try {
      const { quizzes } = await api<{ quizzes: Quiz[] }>('/api/admin/quizzes');
      setQuizzes(quizzes);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function create(copyOf?: Quiz) {
    setBusy('new');
    try {
      const { id } = await api<{ id: string }>('/api/admin/quizzes', {
        method: 'POST',
        json: copyOf ? { title: `${copyOf.title} (копія)`, slides: copyOf.slides } : { title: 'Квіз на ДН' },
      });
      router.push(`/admin/quiz/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function remove(q: Quiz) {
    if (!confirm(`Видалити «${q.title}»? Це не можна скасувати.`)) return;
    setBusy(q.id);
    try {
      await api(`/api/admin/quizzes/${q.id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  }

  async function start(q: Quiz) {
    setBusy(q.id);
    setError('');
    try {
      const { gameId } = await api<{ gameId: string }>('/api/admin/games', { method: 'POST', json: { quizId: q.id } });
      router.push(`/host/${gameId}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/admin/login');
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Cake size={28} weight="duotone" className="gold" />
        <h1 className="heading-5">Мої квізи</h1>
        <div className="spacer" />
        <button className="btn btn-primary button-sm" onClick={() => create()} disabled={busy === 'new'}>
          <Plus size={16} weight="bold" /> Новий квіз
        </button>
        <ThemeToggle />
        <button className="btn btn-ghost button-sm" onClick={logout} aria-label="Вийти">
          <SignOut size={16} />
        </button>
      </header>

      {error && <p className="body-6 error">{error}</p>}

      {quizzes === null ? (
        <div className="stack">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton" style={{ height: 88 }} />
          ))}
        </div>
      ) : quizzes.length === 0 ? (
        <div className={`card ${styles.empty}`}>
          <Cake size={48} weight="duotone" className="gold" />
          <h2 className="heading-5">Ще немає жодного квізу</h2>
          <p className="body-6 muted">Створи квіз, додай питання й пари, а потім запусти гру. Гості зайдуть з телефонів за QR кодом.</p>
          <button className="btn btn-primary button-md" onClick={() => create()}>
            <Plus size={16} weight="bold" /> Створити квіз
          </button>
        </div>
      ) : (
        <ul className={styles.list}>
          {quizzes.map((q) => (
            <li key={q.id} className={`card ${styles.item}`}>
              <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                <Link href={`/admin/quiz/${q.id}`} className={`title-1 ${styles.link}`}>
                  {q.title}
                </Link>
                <span className="caption-4 muted">
                  {q.slides.length} {plural(q.slides.length, ['слайд', 'слайди', 'слайдів'])} · змінено{' '}
                  {new Date(q.updated_at).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              </div>
              <div className="spacer" />
              <Link href={`/admin/quiz/${q.id}`} className="btn btn-ghost button-sm">
                <PencilSimple size={16} /> Редагувати
              </Link>
              <button className="btn btn-ghost button-sm" onClick={() => create(q)} aria-label="Дублювати">
                <Copy size={16} />
              </button>
              <button className="btn btn-ghost btn-danger button-sm" onClick={() => remove(q)} aria-label="Видалити">
                <Trash size={16} />
              </button>
              <button className="btn btn-primary button-sm" onClick={() => start(q)} disabled={busy === q.id}>
                <Play size={16} weight="fill" /> {busy === q.id ? 'Запускаю' : 'Запустити гру'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

