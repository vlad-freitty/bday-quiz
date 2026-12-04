'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LockKey } from '@phosphor-icons/react';
import { api } from '@/lib/client';
import styles from '../admin.module.css';

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/admin';
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return setError('Введи пароль');
    setBusy(true);
    setError('');
    try {
      await api('/api/auth/login', { method: 'POST', json: { password } });
      router.replace(next.startsWith('/') ? next : '/admin');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className={styles.center}>
      <form className={`card ${styles.login}`} onSubmit={submit}>
        <LockKey size={32} weight="duotone" className="gold" />
        <h1 className="heading-5">Вхід для ведучого</h1>
        <input
          className="field"
          type="password"
          autoFocus
          placeholder="Пароль"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="body-6 error">{error}</p>}
        <button className="btn btn-primary button-md" disabled={busy}>
          {busy ? 'Перевіряю' : 'Увійти'}
        </button>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
