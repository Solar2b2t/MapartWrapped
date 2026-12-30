(function () {
  'use strict';

  function mount({root, artist, works, getImage}) {
    const events = new AbortController();
    const options = {signal: events.signal};
    const element = (tag, className, text) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const stop = event => event.stopPropagation();
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel']) {
      root.addEventListener(type, stop, options);
    }
    root.replaceChildren();
    if (!works.length) {
      root.append(element('p', 'art-network-empty', 'No artworks to show yet.'));
      return {destroy() { events.abort(); root.replaceChildren(); }};
    }

    const legend = element('p', 'art-network-legend', 'Grouped by technique and palette. Select an artwork for details.');
    const filterStatus = element('p', 'art-network-status', '');
    filterStatus.setAttribute('role', 'status');
    filterStatus.setAttribute('aria-live', 'polite');
    const viewport = element('div', 'art-network-viewport');
    viewport.tabIndex = 0;
    viewport.setAttribute('role', 'region');
    viewport.setAttribute('aria-label', 'Artwork network. Drag or use arrow keys to move, plus and minus to zoom.');
    const world = element('div', 'art-network-world');
    const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    lines.setAttribute('class', 'art-network-lines');
    lines.setAttribute('aria-hidden', 'true');
    const details = element('div', 'art-network-details', 'Select an artwork to see its details.');
    details.setAttribute('aria-live', 'polite');
    const controls = element('div', 'art-network-controls');
    const filterInput = document.createElement('input');
    filterInput.type = 'search';
    filterInput.className = 'art-network-filter';
    filterInput.placeholder = 'Filter artworks';
    filterInput.setAttribute('aria-label', 'Filter artworks');
    controls.append(filterInput);
    const record = (work, node, typeKey, paletteKey) => {
      const rawType = typeof work.type === 'string' ? work.type.trim() : '';
      const rawPalette = typeof work.palette === 'string' ? work.palette.trim() : '';
      const rawName = typeof work.name === 'string' && work.name.trim() ? work.name.trim() : 'Untitled artwork';
      const artists = Array.isArray(work.artists) ? work.artists.filter(name => typeof name === 'string' && name.trim()) : [];
      const isUnknown = value => !value || value.trim().toUpperCase() === 'UNKNOWN';
      const pretty = value => value.toLowerCase().replace(/[_\s-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
      const paletteLabels = {CARPETONLY: 'Carpet', FULLCOLOUR: 'Full colour', GREYSCALE: 'Greyscale', TWOCOLOUR: 'Two colour'};
      const typeLabel = value => isUnknown(value) ? 'Not recorded' : pretty(value);
      const paletteLabel = value => isUnknown(value) ? 'Not recorded' : (paletteLabels[String(value).trim().toUpperCase()] || pretty(value));
      return {
        work, node, typeKey, paletteKey, name: rawName, artists,
        search: [rawName, ...artists, rawType, rawPalette, typeLabel(rawType), paletteLabel(rawPalette)].join(' ').toLowerCase(),
        typeText: typeLabel(rawType), paletteText: paletteLabel(rawPalette)
      };
    };
    const groups = new Map();
    works.forEach(work => {
      const type = typeof work.type === 'string' ? work.type.trim().toUpperCase() : '';
      const palette = typeof work.palette === 'string' ? work.palette.trim().toUpperCase() : '';
      const key = type || 'UNKNOWN';
      if (!groups.has(key)) groups.set(key, new Map());
      const palettes = groups.get(key);
      const paletteKey = palette || 'UNKNOWN';
      if (!palettes.has(paletteKey)) palettes.set(paletteKey, []);
      palettes.get(paletteKey).push(work);
    });
    const pretty = value => value.toLowerCase().replace(/[_\s-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
    const paletteLabels = {CARPETONLY: 'Carpet', FULLCOLOUR: 'Full colour', GREYSCALE: 'Greyscale', TWOCOLOUR: 'Two colour'};
    const isUnknown = value => !value || String(value).trim().toUpperCase() === 'UNKNOWN';
    const typeLabel = value => isUnknown(value) ? 'Not recorded' : pretty(String(value).trim());
    const paletteLabel = value => isUnknown(value) ? 'Not recorded' : (paletteLabels[String(value).trim().toUpperCase()] || pretty(String(value).trim()));
    const paletteCount = Array.from(groups.values()).reduce((sum, palettes) => sum + palettes.size, 0);
    const sector = 2 * Math.PI / paletteCount;
    const typeRadius = Math.max(200, groups.size * 220 / (2 * Math.PI));
    const paletteRadius = Math.max(typeRadius + 220, paletteCount * 220 / (2 * Math.PI));
    const angleAt = slot => -Math.PI / 2 + sector * slot;
    let paletteIndex = 0, maxRadius = paletteRadius + 220;
    const layout = [];
    groups.forEach((palettes, type) => {
      const branch = {type, angle: angleAt(paletteIndex + (palettes.size - 1) / 2), palettes: []};
      palettes.forEach((group, palette) => {
        const angle = angleAt(paletteIndex++), positions = [];
        for (let remaining = group.length, ring = 0; remaining > 0; ring++) {
          const radius = paletteRadius + 220 + ring * 220;
          const capacity = Math.max(1, Math.floor((sector * radius - 200) / 200) + 1);
          const length = Math.min(remaining, capacity);
          for (let j = 0; j < length; j++) positions.push({radius, angle: angle + (j - (length - 1) / 2) * 200 / radius});
          remaining -= length;
          maxRadius = Math.max(maxRadius, radius);
        }
        branch.palettes.push({palette, group, angle, positions});
      });
      layout.push(branch);
    });
    const size = 2 * (maxRadius + 100);
    const centreX = size / 2, centreY = size / 2;
    const point = (radius, angle) => ({
      x: centreX + radius * Math.cos(angle),
      y: centreY + radius * Math.sin(angle)
    });
    const place = (node, position) => {
      node.style.left = `${position.x}px`;
      node.style.top = `${position.y}px`;
      world.append(node);
    };
    world.style.width = `${size}px`;
    world.style.height = `${size}px`;
    lines.setAttribute('width', size);
    lines.setAttribute('height', size);
    lines.setAttribute('viewBox', `0 0 ${size} ${size}`);
    world.append(lines);
    const centre = element('div', 'art-network-centre', artist === null ? 'Community' : artist);
    place(centre, {x: centreX, y: centreY});
    const connect = (x1, y1, x2, y2) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      lines.append(line);
    };
    let selected = null, rovingNode = null;
    const nodeRecords = [];
    const deferPreviews = works.length > 300;
    const pendingPreviews = [];
    function loadPreview(node) {
      const index = pendingPreviews.findIndex(item => item.node === node);
      if (index < 0) return;
      const item = pendingPreviews[index];
      item.img.src = item.src;
      pendingPreviews.splice(index, 1);
    }
    function loadPreviews() {
      if (!pendingPreviews.length) return;
      const query = filterInput.value.trim();
      const visibleCount = query ? nodeRecords.filter(item => !item.node.hidden).length : nodeRecords.length;
      if (!deferPreviews || scale >= 0.34 || (query && visibleCount <= 120)) {
        for (const item of pendingPreviews) item.img.src = item.src;
        pendingPreviews.length = 0;
      }
    }
    function setRoving(node) {
      if (rovingNode && rovingNode !== node) rovingNode.tabIndex = -1;
      rovingNode = node;
      node.tabIndex = 0;
    }
    function sizeText(work) {
      const w = work.width, h = work.height;
      if (Number.isSafeInteger(w) && w > 0 && Number.isSafeInteger(h) && h > 0 && Number.isSafeInteger(w * h)) {
        const total = w * h;
        return `${w} × ${h} = ${total} Map ID${total === 1 ? '' : 's'}`;
      }
      return 'Size not recorded';
    }
    function selectNode(node, work, info) {
      loadPreview(node);
      if (selected) selected.setAttribute('aria-pressed', 'false');
      selected = node;
      node.setAttribute('aria-pressed', 'true');
      const name = info.name;
      const credits = artist === null
        ? info.artists.filter(credit => credit.trim().toLowerCase() !== 'unknown')
        : info.artists.filter(name => name.trim().toLowerCase() !== artist.trim().toLowerCase());
      const creditLabel = artist === null
        ? (credits.length ? `By ${credits.join(', ')}` : 'Artist unknown')
        : (credits.length ? `With ${credits.join(', ')}` : 'Solo artwork');
      details.replaceChildren(
        element('strong', 'art-network-detail-title', name),
        element('span', 'art-network-detail-artists', creditLabel),
        element('span', 'art-network-detail-size', sizeText(work)),
        element('span', 'art-network-detail-meta', `${info.typeText} · ${info.paletteText}`)
      );
    }
    layout.forEach(({type, angle: typeAngle, palettes}) => {
      const typePosition = point(typeRadius, typeAngle);
      place(element('div', 'art-network-type', typeLabel(type)), typePosition);
      connect(centreX, centreY, typePosition.x, typePosition.y);
      palettes.forEach(({palette, group, angle, positions}) => {
        const palettePosition = point(paletteRadius, angle);
        const labelText = paletteLabel(palette);
        const label = isUnknown(type) ? labelText : `${typeLabel(type)} ${labelText}`;
        place(element('div', 'art-network-palette', label), palettePosition);
        connect(typePosition.x, typePosition.y, palettePosition.x, palettePosition.y);
        group.forEach((work, index) => {
          const position = point(positions[index].radius, positions[index].angle);
          connect(palettePosition.x, palettePosition.y, position.x, position.y);
          const node = element('button', 'art-network-node');
          node.type = 'button';
          node.tabIndex = -1;
          node.style.left = `${position.x}px`;
          node.style.top = `${position.y}px`;
          node.setAttribute('aria-pressed', 'false');
          const info = record(work, node, type, palette);
          node.dataset.name = info.name;
          node.setAttribute('aria-label', info.name);
          node.addEventListener('focus', () => {
            setRoving(node);
            const x = panX + position.x * scale, y = panY + position.y * scale;
            const margin = 80 * scale;
            if (x < margin || x > viewport.clientWidth - margin || y < margin || y > viewport.clientHeight - margin) {
              panX = viewport.clientWidth / 2 - position.x * scale;
              panY = viewport.clientHeight / 2 - position.y * scale;
              draw();
            }
          }, options);
          const name = info.name;
          const image = getImage(work);
          if (image) {
            const img = document.createElement('img');
            img.alt = '';
            img.loading = 'lazy';
            img.addEventListener('error', () => {
              img.replaceWith(element('span', 'art-network-missing', 'Image unavailable'));
            }, options);
            if (deferPreviews) pendingPreviews.push({node, img, src: image});
            else img.src = image;
            node.append(img);
          } else {
            node.append(element('span', 'art-network-missing', 'Image unavailable'));
          }
          node.append(element('span', 'art-network-name', name));
          node.addEventListener('click', event => {
            if (dragged && event.detail !== 0) { dragged = false; return; }
            selectNode(node, work, info);
          }, options);
          node.addEventListener('keydown', event => {
            const visible = nodeRecords.filter(item => !item.node.hidden);
            if (!visible.length) return;
            const index = visible.findIndex(item => item.node === node);
            let nextIndex = null;
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % visible.length;
            else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + visible.length) % visible.length;
            else if (event.key === 'Home') nextIndex = 0;
            else if (event.key === 'End') nextIndex = visible.length - 1;
            else if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault(); event.stopPropagation();
              selectNode(node, work, info);
              return;
            } else return;
            event.preventDefault(); event.stopPropagation();
            const target = visible[nextIndex]?.node;
            if (target) { setRoving(target); target.focus(); }
          }, options);
          nodeRecords.push(info);
          world.append(node);
        });
      });
    });
    if (nodeRecords.length) setRoving(nodeRecords[0].node);
    viewport.append(world);
    root.append(legend, filterStatus, viewport, controls, details);

    let scale = 1, minScale = 0.02, panX = 0, panY = 0;
    let pointer = null, dragged = false;
    function draw() {
      world.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      world.style.setProperty('--network-label-scale', String(Math.max(1, Math.min(1.8, 0.56 / scale))));
      world.style.setProperty('--inv-scale', String(1 / scale));
    }
    function fit(all = false) {
      const viewportWidth = viewport.clientWidth || 700, viewportHeight = viewport.clientHeight || 480;
      const extent = size * 1.07;
      const fitScale = Math.min(1, viewportWidth / extent, viewportHeight / extent);
      minScale = Math.max(0.006, fitScale * 0.45);
      scale = Math.max(minScale, fitScale, !all && nodeRecords.length > 50 ? 0.22 : 0);
      panX = viewportWidth / 2 - centreX * scale;
      panY = viewportHeight / 2 - centreY * scale;
      draw();
      loadPreviews();
      if (!filterInput.value.trim()) filterStatus.textContent = all ? `Showing all ${nodeRecords.length} artworks fitted to the viewport.` : `Showing all ${nodeRecords.length} artworks${nodeRecords.length > 50 ? '. Filter, zoom, or show all to explore the full map.' : '.'}`;
    }
    function zoom(factor, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
      const next = Math.max(minScale, Math.min(2.5, scale * factor));
      panX = x - (x - panX) * next / scale;
      panY = y - (y - panY) * next / scale;
      scale = next;
      draw();
      loadPreviews();
    }
    function control(label, text, action) {
      const button = element('button', 'art-network-control', text);
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.addEventListener('click', action, options);
      controls.append(button);
      return button;
    }
    function applyFilter() {
      const query = filterInput.value.trim().toLowerCase();
      let visible = 0;
      for (const item of nodeRecords) {
        const match = !query || item.search.includes(query);
        item.node.hidden = !match;
        if (match) visible++;
      }
      if (rovingNode && rovingNode.hidden) { rovingNode.tabIndex = -1; rovingNode = null; }
      if (!rovingNode) {
        const first = nodeRecords.find(item => !item.node.hidden);
        if (first) setRoving(first.node);
        else for (const item of nodeRecords) item.node.tabIndex = -1;
      }
      filterStatus.textContent = query
        ? `Showing ${visible} of ${nodeRecords.length} artworks.`
        : `Showing all ${nodeRecords.length} artworks${nodeRecords.length > 50 ? '. Filter, zoom, or show all to explore the full map.' : '.'}`;
      loadPreviews();
    }
    filterInput.addEventListener('input', applyFilter, options);
    const clearFilter = control('Clear filter', 'Clear filter', () => {
      filterInput.value = '';
      applyFilter();
      filterInput.focus();
    });
    control('Zoom in', '+', () => zoom(1.25));
    control('Zoom out', '−', () => zoom(1 / 1.25));
    control('Reset network view', 'Reset', () => fit(false));
    control('Fit all artworks in view', 'Show all', () => fit(true));
    const fullscreen = control('Enter fullscreen', '', toggleFullscreen);
    clearFilter.classList.add('art-network-clear');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    iconPath.setAttribute('fill', 'none');
    iconPath.setAttribute('stroke', 'currentColor');
    iconPath.setAttribute('stroke-width', '2');
    icon.append(iconPath);
    fullscreen.append(icon);
    const isExpanded = () => document.fullscreenElement === root || root.classList.contains('art-network-expanded');
    let wasExpanded = false;
    function syncFullscreen() {
      const active = isExpanded();
      const label = active ? 'Exit fullscreen' : 'Enter fullscreen';
      fullscreen.setAttribute('aria-label', label);
      fullscreen.setAttribute('aria-pressed', String(active));
      fullscreen.title = label;
      iconPath.setAttribute('d', active ? 'M3 8h5V3 M21 8h-5V3 M21 16h-5v5 M3 16h5v5' : 'M8 3H3v5 M16 3h5v5 M21 16v5h-5 M3 16v5h5');
      if (active) {
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Artwork network');
      } else if (root.getAttribute('role') === 'dialog') {
        root.removeAttribute('role');
        root.removeAttribute('aria-modal');
        root.removeAttribute('aria-label');
      }
      if (active && !wasExpanded) {
        wasExpanded = true;
        requestAnimationFrame(() => { if (isExpanded()) viewport.focus(); });
      } else if (!active && wasExpanded) {
        wasExpanded = false;
        requestAnimationFrame(() => { if (!isExpanded()) fullscreen.focus(); });
      }
    }
    async function toggleFullscreen() {
      if (root.classList.contains('art-network-expanded')) {
        root.classList.remove('art-network-expanded');
      } else if (document.fullscreenElement === root) {
        try { await document.exitFullscreen(); }
        catch { details.textContent = 'Could not exit fullscreen. Use your browser controls.'; }
      } else if (document.fullscreenEnabled && root.requestFullscreen) {
        try { await root.requestFullscreen(); }
        catch { root.classList.add('art-network-expanded'); }
      } else {
        root.classList.add('art-network-expanded');
      }
      syncFullscreen();
    }
    document.addEventListener('fullscreenchange', syncFullscreen, options);
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (root.classList.contains('art-network-expanded')) {
        event.stopPropagation();
        root.classList.remove('art-network-expanded');
        syncFullscreen();
      } else if (document.fullscreenElement === root) {
        event.stopPropagation();
        document.exitFullscreen().catch(() => { details.textContent = 'Could not exit fullscreen. Use the fullscreen button.'; });
      }
    }, options);
    root.addEventListener('keydown', event => {
      if (event.key !== 'Tab' || !isExpanded()) return;
      const focusables = [...root.querySelectorAll('button, input, [tabindex]')]
        .filter(el => !el.disabled && !el.hidden && !el.closest('[hidden]') && el.tabIndex >= 0 && el.getClientRects().length);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !root.contains(current))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (current === last || !root.contains(current))) {
        event.preventDefault(); first.focus();
      }
    }, options);
    syncFullscreen();
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      zoom(Math.exp(-event.deltaY * 0.001), event.clientX - rect.left, event.clientY - rect.top);
    }, {passive: false, signal: events.signal});
    viewport.addEventListener('pointerdown', event => {
      if (pointer || event.button !== 0) return;
      pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY};
      dragged = false;
      event.target.setPointerCapture(event.pointerId);
    }, options);
    viewport.addEventListener('pointermove', event => {
      if (!pointer || event.pointerId !== pointer.id) return;
      if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 4) dragged = true;
      if (dragged) {
        panX += event.clientX - pointer.x;
        panY += event.clientY - pointer.y;
        draw();
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    }, options);
    const endPointer = event => { if (pointer && event.pointerId === pointer.id) pointer = null; };
    viewport.addEventListener('pointerup', endPointer, options);
    viewport.addEventListener('pointercancel', endPointer, options);
    viewport.addEventListener('keydown', event => {
      if (event.target !== viewport) return;
      switch (event.key) {
        case 'ArrowLeft': panX += 40; break;
        case 'ArrowRight': panX -= 40; break;
        case 'ArrowUp': panY += 40; break;
        case 'ArrowDown': panY -= 40; break;
        case '+': case '=': zoom(1.25); break;
        case '-': case '_': zoom(1 / 1.25); break;
        case '0': fit(); break;
        default: return;
      }
      event.preventDefault();
      event.stopPropagation();
      draw();
    }, options);
    const observer = new ResizeObserver(() => fit(false));
    observer.observe(viewport);
    fit();
    applyFilter();
    return {destroy() {
      if (document.fullscreenElement === root) document.exitFullscreen();
      root.classList.remove('art-network-expanded');
      root.removeAttribute('role'); root.removeAttribute('aria-modal'); root.removeAttribute('aria-label');
      observer.disconnect(); events.abort(); root.replaceChildren();
    }};
  }

  window.MapartistNetwork = {mount};
})();
