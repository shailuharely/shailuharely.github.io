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

  function render() {
    renderFrame = 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cx = Math.cos(pitch), sx = Math.sin(pitch);
    for (const { button, x, y, z } of tiles) {
      const horizontal = x * cy + z * sy;
      const depth = z * cy - x * sy;
      const vertical = y * cx - depth * sx;
      const front = (y * sx + depth * cx + 1) / 2;
      const scale = .56 + front * .52;
      button.style.transform = `translate(-50%,-50%) translate(${horizontal * radius}px,${vertical * radius}px) scale(${scale})`;
      button.style.opacity = String(.38 + front * .62);
      button.style.zIndex = String(Math.round(front * 100));
    }
  }

  function queueRender() {
    if (!renderFrame) renderFrame = requestAnimationFrame(render);
  }

  function face(index) {
    select(index);
    const tile = tiles[active];
    yaw = -Math.atan2(tile.x, tile.z);
    pitch = Math.asin(tile.y);
    queueRender();
  }

  function load(mode) {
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
      button.addEventListener('click', () => { if (!ignoreClick) select(index); });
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

  function turn(dx, dy, sensitivity) {
    yaw = (yaw + dx * sensitivity) % (Math.PI * 2);
    pitch = Math.max(-1.4, Math.min(1.4, pitch + dy * sensitivity));
    queueRender();
  }

  surface.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer) return;
    ignoreClick = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  });
  surface.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId) {
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      if (!pointer.dragging && Math.hypot(dx, dy) < 6) return;
      if (!pointer.dragging) surface.setPointerCapture(event.pointerId);
      pointer.dragging = ignoreClick = true;
      surface.classList.add('is-dragging');
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      turn(dx, dy, .009);
    } else if (event.pointerType === 'mouse' && !event.buttons && !reducedMotion.matches) {
      if (lastMouse) turn(event.clientX - lastMouse.x, event.clientY - lastMouse.y, .004);
      lastMouse = { x: event.clientX, y: event.clientY };
    }
  });
  function release(event) {
    if (pointer?.id !== event.pointerId) return;
    pointer = lastMouse = null;
    surface.classList.remove('is-dragging');
    setTimeout(() => { ignoreClick = false; }, 0);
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
