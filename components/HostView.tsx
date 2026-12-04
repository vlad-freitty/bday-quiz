'use client';

import { Check, Crown, UsersThree, X } from '@phosphor-icons/react';
import { LETTERS } from '@/lib/hooks';
import { plural } from '@/lib/format';
import type { LeaderRow, PublicState } from '@/lib/types';
import s from './host.module.css';

export type HostData = {
  state: PublicState;
  players: { id: string; name: string }[];
  answered: number;
};

export function HostView({ data, now, joinUrl, qrSvg }: { data: HostData; now: number; joinUrl: string; qrSvg: string }) {
  const { state } = data;
  return (
    <div className={s.screen}>
      {state.phase !== 'lobby' && state.phase !== 'end' && (
        <div className={s.corner}>
          <span className="caption-3 muted">Код</span>
          <span className="heading-6 tabular gold">{state.code}</span>
          {state.index >= 0 && (
            <span className="caption-4 muted tabular">
              {state.index + 1} / {state.total}
            </span>
          )}
        </div>
      )}
      {state.phase === 'lobby' && <Lobby data={data} joinUrl={joinUrl} qrSvg={qrSvg} />}
      {(state.phase === 'question' || state.phase === 'reveal') && <Question data={data} now={now} />}
      {state.phase === 'info' && state.slide?.type === 'info' && <InfoSlideView slide={state.slide} />}
      {state.phase === 'leaderboard' && <Leaderboard rows={state.leaderboard} />}
      {state.phase === 'end' && <Podium rows={state.leaderboard} />}
    </div>
  );
}

