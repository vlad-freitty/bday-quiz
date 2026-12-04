'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { Check, CheckCircle, Eye, HourglassMedium, Trophy, XCircle } from '@phosphor-icons/react';
import { api } from '@/lib/client';
import { browserDb } from '@/lib/supabase-browser';
import { LETTERS, useServerNow } from '@/lib/hooks';
import type { Media, PublicSlide, PublicState } from '@/lib/types';
import { LightboxProvider, useZoom, ZoomButton } from './Lightbox';
import { ThemeToggle } from './ThemeToggle';
import s from './player.module.css';

type Session = { gameId: string; playerId: string; token: string; name: string };

export function Player({ initialCode }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode ?? '');
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  const lost = useCallback(() => {
    localStorage.removeItem(`bq:${code}`);
    setSession(null);
  }, [code]);

  useEffect(() => {
    if (!initialCode) return setSession(null);
    try {
      const raw = localStorage.getItem(`bq:${initialCode}`);
      setSession(raw ? (JSON.parse(raw) as Session) : null);
    } catch {
      setSession(null);
    }
  }, [initialCode]);

  if (session === undefined) return <main className={s.page} />;
  if (!session) {
    return (
      <JoinForm
        code={code}
        askCode={!initialCode}
        onJoined={(c, sess) => {
          localStorage.setItem(`bq:${c}`, JSON.stringify(sess));
          setCode(c);
          setSession(sess);
          if (!initialCode) window.history.replaceState(null, '', `/j/${c}`);
        }}
      />
    );
  }
  return (
    <Game session={session} onLost={lost} />
  );
}

function JoinForm({ code: initial, askCode, onJoined }: { code: string; askCode: boolean; onJoined: (code: string, s: Session) => void }) {
  const [code, setCode] = useState(initial);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = code.replace(/\D/g, '');
    if (c.length !== 4) return setError('Код складається з 4 цифр');
    if (!name.trim()) return setError("Введи своє ім'я");
    setBusy(true);
    setError('');
    try {
      const r = await api<Session>('/api/join', { method: 'POST', json: { code: c, name } });
      onJoined(c, { gameId: r.gameId, playerId: r.playerId, token: r.token, name: r.name });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className={`${s.page} ${s.center}`}>
      <form className={s.join} onSubmit={submit}>
        <span className={s.cake} aria-hidden>
          🎂
        </span>
        <h1 className="heading-4">Квіз на ДН</h1>
        {askCode && (
          <label className="stack" style={{ gap: 8 }}>
            <span className="caption-3 muted">Код гри з екрана</span>
            <input
              className={`field heading-5 tabular ${s.codeInput}`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="1234"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
        )}
        <label className="stack" style={{ gap: 8 }}>
          <span className="caption-3 muted">Як тебе звати</span>
          <input
            className="field title-1"
            autoFocus={!askCode}
            maxLength={24}
            autoComplete="nickname"
            placeholder="Ім'я"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && <p className="body-6 error">{error}</p>}
        <button className="btn btn-primary btn-lg button-lg" disabled={busy}>
          {busy ? 'Заходжу' : 'Грати'}
        </button>
      </form>
    </main>
  );
}

