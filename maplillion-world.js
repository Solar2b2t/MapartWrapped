(function (global) {
  'use strict';

  const scriptUrl = document.currentScript && document.currentScript.src;
  const assetUrl = path => scriptUrl ? new URL(path, scriptUrl).href : path;
  const tiers = [
    {offset: 10 / 3, label: 'Dithered', color: '#c7c7c7'},
    {offset: 55 / 12, label: 'Slightly Preprocessed', color: '#8fd6ff'},
    {offset: 35 / 6, label: 'Very well Preprocessed', color: '#ff8779'},
    {offset: 85 / 12, label: 'One in a tutulalasillion', color: '#ffcd69'}
  ];

  function mount(root) {
    const worldElement = document.createElement('div');
    worldElement.className = 'ml-world';
    const canvas = document.createElement('canvas');
    canvas.className = 'ml-world-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'TNT excavation view. Drag or use arrow keys to pan, plus and minus to zoom, and 0 to reset the camera.');
    const controls = document.createElement('div');
    controls.className = 'ml-world-controls';
    for (const [label, text, factor] of [['Zoom in', '+', 1.25], ['Zoom out', '−', 1 / 1.25]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => {
        if (engine) engine.renderer.setZoomAt(factor, canvas.clientWidth / 2, canvas.clientHeight / 2);
      });
      controls.appendChild(button);
    }
    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.textContent = '⟲';
    resetButton.setAttribute('aria-label', 'Reset view');
    resetButton.title = 'Reset view (0)';
    resetButton.addEventListener('click', () => resetView());
    controls.appendChild(resetButton);
    const loading = document.createElement('p');
    loading.className = 'ml-world-loading';
    loading.setAttribute('role', 'status');
    loading.setAttribute('aria-live', 'polite');
    loading.hidden = true;
    const trail = document.createElement('div');
    trail.className = 'ml-world-trail';
    trail.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 14; i++) {
      const spark = document.createElement('span');
      spark.style.setProperty('--x', `${(i % 5 - 2) * 11}px`);
      spark.style.setProperty('--rise', `${45 + (i * 29 % 110)}px`);
      spark.style.setProperty('--delay', `${-i * .17}s`);
      spark.style.setProperty('--size', `${2 + i % 3}px`);
      trail.appendChild(spark);
    }
    worldElement.append(canvas, loading, trail, controls);
    root.appendChild(worldElement);

    const reduced = global.matchMedia('(prefers-reduced-motion: reduce)');
    const sounds = {
      fuse: assetUrl('assets/tnttrivia/assets/sfx/fuse.ogg'),
      explosions: [1, 2, 3, 4].map(n => assetUrl(`assets/tnttrivia/assets/sfx/explode${n}.ogg`))
    };
    let engine = null, ready = null, destroyed = false, visible = false, soundOn = false;
    let frame = 0, lastFrame = 0, stepTimer = 0, token = 0, cancelPending = null, currentPercent = 0, audioContext = null;

    function resetView() {
      if (!engine) return;
      const {world, renderer} = engine;
      renderer.zoom = 1;
      renderer.resize();
      renderer.camX = renderer.targetX = (world.shaftX + 0.5) * 16;
      renderer.camY = renderer.targetY = -world.cell * 2;
      renderer.manualUntil = 0;
      renderer.render();
    }
    function onCanvasKey(event) {
      if (!engine) return;
      const renderer = engine.renderer;
      const step = 64;
      let handled = true;
      switch (event.key) {
        case 'ArrowLeft': renderer.camX -= step; renderer.targetX = renderer.camX; break;
        case 'ArrowRight': renderer.camX += step; renderer.targetX = renderer.camX; break;
        case 'ArrowUp': renderer.camY -= step; renderer.targetY = renderer.camY; break;
        case 'ArrowDown': renderer.camY += step; renderer.targetY = renderer.camY; break;
        case '+': case '=': renderer.setZoomAt(1.25, canvas.clientWidth / 2, canvas.clientHeight / 2); break;
        case '-': case '_': renderer.setZoomAt(1 / 1.25, canvas.clientWidth / 2, canvas.clientHeight / 2); break;
        case '0': resetView(); break;
        default: handled = false;
      }
      if (!handled) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key.startsWith('Arrow')) {
        renderer.manualUntil = performance.now() + 4000;
        renderer.clampCamera();
        renderer.targetX = renderer.camX;
        renderer.targetY = renderer.camY;
        renderer.render();
      }
    }
    canvas.addEventListener('keydown', onCanvasKey);
    function playSound(src, volume) {
      if (!soundOn) return;
      const audio = new Audio(src);
      audio.volume = volume;
      audio.play().catch(() => {});
    }
    function playPlop() {
      if (!soundOn || !audioContext) return;
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(240, now);
      oscillator.frequency.exponentialRampToValueAtTime(75, now + .12);
      gain.gain.setValueAtTime(.15, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + .16);
      oscillator.connect(gain); gain.connect(audioContext.destination);
      oscillator.start(now); oscillator.stop(now + .16);
    }
    function tick(now) {
      frame = 0;
      if (!visible || document.hidden || destroyed || !engine) return;
      const dt = lastFrame ? Math.min(.05, (now - lastFrame) / 1000) : 0;
      lastFrame = now;
      engine.renderer.update(dt);
      engine.renderer.render();
      frame = global.requestAnimationFrame(tick);
    }
    function syncFrame() {
      if (frame) global.cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
      if (visible && !document.hidden && !destroyed && engine) frame = global.requestAnimationFrame(tick);
    }
    function load() {
      if (ready) return ready;
      loading.hidden = false;
      loading.textContent = 'Loading world…';
      ready = Promise.all([
        import(assetUrl('assets/tnttrivia/js/world.js')),
        import(assetUrl('assets/tnttrivia/js/explosion.js')),
        import(assetUrl('assets/tnttrivia/js/renderer.js'))
      ]).then(async ([worldModule, explosionModule, rendererModule]) => {
        const world = await worldModule.loadWorld();
        if (destroyed) return null;
        const renderer = new rendererModule.Renderer(canvas);
        try { await renderer.load(world); }
        catch (error) { renderer.destroy(); throw error; }
        if (destroyed) { renderer.destroy(); return null; }
        engine = {world, renderer, carve: explosionModule.carveExplosion, power: explosionModule.TNT_POWER};
        worldElement.dataset.depthBlocks = '0';
        worldElement.dataset.ready = 'true';
        loading.hidden = true;
        renderer.setFocus(1, true);
        renderer.idleMotion = !reduced.matches;
        syncFrame();
        return engine;
      }).catch(error => {
        if (!destroyed) {
          loading.hidden = false;
        loading.textContent = 'Could not load the TNT world. Reload the page to try again.';
          console.error('Maplillion world:', error);
        }
        return null;
      });
      return ready;
    }
    function cancelMove() {
      token++;
      clearTimeout(stepTimer);
      if (engine) engine.renderer.tnts.length = 0;
      if (cancelPending) { const resolve = cancelPending; cancelPending = null; resolve(); }
    }
    async function setDepth(percent, category = null) {
      if (destroyed || typeof percent !== 'number' || !Number.isFinite(percent)) return;
      cancelMove();
      const current = token;
      const active = await load();
      if (destroyed || current !== token) return;
      if (!active) throw new Error('TNT world unavailable');
      const {world, renderer, carve, power} = active;
      const target = Math.floor(Math.max(0, Math.min(100, percent)) * world.rows / 100 + 1e-8);
      if (target === 0) {
        world.reset();
        renderer.reset(world);
        renderer.setFocus(1, true);
        currentPercent = 0;
        worldElement.dataset.depthBlocks = '0';
        trail.hidden = false;
        return;
      }
      trail.hidden = true;
      renderer.idleRow = null;
      let floor = world.floorRow(world.shaftX, 0);
      const initial = floor;
      renderer.glow = tiers.find(tier => tier.label === category)?.color || null;
      renderer.thresholds = tiers.map(tier => {
        const row = tier.label === category ? target : Math.floor(Math.min(100, currentPercent + tier.offset) * world.rows / 100 + 1e-8);
        return {row, blocks: row - initial, label: tier.label, color: tier.color};
      }).sort((a, b) => a.row - b.row || Number(a.label === category) - Number(b.label === category));
      const blast = () => {
        const cells = carve(world, world.shaftX + .5, floor - .5, power).filter(cell => {
          if (cell.y >= target || renderer.artworks.some(art =>
            cell.x >= art.x - 1 && cell.x <= art.x + art.width &&
            cell.y >= art.y - 1 && cell.y <= art.y + art.height)) return false;
          const distance = Math.abs(cell.x - world.shaftX);
          return distance <= 2 || (distance === 3 && Math.random() < .65) || (distance === 4 && Math.random() < .4);
        });
        for (const cell of cells) world.destroy(cell.x, cell.y);
        renderer.digCells(cells);
        const next = world.floorRow(world.shaftX, floor);
        if (next <= floor) throw new Error('TNT could not advance through the world');
        floor = next;
        worldElement.dataset.depthBlocks = String(floor);
        renderer.setFocus(floor + 1);
      };
      if (reduced.matches) {
        while (floor < target) blast();
        currentPercent = percent;
        renderer.idleRow = floor - .5;
        renderer.setFocus(floor + 1, true);
        renderer.render();
        return;
      }
      return new Promise((resolve, reject) => {
        cancelPending = resolve;
        const finish = error => {
          cancelPending = null;
          if (error) reject(error);
          else { currentPercent = percent; renderer.idleRow = floor - .5; resolve(); }
        };
        const step = () => {
          if (destroyed || current !== token) { finish(); return; }
          if (floor >= target) { finish(); return; }
          const blastRow = floor;
          playSound(sounds.fuse, .13);
          renderer.launchTnt(world.shaftX + .5, blastRow - 3, blastRow - .5, 145, 150, () => {
            if (destroyed || current !== token) { finish(); return; }
            try {
              blast();
              renderer.addExplosion(world.shaftX + .5, blastRow - .5);
              playSound(sounds.explosions[Math.floor(Math.random() * sounds.explosions.length)], .2);
              playPlop();
              stepTimer = setTimeout(step, 35);
            } catch (error) { finish(error); }
          });
        };
        step();
      });
    }
    function setGlow(category) {
      if (engine) engine.renderer.glow = tiers.find(tier => tier.label === category)?.color || null;
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      syncFrame();
    });
    observer.observe(worldElement);
    document.addEventListener('visibilitychange', syncFrame);
    return {
      setDepth,
      setGlow,
      setSound(enabled) {
        soundOn = enabled;
        const Context = global.AudioContext || global.webkitAudioContext;
        if (enabled && Context) {
          try {
            if (!audioContext) audioContext = new Context();
            if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
          } catch (error) {
            console.warn('Explosion audio unavailable:', error);
          }
        }
      },
      load() { if (!destroyed) return load(); },
      reset() { return setDepth(0); },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelMove();
        observer.disconnect();
        document.removeEventListener('visibilitychange', syncFrame);
        syncFrame();
        canvas.removeEventListener('keydown', onCanvasKey);
        if (engine) engine.renderer.destroy();
        if (audioContext) audioContext.close().catch(() => {});
        worldElement.remove();
      }
    };
  }

  global.MaplillionWorld = {mount};
})(window);
