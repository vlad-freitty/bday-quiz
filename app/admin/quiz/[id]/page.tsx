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
import { blankSlide, LIMITS, newId, normalizeSlide, slideProblem } from '@/lib/game';
import type { InfoSlide, Media, PairsSlide, Quiz, QuizSlide, Scoring, Slide } from '@/lib/types';
import { ThemeToggle } from '@/components/ThemeToggle';
import styles from '../../admin.module.css';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';
const TIMES = [10, 20, 30, 60];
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
        const loaded = (quiz.slides ?? []).map(normalizeSlide);
        setTitle(quiz.title);
        setSlides(loaded);
        latest.current = { title: quiz.title, slides: loaded };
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
    const cur = slides[selected];
    const inherit = cur && cur.type !== 'info' && cur.type === type ? { time: cur.time, maxPoints: cur.maxPoints, minPoints: cur.minPoints } : {};
    const next = [...slides.slice(0, at), blankSlide(type, inherit), ...slides.slice(at)];
    updateSlides(next);
    setSelected(at);
  }

  function applyScoringToAll(sc: Scoring) {
    if (!slides) return;
    const n = slides.filter((x) => x.type !== 'info').length;
    if (!confirm(`Поставити ${sc.time} с і ${sc.minPoints}–${sc.maxPoints} балів усім ${n} питанням?`)) return;
    updateSlides(slides.map((x) => (x.type === 'info' ? x : { ...x, time: sc.time, maxPoints: sc.maxPoints, minPoints: sc.minPoints })));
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
        <ThemeToggle />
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
                {current.type !== 'info' && (
                  <ScoringFields s={current} onChange={(sc) => patch(selected, { ...current, ...sc })} onApplyAll={applyScoringToAll} />
                )}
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

function NumberField({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const bad = text.trim() === '' || !(Number(text) >= min && Number(text) <= max);
  return (
    <label className="stack" style={{ gap: 8 }}>
      <Label>{label}</Label>
      <span className={styles.numWrap}>
        <input
          className={`field tabular ${bad ? styles.fieldBad : ''}`}
          inputMode="numeric"
          value={text}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d]/g, '');
            setText(v);
            if (v !== '') onChange(Number(v));
          }}
          onBlur={() => setText(String(value))}
        />
        <span className="caption-4 muted">{suffix}</span>
      </span>
    </label>
  );
}

function ScoringFields({
  s,
  onChange,
  onApplyAll,
}: {
  s: Scoring;
  onChange: (sc: Scoring) => void;
  onApplyAll: (sc: Scoring) => void;
}) {
  const sc = { time: s.time, maxPoints: s.maxPoints, minPoints: s.minPoints };
  return (
    <div className={styles.scoring}>
      <div className={styles.scoringGrid}>
        <NumberField
          label="Час на відповідь"
          value={s.time}
          min={LIMITS.minTime}
          max={LIMITS.maxTime}
          suffix="с"
          onChange={(time) => onChange({ ...sc, time })}
        />
        <NumberField
          label="Макс. бали"
          value={s.maxPoints}
          min={0}
          max={LIMITS.maxPoints}
          suffix="одразу"
          onChange={(maxPoints) => onChange({ ...sc, maxPoints })}
        />
        <NumberField
          label="Мін. бали"
          value={s.minPoints}
          min={0}
          max={s.maxPoints}
          suffix="в кінці"
          onChange={(minPoints) => onChange({ ...sc, minPoints })}
        />
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {TIMES.map((t) => (
          <button key={t} className={`btn button-sm ${s.time === t ? styles.chipOn : ''}`} onClick={() => onChange({ ...sc, time: t })}>
            {t} с
          </button>
        ))}
        <button className="btn button-sm" onClick={() => onChange({ ...sc, minPoints: sc.maxPoints })}>
          Без бонусу за швидкість
        </button>
        <div className="spacer" />
        <button className="btn btn-ghost button-sm" onClick={() => onApplyAll(sc)}>
          Застосувати до всіх питань
        </button>
      </div>
      <p className="body-6 muted">
        Правильна відповідь одразу дає {s.maxPoints}, в останню секунду {Math.min(s.minPoints, s.maxPoints)}. Між ними бали
        зменшуються рівномірно.
      </p>
    </div>
  );
}

function useUpload(onDone: (url: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Це не картинка');
    setBusy(true);
    setError('');
    try {
      onDone(await uploadImage(file));
    } catch (e) {
      setError(`Не вдалося завантажити: ${(e as Error).message}`);
    }
    setBusy(false);
  }
  const el = (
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
  );
  return { busy, error, pick, open: () => input.current?.click(), el };
}

function ImagePicker({ value, onChange, label = 'Фото до питання' }: { value?: string; onChange: (url?: string) => void; label?: string }) {
  const up = useUpload((url) => onChange(url));
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Label>{label}</Label>
      {value ? (
        <div className={styles.imageBox}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Фото слайда" />
          <div className="stack" style={{ gap: 8 }}>
            <button className="btn button-sm" onClick={up.open} disabled={up.busy}>
              <ImageSquare size={14} /> {up.busy ? 'Завантажую' : 'Замінити'}
            </button>
            <button className="btn button-sm" onClick={() => onChange(undefined)}>
              <X size={14} /> Прибрати
            </button>
          </div>
        </div>
      ) : (
        <button
          className={`${styles.drop} ${up.busy ? styles.dropBusy : ''}`}
          onClick={up.open}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            up.pick(e.dataTransfer.files[0]);
          }}
          disabled={up.busy}
        >
          <ImageSquare size={24} />
          <span className="body-5">{up.busy ? 'Завантажую' : 'Обери або перетягни фото'}</span>
        </button>
      )}
      {up.el}
      {up.error && <p className="body-6 error">{up.error}</p>}
    </div>
  );
}

