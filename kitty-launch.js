const featuredVideo = document.querySelector('.kitty-phone-front video');
const featuredPlay = document.querySelector('.kitty-play');
featuredPlay.hidden = false;
featuredVideo.addEventListener('playing', () => {
  if (document.activeElement === featuredPlay) featuredVideo.focus({ preventScroll: true });
  featuredPlay.hidden = true;
});
featuredPlay.addEventListener('click', () => featuredVideo.play().catch(() => {}));

const prototypeRail = document.getElementById('ai-game-carousel');
const railControls = [...document.querySelectorAll('[data-rail-direction]')];
const railReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function updateRailControls() {
  const limit = prototypeRail.scrollWidth - prototypeRail.clientWidth;
  railControls[0].setAttribute('aria-disabled', String(prototypeRail.scrollLeft <= 2));
  railControls[1].setAttribute('aria-disabled', String(prototypeRail.scrollLeft >= limit - 2));
}

for (const control of railControls) {
  control.addEventListener('click', () => {
    if (control.getAttribute('aria-disabled') === 'true') return;
    const cardWidth = prototypeRail.firstElementChild.getBoundingClientRect().width;
    const gap = parseFloat(getComputedStyle(prototypeRail).columnGap);
    prototypeRail.scrollBy({
      left: Number(control.dataset.railDirection) * (cardWidth + gap),
      behavior: railReducedMotion.matches ? 'instant' : 'smooth'
    });
  });
}
prototypeRail.addEventListener('scroll', updateRailControls, { passive: true });
new ResizeObserver(updateRailControls).observe(prototypeRail);
