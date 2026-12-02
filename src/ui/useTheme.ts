import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { DARK, LIGHT, PASTEL, PASTEL_DARK, type PlanTheme } from '../render/theme';

function systemDark() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** Aktuelles Farbschema (System / Hell / Dunkel) – setzt auch die CSS-Klasse am Dokument. */
export function useTheme(): PlanTheme {
  const pref = useStore((s) => s.prefs.theme);
  const [sys, setSys] = useState(systemDark());
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const fn = () => setSys(mq.matches);
    mq?.addEventListener?.('change', fn);
    return () => mq?.removeEventListener?.('change', fn);
  }, []);
  const skin = useStore((s) => s.skin);
  const dark = pref === 'dark' || (pref === 'system' && sys);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.skin = skin;
    const color = skin === 'app' ? (dark ? '#1b1925' : '#fbf7f4') : dark ? '#151618' : '#f6f5f2';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
  }, [dark, skin]);
  if (skin === 'app') return dark ? PASTEL_DARK : PASTEL;
  return dark ? DARK : LIGHT;
}
