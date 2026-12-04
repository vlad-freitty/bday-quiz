'use client';

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import { ArrowClockwise, ArrowRight, CornersOut, House, Pause, Play, StopCircle } from '@phosphor-icons/react';
import { api } from '@/lib/client';
import { useServerNow } from '@/lib/hooks';
import { HostView, type HostData } from '@/components/HostView';
import { LightboxProvider } from '@/components/Lightbox';
import { ThemeToggle } from '@/components/ThemeToggle';
import type { PublicState } from '@/lib/types';
import s from '@/components/host.module.css';

type Action = 'start' | 'next' | 'skip' | 'reveal' | 'end' | 'restart-question';

/** How long the right answer and the chart stay on screen before the next slide. */
const REVEAL_MS = 8000;

export default function HostPage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [data, setData] = useState<HostData | null>(null);
  const [error, setError] = useState('');
  const [qrSvg, setQrSvg] = useState('');
  const [joinUrl, setJoinUrl] = useState('');
  const busy = useRef(false);
  const autoRevealed = useRef(-1);
  const autoNext = useRef(-1);
  const [paused, setPaused] = useState(false);
  const live = data?.state.phase === 'question' || data?.state.phase === 'reveal';
  const { now } = useServerNow(true, live ? 100 : 500);

  useEffect(() => {
    document.documentElement.classList.add('host');
    return () => document.documentElement.classList.remove('host');
  }, []);

  const poll = useCallback(async () => {
    try {
      const d = await api<HostData>(`/api/host/${gameId}`);
      setData((prev) => (busy.current && prev && prev.state.rev > d.state.rev ? prev : d));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [gameId]);

  useEffect(() => {
    poll();
    const t = setInterval(poll, 800);
    return () => clearInterval(t);
  }, [poll]);

  const code = data?.state.code;
  useEffect(() => {
    if (!code) return;
    const url = `${window.location.origin}/j/${code}`;
    setJoinUrl(url);
    QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#181818', light: '#ffffff' } }).then(setQrSvg);
  }, [code]);

  const act = useCallback(
    async (action: Action) => {
      if (busy.current || !data) return;
      busy.current = true;
      try {
        const res = await api<{ state: PublicState }>(`/api/host/${gameId}`, {
          method: 'POST',
          json: { action, rev: data.state.rev },
        });
        if (res.state) setData((d) => (d ? { ...d, state: res.state, answered: res.state.index === d.state.index ? d.answered : 0 } : d));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        busy.current = false;
      }
    },
    [data, gameId],
  );

  // Close the question when time runs out or everyone has answered.
  useEffect(() => {
    if (!data || data.state.phase !== 'question' || !data.state.endsAt) return;
    const everyone = data.players.length > 0 && data.answered >= data.players.length;
    if ((now >= data.state.endsAt + 600 || everyone) && autoRevealed.current !== data.state.rev) {
      autoRevealed.current = data.state.rev;
      act('reveal');
    }
  }, [data, now, act]);

  // After the answer is shown, move on by itself unless the host paused it.
  useEffect(() => {
    const st = data?.state;
    if (!st || st.phase !== 'reveal' || paused) return;
    const at = st.revealedAt ?? st.endsAt;
    if (at && now >= at + REVEAL_MS && autoNext.current !== st.rev) {
      autoNext.current = st.rev;
      act('next');
    }
  }, [data, now, paused, act]);

  const phase = data?.state.phase;
  useEffect(() => {
    if (phase !== 'reveal') setPaused(false);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'end') return;
    const end = Date.now() + 4000;
    const colors = ['#ffc53d', '#ff5a5f', '#3da5ff', '#22c3a6', '#9b7bff', '#ff6fb5'];
    const frame = () => {
      confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors });
      confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    const t = setTimeout(frame, 1200);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (phase !== 'end') act('next');
      } else if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, phase]);

  if (!data) {
    return (
      <main className={s.screen} style={{ justifyContent: 'center', alignItems: 'center' }}>
        {error ? <p className="heading-5 error">{error}</p> : <div className="skeleton" style={{ width: '60%', height: '40%' }} />}
      </main>
    );
  }

  const st = data.state;
  const isLast = st.index + 1 >= st.total;
  const nextLabel =
    st.phase === 'lobby'
      ? 'Почати'
      : st.phase === 'question'
        ? 'Показати відповідь'
        : isLast
            ? 'Фінал'
            : 'Далі';

  return (
    <LightboxProvider>
    <main>
      <HostView data={data} now={now} joinUrl={joinUrl} qrSvg={qrSvg} onStart={() => act('start')} />
      {st.phase === 'reveal' && !paused && (st.revealedAt ?? st.endsAt) && (
        <div
          className={s.autoBar}
          style={{ transform: `scaleX(${Math.max(0, 1 - (now - (st.revealedAt ?? st.endsAt ?? now)) / REVEAL_MS)})` }}
        />
      )}
      {error && <p className={`body-6 error ${s.hint}`}>{error}</p>}
      <nav className={s.controls} aria-label="Керування грою">
        <Link href="/admin" className="btn btn-ghost button-sm" aria-label="До адмінки">
          <House size={16} />
        </Link>
        <ThemeToggle />
        <button className="btn btn-ghost button-sm" onClick={toggleFullscreen} aria-label="На весь екран (F)">
          <CornersOut size={16} />
        </button>
        {(st.phase === 'question' || st.phase === 'reveal') && (
          <button
            className="btn btn-ghost button-sm"
            aria-label="Повторити питання"
            onClick={() => confirm('Почати це питання заново? Відповіді на нього зітруться.') && act('restart-question')}
          >
            <ArrowClockwise size={16} />
          </button>
        )}
        {st.phase !== 'lobby' && st.phase !== 'end' && (
          <button className="btn btn-ghost button-sm" aria-label="Завершити гру" onClick={() => confirm('Завершити гру й показати переможців?') && act('end')}>
            <StopCircle size={16} />
          </button>
        )}
        {st.phase === 'reveal' && (
          <button className="btn button-sm" onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={16} weight="fill" /> : <Pause size={16} weight="fill" />} {paused ? 'Продовжити' : 'Пауза'}
          </button>
        )}
        {st.phase !== 'end' && st.phase !== 'lobby' && (
          <button
            className="btn btn-primary button-md"
            onClick={() => act('next')}
          >
            {nextLabel} <ArrowRight size={16} weight="bold" />
          </button>
        )}
      </nav>
    </main>
    </LightboxProvider>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
}
