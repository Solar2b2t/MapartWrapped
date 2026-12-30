(function () {
  'use strict';

  const instances = new WeakMap();
  const number = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2});
  const boundaries = new Map();
  let capitalsPromise, localPromise, staticPromise;
  const berlin = 'berlin-de';

  function compare(blocks, area) {
    if (typeof blocks !== 'number' || !Number.isFinite(blocks) || blocks < 0 || !Number.isFinite(area) || area <= 0) return null;
    return {km2: blocks / 1000000, percent: blocks / (area * 10000)};
  }

  function geometryArea(geometry) {
    if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) throw new Error('No administrative polygon');
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    if (!Array.isArray(polygons) || !polygons.length) throw new Error('Empty boundary');
    let total = 0;
    for (const polygon of polygons) {
      if (!Array.isArray(polygon) || !polygon.length) throw new Error('Invalid boundary');
      for (let r = 0; r < polygon.length; r++) {
        const ring = polygon[r];
        if (!Array.isArray(ring) || ring.length < 4 || !Array.isArray(ring[0]) || !Array.isArray(ring[ring.length - 1]) || ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) throw new Error('Invalid boundary ring');
        let sum = 0;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          if (!Array.isArray(a) || !Array.isArray(b) || !Number.isFinite(a[0]) || !Number.isFinite(a[1]) || Math.abs(a[0]) > 180 || Math.abs(a[1]) > 90 || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) throw new Error('Invalid boundary coordinates');
          let delta = (b[0] - a[0]) * Math.PI / 180;
          if (delta > Math.PI) delta -= 2 * Math.PI;
          if (delta < -Math.PI) delta += 2 * Math.PI;
          sum += delta * (2 + Math.sin(a[1] * Math.PI / 180) + Math.sin(b[1] * Math.PI / 180));
        }
        const ringArea = Math.abs(sum) * 6371008.8 ** 2 / 2 / 1000000;
        total += r ? -ringArea : ringArea;
      }
    }
    if (!Number.isFinite(total) || total <= 0) throw new Error('Invalid boundary area');
    return total;
  }

  function coverageGrid(boundary, center, area, blocks = area * 1000000) {
    const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates;
    const mx = lon => (lon + 180) / 360;
    const my = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2;
    const lon = x => x * 360 - 180;
    const lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
    const unit = 128 / (40075016.686 * Math.cos(center[1] * Math.PI / 180));
    const cx = mx(center[0]), cy = my(center[1]);
    const wrap = x => center[0] + ((((x - center[0]) % 360) + 540) % 360) - 180;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const polygon of polygons) for (const ring of polygon) for (const [x, y] of ring) {
      if (Math.abs(y) > 85) throw new Error('Boundary cannot be displayed safely near the poles');
      minX = Math.min(minX, mx(wrap(x))); maxX = Math.max(maxX, mx(wrap(x)));
      minY = Math.min(minY, my(y)); maxY = Math.max(maxY, my(y));
    }
    const required = Math.ceil(Math.min(Math.max(0, Number.isFinite(blocks) ? blocks : 0), area * 1000000) / 16384);
    const entireCity = Number.isFinite(blocks) && blocks >= area * 1000000;
    if (required > 300000) throw new Error('Coverage exceeds the safe display limit');
    const fullX0 = Math.floor((minX - cx) / unit) - 1, fullX1 = Math.ceil((maxX - cx) / unit) + 1;
    const fullY0 = Math.floor((minY - cy) / unit) - 1, fullY1 = Math.ceil((maxY - cy) / unit) + 1;
    let radius = Math.min(273, Math.max(4, Math.ceil(Math.sqrt(required) * 0.8) + 3));
    let x0, y0, width, height, cells, limited = false;
    while (true) {
      const left = Math.max(fullX0, -radius), right = Math.min(fullX1, radius);
      const top = Math.max(fullY0, -radius), bottom = Math.min(fullY1, radius);
      x0 = cx + left * unit; y0 = cy + top * unit;
      width = Math.max(0, right - left); height = Math.max(0, bottom - top);
      cells = [];
      if (width && height) {
        const mask = document.createElement('canvas');
        mask.width = width; mask.height = height;
        const m = mask.getContext('2d', {willReadFrequently: true});
        if (!m) throw new Error('Canvas unavailable');
        m.beginPath();
        for (const polygon of polygons) for (const ring of polygon) {
          ring.forEach(([x, y], i) => m[i ? 'lineTo' : 'moveTo']((mx(wrap(x)) - x0) / unit, (my(y) - y0) / unit));
          m.closePath();
        }
        m.fill('evenodd');
        const pixels = m.getImageData(0, 0, width, height).data;
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          if (pixels[(y * width + x) * 4 + 3] > 0) cells.push({x, y, distance: Math.max(Math.abs((x0 + (x + .5) * unit - cx) / unit), Math.abs((y0 + (y + .5) * unit - cy) / unit))});
        }
      }
      const entireBoundary = left === fullX0 && right === fullX1 && top === fullY0 && bottom === fullY1;
      if ((!entireCity && cells.length >= required && cells.length) || (entireBoundary && cells.length)) break;
      if (radius === 273) {
        if (cells.length) { limited = true; break; }
        throw new Error('Coverage is too large or scattered to display safely');
      }
      radius = Math.min(273, Math.max(radius + 1, Math.ceil(radius * 1.5)));
    }
    cells.sort((a, b) => a.distance - b.distance);
    const canvas = document.createElement('canvas');
    canvas.width = width * 3; canvas.height = height * 3;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.fillStyle = '#e8c879';
    let painted = 0;
    return {
      canvas,
      limited,
      coordinates: [[lon(x0), lat(y0)], [lon(x0 + width * unit), lat(y0)], [lon(x0 + width * unit), lat(y0 + height * unit)], [lon(x0), lat(y0 + height * unit)]],
      paint(km2) {
        const count = km2 >= area ? cells.length : Math.min(cells.length, Math.round(km2 * 1000000 / 16384));
        if (count < painted) { context.clearRect(0, 0, canvas.width, canvas.height); painted = 0; }
        if (count === painted) return false;
        while (painted < count) { const c = cells[painted++]; context.fillRect(c.x * 3, c.y * 3, 2, 2); }
        return true;
      }
    };
  }

  function getCapitals() {
    if (!capitalsPromise) capitalsPromise = fetch('assets/capitals.json').then(r => { if (!r.ok) throw new Error('Capital list unavailable'); return r.json(); }).then(data => data.capitals).catch(err => { capitalsPromise = null; throw err; });
    return capitalsPromise;
  }

  async function getBoundary(city) {
    if (boundaries.has(city.id)) return boundaries.get(city.id);
    const localId = {'berlin-de': '62422', 'paris-fr': '71525', 'london-gb': '65606'}[city.id];
    if (localId) {
      if (!localPromise) localPromise = fetch('assets/capital-boundaries.json').then(r => { if (!r.ok) throw new Error('Boundary unavailable'); return r.json(); }).catch(err => { localPromise = null; throw err; });
      const geometry = (await localPromise)[localId];
      if (!geometry) throw new Error('Boundary unavailable');
      const result = {geometry, center: {'berlin-de': [13.405, 52.52], 'paris-fr': [2.3522, 48.8566], 'london-gb': [-0.1276, 51.5072]}[city.id]};
      boundaries.set(city.id, result);
      return result;
    }
    if (!staticPromise) staticPromise = fetch('assets/capital-static.json').then(r => { if (!r.ok) throw new Error('Static boundary dataset unavailable'); return r.json(); }).catch(err => { staticPromise = null; throw err; });
    const data = (await staticPromise)[city.id];
    if (!data) throw new Error('No verified static boundary is available for this capital');
    if (!Array.isArray(data.center) || data.center.length !== 2 || !data.center.every(Number.isFinite) || Math.abs(data.center[0]) > 180 || Math.abs(data.center[1]) > 85) throw new Error('Invalid boundary center');
    const result = {geometry: data.geometry, center: data.center, fallbackLabel: data.label || '', source: data.source || ''};
    boundaries.set(city.id, result);
    return result;
  }

  function mount({root, blocks, cityId}) {
    instances.get(root)?.destroy();
    const abort = new AbortController(), options = {signal: abort.signal};
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let map = null, frame = 0, hintTimer = 0, fullscreenSequence = 0, shown = false, started = false, finished = false, destroyed = false, mapUnavailable = false;
    let city = null, cityList = [], boundary = null, grid = null, area = 0, center = null, target = 0, generation = 0;
    const initialId = cityId === undefined ? new URLSearchParams(window.location?.search || '').get('city') : cityId;
    root.dataset.cityId = '';
    root.classList.add('mapartist-city');
    root.innerHTML = `<div class="city-head"><div><span class="city-label">AREA COMPARISON</span><label class="city-select-label">Capital <select class="city-select" aria-label="Select capital" disabled></select></label><h3></h3></div><div class="city-result" aria-live="polite"><strong id="city-result-value"></strong><span id="city-result-detail"></span></div></div><div class="city-map"><div class="city-map-view" role="region" aria-label="Interactive globe" aria-describedby="city-result-detail city-result-note"></div><div class="city-controls" aria-label="Map controls"><button type="button" data-action="in" aria-label="Zoom in">+</button><button type="button" data-action="out" aria-label="Zoom out">−</button><button type="button" data-action="city">City</button><button type="button" data-action="globe">Globe</button><button type="button" data-action="fullscreen" aria-label="Enter fullscreen" aria-pressed="false" title="Enter fullscreen">⛶</button></div><div class="city-status" role="status">Globe loads when this slide is shown.</div><button class="city-retry" type="button" hidden>Retry</button></div><p class="city-note">Each square represents one map’s area. Locations are illustrative; the city fills once even above 100%.</p><details class="city-note"><summary>Data sources</summary><p>Boundaries © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL). Capitals: <a href="https://github.com/mledoze/countries">World countries</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>), supplemented from <a href="https://en.wikipedia.org/wiki/List_of_countries_with_multiple_capitals">Wikipedia</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).</p></details>`;
    const exitButton = document.createElement('button');
    exitButton.type = 'button'; exitButton.className = 'city-exit'; exitButton.textContent = '← Back to Wrapped';
    root.prepend(exitButton);
    const view = root.querySelector('.city-map-view'), shell = root.querySelector('.city-map');
    const status = root.querySelector('.city-status'), retry = root.querySelector('.city-retry');
    const result = root.querySelector('.city-result strong'), detail = root.querySelector('.city-result span');
    const select = root.querySelector('.city-select'), heading = root.querySelector('.city-head h3');
    const sourceDetail = document.createElement('p');
    sourceDetail.className = 'city-source-detail'; sourceDetail.hidden = true;
    root.querySelector('details.city-note').appendChild(sourceDetail);
    const attribution = document.createElement('div');
    attribution.className = 'city-boundary-attribution'; attribution.hidden = true;
    shell.appendChild(attribution);
    const hint = document.createElement('div');
    hint.className = 'city-escape-hint'; hint.hidden = true;
    hint.setAttribute('role', 'status'); hint.setAttribute('aria-live', 'polite');
    hint.innerHTML = 'Use Back to Wrapped to return <button type="button" aria-label="Dismiss fullscreen hint">×</button>';
    shell.appendChild(hint);
    hint.querySelector('button').addEventListener('click', () => { hint.hidden = true; }, options);
    const boundaryNote = document.createElement('p');
    boundaryNote.className = 'city-note';
    boundaryNote.id = 'city-result-note';
    boundaryNote.hidden = true;
    root.querySelector('.city-result').appendChild(boundaryNote);
    const toggleButton = root.querySelector('[data-action="fullscreen"]');
    let wasExpanded = false;
    function error(message) {
      status.textContent = message;
      retry.hidden = false;
      if (!result.textContent || result.textContent === 'Loading…') {
        result.textContent = 'Not available';
        detail.textContent = 'The map preview could not be loaded, and this city comparison could not be completed.';
      }
    }
    function syncExpanded() {
      const active = document.fullscreenElement === root || root.classList.contains('city-expanded');
      if (active) {
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', `Area comparison: ${city ? `${city.name}, ${city.country}` : 'capital city'}`);
      } else if (root.getAttribute('role') === 'dialog') {
        root.removeAttribute('role');
        root.removeAttribute('aria-modal');
        root.removeAttribute('aria-label');
      }
      toggleButton.setAttribute('aria-pressed', String(active));
      const label = active ? 'Exit fullscreen' : 'Enter fullscreen';
      toggleButton.setAttribute('aria-label', label);
      toggleButton.title = label;
      if (active && !wasExpanded) {
        wasExpanded = true;
        requestAnimationFrame(() => {
          if (!destroyed && (document.fullscreenElement === root || root.classList.contains('city-expanded'))) exitButton.focus();
        });
      } else if (!active && wasExpanded) {
        wasExpanded = false;
        requestAnimationFrame(() => {
          if (!destroyed && !(document.fullscreenElement === root || root.classList.contains('city-expanded'))) toggleButton.focus();
        });
      }
    }
    function cameraZoom() {
      const metres = Math.max(128, Math.sqrt(Math.max(0, target) * 1000000));
      return Math.max(10, Math.min(16, Math.log2(40075016.686 * Math.cos(center[1] * Math.PI / 180) / (metres * 2.5))));
    }
    function exitExpanded() {
      fullscreenSequence++; clearTimeout(hintTimer); hint.hidden = true;
      root.classList.remove('city-expanded'); map?.resize(); syncExpanded();
    }
    function enterExpanded() {
      root.classList.add('city-expanded'); map?.resize(); syncExpanded();
    }
    function leaveFullscreen() {
      if (document.fullscreenElement === root) document.exitFullscreen?.();
      else exitExpanded();
    }
    exitButton.addEventListener('click', leaveFullscreen, options);
    function enterFullscreen() {
      const sequence = ++fullscreenSequence;
      clearTimeout(hintTimer); hint.hidden = true;
      hintTimer = setTimeout(() => { if (!destroyed && (document.fullscreenElement === root || root.classList.contains('city-expanded'))) hint.hidden = false; }, 5000);
      if (navigator.userActivation && !navigator.userActivation.isActive) { enterExpanded(); return; }
      try {
        if (root.requestFullscreen) {
          const request = root.requestFullscreen();
          if (request?.catch) request.catch(() => { if (!destroyed && sequence === fullscreenSequence) enterExpanded(); });
        } else enterExpanded();
      } catch (err) { enterExpanded(); }
    }
    function setCoverage(value) {
      if (grid?.paint(value)) { const source = map?.getSource('coverage'); if (source) { source.play(); source.pause(); map.triggerRepaint(); } }
      if (grid?.limited && target >= area && map?.getLayer('city-fill')) map.setPaintProperty('city-fill', 'fill-opacity', 0.06 + 0.49 * Math.min(1, target ? value / target : 0));
    }
    function renderFinal() { cancelAnimationFrame(frame); frame = 0; map?.stop(); setCoverage(target); }
    function clearLayers() {
      if (!map || !map.isStyleLoaded()) return;
      for (const id of ['city-line', 'coverage-fill', 'city-fill']) if (map.getLayer(id)) map.removeLayer(id);
      for (const id of ['coverage', 'city']) if (map.getSource(id)) map.removeSource(id);
    }
    function animate() {
      if (!map || !boundary || !shown || started || finished) return;
      started = true; map.resize();
      if (reduced.matches) { map.jumpTo({center, zoom: cameraZoom(), pitch: 0, bearing: 0}); setCoverage(target); return; }
      map.flyTo({center, zoom: cameraZoom(), pitch: 0, bearing: 0, duration: 3000, essential: false});
      let start;
      function tick(time) {
        if (destroyed || finished) return;
        if (start === undefined) start = time;
        const progress = Math.max(0, Math.min((time - start - 2400) / 3400, 1));
        setCoverage(target * (1 - (1 - progress) ** 3));
        if (progress < 1) frame = requestAnimationFrame(tick); else frame = 0;
      }
      frame = requestAnimationFrame(tick);
    }
    function installLayers() {
      if (!map || !boundary || !grid || !map.isStyleLoaded()) return;
      status.textContent = ''; retry.hidden = true;
      if (!map.getSource('city')) {
        map.addSource('city', {type: 'geojson', data: {type: 'Feature', properties: {}, geometry: boundary}});
        map.addSource('coverage', {type: 'canvas', canvas: grid.canvas, coordinates: grid.coordinates, animate: false});
        map.addLayer({id: 'city-fill', type: 'fill', source: 'city', paint: {'fill-color': '#c9a65c', 'fill-opacity': 0.06}});
        map.addLayer({id: 'coverage-fill', type: 'raster', source: 'coverage', paint: {'raster-opacity': 0.85, 'raster-resampling': 'nearest', 'raster-fade-duration': 0}});
        map.addLayer({id: 'city-line', type: 'line', source: 'city', paint: {'line-color': '#d9b96e', 'line-width': 1.5}});
        if (finished || (started && !frame)) setCoverage(target);
      }
      animate();
    }
    async function loadBoundary() {
      if (!city || !shown) return;
      const current = ++generation;
      status.textContent = `Loading ${city.name} boundary…`; retry.hidden = true;
      try {
        const data = await getBoundary(city);
        if (destroyed || current !== generation) return;
        const nextArea = geometryArea(data.geometry);
        const nextGrid = coverageGrid(data.geometry, data.center, nextArea, blocks);
        if (destroyed || current !== generation) return;
        boundary = data.geometry; center = data.center; area = nextArea; grid = nextGrid;
        const comparison = compare(blocks, area); target = Math.min(comparison?.km2 || 0, area);
        result.textContent = comparison ? (comparison.percent > 0 && comparison.percent < 0.01 ? '<0.01%' : `${comparison.percent ? '≈ ' : ''}${number.format(comparison.percent)}%`) : 'Not available';
        detail.textContent = comparison ? `Combined map area as a share of ${city.name} · ${comparison.km2 > 0 && comparison.km2 < 0.01 ? '<0.01' : number.format(comparison.km2)} km² of approximately ${number.format(area)} km²` : 'Map dimensions are unavailable.';
        boundaryNote.textContent = [data.fallbackLabel ? `Comparison uses ${data.fallbackLabel}.` : '', nextGrid.limited ? target >= area ? 'Distant areas are highlighted; squares show the centre.' : 'Squares show only the area near the centre.' : ''].filter(Boolean).join(' ');
        boundaryNote.hidden = !boundaryNote.textContent;
        sourceDetail.textContent = data.source || '';
        sourceDetail.hidden = !data.source;
        const hasBoundaries = String(data.source || '').includes('geoBoundaries');
        const hasNames = String(data.source || '').includes('GeoNames');
        attribution.innerHTML = [hasBoundaries ? '<a href="https://www.geoboundaries.org/" target="_blank" rel="noopener noreferrer">geoBoundaries</a>' : '', hasNames ? '<a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>' : ''].filter(Boolean).join(' · ');
        attribution.hidden = !hasBoundaries && !hasNames;
        if (!map) {
          status.textContent = mapUnavailable ? 'Globe unavailable. The numerical comparison is shown; the map preview could not be loaded.' : 'Loading map…';
          retry.hidden = !mapUnavailable;
        } else {
          status.textContent = map.isStyleLoaded() ? '' : 'Loading map…';
          retry.hidden = true;
        }
        installLayers();
      } catch (err) {
        if (!destroyed && current === generation) {
          boundaries.delete(city.id); result.textContent = 'Not available'; detail.textContent = `Boundary data unavailable for ${city.name}. Try another capital or retry.`;
          error(`${city.name}: ${err.message}.`);
        }
      }
    }
    function choose(id) {
      const selected = cityList.find(item => item.id === id) || cityList.find(item => item.id === berlin);
      if (!selected) { error('Berlin is missing from the capital list. Retry.'); return; }
      generation++; cancelAnimationFrame(frame); frame = 0; map?.stop(); clearLayers();
      city = selected; boundary = grid = center = null; area = target = 0; started = finished = false;
      boundaryNote.hidden = true; boundaryNote.textContent = '';
      sourceDetail.hidden = true; sourceDetail.textContent = '';
      attribution.hidden = true;
      root.dataset.cityId = city.id;
      root.dispatchEvent(new CustomEvent('mapartist-city-change', {bubbles: true, detail: {cityId: city.id}}));
      select.value = city.id; heading.textContent = `${city.name}, ${city.country}`;
      view.setAttribute('aria-label', `Interactive globe showing ${city.name}, ${city.country}`);
      result.textContent = 'Loading…'; detail.textContent = ''; loadBoundary();
    }
    async function loadCapitals() {
      try {
        cityList = await getCapitals();
        if (destroyed) return;
        select.replaceChildren();
        for (const item of [...cityList].sort((a, b) => a.name.localeCompare(b.name) || a.country.localeCompare(b.country))) {
          const option = document.createElement('option'); option.value = item.id; option.textContent = `${item.name}, ${item.country}`; select.appendChild(option);
        }
        select.disabled = false; choose(initialId);
      } catch (err) { if (!destroyed) error('Capital list unavailable. Check your connection and retry.'); }
    }
    function initMap() {
      if (!window.maplibregl) { mapUnavailable = true; error('Globe unavailable. MapLibre could not be loaded. Check your connection and retry.'); return; }
      map?.remove(); map = null; mapUnavailable = false; status.textContent = 'Loading globe…'; retry.hidden = true;
      try {
        map = new window.maplibregl.Map({container: view, center: [10, 30], zoom: 1.2, attributionControl: {compact: true}, style: 'https://tiles.openfreemap.org/styles/dark'});
        map.on('load', () => { if (destroyed) return; map.setProjection({type: 'globe'}); if (boundary) { status.textContent = ''; retry.hidden = true; } installLayers(); });
        map.on('idle', installLayers);
        map.on('error', () => { if (!destroyed) error('Map tiles could not be loaded. Check your connection and retry.'); });
        map.resize(); if (boundary) installLayers(); else if (city) loadBoundary();
      } catch (err) { mapUnavailable = true; error('Globe unavailable. WebGL or the map service could not be started. Retry when online.'); }
    }
    select.addEventListener('change', () => choose(select.value), options);
    root.querySelector('.city-controls').addEventListener('click', event => {
      const action = event.target.closest('button')?.dataset.action;
      if (!action) return;
      if (action === 'fullscreen') {
        if (document.fullscreenElement === root || root.classList.contains('city-expanded')) leaveFullscreen();
        else enterFullscreen();
        return;
      }
      if (!map) return;
      const duration = reduced.matches ? 0 : 1000;
      if (action === 'in') map.zoomIn({duration});
      if (action === 'out') map.zoomOut({duration});
      if (action === 'city' && center) map.flyTo({center, zoom: cameraZoom(), bearing: 0, pitch: 0, duration});
      if (action === 'globe') map.flyTo({center: [10, 30], zoom: 1.2, bearing: 0, pitch: 0, duration});
    }, options);
    retry.addEventListener('click', () => { if (!cityList.length) loadCapitals(); else if (!map) initMap(); else if (!boundary) loadBoundary(); else initMap(); }, options);
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement !== root) exitExpanded();
      else { map?.resize(); syncExpanded(); }
    }, options);
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const active = document.fullscreenElement === root || root.classList.contains('city-expanded');
      if (!active) return;
      event.stopPropagation();
      if (root.classList.contains('city-expanded')) exitExpanded();
      else if (document.fullscreenElement === root) document.exitFullscreen?.();
    }, options);
    root.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      if (!(document.fullscreenElement === root || root.classList.contains('city-expanded'))) return;
      const focusables = [...root.querySelectorAll('button, select, input, a[href], [tabindex]:not([tabindex="-1"])')]
        .filter(el => !el.disabled && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !root.contains(current))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (current === last || !root.contains(current))) {
        event.preventDefault(); first.focus();
      }
    }, options);
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel']) root.addEventListener(type, event => event.stopPropagation(), options);
    const instance = {
      show() { if (destroyed) return; shown = true; if (!map) initMap(); else { map.resize(); installLayers(); } },
      finish() {
        shown = false; exitExpanded();
        if (document.fullscreenElement === root) document.exitFullscreen?.();
        finished = true; renderFinal();
      },
      destroy() { destroyed = true; generation++; cancelAnimationFrame(frame); clearTimeout(hintTimer); map?.stop(); abort.abort(); if (document.fullscreenElement === root) document.exitFullscreen?.(); exitExpanded(); map?.remove(); map = null; root.replaceChildren(); root.classList.remove('mapartist-city'); root.removeAttribute('role'); root.removeAttribute('aria-modal'); root.removeAttribute('aria-label'); if (instances.get(root) === instance) instances.delete(root); }
    };
    instances.set(root, instance); syncExpanded(); loadCapitals(); return instance;
  }

  window.MapartistCity = {mount, compare, geometryArea, coverageGrid};
})();
