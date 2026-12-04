import { useState } from 'react';

function getFlag(k: string) {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
}
function setFlag(k: string) {
  try {
    localStorage.setItem(k, '1');
  } catch {
    /* ignorieren */
  }
}

const isStandalone = () =>
  (typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true) || window.matchMedia?.('(display-mode: standalone)').matches;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Hinweis „Als App installieren“ in Safari auf dem iPhone (nur bis zum Installieren/Wegklicken). */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => getFlag('wp.installHint') || isStandalone() || !isIos());
  if (hidden) return null;
  return (
    <div className="fade-up absolute inset-x-3 bottom-20 z-30 flex items-center gap-3 rounded-[22px] bg-white/95 p-3 shadow-[0_10px_30px_rgba(80,60,140,0.18)] dark:bg-[#2a2738]">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pastel-lilac text-2xl">📲</div>
      <div className="min-w-0 flex-1 text-[13px] leading-snug text-[#3d3652] dark:text-[#e9e4ff]">
        <b>Als App installieren:</b> unten auf <span className="whitespace-nowrap">Teilen ⬆︎</span> tippen, dann <b>„Zum Home-Bildschirm“</b>.
      </div>
      <button
        type="button"
        aria-label="Hinweis schließen"
        className="spring flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/5 text-[#8a83a0]"
        onClick={() => {
          setFlag('wp.installHint');
          setHidden(true);
        }}
      >
        ✕
      </button>
    </div>
  );
}

const TIPS = [
  { emoji: '👆', title: 'Antippen', text: 'Tippe ein Möbel an, um es auszuwählen.' },
  { emoji: '✋', title: 'Ziehen', text: 'Ausgewähltes Möbel mit einem Finger verschieben – oder lange drücken.' },
  { emoji: '🤏', title: 'Zoomen', text: 'Mit zwei Fingern zoomen, mit einem Finger auf freier Fläche verschieben.' },
  { emoji: '🏠', title: 'Dachschrägen', text: 'Rosa schraffiert = niedrig. Ich warne dich, wenn etwas nicht drunter passt.' },
];

/** Kurze Einführung beim ersten Start. */
export function CoachTips() {
  const [i, setI] = useState(() => (getFlag('wp.coach') ? -1 : 0));
  if (i < 0) return null;
  const t = TIPS[i];
  const done = () => {
    setFlag('wp.coach');
    setI(-1);
  };
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-[#3d3652]/25 p-4 pb-28 backdrop-blur-[2px]" onClick={done}>
      <div key={i} className="fade-up w-full max-w-sm rounded-[28px] bg-white p-5 text-center shadow-2xl dark:bg-[#2a2738]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-[22px] bg-pastel-peach text-4xl">{t.emoji}</div>
        <div className="text-lg font-bold text-[#3d3652] dark:text-white">{t.title}</div>
        <p className="mt-1 text-[14.5px] text-[#6b6482] dark:text-[#cfc8e6]">{t.text}</p>
        <div className="mt-3 flex justify-center gap-1.5">
          {TIPS.map((_, k) => (
            <span key={k} className={`h-2 rounded-full transition-all ${k === i ? 'w-5 bg-accent' : 'w-2 bg-black/10'}`} />
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" className="spring h-12 flex-1 rounded-2xl bg-black/5 font-semibold text-[#6b6482]" onClick={done}>
            Überspringen
          </button>
          <button type="button" className="spring h-12 flex-1 rounded-2xl bg-accent font-semibold text-white" onClick={() => (i + 1 < TIPS.length ? setI(i + 1) : done())}>
            {i + 1 < TIPS.length ? 'Weiter' : 'Los geht’s!'}
          </button>
        </div>
      </div>
    </div>
  );
}

export const CATEGORY_EMOJI: Record<string, string> = {
  Sofas: '🛋️',
  Ecksofas: '🛋️',
  Sessel: '💺',
  Couchtische: '☕',
  Betten: '🛏️',
  Kleiderschränke: '🚪',
  Kommoden: '🗄️',
  Nachttische: '🕯️',
  Schreibtische: '🖥️',
  Bürostühle: '🪑',
  Fernseher: '📺',
  'TV-Lowboards': '📺',
  Esstische: '🍽️',
  Stühle: '🪑',
  Regale: '📚',
  Teppiche: '🧶',
  Pflanzen: '🪴',
  Lampen: '💡',
  Balkonmöbel: '☀️',
  Kratzbäume: '🐈',
  Katzenmöbel: '🐾',
  Musikstudio: '🎹',
  'Eigene Möbel': '⭐',
};
