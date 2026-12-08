(() => {
  const hunt = document.querySelector('.game-hunt');
  if (!hunt) return;

  const surface = hunt.querySelector('.hunt-orbit');
  const iconLayer = hunt.querySelector('.hunt-icons');
  const details = hunt.querySelector('.hunt-selected');
  const modeButtons = [...hunt.querySelectorAll('[data-hunt-mode]')];
  const studioGames = [...document.querySelectorAll('.studio-catalog .icon-link, .studio-catalog .hunt-project-link')].map(link => {
    const card = link.closest('.card');
    return {
      name: card.querySelector('h3').textContent, icon: link.querySelector('img')?.getAttribute('src'),
      studio: card.dataset.studio, description: card.querySelector('p').textContent,
      url: link.href, label: card.dataset.action || 'Google Play', caseStudy: card.dataset.caseStudy,
      extraUrl: card.dataset.extraUrl, extraLabel: card.dataset.extraLabel
    };
  });
  const aiGames = [...document.querySelectorAll('#ai-games .ai-game-link')].map(link => ({
    name: link.title, icon: link.querySelector('img').getAttribute('src'),
    studio: 'One-day AI prototype', description: link.querySelector('.ai-game-description').textContent,
    url: link.href, label: 'Play demo'
  }));

  let tiles = [], active = 0, yaw = -.28, pitch = .08, radius = 0, renderFrame = 0;
  let pointer = null, lastMouse = null, ignoreClick = false;
  let glide = null;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function addLink(parent, url, label, primary = false) {
    const link = document.createElement('a');
    link.className = primary ? 'btn small' : 'hunt-secondary';
    link.href = url;
    link.textContent = label;
    if (link.origin !== location.origin) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    parent.append(link);
  }

  function select(index) {
    tiles[active]?.button.setAttribute('aria-pressed', 'false');
    active = (index + tiles.length) % tiles.length;
    const { button, game } = tiles[active];
    button.setAttribute('aria-pressed', 'true');
    details.querySelector('.hunt-studio').textContent = game.studio;
    details.querySelector('h3').textContent = game.name;
    details.querySelector('.hunt-description').textContent = game.description;
    const actions = details.querySelector('.hunt-actions');
    actions.replaceChildren();
    addLink(actions, game.url, game.label, true);
    if (game.caseStudy) addLink(actions, game.caseStudy, 'Case study');
    if (game.extraUrl) addLink(actions, game.extraUrl, game.extraLabel);
  }

  function render(now) {
    renderFrame = 0;
    if (glide) {
      const elapsed = Math.min(32, Math.max(0, now - glide.time));
      const decay = Math.exp(-elapsed / 120);
      rotate(glide.x * 120 * (1 - decay), glide.y * 120 * (1 - decay));
      glide.x *= decay;
      glide.y *= decay;
      glide.time = now;
      if (Math.hypot(glide.x, glide.y) < .00015) glide = null;
    }
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cx = Math.cos(pitch), sx = Math.sin(pitch);
    for (const { button, x, y, z } of tiles) {
      const horizontal = x * cy + z * sy;
      const depth = z * cy - x * sy;
      const vertical = y * cx - depth * sx;
      const front = (y * sx + depth * cx + 1) / 2;
      const scale = .56 + front * .52;
      button.style.transform = `translate(-50%,-50%) translate3d(${horizontal * radius}px,${vertical * radius}px,0) scale(${scale})`;
      button.style.opacity = String(.38 + front * .62);
      button.style.zIndex = String(Math.round(front * 100));
    }
    if (glide) queueRender();
  }

  function queueRender() {
    if (!renderFrame) renderFrame = requestAnimationFrame(render);
  }

  function face(index) {
    glide = null;
    select(index);
    const tile = tiles[active];
    yaw = -Math.atan2(tile.x, tile.z);
    pitch = Math.asin(tile.y);
    queueRender();
  }

  function load(mode) {
    glide = null;
    const games = mode === 'ai' ? aiGames : studioGames;
    if (!games.length) return;
    modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.huntMode === mode)));
    const fragment = document.createDocumentFragment();
    tiles = games.map((game, index) => {
      const point = index;
      const y = 1 - 2 * (point + .5) / games.length;
      const ring = Math.sqrt(1 - y * y);
      const angle = point * goldenAngle;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hunt-icon';
      button.title = game.name;
      button.setAttribute('aria-label', game.name);
      button.setAttribute('aria-pressed', 'false');
      button.draggable = false;
      if (game.icon) {
        const image = document.createElement('img');
        image.src = game.icon;
        image.alt = '';
        image.width = image.height = 128;
        image.draggable = false;
        image.decoding = 'async';
        image.loading = 'lazy';
        button.append(image);
      } else {
        button.textContent = game.name.split(' ').map(word => word[0]).slice(0, 2).join('');
      }
      button.addEventListener('click', event => { if (!ignoreClick || event.detail === 0) select(index); });
      fragment.append(button);
      return { button, game, x: Math.sin(angle) * ring, y, z: Math.cos(angle) * ring };
    });
    iconLayer.replaceChildren(fragment);
    // Give the featured game a readable initial position in the upper hemisphere.
    yaw = -.3;
    pitch = .1;
    select(0);
    queueRender();
  }

  function rotate(dx, dy) {
    yaw = (yaw + dx) % (Math.PI * 2);
    pitch = (pitch + dy) % (Math.PI * 2);
  }

  function turn(dx, dy, sensitivity) {
    rotate(dx * sensitivity, dy * sensitivity);
    queueRender();
  }

  surface.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer) return;
    glide = null;
    ignoreClick = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, dragging: false, vx: 0, vy: 0 };
  });
  surface.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId) {
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      if (!pointer.dragging && Math.hypot(dx, dy) < 6) return;
      if (!pointer.dragging) {
        surface.setPointerCapture(event.pointerId);
        surface.classList.add('is-dragging');
      }
      pointer.dragging = ignoreClick = true;
      const sensitivity = .009;
      const elapsed = Math.max(8, event.timeStamp - pointer.time);
      pointer.vx = Math.max(-.014, Math.min(.014, dx * sensitivity / elapsed));
      pointer.vy = Math.max(-.014, Math.min(.014, dy * sensitivity / elapsed));
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.time = event.timeStamp;
      turn(dx, dy, sensitivity);
    } else if (event.pointerType === 'mouse' && !event.buttons && !reducedMotion.matches) {
      if (lastMouse) turn(event.clientX - lastMouse.x, event.clientY - lastMouse.y, .004);
      lastMouse = { x: event.clientX, y: event.clientY };
    }
  });
  function release(event) {
    if (pointer?.id !== event.pointerId) return;
    if (event.type === 'pointerup' && event.pointerType === 'touch' &&
        pointer.dragging && !reducedMotion.matches && event.timeStamp - pointer.time < 80) {
      glide = { x: pointer.vx, y: pointer.vy, time: performance.now() };
      queueRender();
    }
    pointer = lastMouse = null;
    surface.classList.remove('is-dragging');
  }
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('lostpointercapture', release);
  surface.addEventListener('pointerleave', () => { lastMouse = null; if (!pointer?.dragging) pointer = null; });
  surface.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      face(active + (event.key === 'ArrowRight' ? 1 : -1));
      tiles[active].button.focus({ preventScroll: true });
    }
  });
  hunt.querySelectorAll('[data-hunt-step]').forEach(button =>
    button.addEventListener('click', () => face(active + Number(button.dataset.huntStep)))
  );
  modeButtons.forEach(button => button.addEventListener('click', () => load(button.dataset.huntMode)));
  new ResizeObserver(([entry]) => {
    radius = Math.min(entry.contentRect.width, entry.contentRect.height) * .37;
    queueRender();
  }).observe(surface);
  hunt.hidden = false;
  load('studio');
})();
