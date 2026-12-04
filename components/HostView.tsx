'use client';

import { ArrowRight, Check, Crown, UsersThree, X } from '@phosphor-icons/react';
import { LETTERS } from '@/lib/hooks';
import { plural } from '@/lib/format';
import type { LeaderRow, Media, PublicSlide, PublicState } from '@/lib/types';
import { useZoom } from './Lightbox';
import s from './host.module.css';

export type HostData = {
  state: PublicState;
  players: { id: string; name: string }[];
  answered: number;
};

type Props = { data: HostData; now: number; joinUrl: string; qrSvg: string; onStart?: () => void };

export function HostView({ data, now, joinUrl, qrSvg, onStart }: Props) {
  const { state } = data;
  const counting = state.phase === 'question' && !!state.startedAt && now < state.startedAt;
  // a new key on every slide change replays the enter animation
  const stageKey = `${state.phase === 'reveal' ? 'question' : state.phase}-${state.index}-${counting ? 'c' : ''}`;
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
      <div key={stageKey} className={s.stage}>
        {state.phase === 'lobby' && <Lobby data={data} joinUrl={joinUrl} qrSvg={qrSvg} onStart={onStart} />}
        {counting && state.startedAt && <Countdown state={state} now={now} startedAt={state.startedAt} />}
        {!counting && (state.phase === 'question' || state.phase === 'reveal') && <Question data={data} now={now} />}
        {state.phase === 'info' && state.slide?.type === 'info' && <InfoSlideView slide={state.slide} />}
        {state.phase === 'leaderboard' && <Leaderboard rows={state.leaderboard} />}
        {state.phase === 'end' && <Podium rows={state.leaderboard} />}
      </div>
    </div>
  );
}

function Countdown({ state, now, startedAt }: { state: PublicState; now: number; startedAt: number }) {
  const left = Math.max(0, startedAt - now);
  const sec = Math.max(1, Math.ceil(left / 1000));
  const frac = left / 3000;
  const r = 44;
  const c = 2 * Math.PI * r;
  const quizN = state.index + 1;
  return (
    <div className={s.countdown}>
      <p className="heading-4 muted">
        Питання {quizN} з {state.total}
      </p>
      <div className={s.countRing}>
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r={r} className={s.countTrack} />
          <circle
            cx="50"
            cy="50"
            r={r}
            className={s.countBar}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - Math.min(1, frac))}
            transform="rotate(-90 50 50)"
          />
        </svg>
        <span key={sec} className={`display-1 tabular ${s.countNum}`}>
          {sec}
        </span>
      </div>
      <p className="heading-2">Дивись на телефон</p>
    </div>
  );
}

