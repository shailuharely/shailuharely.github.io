import * as THREE from 'three';

// seeded, so the yarn looks the same on every load
let seed = 7;
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvasTexture(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// short hairs that give a matte fibre surface
function fibres(g, size, count, angle) {
  for (let i = 0; i < count; i++) {
    const x = rand() * size, y = rand() * size, a = angle + (rand() - 0.5) * 0.7, l = 4 + rand() * 12;
    const v = Math.floor(150 + rand() * 105);
    g.strokeStyle = `rgba(${v},${v},${v},0.55)`;
    g.lineWidth = 0.6 + rand();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
}

// thread wound round a spool: rounded, slightly slanted turns
export const woundTexture = () => canvasTexture(256, (g, n) => {
  const turn = n / 8;
  g.fillStyle = '#999';
  g.fillRect(0, 0, n, n);
  for (let k = -2; k <= 9; k++) {
    g.save();
    g.translate(0, k * turn);
    g.transform(1, turn / n, 0, 1, 0, 0);
    const shade = g.createLinearGradient(0, 0, 0, turn);
    for (const [at, col] of [[0, '#6a6a6a'], [0.45, '#fff'], [1, '#7c7c7c']]) shade.addColorStop(at, col);
    g.fillStyle = shade;
    g.fillRect(0, 0, n, turn);
    g.restore();
  }
  fibres(g, n, 900, 0.12);
});

// twisted fibre for the loose thread
export const plyTexture = () => canvasTexture(128, (g, n) => {
  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, n, n);
  g.strokeStyle = '#a8a8a8';
  g.lineWidth = 7;
  for (let x = -n; x < n * 2; x += 21) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + n * 0.6, n); g.stroke(); }
  fibres(g, n, 500, 1.0);
});
