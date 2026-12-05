(() => {
  const host = document.querySelector('#film');
  const slider = document.querySelector('#scrubber');
  const progress = document.querySelector('#progress');
  const label = document.querySelector('#scene-label');
  const transition = document.querySelector('#transition');
  const reduce = document.querySelector('#reduce-motion');
  const names = ['ARRIVAL', 'ASSEMBLY', 'DEPARTURE'];
  let director;
  const layer = (id, element, settings = {}) => ({ id, element, ...settings });
  function mount() {
    director?.destroy();
    director = ScrollDirector.createDirector(host, {
      height: '100svh', reducedMotion: reduce.checked ? 'always' : 'auto',
      scenes: [
        { id: 'arrival', element: '#arrival', duration: 1600, camera: { zoom: [1, 1.15], y: [0, -18] }, layers: [
          layer('sky', '[data-art="sky"]', { depth: .03 }),
          layer('sun', '[data-art="sun"]', { depth: .12, animate: { x: [0, -30] } }),
          layer('far', '[data-art="far"]', { depth: .15 }),
          layer('mid', '[data-art="mid"]', { depth: .45 }),
          layer('near', '[data-art="near"]', { depth: .85 }),
          layer('copy', '[data-art="copy"]', { animate: { y: [0, -65], opacity: { values: [1, 1, 0], offsets: [0, .65, 1] } } }),
          layer('altitude', '[data-art="altitude"]', { animate: { opacity: [1, .5] } }),
        ] },
        { id: 'assembly', element: '#assembly', duration: 1600, transition: { type: transition.value, duration: 400 }, camera: { zoom: [1, 1.06] }, layers: [
          layer('part-a', '[data-part="a"]', { animate: { x: [-150, 0], y: [-100, 0], rotate: [-40, 0] }, end: .75, easing: 'ease-out' }),
          layer('part-b', '[data-part="b"]', { animate: { x: [150, 0], y: [80, 0], rotate: [45, 0] }, end: .75, easing: 'ease-out' }),
          layer('part-c', '[data-part="c"]', { animate: { x: [-100, 0], y: [160, 0], rotate: [-60, 0] }, end: .85, easing: 'ease-out' }),
          layer('part-d', '[data-part="d"]', { animate: { x: [120, 0], y: [-150, 0], rotate: [60, 0] }, end: .85, easing: 'ease-out' }),
          layer('copy', '[data-art="copy"]', { animate: { y: [30, 0, -30], opacity: [0, 1, 1, 0] } }),
        ] },
        { id: 'departure', element: '#departure', duration: 1000, transition: { type: transition.value, duration: 400 }, layers: [
          layer('mark', '[data-art="mark"]', { depth: .2, animate: { rotate: [-8, 0], scale: [.95, 1.1] } }),
          layer('copy', '[data-art="copy"]', { animate: { y: [45, 0], opacity: [0, 1] }, end: .55, easing: 'ease-out' }),
        ] },
      ],
      onUpdate(frame) {
        slider.value = String(frame.progress * 100);
        slider.setAttribute('aria-valuetext', `${Math.round(frame.progress * 100)} percent, ${names[frame.sceneIndex].toLowerCase()}`);
        progress.textContent = `${Math.round(frame.progress * 100)}%`;
        label.textContent = `0${frame.sceneIndex + 1} — ${names[frame.sceneIndex]}`;
      },
    });
    window.story = director;
    document.querySelector('#motion-note').textContent = host.dataset.sdReduced === 'true' ? 'Reduced motion · scenes in reading order' : 'Scroll down to explore';
  }
  slider.addEventListener('input', () => director.seek(Number(slider.value) / 100));
  document.querySelector('#reset').addEventListener('click', () => director.seek(0));
  transition.addEventListener('change', mount);
  reduce.addEventListener('change', mount);
  mount();
})();
