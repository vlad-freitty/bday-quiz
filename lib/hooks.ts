'use client';

import { useEffect, useRef, useState } from 'react';
import { measureOffset } from './client';

/** Server time, re-rendered every `every` ms while `active`. */
export function useServerNow(active: boolean, every = 200) {
  const offset = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    measureOffset()
      .then((o) => (offset.current = o))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now() + offset.current), every);
    return () => clearInterval(t);
  }, [active, every]);
  return { now, offset };
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
