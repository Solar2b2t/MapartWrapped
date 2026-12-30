(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const data = window.MapartistData;
  const insights = window.MapartistInsights;
  const assets = window.MAPART_ASSETS || {};
  const artworks = assets.artworks || {}, emojis = assets.emojis || {};
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = value => new Intl.NumberFormat('en', {maximumFractionDigits: 1}).format(Number(value));
  const pretty = value => String(value).toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const local = path => typeof path === 'string' && /^assets\/(?!.*(?:^|\/)\.\.(?:\/|$))[a-zA-Z0-9_./-]+$/.test(path) ? path : '';
  const imagePath = work => local(artworks[data.attachmentKey(work.url)]);
  const stat = (label, value) => `<div class="stat-line"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  const top = values => values.length ? values.filter(item => item[1] === values[0][1]).map(item => item[0]).join(', ') : 'Not available';
  const count = value => `<span class="count" data-count="${Number(value)}" aria-label="${esc(number(value))}">${number(value)}</span>`;
  const pad = value => String(value).padStart(2, '0');
  const percent = (part, total) => total ? new Intl.NumberFormat('en', {maximumFractionDigits: 1}).format(part / total * 100) + '%' : '0%';
  const formatMonthDay = ms => new Date(ms).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
  const formatFullDate = ms => new Date(ms).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  const formatShortDate = ms => new Date(ms).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  const formatISODate = iso => { const time = Date.parse(`${iso}T00:00:00Z`); return Number.isFinite(time) ? formatShortDate(time) : iso; };
  const formatArea = km2 => {
    if (!Number.isFinite(km2)) return '';
    if (km2 < 0.01) return 'less than 0.01 km²';
    if (km2 < 10) return `${number(Math.round(km2 * 100) / 100)} km²`;
    return `${number(Math.round(km2))} km²`;
  };
  const externalLink = (path, label) => /^\d+$/.test(path.guild_id) && /^\d+$/.test(path.channel_id) && /^\d+$/.test(path.id)
    ? `<a href="https://discord.com/channels/${path.guild_id}/${path.channel_id}/${path.id}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)} (opens in a new tab)">${esc(label)}</a>` : '';
  const chartColours = ['#E8D19E', '#7FAE9D', '#C76B4B', '#9CBBD6', '#D3A6C4', '#A8BE8D'];

  const slide = (title, description, content, cls = '') => `<section class="story ${cls}" hidden><h2>${esc(title)}</h2>${description ? `<p class="description">${esc(description)}</p>` : ''}${content}</section>`;

  function bars(values, total, totalCategories = values.length) {
    if (!values.length) return '<p class="empty">No data available.</p>';
    const max = Number(values[0][1]);
    return `<div class="chart-grid">${values.slice(0, 8).map(([label, n]) => {
      const numeric = Number(n);
      return `<div class="chart-row"${label === 'Not recorded' ? ' data-missing="true"' : ''} data-value="${numeric}"><span>${esc(label)}</span><strong>${number(numeric)}<small>${esc(percent(numeric, total))}</small></strong><i class="chart-track" aria-hidden="true"><i class="chart-fill" style="width:${max ? numeric / max * 100 : 0}%"></i></i></div>`;
    }).join('')}</div>${totalCategories > 8 ? `<p class="chart-note">Showing 8 of ${number(totalCategories)} categories.</p>` : ''}`;
  }

  function formatPictures(works) {
    const formats = new Map();
    for (const {width, height} of works) {
      if (!width || !height) continue;
      const label = `${width} × ${height}`;
      const item = formats.get(label) || {width, height, count: 0};
      item.count++;
      formats.set(label, item);
    }
    const values = [...formats.values()].sort((a, b) => b.count - a.count || `${a.width} × ${a.height}`.localeCompare(`${b.width} × ${b.height}`));
    if (!values.length) return '<p class="empty">No usable dimensions available.</p>';
    const total = values.reduce((sum, item) => sum + item.count, 0);
    const pictures = values.slice(0, 3).map(({width, height, count: amount}) => {
      const max = Math.max(width, height), area = BigInt(width) * BigInt(height), grid = width <= 24 && height <= 24;
      return `<div class="format-picture"><div class="format-picture-frame" aria-hidden="true"><div class="format-picture-shape${grid ? ' is-grid' : ''}" style="width:${width / max * 100}%;height:${height / max * 100}%;${grid ? `--grid-x:${100 / width}%;--grid-y:${100 / height}%` : ''}"></div></div><div><strong>${number(width)} × ${number(height)}</strong><span>${number(amount)} ${amount === 1 ? 'MapArt' : 'MapArts'} · ${esc(percent(amount, total))}</span><span>${number(area)} ${area === 1n ? 'Map ID' : 'Map IDs'} per MapArt${grid ? '' : ' · grid omitted for large formats'}</span></div></div>`;
    }).join('');
    const others = values.slice(3, 8).map(({width, height, count: amount}) => `<div><strong>${number(width)} × ${number(height)}</strong><span>${number(amount)} ${amount === 1 ? 'MapArt' : 'MapArts'} · ${esc(percent(amount, total))}</span></div>`).join('');
    return `<div class="format-pictures" tabindex="0" role="group" aria-label="Most common formats">${pictures}${others ? `<div class="format-others">${others}</div>` : ''}</div>${values.length > 8 ? `<p class="chart-note">Showing top 8 of ${number(values.length)} formats.</p>` : ''}`;
  }

  function surveyBand(values, caption) {
    const total = values.reduce((sum, item) => sum + item[1], 0);
    if (!total) return '<p class="empty">No orientation data available.</p>';
    const items = values.map(([label, value], i) => ({label, value, colour: chartColours[i % chartColours.length]}));
    const description = items.map(item => `${item.label} ${number(item.value)} (${percent(item.value, total)})`).join(', ');
    const segments = items.map(item => `<span class="survey-segment" style="flex:${item.value} 1 0;background:${item.colour}" title="${esc(item.label)}: ${esc(percent(item.value, total))}"></span>`).join('');
    const legend = items.map(item => `<div class="chart-row" role="listitem"><i class="chart-swatch" style="--swatch:${item.colour}" aria-hidden="true"></i><span>${esc(item.label)}</span><strong>${number(item.value)}<small>${esc(percent(item.value, total))}</small></strong></div>`).join('');
    return `<div class="survey-viz"><div class="survey-band" role="img" aria-label="${esc(`${caption}: ${description}`)}">${segments}</div><div class="chart-legend" role="list" aria-label="${esc(caption)}">${legend}</div></div>`;
  }

  function picture(work, className = '') {
    const path = imagePath(work);
    return path ? `<img class="${className}" src="${esc(path)}" alt="${esc(work.name)}" loading="lazy" decoding="async">` : `<p class="image-error">Image not available: ${esc(work.name)}.</p>`;
  }

  function emojiIcon(emoji) {
    const name = emoji.discord_id ? `:${emoji.name || 'unknown'}:` : (emoji.name || 'unknown');
    const flag = !emoji.discord_id && /^[\u{1f1e6}-\u{1f1ff}]{2}$/u.test(name);
    const path = emoji.discord_id ? local(emojis[emoji.discord_id]) : flag ? `assets/emoji/unicode/${[...name].map(char => char.codePointAt(0).toString(16)).join('-')}.svg` : '';
    return path ? `<img class="emoji-icon" src="${esc(path)}" alt="${esc(name)}" title="${esc(name)}" loading="lazy"><span class="emoji-fallback" hidden>${esc(name)}</span>` : `<span class="emoji-fallback">${esc(name)}</span>`;
  }

  let rows = [], artists = [], snapshot = null, coverage = null, current = null, joined = null, index = 0;
  let gallery = [], galleryShown = 0, galleryBatch = 9, galleryState = null;
  let currentName, currentCommunity = false, currentSlides = [], currentChapters = [], currentBlocks = null;
  let countGeneration = 0, currentMatches = [];
  const moduleRefs = {network: null, city: null, game: null};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compactMedia = matchMedia('(max-width: 760px)');
  function setArtBackground() {
    if (!local(assets.background)) return;
    document.body.style.setProperty('--art-background', compactMedia.matches ? 'url("assets/background-mobile.webp")' : 'url("assets/background.webp")');
  }
  setArtBackground();
  compactMedia.addEventListener?.('change', setArtBackground);

  function computeCoverage() {
    if (!snapshot || !Array.isArray(snapshot.posts) || !snapshot.posts.length) {
      return {range: '2026 archive snapshot', exportLong: '2026 snapshot', exportShort: '2026 snapshot', lastMs: null, firstMs: null, partialMonth: -1, lastMonthLabel: '', lastShort: ''};
    }
    const times = snapshot.posts.map(post => Date.parse(post.sent_at)).filter(Number.isFinite).sort((a, b) => a - b);
    const firstMs = times[0], lastMs = times[times.length - 1];
    const exportedMs = Number.isFinite(Date.parse(snapshot.exported_at)) ? Date.parse(snapshot.exported_at) : lastMs;
    const lastDate = new Date(lastMs);
    const lastDayOfMonth = new Date(Date.UTC(lastDate.getUTCFullYear(), lastDate.getUTCMonth() + 1, 0)).getUTCDate();
    const partialMonth = lastDate.getUTCDate() < lastDayOfMonth ? lastDate.getUTCMonth() : -1;
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return {
      firstMs, lastMs, range: `${formatMonthDay(firstMs)} – ${formatShortDate(lastMs)}`,
      exportLong: formatFullDate(exportedMs), exportShort: formatShortDate(exportedMs),
      partialMonth, lastMonthLabel: partialMonth >= 0 ? monthNames[partialMonth] : '', lastShort: formatMonthDay(lastMs)
    };
  }

  function showArtistOptions(visible) {
    $('artist').hidden = !visible;
    $('artist-search').setAttribute('aria-expanded', String(visible));
    syncActiveDescendant();
  }
  function syncActiveDescendant() {
    if ($('artist').hidden) { $('artist-search').removeAttribute('aria-activedescendant'); return; }
    const option = $('artist').selectedOptions?.[0] || $('artist').options[0];
    if (option && option.value && option.id) $('artist-search').setAttribute('aria-activedescendant', option.id);
    else $('artist-search').removeAttribute('aria-activedescendant');
  }
  function updateSelectionHint() {
    const hint = $('selection-hint');
    if ($('scope-community').checked) {
      hint.textContent = `Explore all ${number(artists.length)} artists, every linked post and the full 2026 archive.`;
      return;
    }
    const name = $('artist').value;
    const query = $('artist-search').value.trim();
    if (!artists.length) hint.textContent = 'No artists were found in the archive.';
    else if (!query && !name) hint.textContent = `${number(artists.length)} artists in the 2026 archive. Start typing to narrow the list, or switch to Community.`;
    else if (name && data.artistKey(name) === data.artistKey(query)) hint.textContent = `Selected ${name}. Open the Wrapped, or keep typing to change.`;
    else if (query) hint.textContent = currentMatches.length ? `${number(currentMatches.length)} ${currentMatches.length === 1 ? 'artist matches' : 'artists match'} “${query}”. Choose one from the list.` : `No artists match “${query}”. Try another spelling or switch to Community.`;
    else hint.textContent = 'Choose an artist to continue, or switch to Community.';
  }
  function updateArtistSelection() {
    const community = $('scope-community').checked;
    const name = $('artist').value;
    $('artist-fields').hidden = community;
    $('show').disabled = !community && !name;
    $('show').textContent = community ? 'Open Community Wrapped' : name ? `Open ${name}’s Wrapped` : 'Choose an artist';
    $('start-title').textContent = community ? 'The community’s year in map art.' : name ? `${name}’s year in map art.` : 'A year in map art.';
    updateSelectionHint();
    syncActiveDescendant();
  }
  function populate(query = '') {
    const q = query.trim().toLowerCase();
    currentMatches = q ? artists.filter(name => name.toLowerCase().includes(q)) : artists.slice();
    $('artist').replaceChildren(...currentMatches.map((name, i) => {
      const option = new Option(name, name);
      option.id = `artist-option-${i}`;
      option.setAttribute('role', 'option');
      return option;
    }));
    if (!currentMatches.length) {
      const empty = new Option('No matching artists', '');
      empty.disabled = true;
      $('artist').append(empty);
    }
    $('artist').size = Math.min(6, Math.max(2, currentMatches.length || 2));
    const exactIndex = currentMatches.findIndex(name => data.artistKey(name) === data.artistKey(query));
    $('artist').selectedIndex = exactIndex;
    updateArtistSelection();
  }
  function selectArtist(close) {
    const value = $('artist').value;
    if (!value) return;
    $('artist-search').value = value;
    updateArtistSelection();
    if (close) { showArtistOptions(false); $('show').focus({preventScroll: true}); }
  }

  let maplibrePromise = null, cityLoading = false;
  function loadMaplibre() {
    if (window.maplibregl) return Promise.resolve();
    if (!maplibrePromise) {
      maplibrePromise = new Promise((resolve, reject) => {
        if (!document.querySelector('link[data-maplibre]')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = 'assets/maplibre/maplibre-gl.css';
          link.dataset.maplibre = 'css';
          document.head.appendChild(link);
        }
        const script = document.createElement('script');
        script.src = 'assets/maplibre/maplibre-gl.js';
        script.dataset.maplibre = 'js';
        script.onload = () => resolve();
        script.onerror = () => { maplibrePromise = null; reject(new Error('The city map library could not be loaded.')); };
        document.head.appendChild(script);
      });
    }
    return maplibrePromise;
  }
  function ensureCity() {
    if (moduleRefs.city) return moduleRefs.city;
    const root = $('city-comparison');
    if (!root || !window.MapartistCity) return null;
    if (!window.maplibregl) {
      if (!cityLoading) {
        cityLoading = true;
        loadMaplibre().then(() => {
          cityLoading = false;
          if (!moduleRefs.city && currentSlides[index]?.querySelector('#city-comparison')) ensureCity()?.show?.();
        }).catch(() => {
          cityLoading = false;
          const activeRoot = $('city-comparison');
          if (activeRoot) activeRoot.innerHTML = '<p class="empty">The city map library could not be loaded. The comparison needs a connection to load maps; the estimated Map ID total remains available on the previous story.</p>';
        });
      }
      return null;
    }
    cityLoading = false;
    moduleRefs.city = window.MapartistCity.mount({root, blocks: currentBlocks});
    return moduleRefs.city;
  }
  function ensureGame() {
    if (moduleRefs.game) return moduleRefs.game;
    const root = $('maplillion');
    if (!root || !window.Maplillion) return null;
    moduleRefs.game = window.Maplillion.mount({root, artist: currentCommunity ? null : currentName, posts: joined?.posts || [], rows, snapshot: joined ? snapshot : null});
    return moduleRefs.game;
  }
  function ensureNetwork() {
    if (moduleRefs.network) return moduleRefs.network;
    const root = $('art-network');
    if (!root || !window.MapartistNetwork) return null;
    moduleRefs.network = window.MapartistNetwork.mount({root, artist: currentCommunity ? null : currentName, works: current.works, getImage: imagePath});
    return moduleRefs.network;
  }
  function destroyModules() {
    for (const key of ['network', 'city', 'game']) {
      const instance = moduleRefs[key];
      if (instance && typeof instance.destroy === 'function') { try { instance.destroy(); } catch { /* Continue cleanup. */ } }
      moduleRefs[key] = null;
    }
  }

  function externalDiscordLink(post) {
    return externalLink(post, 'View post on Discord');
  }
  function postMoment(post, label) {
    const work = post.works.find(item => imagePath(item)) || post.works[0];
    const link = externalDiscordLink(post);
    const names = post.works.length ? post.works.map(item => item.name).join(', ') : 'Archive post';
    const date = new Date(post.sent_at).toISOString().slice(0, 10);
    return `<article class="moment"><div class="moment-plate">${work ? picture(work, 'moment-image') : '<p class="image-error">Image not available.</p>'}</div><div class="moment-copy"><span class="moment-date">${esc(date)}</span><h3>${esc(label)}</h3><p>${esc(names)}</p>${link}</div></article>`;
  }

  function podium(partners, community) {
    if (!partners.length) return `<p class="empty">${community ? 'No collaborations are listed in the archive.' : 'No collaborators are listed for your entries. This was a solo run.'}</p>`;
    const groups = [];
    for (const [name, n] of partners) {
      let group = groups[groups.length - 1];
      if (!group || group.count !== n) { group = {rank: groups.reduce((sum, item) => sum + item.names.length, 0) + 1, count: n, names: []}; groups.push(group); }
      group.names.push(name);
    }
    return `<div class="podium">${groups.filter(group => group.rank <= 3).map(group => `<div class="podium-place" data-rank="${group.rank}"><span class="podium-rank">#${group.rank}</span><div>${group.rank === 1 ? `<button id="reveal" class="reveal-action" type="button">Reveal #1</button><div id="winner" tabindex="-1" hidden>${esc(group.names.join(', '))}</div>` : `<strong>${esc(group.names.join(', '))}</strong>`}<p>${number(group.count)} shared ${group.count === 1 ? 'entry' : 'entries'}</p></div></div>`).join('')}</div>`;
  }

  function hiddenGemSlide() {
    const posts = insights.leastReactedPosts(joined?.posts || []);
    const content = posts.length ? `<button id="reveal-gem" class="reveal-action" type="button">Reveal your hidden gem</button><div id="hidden-gem" tabindex="-1" hidden><div aria-live="polite" aria-atomic="true">${posts.map((post, i) => `<section class="gem-post" data-gem-post${i ? ' hidden' : ''}><div class="gem-facts"><p class="insight-number">${number(post.totalReactions)}</p><p class="hero-caption">${post.totalReactions === 1 ? 'reaction' : 'reactions'}</p><p>${esc(new Date(post.sent_at).toISOString().slice(0, 10))}</p>${externalDiscordLink(post) || '<p class="hint">Discord link unavailable.</p>'}</div><div class="gem-artworks">${post.works.map(work => `<figure>${picture(work)}<figcaption>${esc(work.name)}</figcaption></figure>`).join('')}</div></section>`).join('')}${posts.length > 1 ? `<p id="gem-position" aria-live="polite">1 / ${number(posts.length)}</p>` : ''}</div>${posts.length > 1 ? '<div class="gem-controls" role="group" aria-label="Navigate tied posts"><button type="button" class="secondary" data-gem-step="-1">Previous post</button><button type="button" class="secondary" data-gem-step="1">Next post</button></div>' : ''}</div>` : '<p class="empty">No linked post has reaction data.</p>';
    const metrics = stat('Average entry size', current.average === null ? 'Not available' : `${number(current.average)} Map IDs`)
      + stat('Median entry size', current.median === null ? 'Not available' : `${number(current.median)} Map IDs`)
      + stat('Most common format', top(current.formats));
    return slide('Your hidden gem', posts.length > 1 ? 'Your linked posts with the fewest reactions. Tied posts can be browsed with Previous and Next.' : 'Your linked post with the fewest recorded reactions.', `<div class="gem-overview"><div class="gem-feature">${content}</div><div class="gem-stats">${metrics}<p class="chart-note">Reaction counts are from the ${esc(coverage.exportLong)} snapshot.</p></div></div>`);
  }

  function reactionsSlide(community) {
    const cutoff = joined.emojis[Math.min(3, joined.emojis.length) - 1]?.count;
    const most = joined.emojis.filter(item => item.count > 0 && item.count >= cutoff);
    const totalReactions = joined.totalReactions || 0;
    const emojiRanking = most.length ? `<div class="emoji-ranking" role="list" tabindex="0" aria-label="Most-used emojis, including ties for third">${most.map(emoji => `<div class="emoji-rank" role="listitem"><span class="emoji-rank-icon">${emojiIcon(emoji)}</span><span class="emoji-rank-track" aria-hidden="true"><span style="width:${emoji.count / most[0].count * 100}%"></span></span><strong>${number(emoji.count)}<small>${esc(percent(emoji.count, totalReactions))}</small></strong></div>`).join('')}</div>` : '<p class="empty">No reactions recorded.</p>';
    const rarest = joined.rarest || [];
    const rarestMin = rarest.length ? rarest[0].count : 0;
    const rarestWord = rarestMin === 1 ? 'reaction' : 'reactions';
    const rarestHtml = rarest.length ? `<details class="rarest-details"><summary class="rarest-summary"><span class="rarest-icons" aria-hidden="true">${rarest.slice(0, 5).map(emoji => emojiIcon(emoji)).join('')}</span><span>${rarest.length === 1 ? `1 emoji type received ${number(rarestMin)} ${rarestWord}` : `${number(rarest.length)} emoji types tied at ${number(rarestMin)} ${rarestWord}`}</span></summary><div class="rarest-list">${rarest.map(emoji => `<span class="emoji-entry">${emojiIcon(emoji)} (${number(emoji.count)})</span>`).join(' ')}</div></details>` : '<p class="hint">No rarest reaction recorded.</p>';
    const highest = joined.topPosts.length ? joined.topPosts[0].totalReactions : 0;
    const topPosts = joined.topPosts.filter(post => post.totalReactions === highest);
    const linkedPosts = joined.posts.filter(post => post.works.length).length;
    const unlinkedPosts = community ? joined.posts.length - linkedPosts : 0;
    const topContent = topPosts.length ? topPosts.map(post => postMoment(post, `Most-reacted post · ${number(post.totalReactions)} ${post.totalReactions === 1 ? 'reaction' : 'reactions'}`)).join('') : '<p class="empty">No reactions recorded.</p>';
    const pairs = insights.reactionCombos(joined.posts);
    let combo = '';
    if (pairs.length) {
      const maxPosts = pairs[0].posts;
      const pairPct = percent(maxPosts, joined.posts.length);
      const shown = pairs.slice(0, 6), more = pairs.length - shown.length;
      const symbol = emoji => `<div class="combo-symbol">${emojiIcon(emoji)}${emoji.discord_id ? `<span class="combo-name">${esc(`:${emoji.name || 'unknown'}:`)}</span>` : ''}</div>`;
      const pairList = shown.map(pair => `<div class="combo-pair" role="listitem">${symbol(pair.emojis[0])}<span class="combo-plus" aria-hidden="true">+</span>${symbol(pair.emojis[1])}</div>`).join('');
      const comboNote = community
        ? `This pairing appears on ${pairPct} of ${number(joined.posts.length)} posts — a house baseline rather than a one-off signature.`
        : `This pair appears together on ${number(maxPosts)} of your ${number(joined.posts.length)} linked ${joined.posts.length === 1 ? 'post' : 'posts'} (${pairPct}).`;
      combo = `<section class="reaction-combo" aria-labelledby="combo-title"><h3 id="combo-title">${community ? 'Reactions that travel together' : 'Your most common reaction pair'}</h3><div class="combo-summary"><p class="insight-number">${number(maxPosts)}</p><p class="hero-caption">${maxPosts === 1 ? 'post' : 'posts'} with both reactions</p>${pairs.length > 1 ? `<p class="chart-note">${number(pairs.length)} pairs tied for first</p>` : ''}</div><div class="combo-list" role="list" tabindex="0" aria-label="Most frequent reaction pairs">${pairList}</div>${more ? `<p class="chart-note">Showing 6 of ${number(pairs.length)} tied pairs.</p>` : ''}<p class="combo-note">${esc(comboNote)}</p></section>`;
    }
    const reactionPopulation = community
      ? `Recorded across ${number(joined.posts.length)} archive posts as of ${esc(coverage.exportLong)}${unlinkedPosts ? ` — ${number(unlinkedPosts)} have no linked archive entry` : ''}.`
      : `Recorded on linked posts as of ${esc(coverage.exportLong)}. Collaborations count in full for each credited artist.`;
    const content = `<p class="hero-number">${count(joined.totalReactions)}</p><p class="hero-caption">${community ? 'reactions across archive posts' : 'reactions received'}</p><p class="section-note">${reactionPopulation}</p><div class="reaction-layout"><div class="reaction-highlights" tabindex="0" role="region" aria-label="Most-reacted posts">${topContent}</div><div class="reaction-emojis"><h3>Most-used emojis</h3><p class="chart-note">Share of recorded reactions; ties for third place are included.</p>${emojiRanking}<div class="reaction-rarest"><h3>Rarest reactions</h3>${rarestHtml}</div></div></div>${combo}`;
    return slide('Reactions received', community ? 'Reaction totals and emoji recorded in the 2026 archive snapshot.' : 'Reactions recorded on posts featuring your work.', content, 'story-reactions');
  }

  function dropSlide(community) {
    const pool = joined ? (community ? joined.posts.filter(post => post.works.length) : joined.posts) : [];
    const result = insights.biggestDrops(pool);
    const content = result.drops.length ? result.drops.map(({post, area}) => {
      const link = externalDiscordLink(post);
      return `<section class="drop-result"><div class="drop-summary"><p class="insight-number">${number(area)}</p><p class="hero-caption">total ${area === 1 || area === 1n ? 'Map ID' : 'Map IDs'} in this post</p><p>${esc(new Date(post.sent_at).toISOString().slice(0, 10))}</p>${link}</div><div class="drop-artworks" role="list" tabindex="0" aria-label="Artwork sizes adding up to the post total">${post.works.map((work, i) => {
        const size = BigInt(work.width) * BigInt(work.height);
        return `<div class="drop-addend" role="listitem">${i ? '<span class="drop-plus" aria-hidden="true">+</span>' : ''}<figure>${picture(work)}<figcaption><strong>${esc(work.name)}</strong><span>${number(work.width)} × ${number(work.height)} = ${number(size)} ${size === 1n ? 'Map ID' : 'Map IDs'}</span></figcaption></figure></div>`;
      }).join('')}</div></section>`;
    }).join('') : `<p class="empty">${!joined ? 'Discord post data is unavailable.' : joined.posts.length ? 'No linked post has complete size data.' : community ? 'No posts could be linked to the archive.' : 'No posts could be linked to this artist.'}</p>`;
    const description = community ? 'The largest linked post by combined map area. Ties are shown together.' : 'Your largest linked post by combined map area of your credited maps. Ties are shown together.';
    return slide('The big drop', description, `${content}<p class="chart-note">Area is measured in Map IDs (width × height), not blocks.${community ? '' : ' Only your credited maps in each post are summed.'}</p>${result.excluded ? `<p class="hint">${number(result.excluded)} linked ${result.excluded === 1 ? 'post was' : 'posts were'} excluded because size data is incomplete.</p>` : ''}`);
  }

  function rankingSlide(name) {
    const ranks = insights.rankArtists(rows, snapshot, name);
    const metrics = [
      ['Archive entries', ranks.entries, 'entry', 'entries', false],
      ['Total Map IDs', ranks.area, 'Map ID', 'Map IDs', false],
      ['Longest posting streak', ranks.streak, 'day', 'days', true],
      ['Reactions received', ranks.reactions, 'reaction', 'reactions', true]
    ];
    const grid = metrics.map(([label, value, singular, plural, postMetric]) => {
      if (!value) return `<div class="rank-item is-unavailable"><span class="rank-label">${esc(label)}</span><strong>—</strong><p class="rank-meta">${postMetric ? 'Not enough linked post data' : 'Not available'}</p></div>`;
      const valueNumber = Number(value.value);
      const tied = value.tied > 1 ? ` · tied with ${number(value.tied - 1)} other${value.tied - 1 === 1 ? '' : 's'}` : '';
      const percentile = Math.max(1, Math.ceil(value.rank / value.total * 100));
      return `<div class="rank-item"><span class="rank-label">${esc(label)}</span><strong>#${number(value.rank)}</strong><p class="rank-value">${number(valueNumber)} ${esc(valueNumber === 1 ? singular : plural)}</p><p class="rank-meta">of ${number(value.total)} artists${tied} · top ${percentile}%</p></div>`;
    }).join('');
    return slide('Your archive ranks', 'Compared with other artists in the 2026 archive. Ties share a rank (competition ranking).', `<div class="rank-grid">${grid}</div><p class="section-note">Entries credited to “unknown” are unattributed and excluded. Streak and reaction ranks include only artists with at least one linked post.</p>`);
  }

  function communityLeaderboard(title, description, values, unit, extra = '') {
    if (!values.length) return slide(title, description, '<p class="empty">No data available.</p>');
    const winningValue = values[0][1], winners = values.filter(([, value]) => value === winningValue);
    let runnerEnd = winners.length + 5;
    if (values.length > runnerEnd) {
      const cutoff = values[runnerEnd - 1][1];
      while (runnerEnd < values.length && values[runnerEnd][1] === cutoff) runnerEnd++;
    }
    const runners = values.slice(winners.length, runnerEnd);
    const standings = runners.length ? `<div class="community-standings">${runners.map(([name, value]) => `<div class="community-standing"><span>#${values.findIndex(([, other]) => other === value) + 1}</span><strong>${esc(name)}</strong><b>${number(value)}</b></div>`).join('')}</div>` : '';
    const label = winningValue === 1 || winningValue === 1n ? unit : `${unit}s`;
    const shown = winners.length + runners.length;
    return slide(title, description, `<div class="community-winner"><span class="community-winner-rank">#1</span><strong class="community-winner-name">${winners.map(([name]) => esc(name)).join(' · ')}</strong><p class="community-winner-value">${count(winningValue)} <span>${esc(label)}</span></p></div>${standings}<p class="chart-note">Showing ${number(shown)} of ${number(values.length)} ranked artists. Ties share a rank.</p>${extra}`, unit === 'day' ? 'story-streak' : '');
  }

  function communityRankingSlides(leaders) {
    const streak = insights.communityStreak?.(snapshot);
    const streakExtra = streak ? `<p class="leaderboard-extra">Across the whole archive, the longest run with at least one post was <strong>${number(streak.days)} consecutive days</strong> (${esc(formatISODate(streak.startDate))} – ${esc(formatISODate(streak.endDate))}).</p>` : '';
    const area = leaders.area?.[0];
    const entriesExtra = area ? `<p class="leaderboard-extra">Largest footprint: <strong>${esc(area[0])}</strong> — ${number(area[1])} Map IDs${entriesExtraNote(area[0])}.</p>` : '';
    const reactionsExtra = '<p class="leaderboard-extra">Collaborative posts count in full for every credited artist, so artist reaction totals can add up to more than the community total. Posts without a linked archive entry contribute to the community total but no artist’s total.</p>';
    return communityLeaderboard('Longest posting streak', 'Artists with the longest run of consecutive days with at least one linked post. Ties share a rank.', leaders.streaks, 'day', streakExtra)
      + communityLeaderboard('Most maparts', 'Archive entries credited to each artist. Ties share a rank.', leaders.entries, 'mapart', entriesExtra)
      + communityLeaderboard('Most reactions received', 'Reactions on linked posts. Ties share a rank.', leaders.reactions, 'reaction', reactionsExtra);
  }
  function entriesExtraNote(name) {
    const summary = data.summarize(rows, name);
    return summary.works.length ? ` from ${number(summary.works.length)} ${summary.works.length === 1 ? 'entry' : 'entries'}` : '';
  }

  function renderGallery() {
    const target = $('gallery');
    if (!target) return;
    const next = gallery.slice(galleryShown, galleryShown + galleryBatch);
    target.insertAdjacentHTML('beforeend', next.map(work => {
      const creators = currentCommunity ? [...new Set((work.artists || []).map(name => data.artistKey(name) === 'unknown' ? 'unattributed' : name))].join(', ') : '';
      return `<figure class="gallery-plate">${picture(work, 'gallery-image')}<figcaption><strong>${esc(work.name)}</strong>${creators ? `<span>${esc(creators)}</span>` : ''}</figcaption></figure>`;
    }).join(''));
    galleryShown += next.length;
    const more = $('more');
    if (more) {
      const remaining = gallery.length - galleryShown;
      more.hidden = remaining <= 0;
      more.textContent = remaining > 0 ? `Show more artworks (${number(remaining)} remaining)` : 'Show more artworks';
    }
    const counter = $('gallery-count');
    if (counter) counter.textContent = `Showing ${number(galleryShown)} of ${number(gallery.length)} artworks`;
  }
  function revealGallery(focus = true) {
    if (!galleryState || galleryState.unlocked) return;
    galleryState.unlocked = true;
    const appeal = $('gallery-appeal');
    const gateTop = $('gallery-gate-top');
    const unlocked = $('gallery-unlocked');
    if (appeal) appeal.hidden = true;
    if (gateTop) gateTop.hidden = true;
    if (unlocked) unlocked.hidden = false;
    const story = appeal?.closest('.story');
    const description = story?.querySelector('.description');
    if (description) description.textContent = 'Explore the artworks in this archive.';
    galleryShown = 0;
    const target = $('gallery');
    if (target) target.replaceChildren();
    renderGallery();
    if (focus) $('gallery')?.focus({preventScroll: true});
  }
  let confettiTimeout = 0;
  function celebrate(id) {
    if (motion.matches) return;
    const confetti = $(id), colours = ['#E8D19E', '#C9A25B', '#C76B4B', '#7FAE9D', '#F5EDDF'];
    if (!confetti) return;
    clearTimeout(confettiTimeout);
    confetti.replaceChildren();
    for (let i = 0; i < 56; i++) {
      const piece = document.createElement('i');
      piece.style.setProperty('--x', `${Math.random() * 100}%`);
      piece.style.setProperty('--w', `${6 + Math.random() * 6}px`);
      piece.style.setProperty('--h', `${9 + Math.random() * 9}px`);
      piece.style.setProperty('--drift', `${Math.random() * 160 - 80}px`);
      piece.style.setProperty('--spin', `${Math.random() * 1200 - 600}deg`);
      piece.style.setProperty('--duration', `${2.6 + Math.random() * 1.3}s`);
      piece.style.setProperty('--delay', `${Math.random() * .6}s`);
      piece.style.setProperty('--colour', colours[i % colours.length]);
      confetti.appendChild(piece);
    }
    confettiTimeout = setTimeout(() => { if (confetti.isConnected) confetti.replaceChildren(); }, 4500);
  }
  function sendAppeal(event) {
    event.preventDefault();
    const state = galleryState;
    if (!state || state.sending || state.unlocked) return;
    const message = $('message').value.trim();
    if (!message || [...message].length > 100) {
      $('send-error').textContent = 'Enter a message of up to 100 characters.';
      $('message').focus();
      return;
    }
    state.sending = true;
    $('send').disabled = true;
    $('send-error').textContent = '';
    const veil = $('gallery-veil');
    if (veil) { veil.textContent = 'ONE ETERNITY LATER...'; veil.hidden = false; }
    setTimeout(() => {
      if (state !== galleryState) return;
      state.sending = false;
      $('message').value = '';
      if (veil) veil.hidden = true;
      revealGallery(true);
      celebrate('gallery-confetti');
    }, motion.matches ? 250 : 1200);
  }
  function repositoryURL() { return 'https://github.com/Geigu/MapartWrapped'; }

  function updateURL() {
    if ($('wrapped').hidden || currentName === undefined) return;
    try {
      const params = new URLSearchParams(location.search);
      const slideEl = currentSlides[index];
      const cityElement = slideEl?.querySelector('#city-comparison');
      const city = cityElement ? (cityElement.dataset.cityId || params.get('city')) : '';
      params.delete('artist'); params.delete('community'); params.delete('story'); params.delete('city');
      if (currentCommunity) params.set('community', '1'); else params.set('artist', currentName);
      const slug = slideEl && window.MapartistShare ? window.MapartistShare.slug(slideEl.querySelector('h2').textContent) : '';
      if (slug && index > 0) params.set('story', slug);
      if (city && cityElement) params.set('city', city);
      const query = params.toString();
      history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
    } catch { /* URL sync is progressive enhancement. */ }
  }
  function updateProgress(currentIndex) {
    const groups = [...$('progress').querySelectorAll('.chapter-group')];
    groups.forEach((group, chapterIndex) => {
      const chapter = currentChapters[chapterIndex];
      const active = !!chapter && chapter.slides.includes(currentSlides[currentIndex]);
      group.toggleAttribute('data-active', active);
      const jump = group.querySelector('.chapter-jump');
      if (jump) jump.setAttribute('aria-current', active ? 'true' : 'false');
      group.querySelectorAll('.chapter-segment').forEach(button => {
        const i = Number(button.dataset.slide);
        button.classList.toggle('is-current', i === currentIndex);
        button.classList.toggle('is-complete', i < currentIndex);
        button.setAttribute('aria-current', i === currentIndex ? 'step' : 'false');
        button.tabIndex = i === currentIndex ? 0 : -1;
      });
    });
  }
  function finishCounts() {
    const slideEl = currentSlides[index];
    if (!slideEl) return;
    countGeneration++;
    slideEl.querySelectorAll('[data-count]').forEach(element => { element.textContent = number(element.dataset.count); });
  }
  function showSlide(next, announce = true) {
    const slides = currentSlides;
    if (!slides.length) return;
    const generation = ++countGeneration;
    const previous = slides[index];
    if (next !== index && previous?.querySelector('#city-comparison')) moduleRefs.city?.finish?.();
    if (next !== index && previous?.querySelector('#maplillion')) moduleRefs.game?.hide?.();
    index = Math.max(0, Math.min(next, slides.length - 1));
    slides.forEach((item, i) => { item.hidden = i !== index; });
    const slideEl = slides[index];
    document.body.classList.toggle('show-art', slideEl.hasAttribute('data-art'));
    const focusWasPrevious = document.activeElement === $('previous');
    const focusWasNext = document.activeElement === $('next');
    $('previous').disabled = index === 0;
    $('next').disabled = index === slides.length - 1;
    if (focusWasPrevious && $('previous').disabled) $('next').focus({preventScroll: true});
    if (focusWasNext && $('next').disabled) $('previous').focus({preventScroll: true});
    const previousSlide = slides[index - 1], nextSlide = slides[index + 1];
    const previousTitle = previousSlide?.querySelector('h2')?.textContent || '';
    const nextTitle = nextSlide?.querySelector('h2')?.textContent || '';
    $('previous-label').textContent = previousTitle;
    $('next-label').textContent = nextTitle;
    $('previous').setAttribute('aria-label', previousTitle ? `Previous story: ${previousTitle}` : 'Previous story');
    $('next').setAttribute('aria-label', nextTitle ? `Next story: ${nextTitle}` : 'Next story');
    const chapter = currentChapters.find(item => item.slides.includes(slideEl));
    const position = `Story ${index + 1} of ${slides.length}${chapter ? ` · ${chapter.label}` : ''}`;
    $('position').textContent = position;
    updateProgress(index);
    slideEl.querySelectorAll('[data-count]').forEach(element => {
      const end = Number(element.dataset.count);
      if (motion.matches || !end) { element.textContent = number(end); return; }
      element.textContent = '0';
      const start = performance.now();
      const tick = now => {
        if (generation !== countGeneration || slides[index] !== element.closest('.story')) return;
        const progress = Math.min(1, (now - start) / (element.closest('.blocks-number') ? 2600 : 700));
        element.textContent = number(Math.round(end * (1 - Math.pow(1 - progress, 3))));
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    if (slideEl.querySelector('#city-comparison')) ensureCity()?.show?.();
    if (slideEl.querySelector('#art-network')) ensureNetwork();
    if (slideEl.querySelector('#maplillion')) ensureGame();
    if (slideEl.classList.contains('story-finale')) celebrate('finale-confetti');
    if (announce) $('slide-announce').textContent = `${position}: ${slideEl.querySelector('h2').textContent}`;
    window.scrollTo(0, 0);
    updateURL();
  }

  function chapterDefinitions() {
    return [
      {id: 'year', label: 'The year', match: title => /year in maps$/i.test(title)},
      {id: 'scale', label: 'Scale & craft', match: title => /^(Total blocks placed|.*formats|.*technique and palette|.*city-sized)$/i.test(title)},
      {id: 'people', label: 'Made with people', match: title => /^(Solo or together\?|Best MapArt (buddy|duos))$/i.test(title)},
      {id: 'moments', label: 'Archive moments', match: title => /^(Your posts|Community posts|First and last|Reactions received|The big drop|.*signature combo)$/i.test(title)},
      {id: 'standouts', label: 'Standouts', match: title => /^(Your hidden gem|Your archive ranks|Longest posting streak|Most maparts|Most reactions received)$/i.test(title)},
      {id: 'discover', label: 'Discover & play', match: title => /^(Mapillion|.*gallery|.*MapArt network)$/i.test(title)},
      {id: 'share', label: 'Share the year', match: title => /^Share |^Thanks for making/i.test(title)}
    ];
  }
  function resolveStory(requested) {
    if (!requested || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(requested)) return 0;
    const slugify = window.MapartistShare.slug;
    const find = key => currentSlides.findIndex(item => slugify(item.querySelector('h2').textContent) === key);
    let key = requested === 'maplillion' ? 'mapillion' : requested;
    const alias = {'your-signature-combo': 'reactions-received', 'the-community-s-signature-combo': 'reactions-received'};
    if (alias[key]) key = alias[key];
    let found = find(key);
    if (found >= 0) return found;
    const currentHasPosts = !!(joined && joined.posts.length);
    if (requested === 'the-big-picture') {
      const bigPicture = find(currentCommunity ? 'longest-posting-streak' : 'your-hidden-gem');
      if (bigPicture >= 0) return bigPicture;
      const posts = find('your-posts');
      if (posts >= 0) return posts;
    }
    if (!currentHasPosts) {
      const posts = find('your-posts');
      if (posts >= 0) return posts;
    } else {
      const fallback = {'the-big-drop': 'first-and-last', 'your-hidden-gem': 'first-and-last', 'best-mapart-buddy': 'solo-or-together', 'mapillion': 'your-posts'};
      if (fallback[key]) {
        found = find(fallback[key]);
        if (found >= 0) return found;
      }
    }
    return 0;
  }

  function build(name) {
    currentCommunity = name === null;
    currentName = name;
    const displayName = currentCommunity ? 'Community' : name;
    destroyModules();
    current = data.summarize(rows, name);
    try { joined = snapshot ? data.joinArchive(rows, snapshot, name) : null; } catch { joined = null; }
    const leaders = currentCommunity ? insights.communityLeaders(rows, joined ? snapshot : null) : null;
    const n = current.works.length;
    const solo = current.solo;
    const unattributed = current.unattributed || 0;
    const collaborative = current.collaborative ?? (n - solo - unattributed);
    const postCount = joined?.posts?.length || 0;
    const linkedPostCount = joined ? joined.posts.filter(post => post.works.length).length : 0;
    const hasPosts = postCount > 0;
    const hasMultiplePosts = postCount > 1;
    const hasCollab = current.partners.length > 0;
    const coverageStripLabel = `Snapshot exported ${coverage.exportShort} · December partial`;
    const paletteLabels = {CARPETONLY: 'Carpet', FULLCOLOUR: 'Full colour', GREYSCALE: 'Greyscale', TWOCOLOUR: 'Two colour'};
    const typeLabel = work => {
      const type = String(work.type || '').trim().toUpperCase(), palette = String(work.palette || '').trim().toUpperCase();
      if (!type || type === 'UNKNOWN') return 'Not recorded';
      if (type === 'FLAT' && palette === 'CARPETONLY') return 'Flat Carpet';
      return pretty(work.type);
    };
    const paletteLabel = value => {
      const key = String(value || '').trim().toUpperCase();
      if (!key || key === 'UNKNOWN') return 'Not recorded';
      return paletteLabels[key] || pretty(value);
    };
    const sortCategories = entries => entries.sort((a, b) => {
      if (a[0] === 'Not recorded') return 1;
      if (b[0] === 'Not recorded') return -1;
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    });
    const technique = new Map();
    current.works.forEach(work => { const label = typeLabel(work); technique.set(label, (technique.get(label) || 0) + 1); });
    const techniques = sortCategories([...technique]);
    const palettes = sortCategories(current.palettes.map(([label, value]) => [paletteLabel(label), value]));
    const galleryFrameLimit = Math.min(n, 24);
    gallery = current.works;
    galleryShown = 0;
    galleryBatch = currentCommunity ? 24 : 9;
    galleryState = {unlocked: false, sending: false};

    const total = current.sized.length ? count(current.totalTiles) : 'Unavailable';
    const blocks = current.sized.length && Number.isSafeInteger(current.totalTiles * 128 * 128) ? current.totalTiles * 128 * 128 : null;
    const blocksArea = blocks === null ? '' : `If each block covered one square metre, that is roughly ${formatArea(blocks / 1e6)} laid flat.`;
    currentBlocks = blocks;

    let html = slide(currentCommunity ? 'The community’s year in maps' : `${name}’s year in maps`, currentCommunity ? 'A year in the MapArt Archive.' : 'Your year in the MapArt Archive.', `<div class="year-overview"><div class="year-lead"><p class="hero-number">${count(n)}</p><p class="hero-caption">archive ${n === 1 ? 'entry' : 'entries'}</p></div><div class="year-secondary"><span>Total Map IDs</span><strong>${total}</strong><p>Sum of map sizes (width × height), not a count of unique IDs.${current.sized.length < n ? ` ${number(n - current.sized.length)} entries without usable sizes are excluded.` : ''}</p></div></div><div class="coverage-strip"><span>2026 Field Atlas</span><strong>${esc(coverage.range)}</strong><span>${esc(coverageStripLabel)}</span></div>`);
    html += slide('Total blocks placed', currentCommunity ? 'A planar area estimate based on the community’s map dimensions.' : 'A planar area estimate based on your map dimensions.', `<p class="insight-number blocks-number">${blocks === null ? 'Unavailable' : count(blocks)}</p><p class="hero-caption">estimated blocks, laid flat</p><p class="blocks-note">1 Map ID = 128 × 128 = 16,384 blocks. This is an area estimate from map sizes — not a count of blocks actually placed.${blocksArea ? ` ${esc(blocksArea)}` : ''}${current.sized.length < n ? ` ${number(n - current.sized.length)} entries without usable sizes are excluded.` : ''}</p>`);
    html += slide(currentCommunity ? 'The community, city-sized' : 'Your maps, city-sized', 'Compare the estimated flat map area with a capital city.', '<div id="city-comparison"></div>');

    const formatsContent = current.sized.length
      ? (current.sized.length > 1
        ? `<div class="chart-layout"><div class="chart-formats"><h3>Formats</h3>${formatPictures(current.sized)}</div><div class="chart-shapes"><h3>Orientation</h3>${surveyBand(current.shapes, `Orientation of ${number(current.sized.length)} sized entries`)}</div></div>`
        : `<div class="chart-layout single"><div class="chart-formats"><h3>Format</h3>${formatPictures(current.sized)}</div></div>`)
      : '<p class="empty">No usable dimensions are available for this artist.</p>';
    html += slide(currentCommunity ? 'Community formats' : 'Your formats', `Sizes and orientations across ${number(current.sized.length)} sized ${current.sized.length === 1 ? 'entry' : 'entries'}.`, formatsContent);

    html += slide(currentCommunity ? 'Community technique and palette' : 'Your technique and palette', 'How the entries were made. Flat Carpet combines flat maps with the carpet palette.', `<div class="chart-controls" role="group" aria-label="Select a breakdown"><button type="button" data-breakdown="technique" aria-pressed="true">Technique</button><button type="button" data-breakdown="palette" aria-pressed="false">Palette</button></div><div class="breakdown-panel" data-panel="technique"><h3>Technique</h3>${bars(techniques, n, techniques.length)}${techniques.some(([label]) => label === 'Not recorded') ? '<p class="chart-note">“Not recorded” means the archive entry has no technique value.</p>' : ''}</div><div class="breakdown-panel" data-panel="palette" hidden><h3>Palette</h3>${bars(palettes, n, palettes.length)}${palettes.some(([label]) => label === 'Not recorded') ? '<p class="chart-note">“Not recorded” means the archive entry has no palette value.</p>' : ''}</div>`);

    html += slide('Solo or together?', currentCommunity ? 'Each entry is counted once, regardless of team size. Unattributed entries have no credited artist.' : 'Each entry is counted once, regardless of team size.', `<div class="collab-layout"><div class="collab-breakdown"><div class="collab-bar" aria-hidden="true"><span class="collab-solo" style="width:${n ? solo / n * 100 : 0}%"></span><span class="collab-together" style="width:${n ? collaborative / n * 100 : 0}%"></span>${unattributed ? `<span class="collab-unknown" style="width:${unattributed / n * 100}%"></span>` : ''}</div><div class="collab-labels"><span><i class="collab-key collab-solo" aria-hidden="true"></i><strong>${number(solo)}</strong> solo ${solo === 1 ? 'entry' : 'entries'}</span><span><i class="collab-key collab-together" aria-hidden="true"></i><strong>${number(collaborative)}</strong> collaborative ${collaborative === 1 ? 'entry' : 'entries'}</span>${unattributed ? `<span><i class="collab-key collab-unknown" aria-hidden="true"></i><strong>${number(unattributed)}</strong> unattributed ${unattributed === 1 ? 'entry' : 'entries'} (credit missing)</span>` : ''}<span><strong>${number(n)}</strong> total ${n === 1 ? 'entry' : 'entries'}</span></div></div><div class="collab-metrics">${stat(currentCommunity ? 'Collaboration pairs' : 'Different collaborators', number(current.partners.length))}${stat('Largest team', current.largestTeam ? `${number(current.largestTeam)} ${current.largestTeam === 1 ? 'artist' : 'artists'}` : 'Not available')}${!currentCommunity && !hasCollab ? '<p class="section-note">Solo run — no collaborators are listed for your entries.</p>' : ''}</div></div>`);

    if (currentCommunity) {
      html += slide('Best MapArt duos', 'The pairs with the most shared entries. Equal counts share a rank.', podium(current.partners, true));
    } else if (hasCollab) {
      html += slide('Best MapArt buddy', 'Your most frequent collaborators. Equal counts share a rank.', podium(current.partners, false));
    }

    const postsTitle = currentCommunity ? 'Community posts' : 'Your posts';
    let postsSlide = '';
    if (hasPosts) {
      const maxMonth = Math.max(0, ...joined.monthly.map(item => item[1]));
      const peakMonths = joined.monthly.filter(([, value]) => maxMonth > 0 && value === maxMonth).map(([name]) => esc(name));
      const unlinkedPosts = currentCommunity ? postCount - linkedPostCount : 0;
      const seriesLabel = currentCommunity ? 'Archive posts by month' : 'Linked posts by month';
      const monthlyChart = `<div class="monthly-chart"><h3 class="monthly-chart-title">${seriesLabel} · ${esc(snapshot.year)}</h3><p class="monthly-coverage">${esc(coverage.range)} · December partial</p>${maxMonth ? `<p class="monthly-peak">${peakMonths.join(', ')}: ${number(maxMonth)} ${maxMonth === 1 ? 'post' : 'posts'}${peakMonths.length > 1 ? ' each' : ''}</p>` : `<p class="monthly-peak">No ${currentCommunity ? 'posts' : 'linked posts'} recorded.</p>`}<div class="monthly-bars" role="list" aria-label="${esc(seriesLabel)}">${joined.monthly.map(([name, value], i) => `<div class="monthly-item" role="listitem"${i === coverage.partialMonth ? ' data-partial="true"' : ''}${maxMonth > 0 && value === maxMonth ? ' data-peak="true"' : ''}><span class="monthly-value">${number(value)}</span><div class="monthly-track" aria-hidden="true"><div class="monthly-fill" style="height:${maxMonth ? value / maxMonth * 100 : 0}%"></div></div><span class="monthly-label">${esc(name)}</span></div>`).join('')}</div>${coverage.partialMonth >= 0 ? `<p class="chart-note">${esc(coverage.lastMonthLabel)} is partial — data runs through ${esc(coverage.lastShort)}.</p>` : ''}${currentCommunity && unlinkedPosts ? `<p class="chart-note">Community totals include ${number(unlinkedPosts)} posts with no linked archive entry; ${number(linkedPostCount)} posts are linked.</p>` : ''}</div>`;
      postsSlide = slide(postsTitle, currentCommunity ? 'Posts in the MapArt Archive channel, including any without a linked archive entry.' : 'Posts linked to your archive entries.', `<p class="hero-number">${count(postCount)}</p><p class="hero-caption">${currentCommunity ? 'archive posts' : 'linked archive posts'}</p>${monthlyChart}${joined.matchedWorks < joined.totalWorks ? `<p class="hint">${number(joined.totalWorks - joined.matchedWorks)} of ${number(joined.totalWorks)} archive entries could not be linked to a post; post-based statistics cover ${number(joined.matchedWorks)} entries.</p>` : ''}`);
    } else {
      const postNote = currentCommunity ? 'No Discord posts are available in this snapshot.' : 'No Discord posts could be linked to this artist’s archive entries. Entries, formats, collaborations and gallery statistics are unaffected; post, reaction and Mapillion sections are omitted for this profile.';
      postsSlide = slide(postsTitle, currentCommunity ? 'Posts in the MapArt Archive channel.' : 'Posts linked to your archive entries.', `<p class="hero-number">${count(0)}</p><p class="hero-caption">${currentCommunity ? 'archive posts' : 'linked archive posts'}</p><p class="empty">${postNote}</p>${joined && joined.matchedWorks < joined.totalWorks ? `<p class="hint">${number(joined.totalWorks - joined.matchedWorks)} of ${number(joined.totalWorks)} archive entries could not be linked to a post.</p>` : ''}`);
    }
    html += postsSlide;

    if (hasPosts) {
      const postsSorted = [...joined.posts].sort((a, b) => Date.parse(a.sent_at) - Date.parse(b.sent_at) || a.id.localeCompare(b.id));
      const first = postsSorted[0], last = postsSorted[postsSorted.length - 1];
      const single = first.id === last.id;
      const firstLabel = currentCommunity ? 'First archive post' : (single ? 'Your only linked post' : 'First map posted');
      const lastLabel = currentCommunity ? 'Last archive post' : 'Last map posted';
      const moments = single
        ? postMoment(first, firstLabel)
        : postMoment(first, firstLabel) + postMoment(last, lastLabel);
      html += slide('First and last', currentCommunity ? `The first and last posts in the snapshot (${coverage.range}).` : (single ? 'Your only linked archive post.' : 'Your first and last linked posts.'), moments, `story-moments${single ? ' is-single' : ''}`);
      html += reactionsSlide(currentCommunity);
      if (currentCommunity || hasMultiplePosts) html += dropSlide(currentCommunity);
      if (!currentCommunity && hasMultiplePosts) html += hiddenGemSlide();
      if (!currentCommunity) html += rankingSlide(name);
      else html += communityRankingSlides(leaders);
      html += slide('Mapillion', 'Name a map. Less-reacted posts take you deeper.', '<div id="maplillion"></div>');
    } else {
      if (currentCommunity) html += communityRankingSlides(leaders);
      else html += rankingSlide(name);
    }

    const censoredFrames = current.works.slice(0, galleryFrameLimit).map(() => '<div class="censored-frame" aria-hidden="true"><img class="censored-icon" src="mapartist-logo.png" alt=""></div>').join('');
    const censoredMore = n > galleryFrameLimit ? `<div class="censored-more" aria-hidden="true">+${number(n - galleryFrameLimit)}</div>` : '';
    html += slide(currentCommunity ? 'Community gallery' : `${name}’s gallery`, 'This gallery has been censored. Write a pretend message to unlock it — or just reveal the gallery.', `<div id="gallery-gate-top" class="gallery-top"><p class="chart-note">Prefer not to play along? The artworks are one click away.</p><button id="gallery-skip" class="secondary gallery-skip" type="button">Just show the gallery</button></div><div id="gallery-appeal" class="gallery-appeal"><div class="gallery-compose" role="region" aria-labelledby="compose-title"><div class="gallery-compose-head" id="compose-title">New E-mail to Hausemaster</div><form id="appeal-form" novalidate><div class="gallery-compose-row">To <strong>Hausemaster</strong></div><div class="gallery-compose-row">Subject <strong>Please uncensor my gallery</strong></div><label for="message" class="visually-hidden">Your message</label><textarea id="message" rows="3" maxlength="100" placeholder="Write your message..." aria-describedby="gallery-compose-help send-error"></textarea><p id="gallery-compose-help" class="gallery-compose-help">This message is just for fun. Nothing is sent or saved. Up to 100 characters.</p><p id="send-error" class="gallery-compose-error" role="alert"></p><div class="gallery-compose-footer"><button id="send" class="gallery-compose-send" type="submit">Send</button><span id="message-count" class="gallery-compose-count" aria-live="polite">0 / 100</span></div></form></div><div class="censored-gallery" tabindex="0" role="group" aria-label="Censored gallery: ${number(n)} artworks">${censoredFrames}${censoredMore}</div></div><div id="gallery-unlocked" hidden><div class="gallery-top"><p id="gallery-count" class="gallery-count" role="status" aria-live="polite"></p></div><div id="gallery" class="gallery" role="region" tabindex="-1" aria-label="${currentCommunity ? 'Community' : esc(name)}’s MapArt"></div><div class="gallery-actions"><button id="more" class="secondary" type="button">Show more artworks</button></div></div><div id="gallery-veil" class="gallery-veil" role="status" aria-live="polite" hidden><p>ONE ETERNITY LATER...</p></div><div id="gallery-confetti" class="gallery-confetti" aria-hidden="true"></div>`);

    html += slide(currentCommunity ? 'The community’s MapArt network' : 'Your MapArt network', currentCommunity ? 'Explore community artworks by technique and palette, with filters and artwork details.' : 'Explore your artworks by technique and palette, with filters and artwork details.', '<div id="art-network" class="art-network"></div>');
    html += slide(currentCommunity ? 'Share the community’s year' : `Share ${name}’s year`, currentCommunity ? 'Share the community Wrapped with a link, a recap or an embed.' : 'Share this artist profile with a link, a recap or an embed.', '<div id="share-panel" class="share-panel"></div>', 'story-share-page');

    const githubLogo = '<svg viewBox="0 0 24 24" role="img" aria-label="GitHub"><path d="M12 .297C5.37.297 0 5.67 0 12.297c0 5.3 3.438 9.8 8.207 11.387.6.113.793-.262.793-.577v-2.234c-3.338.724-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.73.083-.73 1.205.084 1.839 1.236 1.839 1.236 1.07 1.835 2.807 1.305 3.492.998.108-.775.418-1.305.762-1.605-2.665-.304-5.467-1.333-5.467-5.932 0-1.31.468-2.38 1.236-3.22-.124-.304-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23a11.5 11.5 0 0 1 6.006 0c2.291-1.552 3.297-1.23 3.297-1.23.653 1.652.242 2.872.119 3.176.77.84 1.235 1.91 1.235 3.22 0 4.61-2.807 5.625-5.479 5.922.43.37.823 1.096.823 2.209v3.294c0 .318.192.694.801.576A12.005 12.005 0 0 0 24 12.297C24 5.67 18.627.297 12 .297Z"/></svg>';
    const recapItems = [
      ['Archive entries', number(n)],
      ['Total Map IDs', current.sized.length ? number(current.totalTiles) : '—'],
      [currentCommunity ? 'Archive posts' : 'Linked posts', hasPosts ? number(postCount) : '—'],
      [currentCommunity ? 'Reactions across posts' : 'Reactions received', hasPosts ? number(joined.totalReactions) : '—']
    ];
    const lede = currentCommunity ? 'That was the community’s 2026 in map art — so far.' : `That was ${name}’s 2026 in map art — so far.`;
    html += slide('Thanks for making so many amazing maparts this year!', '', `<div class="finale-content"><p class="eyebrow">${currentCommunity ? 'Community' : esc(name)} · 2026 in review</p><p class="finale-lede">${esc(lede)}</p><div class="finale-recap"><div class="recap-grid">${recapItems.map(([label, value]) => `<div class="recap-item"><span>${esc(label)}</span><strong>${value}</strong></div>`).join('')}</div><p class="finale-note">Snapshot exported ${esc(coverage.exportLong)}; posts and reactions cover ${esc(coverage.range)} with December partial.</p></div><div class="finale-actions"><button type="button" class="secondary" data-goto="first">Back to the beginning</button><button type="button" data-goto="share">Share this Wrapped</button></div><div class="finale-repo">${githubLogo}<a class="finale-link" href="${esc(repositoryURL())}" target="_blank" rel="noopener noreferrer">Go to repository</a><p>This project is open source. If you enjoyed this project, make sure to star this repository :).</p></div></div><div id="finale-confetti" class="gallery-confetti" aria-hidden="true"></div>`, 'story-finale');

    $('report').innerHTML = html;
    currentSlides = [...$('report').querySelectorAll('.story')];
    currentSlides[currentSlides.length - 1]?.setAttribute('data-story-ending', '');
    const definitions = chapterDefinitions();
    currentChapters = [];
    let activeChapter = null;
    currentSlides.forEach(slideEl => {
      const title = slideEl.querySelector('h2').textContent;
      const definition = definitions.find(item => item.match(title)) || definitions[definitions.length - 2];
      if (!activeChapter || activeChapter.id !== definition.id) {
        activeChapter = {id: definition.id, label: definition.label, slides: [], startIndex: currentSlides.indexOf(slideEl)};
        currentChapters.push(activeChapter);
      }
      activeChapter.slides.push(slideEl);
    });
    currentChapters.forEach((chapter, chapterIndex) => {
      chapter.slides.forEach((slideEl, slideIndex) => {
        slideEl.dataset.chapter = String(chapterIndex + 1);
        slideEl.dataset.chapterLabel = chapter.label;
        const kicker = document.createElement('p');
        kicker.className = 'story-kicker';
        kicker.innerHTML = `<span class="kicker-number">${pad(chapterIndex + 1)}</span><span class="kicker-label">${esc(chapter.label)}</span><span class="kicker-count">${pad(slideIndex + 1)} / ${pad(chapter.slides.length)}</span>`;
        slideEl.insertBefore(kicker, slideEl.querySelector('h2'));
        if (slideIndex === 0) slideEl.setAttribute('data-folio-opener', '');
        if (slideIndex === 0 || slideEl.classList.contains('story-finale')) slideEl.setAttribute('data-art', '');
      });
    });
    $('progress').innerHTML = currentChapters.map((chapter, chapterIndex) => `<div class="chapter-group" data-chapter="${chapterIndex + 1}"><button type="button" class="chapter-jump" data-slide="${chapter.startIndex}" aria-label="Chapter ${chapterIndex + 1}: ${esc(chapter.label)}, ${chapter.slides.length} ${chapter.slides.length === 1 ? 'story' : 'stories'}"><span class="chapter-index">${pad(chapterIndex + 1)}</span><span class="chapter-name">${esc(chapter.label)}</span></button><div class="chapter-track">${chapter.slides.map((slideEl, slideIndex) => `<button type="button" class="chapter-segment" data-slide="${chapter.startIndex + slideIndex}" aria-label="Story ${chapter.startIndex + slideIndex + 1} of ${currentSlides.length}: ${esc(slideEl.querySelector('h2').textContent)}"><span></span></button>`).join('')}</div></div>`).join('');
    $('artist-title').textContent = displayName;
    $('scope-label').textContent = currentCommunity ? 'Community edition' : 'Artist edition';
    $('change').textContent = currentCommunity ? 'Change view' : 'Change artist';
    $('wrapped').setAttribute('aria-label', currentCommunity ? 'Community Wrapped' : `${displayName}’s Wrapped`);
    document.title = currentCommunity ? 'Community · Mapartist Wrapped 2026' : `${name} · Mapartist Wrapped 2026`;
    $('start').hidden = true; $('wrapped').hidden = false; $('change').hidden = false; $('story-share').hidden = false;
    const requested = new URLSearchParams(location.search).get('story');
    showSlide(resolveStory(requested), false);
    window.MapartistShare.mount({
      artist: name,
      slides: currentSlides,
      recap: {
        title: currentCommunity ? 'Community' : name,
        entries: n,
        area: current.sized.length ? current.totalTiles : null,
        posts: hasPosts ? postCount : null,
        postLabel: currentCommunity ? 'archive posts' : 'linked posts',
        reactions: hasPosts ? joined.totalReactions : null,
        reactionsLabel: currentCommunity ? 'reactions across posts' : 'reactions',
        range: coverage.range,
        exported: coverage.exportLong
      }
    });
    $('wrapped').focus({preventScroll: true});
  }

  let queueTimer = null, loadingTimer = null;
  function queueFocusable() {
    return [...$('queue').querySelectorAll('button:not([disabled])')].filter(button => !button.closest('[hidden]') && button.getClientRects().length);
  }
  function clearQueueTimers() { clearInterval(queueTimer); clearInterval(loadingTimer); queueTimer = null; loadingTimer = null; }
  function resetQueue() {
    $('queue-position').hidden = false;
    $('queue-chat').hidden = false;
    $('queue-no').hidden = false;
    $('queue-agreed').classList.remove('queue-attention');
    $('queue-attack').hidden = true;
    $('queue-loading').hidden = true;
    $('queue-progress').setAttribute('aria-valuenow', '0');
    $('queue-progress-fill').style.width = '0%';
  }
  function closeQueue(focus = true) {
    clearQueueTimers();
    resetQueue();
    $('queue').hidden = true;
    document.body.classList.remove('queue-active');
    $('main').inert = false;
    if (focus) $('start').focus({preventScroll: true});
  }
  function enterQueue() {
    clearQueueTimers();
    resetQueue();
    $('queue').setAttribute('aria-labelledby', 'queue-position');
    $('queue').setAttribute('aria-describedby', 'queue-prompt');
    $('queue-prompt').textContent = 'Before you get to see Mapartist Wrapped, please donate to the Hausemaster Charity.';
    let position = 13000 + Math.floor(Math.random() * 8001);
    const update = () => {
      const text = `Position in queue: ${position}`;
      $('queue-position').textContent = text;
      $('queue-chat-position').textContent = text;
    };
    update();
    $('main').inert = true;
    document.body.classList.add('queue-active');
    $('queue').hidden = false;
    $('queue').focus({preventScroll: true});
    queueTimer = setInterval(() => { position--; update(); if (position <= 0) finishQueue(); }, 5000);
  }
  function finishQueue() {
    if ($('queue').hidden || $('queue-loading').hidden === false) return;
    clearQueueTimers();
    $('queue-chat').hidden = true;
    $('queue-attack').hidden = true;
    $('queue-agreed').classList.remove('queue-attention');
    $('queue-loading-title').textContent = 'Loading Mapart Wrapped of 2026';
    $('queue-loading').hidden = false;
    $('queue').setAttribute('aria-labelledby', 'queue-loading-title');
    $('queue').removeAttribute('aria-describedby');
    $('queue-loading-title').focus({preventScroll: true});
    const start = performance.now(), duration = motion.matches ? 300 : 1600;
    const update = () => {
      const elapsed = performance.now() - start;
      const progress = motion.matches ? 100 : Math.min(100, Math.floor(elapsed / duration * 100));
      $('queue-progress').setAttribute('aria-valuenow', progress);
      $('queue-progress-fill').style.width = `${progress}%`;
      if (elapsed >= duration) closeQueue(true);
    };
    loadingTimer = setInterval(update, 50);
    update();
  }

  function resetToStart() {
    destroyModules();
    galleryState = null;
    current = null; joined = null; currentSlides = []; currentChapters = []; currentName = undefined; currentCommunity = false;
    $('wrapped').hidden = true;
    $('change').hidden = true;
    $('story-share').hidden = true;
    $('start').hidden = false;
    document.body.classList.add('show-art');
    document.title = 'Mapartist Wrapped 2026';
    try { history.replaceState(null, '', location.pathname); } catch { /* Optional. */ }
    $('start').focus({preventScroll: true});
  }

  $('scope-artist').addEventListener('change', () => { $('error').textContent = ''; updateArtistSelection(); if ($('scope-artist').checked) $('artist-search').focus(); });
  $('scope-community').addEventListener('change', () => { $('error').textContent = ''; showArtistOptions(false); updateArtistSelection(); });
  $('artist-search').addEventListener('input', event => { $('error').textContent = ''; populate(event.target.value); showArtistOptions(true); });
  $('artist-search').addEventListener('focus', () => { if (!$('artist-fields').hidden) { if (!$('artist-search').value) populate(''); showArtistOptions(true); } });
  $('artist-search').addEventListener('keydown', event => {
    if (event.key === 'Escape') { showArtistOptions(false); return; }
    if (event.key === 'ArrowDown' && !$('artist').hidden) {
      event.preventDefault();
      if ($('artist').selectedIndex < 0 && currentMatches.length) { $('artist').selectedIndex = 0; selectArtist(false); }
      $('artist').focus();
    }
    if (event.key === 'Enter' && !$('artist').hidden) {
      event.preventDefault();
      if (!$('artist').value && currentMatches.length) { $('artist').selectedIndex = 0; }
      selectArtist(true);
    }
  });
  $('artist-fields').addEventListener('focusout', () => {
    setTimeout(() => {
      const active = document.activeElement;
      if (!active || !active.closest?.('.artist-combobox')) showArtistOptions(false);
    }, 120);
  });
  $('artist').addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); selectArtist(true); }
    else if (event.key === 'Escape') { $('artist-search').focus({preventScroll: true}); showArtistOptions(false); }
  });
  $('artist').addEventListener('change', () => selectArtist(false));
  $('artist').addEventListener('click', () => selectArtist(true));
  $('show').addEventListener('click', () => {
    if ($('scope-community').checked) build(null);
    else if ($('artist').value) build($('artist').value);
  });
  $('queue-open').addEventListener('click', enterQueue);
  $('queue-skip').addEventListener('click', () => closeQueue(true));
  $('queue-agreed').addEventListener('click', finishQueue);
  $('queue').addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeQueue(true); return; }
    if (event.key !== 'Tab') return;
    const focusable = queueFocusable();
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !$('queue').contains(document.activeElement))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  $('queue-no').addEventListener('click', event => {
    $('queue-no').hidden = true;
    (event.detail === 0 ? $('queue-agreed') : $('queue')).focus({preventScroll: true});
    if (motion.matches) $('queue-agreed').classList.add('queue-attention');
    else $('queue-attack').hidden = false;
  });
  $('queue-attack').addEventListener('animationend', event => {
    if (event.target === $('queue-attack')) {
      $('queue-attack').hidden = true;
      if (!$('queue-chat').hidden) $('queue-agreed').classList.add('queue-attention');
    }
  });
  $('change').addEventListener('click', resetToStart);
  $('brand').addEventListener('click', event => { if (!$('wrapped').hidden) { event.preventDefault(); resetToStart(); } });
  $('previous').addEventListener('click', () => showSlide(index - 1));
  $('next').addEventListener('click', () => showSlide(index + 1));
  $('progress').addEventListener('click', event => { const button = event.target.closest('[data-slide]'); if (button) showSlide(Number(button.dataset.slide)); });
  $('report').addEventListener('click', event => {
    const breakdown = event.target.closest('[data-breakdown]');
    if (breakdown) {
      const story = breakdown.closest('.story');
      story.querySelectorAll('[data-breakdown]').forEach(button => button.setAttribute('aria-pressed', String(button === breakdown)));
      story.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.dataset.panel !== breakdown.dataset.breakdown; });
    }
    if (event.target.id === 'more') renderGallery();
    if (event.target.id === 'gallery-skip') revealGallery(true);
    if (event.target.id === 'reveal') { event.target.hidden = true; const winner = $('winner'); winner.hidden = false; winner.focus({preventScroll: true}); }
    if (event.target.id === 'reveal-gem') { event.target.hidden = true; $('hidden-gem').hidden = false; $('hidden-gem').focus({preventScroll: true}); }
    const gemStep = event.target.closest('[data-gem-step]');
    if (gemStep) {
      const posts = [...$('hidden-gem').querySelectorAll('[data-gem-post]')];
      const currentPost = posts.findIndex(post => !post.hidden);
      const nextPost = (currentPost + Number(gemStep.dataset.gemStep) + posts.length) % posts.length;
      posts[currentPost].hidden = true;
      posts[nextPost].hidden = false;
      const pos = $('gem-position');
      if (pos) pos.textContent = `${number(nextPost + 1)} / ${number(posts.length)}`;
    }
    const go = event.target.closest('[data-goto]');
    if (go) {
      const target = go.dataset.goto === 'first' ? 0 : currentSlides.findIndex(slideEl => slideEl.classList.contains('story-share-page'));
      if (target >= 0) showSlide(target);
    }
  });
  $('report').addEventListener('input', event => {
    if (event.target.id !== 'message') return;
    const text = [...event.target.value.replace(/[\r\n]+/g, ' ')].slice(0, 100).join('');
    event.target.value = text;
    $('message-count').textContent = `${[...text].length} / 100`;
  });
  $('report').addEventListener('submit', event => { if (event.target.id === 'appeal-form') sendAppeal(event); });
  $('report').addEventListener('mapartist-city-change', () => { if (!$('wrapped').hidden) updateURL(); });
  $('report').addEventListener('error', event => {
    if (event.target.matches('img.emoji-icon')) { const fallback = event.target.nextElementSibling; if (fallback) fallback.hidden = false; event.target.remove(); }
    else if (event.target.matches('img')) { const message = document.createElement('p'); message.className = 'image-error'; message.textContent = `Image could not be loaded${event.target.alt ? `: ${event.target.alt}` : ''}.`; event.target.replaceWith(message); }
  }, true);
  document.addEventListener('keydown', event => {
    if ($('wrapped').hidden || !$('queue').hidden) return;
    const target = event.target;
    if (target.closest?.('input, select, textarea, [contenteditable="true"], .art-network, .maplillion, .mapartist-city, .gallery-compose, .share-panel, .story-share, .faq, .drop-artworks, .gem-artworks, .reaction-highlights, .emoji-ranking, .combo-list, .format-pictures, .censored-gallery, .gallery, [data-no-slide-keys]')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let next = null;
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') next = index - 1;
    else if (event.key === 'ArrowRight' || event.key === 'PageDown') next = index + 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = currentSlides.length - 1;
    if (next === null) return;
    event.preventDefault();
    if (next >= 0 && next < currentSlides.length) showSlide(next);
  });
  let touch = null;
  $('report').addEventListener('touchstart', event => {
    const ignored = event.target.closest?.('input, select, textarea, button, a, .gallery-compose, .art-network, .mapartist-city, .maplillion, .heat-scroll, .drop-artworks, .gem-artworks, .reaction-highlights, .emoji-ranking, .combo-list, .format-pictures, .censored-gallery, .gallery, .share-panel, .story-share, [role="dialog"], [data-no-slide-keys]');
    touch = event.touches.length === 1 && !ignored ? {x: event.touches[0].clientX, y: event.touches[0].clientY} : null;
  }, {passive: true});
  $('report').addEventListener('touchend', event => {
    if (!touch || event.touches.length || !event.changedTouches.length) { touch = null; return; }
    const dx = event.changedTouches[0].clientX - touch.x, dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) showSlide(index + (dx < 0 ? 1 : -1));
  }, {passive: true});
  $('report').addEventListener('touchcancel', () => { touch = null; }, {passive: true});
  motion.addEventListener?.('change', () => { if (motion.matches) finishCounts(); });

  function initStartSummary() {
    const totalTiles = rows.reduce((sum, row) => sum + (row.width && row.height && Number.isSafeInteger(row.width * row.height) ? row.width * row.height : 0), 0);
    $('start-totals').textContent = `${number(artists.length)} artists · ${number(rows.length)} archive entries · ${number(totalTiles)} Map IDs`;
    $('start-coverage').textContent = `Discord posts & reactions through ${coverage.exportLong} · ${coverage.range} · December partial`;
  }

  try {
    if (typeof window.MAPART_DEFAULT_CSV !== 'string') throw new Error('The archive data is missing.');
    rows = data.parseCSV(window.MAPART_DEFAULT_CSV);
    artists = data.artistNames(rows);
    if (!artists.length) throw new Error('No artist names were found in the archive.');
    snapshot = window.MAPART_DEFAULT_SNAPSHOT || null;
    coverage = computeCoverage();
    populate();
    initStartSummary();
    const params = new URLSearchParams(location.search);
    const requested = params.get('artist');
    const name = requested && artists.find(item => data.artistKey(item) === data.artistKey(requested));
    document.body.classList.add('show-art');
    if (params.get('community') === '1') build(null);
    else if (name) build(name);
    else {
      $('start').hidden = false;
      $('wrapped').hidden = true;
      if (requested) {
        if (data.isUnattributed?.(requested)) $('error').textContent = '“unknown” is a placeholder for unattributed archive entries, not an artist profile. Switch to Community to see those maps, or search for a real artist.';
        else $('error').textContent = 'This artist was not found in the 2026 archive. Check the spelling or switch to Community.';
      }
      document.title = 'Mapartist Wrapped 2026';
    }
  } catch (error) {
    $('error').textContent = error.message || 'The archive could not be read.';
    $('show').disabled = true;
    $('start').hidden = false;
    $('wrapped').hidden = true;
    document.body.classList.add('show-art');
  }
})();