function Game({ session, onLost }: { session: Session; onLost: () => void }) {
  const [state, setState] = useState<PublicState | null>(null);
  const [answers, setAnswers] = useState<Record<number, unknown>>({});
  const [sendError, setSendError] = useState('');
  const answersKey = `bq:${session.gameId}:${session.playerId}:answers`;
  const { now } = useServerNow(state?.phase === 'question', 200);

  const accept = useCallback((next: PublicState) => {
    setState((prev) => (prev && prev.rev > next.rev ? prev : next));
  }, []);

  useEffect(() => {
    try {
      setAnswers(JSON.parse(localStorage.getItem(answersKey) || '{}'));
    } catch {}
  }, [answersKey]);

  useEffect(() => {
    const sb = browserDb();
    let alive = true;
    const load = async () => {
      const { data, error } = await sb.from('game_state').select('state').eq('game_id', session.gameId).maybeSingle();
      if (!alive) return;
      if (!error && data) accept(data.state as PublicState);
      if (!error && !data) onLost();
    };
    load();
    const channel = sb
      .channel(`game:${session.gameId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'game_state', filter: `game_id=eq.${session.gameId}` },
        (payload) => accept((payload.new as { state: PublicState }).state),
      )
      .subscribe();
    const t = setInterval(load, 3000);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
      sb.removeChannel(channel);
    };
  }, [session.gameId, accept, onLost]);

  const send = useCallback(
    async (index: number, answer: unknown) => {
      setSendError('');
      setAnswers((a) => {
        const next = { ...a, [index]: answer };
        localStorage.setItem(answersKey, JSON.stringify(next));
        return next;
      });
      try {
        await api('/api/answer', {
          method: 'POST',
          json: { gameId: session.gameId, playerId: session.playerId, token: session.token, index, answer },
        });
      } catch (e) {
        const msg = (e as Error).message;
        if (msg === 'Гравця не знайдено') return onLost();
        setSendError(msg);
        if (msg !== 'Час на відповідь вийшов') {
          setAnswers((a) => {
            const next = { ...a };
            delete next[index];
            localStorage.setItem(answersKey, JSON.stringify(next));
            return next;
          });
        }
      }
    },
    [answersKey, session, onLost],
  );

  const me = state?.leaderboard.find((r) => r.id === session.playerId);
  const phase = state?.phase;

  useEffect(() => {
    if (phase === 'end' && me && me.rank <= 3) {
      confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 } });
    }
  }, [phase, me]);

  if (!state) {
    return (
      <main className={s.page}>
        <div className="skeleton" style={{ height: 48 }} />
        <div className="skeleton" style={{ height: 320, marginTop: 24 }} />
      </main>
    );
  }

  const slide = state.slide;
  const myAnswer = answers[state.index];
  const answered = myAnswer !== undefined;

  return (
    <LightboxProvider>
    <main className={s.page}>
      <header className={s.top}>
        <span className="title-3">{session.name}</span>
        <div className="spacer" />
        {state.index >= 0 && state.phase !== 'end' && (
          <span className="caption-4 muted tabular">
            {state.index + 1} / {state.total}
          </span>
        )}
        <span className={`body-1 tabular ${s.score}`}>{me?.score ?? 0}</span>
        <ThemeToggle />
      </header>

      {state.phase === 'lobby' && (
        <Center icon={<HourglassMedium size={56} weight="duotone" className="gold" />} title="Ти в грі">
          Чекаємо, поки ведучий почне. Дивись на великий екран.
        </Center>
      )}

      {state.phase === 'info' && slide?.type === 'info' && (
        <Center icon={<Eye size={56} weight="duotone" className="gold" />} title={slide.title || 'Дивись на екран'}>
          {slide.title ? 'Дивись на екран' : ''}
        </Center>
      )}

      {state.phase === 'question' && slide && slide.type !== 'info' && (
        <>
          <TimeBar startedAt={state.startedAt} endsAt={state.endsAt} now={now} />
          {answered ? (
            <Center icon={<CheckCircle size={56} weight="duotone" className="gold" />} title="Відповідь прийнята">
              {sendError || 'Чекаємо на інших'}
            </Center>
          ) : slide.type === 'quiz' ? (
            <QuizAnswer key={state.index + ':' + state.rev} slide={slide} onSubmit={(a) => send(state.index, a)} />
          ) : (
            <PairsAnswer key={state.index + ':' + state.rev} slide={slide} onSubmit={(m) => send(state.index, m)} />
          )}
          {sendError && !answered && <p className="body-6 error">{sendError}</p>}
        </>
      )}

      {state.phase === 'reveal' && slide && <RevealView state={state} slide={slide} me={me} myAnswer={myAnswer} />}

      {state.phase === 'leaderboard' && me && (
        <Center icon={<Trophy size={56} weight="duotone" className="gold" />} title={`${me.rank} місце`}>
          {me.rank === 1
            ? `У тебе ${me.score} балів, ти лідируєш`
            : `У тебе ${me.score} балів. До лідера ${state.leaderboard[0].score - me.score}`}
        </Center>
      )}

      {state.phase === 'end' && (
        <Center icon={<Trophy size={64} weight="fill" className="gold" />} title={me ? `${me.rank} місце` : 'Гру завершено'}>
          {me ? `Фінальний рахунок: ${me.score}. Дякуємо за гру` : 'Дякуємо за гру'}
        </Center>
      )}
    </main>
    </LightboxProvider>
  );
}

function Center({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <section className={`${s.centerBlock} pop`}>
      {icon}
      <h1 className="heading-4">{title}</h1>
      {children && <p className="body-3 muted">{children}</p>}
    </section>
  );
}

function TimeBar({ startedAt, endsAt, now }: { startedAt: number | null; endsAt: number | null; now: number }) {
  if (!startedAt || !endsAt) return null;
  const left = Math.max(0, endsAt - now);
  const frac = Math.min(1, left / (endsAt - startedAt));
  return (
    <div className={s.timeRow}>
      <div className={s.timeTrack}>
        <div className={`${s.timeFill} ${left < 5000 ? s.timeHot : ''}`} style={{ transform: `scaleX(${frac})` }} />
      </div>
      <span className="body-1 tabular">{Math.ceil(left / 1000)}</span>
    </div>
  );
}

/** Photo of the question; tap to open full screen. */
function QuestionHead({ question, image }: { question: string; image?: string }) {
  const zoom = useZoom();
  return (
    <>
      {image && (
        <button className={s.qImage} onClick={() => zoom(image)} aria-label="Відкрити фото питання">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" />
          <ZoomButton src={image} />
        </button>
      )}
      {question && <h1 className="heading-6">{question}</h1>}
    </>
  );
}

/** Photo and/or caption inside an answer button. */
function TileBody({ m, badge }: { m: Media; badge?: React.ReactNode }) {
  return (
    <>
      {m.image && (
        <span className={s.tileImg}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.image} alt={m.text} />
          <ZoomButton src={m.image} />
        </span>
      )}
      {(badge || m.text) && (
        <span className={s.tileText}>
          {badge}
          {m.text && <span className="body-5">{m.text}</span>}
        </span>
      )}
    </>
  );
}

export function QuizAnswer({ slide, onSubmit }: { slide: Extract<PublicSlide, { type: 'quiz' }>; onSubmit: (a: number | number[]) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const media = slide.options.some((o) => o.image);

  function tap(i: number) {
    if (!slide.multiple) return onSubmit(i);
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  }

  return (
    <section className={s.answerBlock}>
      <QuestionHead question={slide.question} image={slide.image} />
      {slide.multiple && <p className="caption-1 gold">Обери всі правильні варіанти. Їх {slide.picks}.</p>}
      <div className={media ? s.optGrid : s.opts}>
        {slide.options.map((o, i) => {
          const on = picked.includes(i);
          return (
            <button
              key={i}
              className={`${s.opt} ${media ? s.optMedia : ''} c${i} ${slide.multiple && picked.length && !on ? s.optOff : ''} ${on ? s.optOn : ''} rise`}
              style={{ animationDelay: `${i * 50}ms` }}
              aria-pressed={slide.multiple ? on : undefined}
              onClick={() => tap(i)}
            >
              <TileBody
                m={o}
                badge={
                  <span className={`${s.optLetter} body-1`}>
                    {on ? <Check size={18} weight="bold" /> : LETTERS[i]}
                  </span>
                }
              />
            </button>
          );
        })}
      </div>
      {slide.multiple && (
        <button className="btn btn-primary btn-lg button-lg" disabled={!picked.length} onClick={() => onSubmit([...picked].sort((a, b) => a - b))}>
          {picked.length ? `Відправити (${picked.length})` : 'Обери варіанти'}
        </button>
      )}
    </section>
  );
}

export function PairsAnswer({ slide, onSubmit }: { slide: Extract<PublicSlide, { type: 'pairs' }>; onSubmit: (m: number[]) => void }) {
  const n = slide.left.length;
  const [match, setMatch] = useState<(number | null)[]>(() => Array(n).fill(null));
  const [selLeft, setSelLeft] = useState<number | null>(0);
  const [selRight, setSelRight] = useState<number | null>(null);
  const owner = useMemo(() => {
    const o: (number | null)[] = Array(n).fill(null);
    match.forEach((r, l) => r !== null && (o[r] = l));
    return o;
  }, [match, n]);

  function link(l: number, r: number) {
    const next = match.map((x) => (x === r ? null : x));
    next[l] = r;
    setMatch(next);
    setSelRight(null);
    const free = next.findIndex((x, i) => x === null && i !== l);
    setSelLeft(free >= 0 ? free : null);
  }

  function tapLeft(l: number) {
    if (selRight !== null) return link(l, selRight);
    if (match[l] !== null && selLeft === l) {
      const next = [...match];
      next[l] = null;
      setMatch(next);
      return;
    }
    setSelLeft(l);
  }

  function tapRight(r: number) {
    if (selLeft !== null) return link(selLeft, r);
    setSelRight(r);
  }

  const done = match.every((x) => x !== null);

  return (
    <section className={s.answerBlock}>
      <QuestionHead question={slide.question} image={slide.image} />
      <p className="caption-1 muted">Торкнись зліва, потім справа. Щоб розʼєднати, торкнись ще раз. Лупа відкриває фото.</p>
      <div className={s.pairs}>
        <div className={s.pairCol}>
          {slide.left.map((l, i) => (
            <button
              key={i}
              className={`${s.pairBtn} c${i % 6} ${s.pairLeft} ${selLeft === i ? s.pairSel : ''} ${match[i] !== null ? s.pairDone : ''}`}
              onClick={() => tapLeft(i)}
            >
              <TileBody m={l} badge={<span className={`${s.badge} caption-3`}>{i + 1}</span>} />
            </button>
          ))}
        </div>
        <div className={s.pairCol}>
          {slide.right.map((r, i) => {
            const o = owner[i];
            return (
              <button
                key={i}
                className={`${s.pairBtn} ${o !== null ? `c${o % 6} ${s.pairDone}` : ''} ${selRight === i ? s.pairSel : ''}`}
                onClick={() => tapRight(i)}
              >
                <TileBody m={r} badge={o !== null ? <span className={`${s.badge} caption-3`}>{o + 1}</span> : undefined} />
              </button>
            );
          })}
        </div>
      </div>
      <button className="btn btn-primary btn-lg button-lg" disabled={!done} onClick={() => onSubmit(match as number[])}>
        {done ? 'Відправити' : `З'єднано ${match.filter((x) => x !== null).length} з ${n}`}
      </button>
    </section>
  );
}

function RevealView({
  state,
  slide,
  me,
  myAnswer,
}: {
  state: PublicState;
  slide: PublicSlide;
  me?: { rank: number; score: number; last: number; lastFraction: number | null };
  myAnswer: unknown;
}) {
  const rv = state.reveal;
  const zoom = useZoom();
  const frac = me?.lastFraction ?? (myAnswer === undefined ? null : undefined);
  let title = 'Відповіді не було';
  let icon = <XCircle size={64} weight="duotone" className="muted" />;
  if (frac === 1) {
    title = 'Правильно';
    icon = <CheckCircle size={64} weight="fill" style={{ color: 'var(--good)' }} />;
  } else if (typeof frac === 'number' && frac > 0) {
    title = slide.type === 'pairs' ? `${Math.round(frac * slide.left.length)} з ${slide.left.length} пар` : 'Частково правильно';
    icon = <CheckCircle size={64} weight="duotone" className="gold" />;
  } else if (frac === 0) {
    title = 'Неправильно';
    icon = <XCircle size={64} weight="fill" style={{ color: 'var(--bad)' }} />;
  }
  const right = rv?.type === 'quiz' && slide.type === 'quiz' ? rv.correct.map((i) => ({ i, m: slide.options[i] })).filter((x) => x.m) : [];
  return (
    <section className={`${s.centerBlock} pop`}>
      {icon}
      <h1 className="heading-3">{title}</h1>
      {me && me.last > 0 && <p className="heading-5 gold tabular">+{me.last}</p>}
      {right.length > 0 && frac !== 1 && (
        <div className="stack" style={{ gap: 8, alignItems: 'center' }}>
          <p className="body-3 muted">{right.length > 1 ? 'Правильні відповіді' : 'Правильна відповідь'}</p>
          <div className={s.rightList}>
            {right.map(({ i, m }) =>
              m.image ? (
                <button key={i} className={s.rightThumb} onClick={() => zoom(m.image!)} aria-label="Відкрити фото">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.image} alt={m.text} />
                  <span className="caption-4">{m.text || LETTERS[i]}</span>
                </button>
              ) : (
                <span key={i} className="body-1">
                  {m.text}
                </span>
              ),
            )}
          </div>
        </div>
      )}
      {me && <p className="body-3 muted">Ти на {me.rank} місці</p>}
    </section>
  );
}
