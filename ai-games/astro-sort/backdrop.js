import * as THREE from 'three';

const tau = Math.PI * 2;

function surface(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

function gradient(g, colors) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function oval(c, x, y, a, b, fill, tilt = 0) {
  c.beginPath();
  c.ellipse(x, y, a, b, tilt, 0, tau);
  c.fillStyle = fill;
  c.fill();
}

function glow(c, x, y, radius, color) {
  const g = gradient(c.createRadialGradient(x, y, 0, x, y, radius),
    [color + 'ff', color + '54', color + '12', color + '00']);
  oval(c, x, y, radius, radius, g);
}

// All artwork uses screen coordinates, with one unit equal to the game width.
export function makeBackdrop(width, height) {
  const group = new THREE.Group();
  group.position.z = -40;
  const H = height / width;
  const W = 1280;
  const rows = Math.round(W * H);
  const animate = [];
  let seed = 73169;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function panel(c, x = 0, y = 0, w = 1, h = H, transparent = true) {
    const map = new THREE.CanvasTexture(c.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map, transparent, toneMapped: false, depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * width, h * width), mat);
    mesh.position.set((x + w / 2 - .5) * width, height / 2 - (y + h / 2) * width, 0);
    mesh.renderOrder = -100 + group.children.length;
    group.add(mesh);
    return mat;
  }

  const sky = surface(W, rows);
  sky.fillStyle = gradient(sky.createLinearGradient(0, 0, 0, rows),
    ['#382184', '#21217c', '#111c62', '#102574', '#12378e']);
  sky.fillRect(0, 0, W, rows);

  // Warped, layered value noise gives the clouds soft wisps at several scales.
  const grid = Float32Array.from({length: 65536}, random);
  const smooth = t => t * t * (3 - 2 * t);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const u = smooth(x - i), v = smooth(y - j);
    const k = (i + j * 256) & 65535;
    return (1 - v) * ((1 - u) * grid[k] + u * grid[(k + 1) & 65535]) +
      v * ((1 - u) * grid[(k + 256) & 65535] + u * grid[(k + 257) & 65535]);
  }
  const cloud = surface(512, Math.round(512 * H));
  const pixels = cloud.createImageData(512, cloud.canvas.height);
  for (let p = 0; p < pixels.data.length; p += 4) {
    const x = (p / 4 % 512) / 512, y = Math.floor(p / 2048) / 512;
    const edge = smooth(Math.max(0, 1 - Math.min(x, 1 - x, y, H - y) / .29));
    const a = x * 4 + noise(6 * x, 5 * y);
    const b = y * 7 + x * 4 + 1.6 * noise(4 * x, 4 * y);
    let f = 0;
    for (let s = 1; s <= 32; s *= 2) f += (noise(a * s, b * s) - .5) / s ** .78;
    const cyan = smooth(noise(3 * x + 42, 3 * y));
    const power = (.09 + edge) * Math.max(0, .43 + f) ** 2;
    pixels.data[p] = (128 - 122 * cyan) * power;
    pixels.data[p + 1] = (21 + 101 * cyan) * power;
    pixels.data[p + 2] = 206 * power;
    pixels.data[p + 3] = 255;
  }
  cloud.putImageData(pixels, 0, 0);
  sky.globalCompositeOperation = 'lighter';
  sky.drawImage(cloud.canvas, 0, 0, W, rows);
  sky.globalCompositeOperation = 'source-over';

  function stars(c, count, sparks) {
    for (let i = 0; i < count; i++) {
      const x = random(), y = random();
      const calm = x > .14 && x < .86 && y > .07 && y < .96;
      const r = .45 + random() ** 4 * (calm ? 1 : 2.1);
      c.save();
      c.translate(x * W, y * rows);
      c.globalAlpha = (calm ? .26 : .92) * (.35 + .65 * random());
      if (!calm && i < sparks) {
        const size = 5 + random() * 8;
        c.scale(size, size);
        glow(c, 0, 0, 2, '#66baff');
        c.beginPath();
        c.moveTo(0, -1);
        for (let j = 0; j < 4; j++) {
          c.quadraticCurveTo(.06, -.06, 1, 0);
          c.rotate(Math.PI / 2);
        }
        c.fillStyle = 'white';
        c.fill();
      } else {
        if (r > 1.6) glow(c, 0, 0, r * 4, '#79aeff');
        oval(c, 0, 0, r, r, '#e1faff');
      }
      c.restore();
    }
  }
  stars(sky, Math.round(340 * H), 9);
  panel(sky, 0, 0, 1, H, false);
  for (let i = 0; i < 2; i++) {
    const c = surface(W, rows);
    stars(c, Math.round(94 * H), 27);
    const mat = panel(c);
    animate.push(t => { mat.opacity = .57 + .41 * Math.sin(t * (1.6 + i * .47) + i * 3); });
  }

  // Clip each quad to the viewport and the reserved corner/edge strip.
  // Animate UVs inside that fixed rectangle so nothing spills over the frame.
  function float(c, x, y, size, speed, tilt, rock = false) {
    const left = x < .5;
    const l = Math.max(left ? 0 : .85, x - size / 2);
    const r = Math.min(left ? .15 : 1, x + size / 2);
    const top = Math.max(0, y - size / 2), bottom = Math.min(H, y + size / 2);
    const map = panel(c, l, top, r - l, bottom - top).map;
    map.matrixAutoUpdate = false;
    const phase = random() * tau;
    animate.push(t => {
      const q = t * speed + phase;
      const angle = tilt + (rock ? .32 : .055) * Math.sin(q);
      const a = Math.cos(angle) / size, b = Math.sin(angle) / size;
      const dx = l - x - size * .009 * Math.sin(q * .77);
      const dy = y - bottom + size * .017 * Math.cos(q);
      map.matrix.set(a * (r - l), -b * (bottom - top), .5 + a * dx - b * dy,
                     b * (r - l),  a * (bottom - top), .5 + b * dx + a * dy,
                     0, 0, 1);
    });
  }

  function planet(x, y, radius, palette, saturn = false, pits = false) {
    const c = surface(saturn ? 1024 : 640);
    const extent = saturn ? 2.15 : 1.65;
    const scale = c.canvas.width / (2 * extent);
    c.translate(c.canvas.width / 2, c.canvas.height / 2);
    c.scale(scale, scale);
    glow(c, 0, 0, 1.62, palette[1]);
    function ring(front) {
      c.save();
      c.rotate(-.42);
      c.scale(1, .246);
      c.beginPath();
      c.arc(0, 0, 1.84, front ? 0 : Math.PI, front ? Math.PI : tau);
      c.arc(0, 0, 1.23, front ? Math.PI : tau, front ? 0 : Math.PI, true);
      c.closePath();
      c.fillStyle = gradient(c.createRadialGradient(0, 0, 1.23, 0, 0, 1.84),
        ['#7854d8','#bea1ff','#f8caff','#ae82f5','#8c66e6','#f1cdff']);
      c.fill();
      c.restore();
    }
    if (saturn) ring(false);
    oval(c, 0, 0, 1, 1, gradient(c.createRadialGradient(-.48, -.55, .04, -.18, -.22, 1.3), palette));
    c.save();
    c.clip();
    if (saturn) {
      c.save();
      c.rotate(-.42);
      for (const [h, w, color] of [[-.66,.13,'#ffa6e5'],[-.43,.045,'#fff1c9'],
        [-.25,.18,'#ff9c88'],[.03,.07,'#ffcff4'],[.48,.16,'#b07aff'],[.73,.04,'#ffabcd']]) {
        c.beginPath();
        c.moveTo(-1.1, h - .22);
        c.quadraticCurveTo(0, h + .23, 1.1, h - .22);
        c.lineTo(1.1, h - .22 + w);
        c.quadraticCurveTo(0, h + .23 + w, -1.1, h - .22 + w);
        c.globalAlpha = .56;
        c.fillStyle = color;
        c.fill();
      }
      c.restore();
    }
    if (pits) {
      for (const [u,v,r] of [[.42,-.46,.18],[.76,-.13,.078],[.15,.13,.23],
        [.59,.45,.14],[-.18,-.6,.085],[-.36,.42,.13],[.28,.63,.067]]) {
        const k = Math.sqrt(1 - u*u - v*v), angle = Math.atan2(v,u);
        oval(c,u+.014,v+.024,r*k*1.12,r*1.1,'#8fffffb0',angle);
        oval(c,u,v,r*k,r,gradient(c.createLinearGradient(u-r*.6,v-r,u+r*.5,v+r),
          ['#054680','#077fa4','#26e4dc']),angle);
      }
    }
    oval(c,0,0,1,1,gradient(c.createLinearGradient(-.5,-.65,.5,.8),
      ['#ffffff22','#ffffff00','#23077022','#16085799']));
    const rim = c.createRadialGradient(0,0,.83,0,0,1);
    rim.addColorStop(0,'#85dfff00');
    rim.addColorStop(.8,'#83caff55');
    rim.addColorStop(1,'#daffffed');
    oval(c,0,0,1,1,rim);
    glow(c,-.49,-.57,.55,'#ffffff');
    oval(c,-.51,-.6,.226,.084,'#ffffffed',-.68);
    oval(c,-.26,-.73,.052,.036,'white',-.34);
    c.restore();
    if (saturn) ring(true);
    float(c,x,y,radius*extent*2,.33,0);
  }
  planet(.993,.044*H,.081,['#fff6eb','#ffafe5','#9860ed','#39248e'],true);
  planet(.012,.956*H,.125,['#eeffff','#44ffeb','#00a9bd','#16318f'],false,true);
  planet(.055,.066*H,.057,['#fff2d8','#ff9ca4','#eb438c','#631d99']);
  planet(.958,.914*H,.049,['#fffbbb','#ffbf47','#ff6b32','#90255e']);

  for (const [x,y,r] of [[.061,.217,.023],[.029,.251,.009],[.946,.367,.017],
    [.084,.592,.014],[.954,.747,.024],[.919,.779,.009]]) {
    const c = surface(160);
    c.translate(80,80);
    c.scale(58,58);
    c.beginPath();
    const points = Array.from({length:6},(_,i) => {
      const angle = i*tau/6, length = .91 + random()*.22;
      return [Math.cos(angle)*length, Math.sin(angle)*length];
    });
    for (let i=0; i<=6; i++) {
      const [a,b] = points[i%6], [d,e] = points[(i+1)%6];
      if (!i) c.moveTo((a+d)/2,(b+e)/2);
      else c.quadraticCurveTo(a,b,(a+d)/2,(b+e)/2);
    }
    c.fillStyle = gradient(c.createRadialGradient(-.43,-.65,0,0,0,1.05),
      ['#e7dfff','#9c8fdf','#675ab4','#403679','#807ed2']);
    c.fill();
    c.clip();
    glow(c,-.48,-.66,.41,'#efeaff');
    oval(c,.29,.1,.18,.13,'#37297555',-.5);
    float(c,x,y*H,r*160/58,.51,random()*tau,true);
  }
  group.userData.update = t => { for (const step of animate) step(t); };
  group.userData.update(0);
  return group;
}
