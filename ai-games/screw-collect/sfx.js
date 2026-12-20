// Soft synthesized sounds, no audio files. Browsers only allow audio after a tap, so call unlock() from one.
let ac, out, hiss, sand, lastTok = 0;
export let muted = false;
export const toggleMute = () => (muted = !muted);

export function unlock() {
  if (!ac) {
    ac = new AudioContext();
    out = ac.createDynamicsCompressor(); // many cubes at once must not clip
    out.connect(ac.destination);
    hiss = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    sand = sandBed();
  }
  if (ac.state === 'suspended') ac.resume();
}

// sand is one endless soft hiss that pours fade up and down, so many blocks never crackle or stack
function sandBed() {
  const buffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0, low = 0, grain = 0; i < d.length; i++) {
    low += 0.2 * (Math.random() * 2 - 1 - low); // soft, rounded hiss
    if (Math.random() < 0.0016) grain = 0.5; // a single grain landing now and then
    grain *= 0.985;
    d[i] = low + grain * (Math.random() - 0.5);
  }
  const s = ac.createBufferSource(), high = ac.createBiquadFilter(), low = ac.createBiquadFilter(), gain = ac.createGain();
  s.buffer = buffer;
  s.loop = true;
  high.type = 'highpass';
  high.frequency.value = 500;
  low.type = 'lowpass';
  low.frequency.value = 2800;
  gain.gain.value = 0;
  s.connect(high).connect(low).connect(gain).connect(out);
  s.start();
  return gain;
}

function play(source, volume, length, delay, filter) {
  const t = ac.currentTime + delay, gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  (filter ? source.connect(filter) : source).connect(gain).connect(out);
  source.start(t);
  source.stop(t + length + 0.02);
}
function tone(freq, length, volume, delay = 0, type = 'sine') {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  play(o, volume, length, delay);
}
// filtered noise: clicks, ticks and wooden taps
function tick(freq, length, volume, delay = 0, q = 6) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = hiss;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  play(s, volume, length, delay, f);
}

const ready = () => ac && !muted;

// threads turning in plastic: a dry scrape that catches and slips, a little faster as it goes
let threads;
function turn(volume, rate) {
  if (!threads) {
    threads = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate);
    const d = threads.getChannelData(0);
    for (let i = 0, soft = 0, at = 0; i < d.length; i++) {
      const t = i / ac.sampleRate;
      at += (32 + 90 * t) / ac.sampleRate; // catches per second
      soft += 0.35 * (Math.random() * 2 - 1 - soft);
      d[i] = soft * (0.18 + Math.exp(-(at % 1) * 7)) * Math.min(1, t / 0.03, (0.3 - t) / 0.05);
    }
  }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gain = ac.createGain();
  s.buffer = threads;
  s.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
  f.type = 'bandpass';
  f.frequency.value = 1500;
  f.Q.value = 0.9;
  gain.gain.value = volume;
  s.connect(f).connect(gain).connect(out);
  s.start();
}
export function unscrew() {
  if (ready()) turn(0.11, 1.15);
}
// a falling cube lands
export function tok() {
  if (!ready() || performance.now() - lastTok < 35) return;
  lastTok = performance.now();
  tick(380 + Math.random() * 520, 0.07, 0.28, 0, 9);
}
// a cube turning to dust: the sand swells in, keeps falling, then trails off
export function sift() {
  if (!ready()) return;
  const t = ac.currentTime, g = sand.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.setTargetAtTime(0.075, t, 0.2); // slow swell, slow fade
  g.setTargetAtTime(0, t + 0.9, 0.4);
}
// a screw winding into its hole, then snugging home with a small dull click
export function drill() {
  if (ready()) turn(0.12, 1);
}
export function seat() {
  if (!ready()) return;
  tick(1500, 0.03, 0.28, 0, 3);
}
export function chime() {
  if (!ready()) return;
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.5, 0.12, i * 0.065));
}