function Lobby({ data, joinUrl, qrSvg }: { data: HostData; joinUrl: string; qrSvg: string }) {
  const host = joinUrl.replace(/^https?:\/\//, '').replace(/\/j\/\d+$/, '');
  return (
    <div className={s.lobby}>
      <div className={s.lobbyLeft}>
        <h1 className="heading-0 rise">{data.state.title}</h1>
        <p className="heading-4 muted rise">Наведи камеру телефона на QR код</p>
        <div className={`${s.qr} pop`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <p className="heading-5 muted">
          або відкрий <span className={s.url}>{host}</span> і введи код
        </p>
        <p className={`display-2 tabular gold ${s.code}`}>{data.state.code}</p>
      </div>
      <div className={s.lobbyRight}>
        <div className="row">
          <UsersThree size={40} weight="duotone" className="gold" />
          <span className="heading-3 tabular">{data.players.length}</span>
          <span className="heading-5 muted">{plural(data.players.length, ['гравець', 'гравці', 'гравців'])}</span>
        </div>
        {data.players.length === 0 ? (
          <p className="heading-5 muted">Чекаємо на перших гостей</p>
        ) : (
          <ul className={s.chips}>
            {data.players.map((p, i) => (
              <li key={p.id} className={`${s.chip} c${i % 6} pop heading-5`}>
                {p.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Timer({ endsAt, startedAt, now, done }: { endsAt: number; startedAt: number; now: number; done: boolean }) {
  const total = Math.max(1, endsAt - startedAt);
  const left = done ? 0 : Math.max(0, endsAt - now);
  const frac = left / total;
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className={`${s.timer} ${left < 5000 && !done ? s.timerHot : ''}`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} className={s.timerTrack} />
        <circle
          cx="50"
          cy="50"
          r={r}
          className={s.timerBar}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="heading-2 tabular">{Math.ceil(left / 1000)}</span>
    </div>
  );
}

function Question({ data, now }: { data: HostData; now: number }) {
  const { state, players, answered } = data;
  const slide = state.slide;
  if (!slide || slide.type === 'info') return null;
  const revealed = state.phase === 'reveal';
  const rv = state.reveal;
  return (
    <div className={s.question}>
      <div className={s.qHead}>
        <h1 className={`${slide.question.length > 90 ? 'heading-2' : 'heading-1'} rise`}>{slide.question}</h1>
        <div className={s.qMeta}>
          {state.startedAt && state.endsAt && (
            <Timer startedAt={state.startedAt} endsAt={state.endsAt} now={now} done={revealed} />
          )}
          <div className={s.answered}>
            <span className="heading-3 tabular">{revealed && rv ? rv.answered : answered}</span>
            <span className="caption-1 muted">з {players.length} відповіли</span>
          </div>
        </div>
      </div>

      <div className={`${s.qBody} ${slide.image ? s.withImage : ''}`}>
        {slide.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={`${s.qImage} pop`} src={slide.image} alt="" />
        )}
        {slide.type === 'quiz' && (
          <div className={`${s.options} ${slide.options.length > 4 ? s.options3 : ''}`}>
            {slide.options.map((o, i) => {
              const isRight = rv?.type === 'quiz' && rv.correct === i;
              const count = rv?.type === 'quiz' ? rv.counts[i] : 0;
              const max = rv?.type === 'quiz' ? Math.max(1, ...rv.counts) : 1;
              return (
                <div
                  key={i}
                  className={`${s.option} c${i} ${revealed ? (isRight ? s.optRight : s.optWrong) : ''} rise`}
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <span className={`${s.letter} heading-5`}>{LETTERS[i]}</span>
                  <span className={`${o.length > 40 ? 'heading-4' : 'heading-3'} ${s.optText}`}>{o}</span>
                  {revealed && (
                    <span className={s.optCount}>
                      {isRight ? <Check size={32} weight="bold" /> : <X size={28} weight="bold" />}
                      <span className="heading-4 tabular">{count}</span>
                    </span>
                  )}
                  {revealed && <span className={s.optBar} style={{ transform: `scaleX(${count / max})` }} />}
                </div>
              );
            })}
          </div>
        )}
        {slide.type === 'pairs' && !revealed && (
          <div className={s.pairsGrid}>
            <ul className={s.pairCol}>
              {slide.left.map((l, i) => (
                <li key={i} className={`${s.pairItem} ${s.pairLeft} c${i % 6} heading-4 rise`} style={{ animationDelay: `${i * 60}ms` }}>
                  {l}
                </li>
              ))}
            </ul>
            <ul className={s.pairCol}>
              {slide.right.map((r, i) => (
                <li key={i} className={`${s.pairItem} heading-4 rise`} style={{ animationDelay: `${(i + 2) * 60}ms` }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}
        {slide.type === 'pairs' && revealed && rv?.type === 'pairs' && (
          <div className="stack" style={{ gap: '1rem' }}>
            {slide.left.map((l, i) => {
              const pct = rv.answered ? Math.round((rv.pairCorrect[i] / rv.answered) * 100) : 0;
              return (
                <div key={i} className={`${s.pairRow} c${i % 6} rise`} style={{ animationDelay: `${i * 80}ms` }}>
                  <span className={`${s.pairItem} ${s.pairLeft} heading-4`}>{l}</span>
                  <span className="heading-4 gold">↔</span>
                  <span className={`${s.pairItem} ${s.pairSolved} heading-4`}>{slide.right[rv.correctRight[i]]}</span>
                  <span className={`heading-4 tabular ${s.pairPct}`}>{pct}%</span>
                </div>
              );
            })}
            <p className="heading-5 muted" style={{ marginTop: '1rem' }}>
              Усі пари правильно: <span className="gold tabular">{rv.perfect}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoSlideView({ slide }: { slide: { title: string; text?: string; image?: string } }) {
  return (
    <div className={`${s.info} ${slide.image ? s.infoWithImage : ''}`}>
      <div className="stack" style={{ gap: 24 }}>
        {slide.title && <h1 className="heading-0 rise">{slide.title}</h1>}
        {slide.text && <p className={`heading-4 muted rise ${s.infoText}`}>{slide.text}</p>}
      </div>
      {slide.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={`${s.infoImage} pop`} src={slide.image} alt="" />
      )}
    </div>
  );
}

function Leaderboard({ rows }: { rows: LeaderRow[] }) {
  const top = rows.slice(0, 8);
  return (
    <div className={s.board}>
      <h1 className="heading-1 rise">Таблиця лідерів</h1>
      {top.length === 0 ? (
        <p className="heading-4 muted">Ще ніхто не набрав балів</p>
      ) : (
        <ol className={s.boardList}>
          {top.map((r, i) => (
            <li key={r.id} className={`${s.boardRow} ${i === 0 ? s.boardFirst : ''} rise`} style={{ animationDelay: `${i * 70}ms` }}>
              <span className="heading-4 tabular muted">{r.rank}</span>
              <span className={`heading-4 ${s.boardName}`}>{r.name}</span>
              {r.last > 0 && <span className="heading-6 tabular gold">+{r.last}</span>}
              <span className="heading-4 tabular">{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Podium({ rows }: { rows: LeaderRow[] }) {
  const [first, second, third] = rows;
  const rest = rows.slice(3, 10);
  const step = (r: LeaderRow | undefined, place: 1 | 2 | 3) => (
    <div className={`${s.step} ${s[`step${place}`]} rise`} style={{ animationDelay: `${(4 - place) * 400}ms` }}>
      {r ? (
        <>
          {place === 1 && <Crown size={64} weight="fill" className="gold" />}
          <span className={`${place === 1 ? 'heading-2' : 'heading-4'} ${s.stepName}`}>{r.name}</span>
          <span className="heading-5 tabular muted">{r.score}</span>
        </>
      ) : (
        <span className="heading-5 muted">—</span>
      )}
      <div className={s.stepBlock}>
        <span className="display-2 tabular">{place}</span>
      </div>
    </div>
  );
  return (
    <div className={s.end}>
      <h1 className="heading-1 rise">Переможці</h1>
      <div className={s.podium}>
        {step(second, 2)}
        {step(first, 1)}
        {step(third, 3)}
      </div>
      {rest.length > 0 && (
        <ol className={s.restList}>
          {rest.map((r) => (
            <li key={r.id} className="heading-6">
              <span className="muted tabular">{r.rank}.</span> {r.name} <span className="muted tabular">{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