/** Text box with an attach-photo button; the photo shows as a thumbnail you can remove. */
function MediaInput({ value, placeholder, onChange }: { value: Media; placeholder: string; onChange: (m: Media) => void }) {
  const up = useUpload((image) => onChange({ ...value, image }));
  return (
    <div
      className={styles.media}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        up.pick(e.dataTransfer.files[0]);
      }}
    >
      {value.image ? (
        <span className={styles.thumb}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.image} alt="" />
          <button className={styles.thumbX} aria-label="Прибрати фото" onClick={() => onChange({ ...value, image: undefined })}>
            <X size={12} weight="bold" />
          </button>
        </span>
      ) : (
        <button
          className={`btn button-sm ${styles.attach}`}
          onClick={up.open}
          disabled={up.busy}
          aria-label="Додати фото"
          title="Додати фото"
        >
          <ImageSquare size={18} />
        </button>
      )}
      <input
        className="field"
        value={value.text}
        placeholder={value.image ? `${placeholder}, підпис необовʼязковий` : placeholder}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
      />
      {up.el}
      {up.busy && <span className="caption-4 muted">Завантажую</span>}
      {up.error && <span className="caption-4 error">{up.error}</span>}
    </div>
  );
}

function QuizEditor({ s, onChange }: { s: QuizSlide; onChange: (s: QuizSlide) => void }) {
  function toggleCorrect(i: number) {
    const has = s.correct.includes(i);
    if (has && s.correct.length === 1) return; // at least one right answer
    onChange({ ...s, correct: has ? s.correct.filter((x) => x !== i) : [...s.correct, i].sort((a, b) => a - b) });
  }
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
      <ImagePicker value={s.image} onChange={(image) => onChange({ ...s, image })} />
      <div className="stack" style={{ gap: 8 }}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Label>Варіанти · познач усі, що зараховуються · фото через іконку</Label>
          <div className="spacer" />
          <label className={`row body-5 ${styles.toggle}`} style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={s.randomize !== false}
              onChange={(e) => onChange({ ...s, randomize: e.target.checked })}
            />
            Перемішувати варіанти
          </label>
        </div>
        {s.options.map((o, i) => {
          const on = s.correct.includes(i);
          return (
            <div key={i} className={`row c${i}`} style={{ gap: 8 }}>
              <button
                className={`${styles.correctBtn} ${on ? styles.correctOn : ''}`}
                onClick={() => toggleCorrect(i)}
                aria-label={`Варіант ${i + 1} правильний`}
                aria-pressed={on}
              >
                {on ? <CheckCircle size={20} weight="fill" /> : <span className={styles.dot} />}
              </button>
              <MediaInput
                value={o}
                placeholder={`Варіант ${i + 1}`}
                onChange={(m) => onChange({ ...s, options: s.options.map((x, j) => (j === i ? m : x)) })}
              />
              <button
                className="btn btn-ghost button-sm"
                disabled={s.options.length <= 2}
                aria-label="Прибрати варіант"
                onClick={() => {
                  const options = s.options.filter((_, j) => j !== i);
                  let correct = s.correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c));
                  if (!correct.length) correct = [0];
                  onChange({ ...s, options, correct });
                }}
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
        {s.options.length < 6 && (
          <button
            className="btn button-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => onChange({ ...s, options: [...s.options, { text: '' }] })}
          >
            <Plus size={14} weight="bold" /> Варіант
          </button>
        )}
        <p className="body-6 muted">
          Гість обирає один варіант. Якщо правильних кілька, зараховується будь-який з позначених: можна позначити 2, 3 або всі.
          Порядок варіантів перемішується на кожен запуск гри, тож гості не бачать їх так, як ти завантажив.
        </p>
      </div>
    </div>
  );
}

function PairsEditor({ s, onChange }: { s: PairsSlide; onChange: (s: PairsSlide) => void }) {
  function setPair(i: number, side: 'left' | 'right', m: Media) {
    onChange({ ...s, pairs: s.pairs.map((p, j) => (j === i ? { ...p, [side]: m } : p)) });
  }
  return (
    <div className="stack" style={{ gap: 24 }}>
      <label className="stack" style={{ gap: 8 }}>
        <Label>Завдання</Label>
        <textarea
          className="field title-2"
          value={s.question}
          placeholder="З'єднайте дитяче фото з дорослим"
          onChange={(e) => onChange({ ...s, question: e.target.value })}
        />
      </label>
      <div className="stack" style={{ gap: 8 }}>
        <Label>Правильні пари · текст, фото або обидва · гостям праву колонку перемішаємо</Label>
        {s.pairs.map((p, i) => (
          <div key={i} className={styles.pairRow}>
            <span className={`caption-3 muted tabular ${styles.pairNum}`}>{i + 1}</span>
            <MediaInput value={p.left} placeholder="Ліворуч" onChange={(m) => setPair(i, 'left', m)} />
            <span className="muted">↔</span>
            <MediaInput value={p.right} placeholder="Праворуч" onChange={(m) => setPair(i, 'right', m)} />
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
            onClick={() => onChange({ ...s, pairs: [...s.pairs, { left: { text: '' }, right: { text: '' } }] })}
          >
            <Plus size={14} weight="bold" /> Пара
          </button>
        )}
      </div>
      <p className="body-6 muted">Обидві колонки перемішуються на кожен запуск гри. Бали діляться пропорційно: 3 з 4 правильних пар дають 75% від бала за швидкість.</p>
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
      <ImagePicker value={s.image} onChange={(image) => onChange({ ...s, image })} label="Фото" />
    </div>
  );
}
