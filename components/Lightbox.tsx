'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { MagnifyingGlassPlus, X } from '@phosphor-icons/react';
import s from './lightbox.module.css';

const Ctx = createContext<(src: string) => void>(() => {});

/** Wrap a screen once; any child can then open a photo full screen with useZoom(). */
export function LightboxProvider({ children }: { children: React.ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  const close = useCallback(() => setSrc(null), []);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [src, close]);

  return (
    <Ctx.Provider value={setSrc}>
      {children}
      {src && (
        <div className={s.backdrop} role="dialog" aria-modal="true" aria-label="Фото" onClick={close}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={s.image} src={src} alt="" />
          <button
            className={s.close}
            aria-label="Закрити"
            autoFocus
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
          >
            <X size={24} weight="bold" />
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useZoom() {
  return useContext(Ctx);
}

/** Small magnifier in the corner of a tile; opens the photo without selecting the tile. */
export function ZoomButton({ src }: { src: string }) {
  const zoom = useZoom();
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label="Відкрити фото"
      className={s.zoom}
      onClick={(e) => {
        e.stopPropagation();
        zoom(src);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          zoom(src);
        }
      }}
    >
      <MagnifyingGlassPlus size={18} weight="bold" />
    </span>
  );
}
