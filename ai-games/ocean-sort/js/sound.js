// Tiny synthesised sound effects (no audio files).
let ctx = null, muted = false, lastBite = 0, lastFire = 0, combo = 0, noise = null;

/** A short breathy whoosh from filtered noise. */
function whoosh(dur, gain) {
  if (!ctx || muted) return;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400, t);
  filter.frequency.exponentialRampToValueAtTime(380, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
  src.stop(t + dur);
}

function tone(freq, dur, { type = 'sine', gain = 0.12, to = freq, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

export const sfx = {
  unlock() {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  },
  toggle() { return (muted = !muted); },
  crack() {
    whoosh(0.09, 0.22);
    tone(520, 0.09, { gain: 0.06, to: 780 });
    tone(730, 0.1, { gain: 0.04, to: 1040, delay: 0.05 });
  },
  fire() {
    const now = performance.now();
    if (now - lastFire < 90) return;
    lastFire = now;
    tone(360, 0.12, { gain: 0.035, to: 680 });
    whoosh(0.12, 0.035);
  },
  bite() {
    const now = performance.now();
    if (now - lastBite < 55) return;
    combo = now - lastBite < 300 ? (combo + 1) % 16 : 0;
    lastBite = now;
    tone(540 + combo * 30, 0.07, { gain: 0.06, to: 920 + combo * 30 });
  },
  launch() { tone(270, 0.24, { gain: 0.06, to: 840 }); },
  wake() { tone(520, 0.14, { to: 780, gain: 0.07 }); },
  tie() { tone(460, 0.15, { gain: 0.04, to: 340 }); },
  deny() { tone(160, 0.2, { type: 'square', gain: 0.05, to: 110 }); },
  chest() { [580, 760, 1020].forEach((f, i) => tone(f, 0.25, { delay: i * 0.08, gain: 0.055 })); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, { delay: i * 0.11, type: 'triangle' })); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, { delay: i * 0.18, type: 'triangle' })); },
};
