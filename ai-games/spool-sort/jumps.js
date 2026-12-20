// How a tapped spool hops from the tray onto the feeder belt.
export const FLIGHT = 0.42, SETTLE = 0.2; // seconds in the air, then landing

const clamp = t => Math.min(1, Math.max(0, t));
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const arc = (from, to, t, height) => ({
  px: from.px + (to.px - from.px) * t,
  py: from.py + (to.py - from.py) * t - height * Math.sin(t * Math.PI)
});
// 0 -> 1 -> 0 over the landing, for a squash
const pulse = after => Math.sin(clamp(after / SETTLE) * Math.PI);

// t is 0..1 of the flight, after is seconds since landing; squash > 0 is flat and wide
export const hop = (t, after, from, to) => ({ ...arc(from, to, smooth(t), 90), squash: 0.18 * pulse(after) });
