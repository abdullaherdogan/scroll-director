(() => {
  const host = document.querySelector('#scroll-story');
  if (!host || !window.ScrollDirector) return;

  const progress = host.querySelector('.story-progress');
  const chapters = [...host.querySelectorAll('[data-story-jump]')];
  const hint = host.querySelector('[data-story-hint]');
  const scenes = [
    {
      id: 'opening',
      element: '#opening',
      duration: 660,
      camera: { zoom: [1, 1.11], x: [0, -12] },
      layers: [
        { id: 'photo', element: '.story-photo', depth: 0.14 },
        {
          id: 'title', element: '.story-opening-title', depth: 0.6,
          start: 0.42, animate: { y: [0, -44], opacity: [1, 0.78] },
        },
        { id: 'intro', element: '.story-opening-copy', depth: 0.34 },
      ],
    },
    {
      id: 'layers',
      element: '#layers',
      duration: 760,
      transition: { type: 'dissolve', duration: 260 },
      camera: { zoom: [1.025, 1] },
      layers: [
        {
          id: 'far', element: '.plate-layer-far', end: 0.74, easing: 'ease-in-out',
          animate: { x: [91, 0], y: [82, 0], rotate: [11, 0], rotateY: [-12, 0], scale: [0.91, 1] },
        },
        {
          id: 'mid', element: '.plate-layer-mid', start: 0.07, end: 0.88, easing: 'ease-in-out',
          animate: { x: [-96, 0], y: [22, 0], rotate: [-12, 0], rotateY: [14, 0], scale: [0.94, 1] },
        },
        {
          id: 'near', element: '.plate-layer-near', start: 0.16, end: 0.96, easing: 'ease-in-out',
          animate: { x: [55, 0], y: [-100, 0], rotate: [13, 0], rotateX: [10, 0], scale: [1.04, 1] },
        },
        { id: 'copy', element: '.story-layers-copy', end: 0.48, easing: 'ease-out', animate: { y: [38, 0], opacity: [0.7, 1] } },
      ],
    },
    {
      id: 'scene-code',
      element: '#scene-code',
      duration: 380,
      transition: 'mask',
      layers: [
        { id: 'copy', element: '.story-code-copy', animate: { y: [28, 0] }, easing: 'ease-out' },
        { id: 'code', element: '.story-typed-layer', start: 0.1, animate: { x: [20, 0], opacity: [0.75, 1] } },
      ],
    },
  ];

  const director = ScrollDirector.createDirector(host, {
    scenes,
    onUpdate(frame) {
      progress.value = frame.progress;
      const message = frame.progress < 1 ? 'Scroll to play' : 'Scroll for setup';
      if (hint.textContent !== message) hint.textContent = message;
    },
    onSceneChange(frame) {
      for (const chapter of chapters) {
        if (chapter.dataset.storyJump === frame.sceneId) chapter.setAttribute('aria-current', 'step');
        else chapter.removeAttribute('aria-current');
      }
    },
  });

  function goToHash() {
    if (host.dataset.sdReduced === 'true') return;
    const chapter = chapters.find(link => link.hash === location.hash);
    if (chapter) director.goTo(chapter.dataset.storyJump);
  }

  for (const chapter of chapters) {
    chapter.addEventListener('click', event => {
      if (host.dataset.sdReduced === 'true' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (chapter.hash !== location.hash) history.pushState(null, '', chapter.hash);
      director.goTo(chapter.dataset.storyJump);
    });
  }
  window.addEventListener('hashchange', goToHash);
  goToHash();
})();
