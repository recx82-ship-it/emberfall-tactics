// Emberfall Tactics — WebAudio synth: UI, combat and a quiet ember-drum loop. No files.
let ctx = null, muted = false, musicTimer = null, step = 0;
export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  if (ctx) startMusic();
}
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }
function tone(freq, dur = 0.15, type = 'sine', vol = 0.16, slide = 0, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur = 0.12, vol = 0.12, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1400;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t);
}
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.08),
  move: () => { tone(220, 0.08, 'triangle', 0.06, 60); noise(0.05, 0.03); },
  confirm: () => { tone(523, 0.09, 'triangle', 0.1); tone(784, 0.12, 'triangle', 0.1, 0, 0.07); },
  cancel: () => tone(330, 0.1, 'triangle', 0.08, -80),
  swing: () => noise(0.14, 0.1),
  bow: () => { tone(900, 0.16, 'sawtooth', 0.04, -600); noise(0.08, 0.05); },
  magic: () => { tone(440, 0.3, 'sine', 0.12, 660); tone(880, 0.35, 'triangle', 0.08, -300, 0.05); },
  hit: () => { noise(0.16, 0.18); tone(140, 0.18, 'square', 0.1, -60); },
  crit: () => { noise(0.25, 0.22); tone(1200, 0.25, 'square', 0.1, -700); tone(180, 0.3, 'square', 0.14, -80, 0.03); },
  miss: () => tone(1000, 0.14, 'sine', 0.05, 500),
  heal: () => { tone(659, 0.2, 'sine', 0.1); tone(988, 0.3, 'sine', 0.1, 0, 0.12); },
  level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, 0, i * 0.1)),
  death: () => tone(320, 0.5, 'sawtooth', 0.1, -240),
  boom: () => { noise(0.45, 0.26); tone(70, 0.45, 'sine', 0.22, -30); },
  turn: () => { tone(392, 0.14, 'triangle', 0.1); tone(587, 0.2, 'triangle', 0.1, 0, 0.1); },
  enemyTurn: () => { tone(196, 0.2, 'sawtooth', 0.07); tone(147, 0.3, 'sawtooth', 0.07, 0, 0.14); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.13, 0, i * 0.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, 0, i * 0.18)),
};
const SCALE = [220, 262, 294, 330, 392, 440, 523, 587];
function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted) return;
    const notes = [0, -1, 3, -1, 4, -1, 3, 2, 0, -1, 3, -1, 5, 4, 3, -1];
    const n = notes[step % notes.length];
    if (n >= 0) tone(SCALE[n], 0.5, 'triangle', 0.035);
    if (step % 8 === 0) tone(110, 0.6, 'sine', 0.05);
    step++;
  }, 340);
}
