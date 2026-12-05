(() => {
  const controllers = new Set();
  let content;
  const contentReady = fetch('./content.json').then(response => {
    if (!response.ok) throw new Error('Example content could not be loaded.');
    return response.json();
  }).then(value => { content = value; return value; });
  contentReady.catch(() => {
    document.querySelectorAll('[data-snippet], [data-example]').forEach(button => { button.disabled = true; });
  });

  const menuButton = document.querySelector('.menu-toggle');
  const menu = document.querySelector('#site-navigation');
  function closeMenu() { menuButton.setAttribute('aria-expanded', 'false'); delete menu.dataset.open; }
  menuButton.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    menuButton.setAttribute('aria-expanded', String(open)); menu.dataset.open = String(open);
  });
  menu.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { const open=menuButton.getAttribute('aria-expanded')==='true';closeMenu();if(open)menuButton.focus(); } });

  document.querySelectorAll('.copy-button').forEach(button => {
    button.addEventListener('click', async () => {
      const value = button.dataset.copyText ?? document.getElementById(button.dataset.copyCode)?.textContent;
      if (!value) return;
      const original = button.dataset.copyLabel ?? button.textContent;
      button.dataset.copyLabel = original;
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = 'Copied';
      } catch {
        const target = button.dataset.copyCode ? document.getElementById(button.dataset.copyCode) : button.parentElement.querySelector('code');
        if (target) { const selection = getSelection(), range = document.createRange();range.selectNodeContents(target);selection.removeAllRanges();selection.addRange(range); }
        button.textContent = 'Select & copy';
      }
      setTimeout(() => { button.textContent = original; }, 1800);
    });
  });

  function selectTab(button, group) {
    group.querySelectorAll('[role="tab"]').forEach(tab => { const active = tab === button;tab.setAttribute('aria-selected', String(active));tab.tabIndex = active ? 0 : -1; });
  }
  document.querySelectorAll('[role="tablist"]').forEach(group => {
    group.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      const tabs = [...group.querySelectorAll('[role="tab"]')].filter(tab => !tab.disabled);
      let index = tabs.indexOf(document.activeElement); if (index < 0) return;
      event.preventDefault();
      index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[index].focus(); tabs[index].click();
    });
  });
  document.querySelectorAll('[data-snippet]').forEach(button => button.addEventListener('click', async () => {
    try { await contentReady; } catch { return; }
    const snippet = content.snippets[button.dataset.snippet];
    selectTab(button, button.closest('[role="tablist"]'));
    document.querySelector('#quick-code').textContent = snippet.code;
    document.querySelector('#snippet-note').textContent = snippet.note;
    document.querySelector('#quick-code-panel').setAttribute('aria-labelledby', button.id);
  }));

  function previewMarkup() {
    return `<div class="preview-heading"><span>Live preview</span><span>ScrollDirector</span></div>
      <div class="preview-scroll"><div class="preview-host">
        <section data-scene="landscape" class="preview-landscape" aria-label="Landscape scene">
          <div class="preview-sky" data-art="sky"></div><div class="preview-sun" data-art="sun"></div>
          <img class="preview-ridge far" src="./assets/ridge-back.svg" alt=""/>
          <img class="preview-ridge mid" src="./assets/ridge-mid.svg" alt=""/>
          <img class="preview-ridge near" src="./assets/ridge-front.svg" alt=""/>
          <div class="preview-title" data-art="title"><h3>A change<br>of perspective.</h3><p>One scene. Independent layers.</p></div>
        </section>
        <section data-scene="assembly" class="preview-assembly" aria-label="Assembly scene">
          <div class="preview-title"><h3>Bring it together.</h3><p>A shared timeline for every part.</p></div>
          <div class="preview-piece piece-a">Scene</div><div class="preview-piece piece-b">Camera</div><div class="preview-piece piece-c">Layer</div>
        </section>
      </div></div>
      <div class="preview-controls"><div class="preview-control-label"><label>Timeline</label><output>0%</output></div><input type="range" class="preview-range" min="0" max="100" step="0.1" value="0" aria-label="Preview timeline"/><div class="preview-bottom"><span class="preview-scene-label">Landscape</span><select class="preview-transition" aria-label="Transition type" hidden><option value="dissolve">Dissolve</option><option value="fade">Fade</option><option value="zoom">Zoom</option><option value="mask">Mask</option><option value="blur">Blur</option><option value="cut">Cut</option></select><button type="button" data-reset-preview>Reset</button></div></div>`;
  }
  function createPreview(card, preset) {
    let director, mode = preset, policy = 'auto';
    card.innerHTML = previewMarkup();
    const box = card.querySelector('.preview-scroll'), host = card.querySelector('.preview-host');
    const original = host.innerHTML;
    const slider = card.querySelector('.preview-range'), output = card.querySelector('output');
    const transition = card.querySelector('.preview-transition');
    const label = card.querySelector('.preview-scene-label');
    const L = (id, element, rest = {}) => ({ id, element, ...rest });
    function mount(progress = 0) {
      director?.destroy(); host.innerHTML = original;
      const text = mode === 'text', parallax = mode === 'parallax', camera = mode === 'camera';
      if (text) {
        host.querySelector('[data-art="title"]').remove();
        const scene = host.querySelector('[data-scene="landscape"]');
        for (const [index, words] of ['Every story','finds its rhythm.','One scene at a time.'].entries()) {
          const line = document.createElement('div');line.className = 'preview-text-line';line.dataset.line = ['one','two','three'][index];line.textContent = words;scene.append(line);
        }
      }
      transition.hidden = mode !== 'transitions';
      const layers = [L('sky','[data-art="sky"]'),L('sun','[data-art="sun"]'),
        L('far','.far',{depth:parallax ? 0.1 : 0}),L('mid','.mid',{depth:parallax ? 0.4 : 0}),L('near','.near',{depth:parallax ? 0.9 : 0})];
      if (text) {
        [['one',0,.4],['two',.3,.7],['three',.6,1]].forEach(([id,start,end]) => layers.push(L(id,`[data-line="${id}"]`,{start,end,animate:{y:[25,0,-25],opacity:[0,1,0]}})));
      } else layers.push(L('title','[data-art="title"]'));
      director = ScrollDirector.createDirector(host, {
        height: 'var(--preview-height)', scroller: box, reducedMotion: policy,
        scenes: [
          {id:'landscape',element:'[data-scene="landscape"]',duration:1200,camera:camera?{zoom:[1,1.35],x:[0,-25],rotate:[0,4]}:{},layers},
          {id:'assembly',element:'[data-scene="assembly"]',duration:1000,transition:{type:transition.value,duration:300},layers:[
            L('a','.piece-a',{animate:{x:[-50,0],y:[35,0],rotate:[-15,0]}}),
            L('b','.piece-b',{animate:{y:[-45,0]}}),
            L('c','.piece-c',{animate:{x:[50,0],y:[30,0],rotate:[15,0]}}),
          ]},
        ],
        onUpdate(frame) {
          slider.value = String(frame.progress * 100);output.textContent = `${Math.round(frame.progress*100)}%`;
          label.textContent = frame.sceneId === 'landscape' ? text?'Text sequence':'Landscape' : 'Assembly';
          slider.setAttribute('aria-valuetext',`${Math.round(frame.progress*100)} percent, ${label.textContent}`);
          card.dataset.static = String(host.dataset.sdReduced === 'true');
        },
      });
      director.seek(progress);
    }
    slider.addEventListener('input', () => director.seek(Number(slider.value)/100));
    card.querySelector('[data-reset-preview]').addEventListener('click', () => director.seek(0));
    transition.addEventListener('change', () => {
      const progress = director.getSnapshot()?.progress ?? .54;mount(progress);
      updateExampleCode();
    });
    mount();
    const controller = { setMode(value) { mode=value;mount(0); }, setReduced(value) { policy=value?'always':'auto';mount(0); }, destroy() { director.destroy(); } };
    controllers.add(controller);
    return controller;
  }

  let examplePreview;
  document.querySelectorAll('[data-preview]').forEach(card => {
    try { const preview=createPreview(card,card.dataset.preview);if(card.closest('.example-workspace'))examplePreview=preview; }
    catch { card.textContent = 'The preview could not be initialized. The documentation and downloadable examples are available below.'; }
  });
  function updateExampleCode() {
    if (!content || !document.querySelector('#example-code')) return;
    const current=document.querySelector('[data-example][aria-selected="true"]')?.dataset.example ?? 'parallax';
    let code=content.examples[current].code;
    if(current==='transitions')code=code.replace('"dissolve"',JSON.stringify(document.querySelector('.preview-transition').value));
    document.querySelector('#example-code').textContent=code;
  }
  async function setExample(button, updateUrl=true) {
    try { await contentReady; } catch { return; }
    const value=button.dataset.example, details=content.examples[value];
    selectTab(button,button.closest('[role="tablist"]'));
    document.querySelector('#example-panel').setAttribute('aria-labelledby',button.id);
    document.querySelector('#example-title').textContent=details.title;
    document.querySelector('#example-description').textContent=details.description;
    document.querySelector('#preview-help').textContent=details.help;
    examplePreview?.setMode(value);updateExampleCode();
    if(updateUrl){const url=new URL(location.href);url.searchParams.set('example',value);history.replaceState(null,'',url);}
  }
  document.querySelectorAll('[data-example]').forEach(button=>button.addEventListener('click',()=>setExample(button)));
  const requested = new URL(location.href).searchParams.get('example');
  const requestedButton = [...document.querySelectorAll('[data-example]')].find(button=>button.dataset.example===requested);
  if(requestedButton)setExample(requestedButton,false);
  document.querySelector('#reduced-motion')?.addEventListener('change',event=>examplePreview?.setReduced(event.target.checked));
  // bfcache pages retain their DOM. Do not destroy on pagehide; the engine handles visibility/pageshow.
})();
