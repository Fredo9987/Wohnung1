/** Synthetische Spielgeräusche (Web Audio) – keine Dateien nötig. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.55;
}
export const isMuted = () => muted;

function env(g: GainNode, t: number, a: number, peak: number, dec: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}

function out(pan = 0) {
  if (!ctx || !master) return null;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(master);
  return p;
}

export function sfxShot(kind: 'pistole' | 'schrot' | 'gewehr') {
  if (!ctx || !noise) return;
  const t = ctx.currentTime;
  const dest = out();
  if (!dest) return;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(kind === 'schrot' ? 2600 : 4200, t);
  f.frequency.exponentialRampToValueAtTime(300, t + (kind === 'schrot' ? 0.35 : 0.18));
  const g = ctx.createGain();
  env(g, t, 0.003, kind === 'schrot' ? 1 : kind === 'gewehr' ? 0.55 : 0.7, kind === 'schrot' ? 0.4 : 0.16);
  src.connect(f).connect(g).connect(dest);
  src.start(t);
  src.stop(t + 0.5);
  // tiefer Rumms
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(kind === 'schrot' ? 110 : 150, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
  const og = ctx.createGain();
  env(og, t, 0.003, kind === 'schrot' ? 0.9 : 0.5, 0.15);
  o.connect(og).connect(dest);
  o.start(t);
  o.stop(t + 0.2);
}

function click(t: number, freq: number, vol = 0.25) {
  if (!ctx) return;
  const dest = out();
  if (!dest) return;
  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.value = freq;
  const g = ctx.createGain();
  env(g, t, 0.002, vol, 0.04);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.06);
}

export function sfxReload(dur: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  click(t + 0.05, 900);
  click(t + dur * 0.55, 600);
  click(t + dur * 0.9, 1200, 0.3);
}

export function sfxEmpty() {
  if (ctx) click(ctx.currentTime, 1800, 0.12);
}

export function sfxHit(head: boolean) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const dest = out();
  if (!dest) return;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = head ? 1400 : 700;
  const g = ctx.createGain();
  env(g, t, 0.002, head ? 0.3 : 0.18, 0.08);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.1);
}

/** Stöhnen eines Zombies – pan/vol nach Richtung und Abstand. */
export function sfxGroan(pan: number, vol: number, pitch = 1) {
  if (!ctx || vol < 0.03) return;
  const t = ctx.currentTime;
  const dest = out(pan);
  if (!dest) return;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const base = (85 + Math.random() * 40) * pitch;
  o.frequency.setValueAtTime(base, t);
  o.frequency.linearRampToValueAtTime(base * 1.35, t + 0.35);
  o.frequency.linearRampToValueAtTime(base * 0.8, t + 0.9);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 7 + Math.random() * 4;
  const lg = ctx.createGain();
  lg.gain.value = 8;
  lfo.connect(lg).connect(o.frequency);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 650;
  const g = ctx.createGain();
  env(g, t, 0.12, 0.35 * vol, 0.8);
  o.connect(f).connect(g).connect(dest);
  o.start(t);
  lfo.start(t);
  o.stop(t + 1);
  lfo.stop(t + 1);
}

export function sfxHurt() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const dest = out();
  if (!dest) return;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(50, t + 0.25);
  const g = ctx.createGain();
  env(g, t, 0.005, 0.8, 0.25);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.3);
}

export function sfxCoin() {
  if (!ctx) return;
  const t = ctx.currentTime;
  click(t, 1320, 0.12);
  click(t + 0.07, 1760, 0.12);
}

export function sfxWave() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const dest = out();
  if (!dest) return;
  for (const [i, f] of [196, 147, 98].entries()) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 900;
    const g = ctx.createGain();
    env(g, t + i * 0.22, 0.04, 0.25, 0.5);
    o.connect(fl).connect(g).connect(dest);
    o.start(t + i * 0.22);
    o.stop(t + i * 0.22 + 0.6);
  }
}
