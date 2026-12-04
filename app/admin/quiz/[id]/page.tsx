'use client';

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle,
  Copy,
  ImageSquare,
  Info,
  ListChecks,
  Play,
  Plus,
  Trash,
  TreeStructure,
  Warning,
  X,
} from '@phosphor-icons/react';
import { api, uploadImage } from '@/lib/client';
import { blankSlide, newId, slideProblem } from '@/lib/game';
import type { InfoSlide, PairsSlide, Quiz, QuizSlide, Slide } from '@/lib/types';
import styles from '../../admin.module.css';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';
const TIMES = [10, 15, 20, 30, 45, 60, 90, 120];
const TYPE_LABEL: Record<Slide['type'], string> = { quiz: 'Квіз', pairs: 'Пари', info: 'Інфо' };

function TypeIcon({ type, size = 16 }: { type: Slide['type']; size?: number }) {
  if (type === 'quiz') return <ListChecks size={size} />;
  if (type === 'pairs') return <TreeStructure size={size} />;
  return <Info size={size} />;
}

function slideLabel(s: Slide) {
  return (s.type === 'info' ? s.title : s.question) || 'Без назви';
}

export default function EditQuiz({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [selected, setSelected] = useState(0);
  const [save, setSave] = useState<SaveState>('saved');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<{ title: string; slides: Slide[] }>({ title: '', slides: [] });

  useEffect(() => {
    api<{ quiz: Quiz }>(`/api/admin/quizzes/${id}`)
      .then(({ quiz }) => {
        setTitle(quiz.title);
        setSlides(quiz.slides ?? []);
        latest.current = { title: quiz.title, slides: quiz.slides ?? [] };
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setSave('saving');
    try {
      await api(`/api/admin/quizzes/${id}`, { method: 'PUT', json: latest.current });
      setSave('saved');
      return true;
    } catch (e) {
      setSave('error');
      setError((e as Error).message);
      return false;
    }
  }, [id]);

  function schedule(next: { title?: string; slides?: Slide[] }) {
    latest.current = { ...latest.current, ...next };
    setSave('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (timer.current) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  function updateSlides(next: Slide[]) {
    setSlides(next);
    schedule({ slides: next });
  }

  function patch(i: number, s: Slide) {
    if (!slides) return;
    updateSlides(slides.map((x, j) => (j === i ? s : x)));
  }

  function add(type: Slide['type']) {
    if (!slides) return;
    const at = slides.length ? selected + 1 : 0;
    const next = [...slides.slice(0, at), blankSlide(type), ...slides.slice(at)];
    updateSlides(next);
    setSelected(at);
  }

  function move(i: number, d: -1 | 1) {
    if (!slides) return;
    const j = i + d;
    if (j < 0 || j >= slides.length) return;
    const next = [...slides];
    [next[i], next[j]] = [next[j], next[i]];
    updateSlides(next);
    setSelected(j);
  }

  function duplicate(i: number) {
    if (!slides) return;
    const copy = { ...structuredClone(slides[i]), id: newId() };
    updateSlides([...slides.slice(0, i + 1), copy, ...slides.slice(i + 1)]);
    setSelected(i + 1);
  }

  function remove(i: number) {
    if (!slides) return;
    if (!confirm('Видалити цей слайд?')) return;
    updateSlides(slides.filter((_, j) => j !== i));
    setSelected(Math.max(0, Math.min(i, slides.length - 2)));
  }

  async function start() {
    setStarting(true);
    setError('');
    if (save !== 'saved' && !(await flush())) return setStarting(false);
    try {
      const { gameId } = await api<{ gameId: string }>('/api/admin/games', { method: 'POST', json: { quizId: id } });
      router.push(`/host/${gameId}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  const current = slides?.[selected];
  const problems = slides?.map(slideProblem) ?? [];

  return (
    <main className={styles.editor}>
      <header className={styles.header}>
        <Link href="/admin" className="btn btn-ghost button-sm" aria-label="До списку квізів">
          <ArrowLeft size={16} />
        </Link>
        <input
          className={`field heading-6 ${styles.titleInput}`}
          value={title}
          placeholder="Назва квізу"
          onChange={(e) => {
            setTitle(e.target.value);
            schedule({ title: e.target.value });
          }}
        />
        <span className={`caption-4 ${save === 'error' ? 'error' : 'muted'}`}>
          {save === 'saved' ? 'Збережено' : save === 'saving' ? 'Зберігаю' : save === 'dirty' ? 'Є зміни' : 'Не збереглося'}
        </span>
        <div className="spacer" />
        <button className="btn btn-primary button-sm" onClick={start} disabled={starting || !slides?.length}>
          <Play size={16} weight="fill" /> {starting ? 'Запускаю' : 'Запустити гру'}
        </button>
      </header>
      {error && <p className={`body-6 error ${styles.bannerError}`}>{error}</p>}

      {slides === null ? (
        <div className={styles.cols}>
          <div className="skeleton" style={{ height: 400 }} />
          <div className="skeleton" style={{ height: 400 }} />
        </div>
      ) : (
        <div className={styles.cols}>
          <aside className={styles.sidebar}>
            <ol className={styles.slideList}>
              {slides.map((s, i) => (
                <li key={s.id}>
                  <button
                    className={`${styles.slideBtn} ${i === selected ? styles.slideActive : ''}`}
                    onClick={() => setSelected(i)}
                  >
                    <span className="caption-3 muted tabular">{i + 1}</span>
                    <TypeIcon type={s.type} />
                    <span className={`body-5 ${styles.ellipsis}`}>{slideLabel(s)}</span>
                    {problems[i] && <Warning size={16} weight="fill" className={styles.warn} />}
                  </button>
                </li>
              ))}
            </ol>
            <div className={styles.addRow}>
              <span className="caption-3 muted">Додати слайд</span>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                {(['quiz', 'pairs', 'info'] as const).map((t) => (
                  <button key={t} className="btn button-sm" onClick={() => add(t)}>
                    <Plus size={14} weight="bold" /> {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <section className={styles.main}>
            {!current ? (
              <div className={`card ${styles.empty}`}>
                <ListChecks size={48} weight="duotone" className="gold" />
                <h2 className="heading-5">Додай перший слайд</h2>
                <p className="body-6 muted">
                  Квіз: питання з варіантами (можна з фото). Пари: гості з&apos;єднують ліве з правим. Інфо: заставка між
                  раундами.
                </p>
                <div className="row">
                  {(['quiz', 'pairs', 'info'] as const).map((t) => (
                    <button key={t} className="btn btn-primary button-sm" onClick={() => add(t)}>
                      <TypeIcon type={t} /> {TYPE_LABEL[t]}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className={`card ${styles.slideCard}`}>
                <div className="row">
                  <span className={`caption-3 ${styles.typeTag}`}>
                    <TypeIcon type={current.type} size={14} /> {TYPE_LABEL[current.type]} · слайд {selected + 1}
                  </span>
                  <div className="spacer" />
                  <button className="btn btn-ghost button-sm" onClick={() => move(selected, -1)} disabled={selected === 0} aria-label="Вище">
                    <ArrowUp size={16} />
                  </button>
                  <button
                    className="btn btn-ghost button-sm"
                    onClick={() => move(selected, 1)}
                    disabled={selected === slides.length - 1}
                    aria-label="Нижче"
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button className="btn btn-ghost button-sm" onClick={() => duplicate(selected)} aria-label="Дублювати">
                    <Copy size={16} />
                  </button>
                  <button className="btn btn-ghost btn-danger button-sm" onClick={() => remove(selected)} aria-label="Видалити">
                    <Trash size={16} />
                  </button>
                </div>
                {problems[selected] && (
                  <p className={`body-5 ${styles.problem}`}>
                    <Warning size={16} weight="fill" /> {problems[selected]}
                  </p>
                )}
                {current.type === 'quiz' && <QuizEditor s={current} onChange={(s) => patch(selected, s)} />}
                {current.type === 'pairs' && <PairsEditor s={current} onChange={(s) => patch(selected, s)} />}
                {current.type === 'info' && <InfoEditor s={current} onChange={(s) => patch(selected, s)} />}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="caption-3 muted">{children}</span>;
}

function TimeSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <label className="stack" style={{ gap: 8, width: 160 }}>
      <Label>Час на відповідь</Label>
      <select className="field" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {TIMES.map((t) => (
          <option key={t} value={t}>
            {t} с
          </option>
        ))}
      </select>
    </label>
  );
}

function ImagePicker({ value, onChange }: { value?: string; onChange: (url?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Це не картинка');
    setBusy(true);
    setError('');
    try {
      onChange(await uploadImage(file));
    } catch (e) {
      setError(`Не вдалося завантажити: ${(e as Error).message}`);
    }
    setBusy(false);
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <Label>Картинка (необов&apos;язково)</Label>
      {value ? (
        <div className={styles.imageBox}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Картинка слайда" />
          <button className="btn button-sm" onClick={() => onChange(undefined)}>
            <X size={14} /> Прибрати
          </button>
        </div>
      ) : (
        <button
          className={`${styles.drop} ${busy ? styles.dropBusy : ''}`}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files[0]);
          }}
          disabled={busy}
        >
          <ImageSquare size={24} />
          <span className="body-5">{busy ? 'Завантажую' : 'Обери або перетягни фото'}</span>
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {error && <p className="body-6 error">{error}</p>}
    </div>
  );
}

function QuizEditor({ s, onChange }: { s: QuizSlide; onChange: (s: QuizSlide) => void }) {
  return (
    <div className="stack" style={{ gap: 24 }}>
      <label className="stack" style={{ gap: 8 }}>
        <Label>Питання</Label>
        <textarea
          className="field title-2"
          value={s.question}
          placeholder="Наприклад: у якому місті народився іменинник?"
          onChange={(e) => onChange({ ...s, question: e.target.value })}
        />
      </label>
      <div className="stack" style={{ gap: 8 }}>
        <Label>Варіанти · познач правильний</Label>
        {s.options.map((o, i) => (
          <div key={i} className={`row c${i}`} style={{ gap: 8 }}>
            <button
              className={`${styles.correctBtn} ${s.correct === i ? styles.correctOn : ''}`}
              onClick={() => onChange({ ...s, correct: i })}
              aria-label={`Зробити варіант ${i + 1} правильним`}
              aria-pressed={s.correct === i}
            >
              {s.correct === i ? <CheckCircle size={20} weight="fill" /> : <span className={styles.dot} />}
            </button>
            <input
              className="field"
              value={o}
              placeholder={`Варіант ${i + 1}`}
              onChange={(e) => onChange({ ...s, options: s.options.map((x, j) => (j === i ? e.target.value : x)) })}
            />
            <button
              className="btn btn-ghost button-sm"
              disabled={s.options.length <= 2}
              aria-label="Прибрати варіант"
              onClick={() => {
                const options = s.options.filter((_, j) => j !== i);
                const correct = s.correct === i ? 0 : s.correct > i ? s.correct - 1 : s.correct;
                onChange({ ...s, options, correct });
              }}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {s.options.length < 6 && (
          <button className="btn button-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onChange({ ...s, options: [...s.options, ''] })}>
            <Plus size={14} weight="bold" /> Варіант
          </button>
        )}
      </div>
      <ImagePicker value={s.image} onChange={(image) => onChange({ ...s, image })} />
      <TimeSelect value={s.time} onChange={(time) => onChange({ ...s, time })} />
    </div>
  );
}

function PairsEditor({ s, onChange }: { s: PairsSlide; onChange: (s: PairsSlide) => void }) {
  function setPair(i: number, side: 'left' | 'right', v: string) {
    onChange({ ...s, pairs: s.pairs.map((p, j) => (j === i ? { ...p, [side]: v } : p)) });
  }
  return (
    <div className="stack" style={{ gap: 24 }}>
      <label className="stack" style={{ gap: 8 }}>
        <Label>Завдання</Label>
        <textarea
          className="field title-2"
          value={s.question}
          placeholder="З'єднайте друзів з їхніми улюбленими стравами"
          onChange={(e) => onChange({ ...s, question: e.target.value })}
        />
      </label>
      <div className="stack" style={{ gap: 8 }}>
        <Label>Правильні пари · гостям праву колонку перемішаємо</Label>
        {s.pairs.map((p, i) => (
          <div key={i} className="row" style={{ gap: 8 }}>
            <span className={`caption-3 muted tabular ${styles.pairNum}`}>{i + 1}</span>
            <input className="field" value={p.left} placeholder="Ліворуч" onChange={(e) => setPair(i, 'left', e.target.value)} />
            <span className="muted">↔</span>
            <input className="field" value={p.right} placeholder="Праворуч" onChange={(e) => setPair(i, 'right', e.target.value)} />
            <button
              className="btn btn-ghost button-sm"
              disabled={s.pairs.length <= 2}
              aria-label="Прибрати пару"
              onClick={() => onChange({ ...s, pairs: s.pairs.filter((_, j) => j !== i) })}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {s.pairs.length < 8 && (
          <button
            className="btn button-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => onChange({ ...s, pairs: [...s.pairs, { left: '', right: '' }] })}
          >
            <Plus size={14} weight="bold" /> Пара
          </button>
        )}
      </div>
      <ImagePicker value={s.image} onChange={(image) => onChange({ ...s, image })} />
      <TimeSelect value={s.time} onChange={(time) => onChange({ ...s, time })} />
      <p className="body-6 muted">Бали діляться пропорційно: 3 з 4 правильних пар дають 75% від бала за швидкість.</p>
    </div>
  );
}

function InfoEditor({ s, onChange }: { s: InfoSlide; onChange: (s: InfoSlide) => void }) {
  return (
    <div className="stack" style={{ gap: 24 }}>
      <label className="stack" style={{ gap: 8 }}>
        <Label>Заголовок</Label>
        <input
          className="field title-2"
          value={s.title}
          placeholder="Раунд 2: дитинство"
          onChange={(e) => onChange({ ...s, title: e.target.value })}
        />
      </label>
      <label className="stack" style={{ gap: 8 }}>
        <Label>Текст</Label>
        <textarea className="field" value={s.text ?? ''} onChange={(e) => onChange({ ...s, text: e.target.value })} />
      </label>
      <ImagePicker value={s.image} onChange={(image) => onChange({ ...s, image })} />
    </div>
  );
}