function Lobby({ data, joinUrl, qrSvg, onStart }: { data: HostData; joinUrl: string; qrSvg: string; onStart?: () => void }) {
  const host = joinUrl.replace(/^https?:\/\//, '').replace(/\/j\/\d+$/, '');
  const n = data.players.length;
  return (
    <div className={s.lobby}>
      <div className={s.lobbyLeft}>
        <h1 className="heading-1 rise">{data.state.title}</h1>
        <p className="heading-5 muted rise">Наведи камеру телефона на QR код</p>
        <div className={`${s.qr} pop`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <p className="heading-6 muted">
          або відкрий <span className={s.url}>{host}</span> і введи код
        </p>
        <p className={`display-2 tabular gold ${s.code}`}>{data.state.code}</p>
      </div>
      <div className={s.lobbyRight}>
        <div className="row">
          <UsersThree size={40} weight="duotone" className="gold" />
          <span className="heading-3 tabular">{n}</span>
          <span className="heading-5 muted">{plural(n, ['гравець', 'гравці', 'гравців'])}</span>
        </div>
        {n === 0 ? (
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
        {onStart && (
          <button className={`btn btn-primary ${s.startBtn}`} onClick={onStart} disabled={n === 0}>
            <span className="heading-4">{n === 0 ? 'Чекаємо гравців' : 'Почати квіз'}</span>
            {n > 0 && <ArrowRight size={32} weight="bold" />}
          </button>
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

/** Photo and/or caption; click the photo to see it full screen. */
function Tile({ m, badge, className = '', textClass = 'heading-5', style }: { m: Media; badge?: string; className?: string; textClass?: string; style?: React.CSSProperties }) {
  const zoom = useZoom();
  return (
    <div className={`${s.tile} ${m.image ? s.tileImg : ''} ${className}`} style={style}>
      {m.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.image} alt={m.text} onClick={() => zoom(m.image!)} />
      )}
      {(badge || m.text) && (
        <div className={s.tileText}>
          {badge && <span className={`${s.tileBadge} heading-6`}>{badge}</span>}
          {m.text && <span className={textClass}>{m.text}</span>}
        </div>
      )}
    </div>
  );
}

function Question({ data, now }: { data: HostData; now: number }) {
  const { state, players, answered } = data;
  const slide = state.slide;
  const zoom = useZoom();
  if (!slide || slide.type === 'info') return null;
  const revealed = state.phase === 'reveal';
  const rv = state.reveal;
  const mediaOptions = slide.type === 'quiz' ? slide.options.some((o) => o.image) : [...slide.left, ...slide.right].some((o) => o.image);
  const sideImage = slide.image && !mediaOptions && !(revealed && slide.type === 'quiz');
  return (
    <div className={s.question}>
      <div className={s.qHead}>
        {slide.image && mediaOptions && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={s.qThumb} src={slide.image} alt="" onClick={() => zoom(slide.image!)} />
        )}
        <div className="stack" style={{ gap: '0.75rem', flex: 1 }}>
          <h1 className={`${slide.question.length > 90 ? 'heading-2' : 'heading-1'} rise`}>{slide.question}</h1>
          {slide.type === 'quiz' && slide.multiple && (
            <p className="heading-5 gold">Правильних відповідей: {slide.picks}</p>
          )}
        </div>
        <div className={s.qMeta}>
          {state.startedAt && state.endsAt && <Timer startedAt={state.startedAt} endsAt={state.endsAt} now={now} done={revealed} />}
          <div className={s.answered}>
            <span className="heading-3 tabular">{revealed && rv ? rv.answered : answered}</span>
            <span className="caption-1 muted">з {players.length} відповіли</span>
          </div>
        </div>
      </div>

      <div className={`${s.qBody} ${sideImage ? s.withImage : ''}`}>
        {sideImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={`${s.qImage} pop`} src={slide.image} alt="" onClick={() => zoom(slide.image!)} />
        )}
        {slide.type === 'quiz' && <QuizOptions slide={slide} state={state} media={mediaOptions} />}
        {slide.type === 'pairs' && <Pairs slide={slide} state={state} media={mediaOptions} />}
      </div>
    </div>
  );
}

function QuizOptions({ slide, state, media }: { slide: Extract<PublicSlide, { type: 'quiz' }>; state: PublicState; media: boolean }) {
  const revealed = state.phase === 'reveal';
  const rv = state.reveal?.type === 'quiz' ? state.reveal : null;
  const n = slide.options.length;
  const cols = media ? Math.min(n, n > 4 ? 3 : 4) : revealed ? (n <= 4 ? n : 3) : n > 4 ? 3 : 2;
  const grid = (
    <div
      className={`${s.options} ${media ? s.optionsMedia : ''}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ['--imgH' as string]: n > cols ? '20vh' : '36vh' }}
    >
      {slide.options.map((o, i) => {
        const isRight = rv?.correct.includes(i) ?? false;
        return (
          <div
            key={i}
            className={`${s.option} c${i} ${o.image ? s.optionImg : ''} ${revealed ? (isRight ? s.optRight : s.optWrong) : ''} rise`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            {revealed && isRight && (
              <span className={`${s.rightBadge} heading-6 pop`}>
                <Check size={24} weight="bold" /> Правильно
              </span>
            )}
            <Tile m={o} badge={LETTERS[i]} className={s.optTile} textClass={o.text.length > 40 ? 'heading-5' : 'heading-4'} />
          </div>
        );
      })}
    </div>
  );
  if (!revealed || !rv) return grid;
  const max = Math.max(1, ...rv.counts);
  return (
    <div className={s.reveal}>
      {grid}
      <div className={s.chart} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-label="Скільки людей обрали кожен варіант">
        {slide.options.map((o, i) => {
          const isRight = rv.correct.includes(i);
          const count = rv.counts[i] ?? 0;
          return (
            <div key={i} className={s.barCol}>
              <span className={`heading-3 tabular ${isRight ? s.countRight : ''}`}>{count}</span>
              <div
                className={`${s.bar} ${isRight ? s.barRight : ''}`}
                style={{ height: `${Math.max(2, (count / max) * 100)}%`, animationDelay: `${300 + i * 80}ms` }}
              />
              <span className={s.barLabel}>
                <span className={`${s.tileBadge} c${i} heading-6`}>{LETTERS[i]}</span>
                {o.text && <span className="heading-6">{o.text}</span>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Pairs({ slide, state, media }: { slide: Extract<PublicSlide, { type: 'pairs' }>; state: PublicState; media: boolean }) {
  const revealed = state.phase === 'reveal';
  const rv = state.reveal?.type === 'pairs' ? state.reveal : null;
  const n = slide.left.length;

  if (revealed && rv) {
    const pct = (i: number) => (rv.answered ? Math.round((rv.pairCorrect[i] / rv.answered) * 100) : 0);
    return (
      <div className="stack" style={{ gap: '1.5rem' }}>
        {media ? (
          <div className={s.pairCols} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {slide.left.map((l, i) => (
              <div key={i} className={`${s.pairStack} c${i % 6} rise`} style={{ animationDelay: `${i * 80}ms` }}>
                <Tile m={l} badge={String(i + 1)} className={s.pairLeft} />
                <span className="heading-4 gold">↕</span>
                <Tile m={slide.right[rv.correctRight[i]]} className={s.pairSolved} />
                <span className="heading-4 tabular">{pct(i)}%</span>
              </div>
            ))}
          </div>
        ) : (
          slide.left.map((l, i) => (
            <div key={i} className={`${s.pairRow} c${i % 6} rise`} style={{ animationDelay: `${i * 80}ms` }}>
              <Tile m={l} className={s.pairLeft} textClass="heading-4" />
              <span className="heading-4 gold">↔</span>
              <Tile m={slide.right[rv.correctRight[i]]} className={s.pairSolved} textClass="heading-4" />
              <span className={`heading-4 tabular ${s.pairPct}`}>{pct(i)}%</span>
            </div>
          ))
        )}
        <p className="heading-5 muted">
          Усі пари правильно: <span className="gold tabular">{rv.perfect}</span>
        </p>
      </div>
    );
  }

  if (media) {
    return (
      <div className="stack" style={{ gap: '2rem' }}>
        <div className={s.pairCols} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {slide.left.map((l, i) => (
            <Tile key={i} m={l} badge={String(i + 1)} className={`${s.pairLeft} c${i % 6} rise`} style={{ animationDelay: `${i * 60}ms` }} />
          ))}
        </div>
        <div className={s.pairCols} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {slide.right.map((r, i) => (
            <Tile key={i} m={r} badge={LETTERS[i] ?? String(i + 1)} className="rise" style={{ animationDelay: `${(i + n) * 60}ms` }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={s.pairsGrid}>
      <div className={s.pairCol}>
        {slide.left.map((l, i) => (
          <Tile key={i} m={l} badge={String(i + 1)} className={`${s.pairLeft} c${i % 6} rise`} textClass="heading-4" style={{ animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
      <div className={s.pairCol}>
        {slide.right.map((r, i) => (
          <Tile key={i} m={r} badge={LETTERS[i] ?? String(i + 1)} className="rise" textClass="heading-4" style={{ animationDelay: `${(i + 2) * 60}ms` }} />
        ))}
      </div>
    </div>
  );
}

function InfoSlideView({ slide }: { slide: { title: string; text?: string; image?: string } }) {
  const zoom = useZoom();
  return (
    <div className={`${s.info} ${slide.image ? s.infoWithImage : ''}`}>
      <div className="stack" style={{ gap: 24 }}>
        {slide.title && <h1 className="heading-0 rise">{slide.title}</h1>}
        {slide.text && <p className={`heading-4 muted rise ${s.infoText}`}>{slide.text}</p>}
      </div>
      {slide.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={`${s.infoImage} pop`} src={slide.image} alt="" onClick={() => zoom(slide.image!)} />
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
