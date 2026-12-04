'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from '@phosphor-icons/react';
import { THEME_KEY } from '@/lib/theme';

export function ThemeToggle({ className = 'btn btn-ghost button-sm' }: { className?: string }) {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.dataset.theme === 'light'), []);

  function toggle() {
    const next = !light;
    setLight(next);
    if (next) document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem(THEME_KEY, next ? 'light' : 'dark');
    } catch {}
  }

  return (
    <button className={className} onClick={toggle} aria-label={light ? 'Темна тема' : 'Світла тема'} title={light ? 'Темна тема' : 'Світла тема'}>
      {light ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
