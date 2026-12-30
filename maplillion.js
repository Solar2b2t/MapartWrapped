(function () {
  'use strict';

  const categories = ['Dithered', 'Slightly Preprocessed', 'Very well Preprocessed', 'One in a tutulalasillion'];
  const normalize = value => typeof value === 'string'
    ? value.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019\u201b\u2032]/g, "'").replace(/[\u201c\u201d\u201f]/g, '"').replace(/\s+/gu, ' ').trim() : '';
  const punctuationKey = value => normalize(value).replace(/\p{P}/gu, '').replace(/\s+/gu, ' ').trim();
  const advanceDepth = (depth, rarity) => rarity === null ? depth : Math.min(100, depth + (10 + 15 * rarity) / 3);
  const depthBlocks = depth => Math.floor(depth * 384 / 100 + 1e-8);
  const attachmentKey = typeof module !== 'undefined' && module.exports
    ? require('./mapartist-data.js').attachmentKey : window.MapartistData.attachmentKey;

  function buildGame(posts, artist, rows, snapshot) {
    const byId = new Map(), attachmentPosts = new Map(), invalidAttachments = new Set();
    for (const post of Array.isArray(snapshot?.posts) ? snapshot.posts : []) {
      if (!post || typeof post.id !== 'string' || !/^\d+$/.test(post.id) || !Array.isArray(post.attachments)) continue;
      const signature = JSON.stringify([post.sent_at, [...new Set(post.attachments)].sort(),
        Array.isArray(post.reactions) ? post.reactions.map(r => JSON.stringify(r)).sort() : post.reactions]);
      if (byId.has(post.id)) {
        if (byId.get(post.id).signature !== signature) {
          byId.get(post.id).invalid = true;
          for (const key of [...byId.get(post.id).attachments, ...post.attachments]) invalidAttachments.add(key);
        }
        continue;
      }
      let count = null;
      if (Array.isArray(post.reactions) && post.reactions.every(r => r && Number.isSafeInteger(r.count) && r.count >= 0)) {
        const sum = post.reactions.reduce((total, r) => total + r.count, 0);
        if (Number.isSafeInteger(sum)) count = sum;
      }
      byId.set(post.id, {id: post.id, signature, count, sent_at: post.sent_at, attachments: post.attachments});
    }
    for (const post of byId.values()) {
      if (post.invalid) continue;
      for (const key of new Set(post.attachments)) {
        if (typeof key !== 'string' || !/^\d+\/\d+$/.test(key)) continue;
        if (!attachmentPosts.has(key)) attachmentPosts.set(key, new Set());
        attachmentPosts.get(key).add(post.id);
      }
    }
    const entries = [], seen = new Set();
    for (const row of Array.isArray(rows) ? rows : []) {
      const key = attachmentKey(row?.url), ids = attachmentPosts.get(key);
      if (!normalize(row?.name) || !key || invalidAttachments.has(key) || !ids || ids.size !== 1 || !Array.isArray(row.artists)) continue;
      const artists = [...new Set(row.artists.map(normalize).filter(Boolean))];
      const signature = JSON.stringify([key, normalize(row.name), artists.slice().sort(), row.width, row.height, normalize(row.type), normalize(row.palette)]);
      if (seen.has(signature)) continue;
      seen.add(signature);
      const entry = {row, artists, post: byId.get(ids.values().next().value)};
      entries.push(entry);
    }
    const selectedIds = new Set((Array.isArray(posts) ? posts : []).filter(p => p && typeof p.id === 'string').map(p => p.id));
    const selected = artist === null ? entries : entries.filter(e => selectedIds.has(e.post.id) && e.artists.includes(normalize(artist)));
    if (!entries.length) return [];
    if (artist !== null && !selected.length) return [];
    const optionPool = artist === null ? entries : selected;
    const uniqueTitles = new Set(optionPool.map(e => normalize(e.row.name))).size;
    const size = e => Number.isSafeInteger(e.row.width) && e.row.width > 0 &&
      Number.isSafeInteger(e.row.height) && e.row.height > 0 && Number.isSafeInteger(e.row.width * e.row.height)
      ? e.row.width * e.row.height : null;
    const monthOf = e => {
      const time = Date.parse(e.post.sent_at);
      return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 7) : null;
    };
    const month = optionPool.map(monthOf).find(Boolean);
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthName = month ? monthNames[Number(month.slice(5, 7)) - 1] : 'an archived month';
    const first = optionPool[0];
    const initial = [...normalize(first.row.name)][0];
    const titleLength = [...normalize(first.row.name)].length;
    const firstType = normalize(first.row.type);
    const firstPalette = normalize(first.row.palette);
    const options = [
      ['carpet', 'Name a flat carpet map', e => normalize(e.row.type) === 'flat' && normalize(e.row.palette) === 'carpetonly'],
      ['staircased', 'Name a staircased map', e => normalize(e.row.type).includes('staircas')],
      ['collab', 'Name a map credited to multiple artists', e => e.artists.length >= 2],
      ['large', 'Name a map with at least 4 map IDs', e => size(e) !== null && size(e) >= 4],
      ['single', 'Name a 1 × 1 map', e => e.row.width === 1 && e.row.height === 1],
      ['fullcolour', 'Name a full-colour map', e => normalize(e.row.palette) === 'fullcolour'],
      ['month', `Name a map posted in ${monthName}`, e => !!month && monthOf(e) === month],
      ['flat', 'Name a flat map', e => normalize(e.row.type) === 'flat'],
      ['largeformat', 'Name a map at least 3 × 3 in size', e => size(e) !== null && e.row.width >= 3 && e.row.height >= 3],
      ['initial', `Name a map whose title starts with “${initial}”`, e => normalize(e.row.name).startsWith(initial)],
      ['solo', 'Name a map credited to one artist', e => e.artists.length === 1],
      ['type', `Name a map with type ${first.row.type}`, e => firstType && firstType !== 'unknown' && normalize(e.row.type) === firstType],
      ['palette', `Name a map with palette ${first.row.palette}`, e => firstPalette && firstPalette !== 'unknown' && normalize(e.row.palette) === firstPalette],
      ['width', `Name a map ${first.row.width} map ID(s) wide`, e => Number.isSafeInteger(first.row.width) && first.row.width > 0 && e.row.width === first.row.width],
      ['height', `Name a map ${first.row.height} map ID(s) tall`, e => Number.isSafeInteger(first.row.height) && first.row.height > 0 && e.row.height === first.row.height],
      ['length', `Name a map whose normalized title has ${titleLength} characters`, e => [...normalize(e.row.name)].length === titleLength]
    ];
    function question(id, prompt, matching) {
      const matchingPosts = new Map(), titles = new Map();
      for (const {row, post} of matching) {
        matchingPosts.set(post.id, post);
        const key = normalize(row.name);
        if (!titles.has(key)) titles.set(key, {key, name: row.name.trim(), posts: new Map()});
        titles.get(key).posts.set(post.id, post);
      }
      const sorted = [...matchingPosts.values()].map(p => p.count).filter(n => n !== null).sort((a, b) => a - b);
      const ranks = new Map();
      for (let i = 0; i < sorted.length;) {
        let end = i + 1;
        while (end < sorted.length && sorted[end] === sorted[i]) end++;
        ranks.set(sorted[i], sorted[0] === sorted[sorted.length - 1] ? null : 1 - ((i + end - 1) / 2) / (sorted.length - 1));
        i = end;
      }
      const items = [...titles.values()].map(({key, name, posts}) => {
        const counts = [...posts.values()].map(p => p.count);
        const rarity = counts.some(n => n === null || ranks.get(n) === null) ? null :
          counts.reduce((sum, n) => sum + ranks.get(n), 0) / counts.length;
        return {key, name, counts, rarity, category: rarity === null ? null : categories[Math.min(3, Math.floor(rarity * 4))]};
      });
      return {id, prompt, items};
    }
    if (artist !== null && uniqueTitles < 12) {
      return Array.from({length: uniqueTitles}, () => question('artist', `Name a map by ${artist}`, selected));
    }
    const questions = [question('artist', artist !== null ? `Name a map by ${artist}` : 'Name a map in the archive', optionPool)];
    const seenPrompts = new Set([questions[0].prompt]);
    for (const [id, prompt, predicate] of options) {
      if (seenPrompts.has(prompt)) continue;
      const matching = optionPool.filter(predicate);
      if (matching.length) { questions.push(question(id, prompt, matching)); seenPrompts.add(prompt); }
      if (questions.length === 12) break;
    }
    return questions.length === 12 ? questions : [];
  }

  function suggestionKey(value) {
    return punctuationKey(value).replace(/^(?:the|an|a)\s+/u, '').trim();
  }

  function editDistance(a, b) {
    let row = Uint16Array.from({length: b.length + 1}, (_, i) => i);
    let next = new Uint16Array(b.length + 1);
    for (let i = 0; i < a.length; i++) {
      next[0] = i + 1;
      for (let j = 0; j < b.length; j++) {
        next[j + 1] = Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (a[i] === b[j] ? 0 : 1));
      }
      const previous = row; row = next; next = previous;
    }
    return row[b.length];
  }

  function suggestAnswer(question, answer) {
    const query = suggestionKey(answer);
    if (query.length < 4 || query.length > 100) return null;
    const limit = Math.min(3, Math.floor(query.length / 5));
    let best = null, bestScore = Infinity, tied = false;
    for (const item of question.items) {
      const candidate = suggestionKey(item.key);
      if (!candidate || candidate.length > 100) continue;
      let score;
      if (candidate === query) score = 0;
      else if (candidate.includes(query) || (candidate.length >= 4 && query.includes(candidate))) score = 1;
      else {
        if (!limit || Math.abs(candidate.length - query.length) > limit) continue;
        const distance = editDistance(query, candidate);
        if (distance > limit) continue;
        score = 2 + distance;
      }
      if (score < bestScore) { best = item; bestScore = score; tied = false; }
      else if (score === bestScore) tied = true;
    }
    return tied ? null : best;
  }

  function createGame(questions) {
    return {questions, history: [], round: 0, limit: questions.length, depth: 0};
  }

  function playTurn(game, answer) {
    if (game.round >= game.limit) return {status: 'finished'};
    if (answer === null) {
      game.round++;
      const outcome = {status: 'skipped'};
      game.history.push(outcome);
      return outcome;
    }
    const key = normalize(answer);
    if (!key) return {status: 'empty'};
    const items = game.questions[game.round].items;
    let item = items.find(candidate => candidate.key === key);
    if (!item) {
      const loose = punctuationKey(answer);
      const matches = loose ? items.filter(candidate => punctuationKey(candidate.key) === loose) : [];
      if (matches.length === 1) item = matches[0];
    }
    if (!item) return {status: 'unknown'};
    if (game.history.some(turn => turn.status === 'correct' && turn.item.key === item.key)) return {status: 'used'};
    const previousDepth = game.depth;
    game.round++;
    game.depth = advanceDepth(game.depth, item.rarity);
    const outcome = {status: 'correct', item, descent: depthBlocks(game.depth) - depthBlocks(previousDepth)};
    game.history.push(outcome);
    return outcome;
  }

  function resultStats(history) {
    const correct = history.filter(turn => turn.status === 'correct');
    const timed = correct.filter(turn => Number.isFinite(turn.timeMs));
    const fastestTenth = timed.length ? Math.min(...timed.map(turn => Math.round(turn.timeMs / 100))) : null;
    const ranked = correct.filter(turn => turn.item.rarity !== null);
    const bestRarity = ranked.length ? Math.max(...ranked.map(turn => turn.item.rarity)) : null;
    return {
      fastestTenth,
      fastest: fastestTenth === null ? [] : timed.filter(turn => Math.round(turn.timeMs / 100) === fastestTenth),
      best: bestRarity === null ? [] : ranked.filter(turn => turn.item.rarity === bestRarity)
    };
  }

  function shareResult(game, url) {
    const squares = ['⬜', '🟦', '🟥', '🟧'];
    const results = game.history.map(turn => turn.status === 'correct' && turn.item.category
      ? squares[categories.indexOf(turn.item.category)] : '⬛').join('');
    return `Mapillion\n${depthBlocks(game.depth)} blocks\n${results}\n${url}`;
  }

  function mount({root, artist, posts, rows, snapshot}) {
    const questions = buildGame(posts, artist, rows, snapshot);
    let game = createGame(questions), destroyed = false, generation = 0;
    const shell = document.createElement('section');
    shell.className = 'maplillion';
    shell.setAttribute('aria-label', 'Mapillion game');
    shell.innerHTML = `<div class="ml-world"></div>
      <div class="maplillion-hud">
        <div class="maplillion-top"><p class="maplillion-progress"></p><span class="maplillion-timer" role="timer" aria-label="Time remaining">25s</span><button type="button" class="maplillion-fullscreen">Fullscreen</button></div>
        <p class="maplillion-fullscreen-status" role="status" hidden></p>
        <div class="maplillion-brand"><h3>Mapillion</h3><p class="maplillion-splash">Render by P529 <img src="assets/emoji/658738551944380441.png" alt=":mapart_soul:"></p></div>
        <h3 class="maplillion-prompt" hidden></h3>
        <p class="maplillion-live" role="status" aria-live="polite"></p>
        <div class="maplillion-bottom">
          <p class="maplillion-howto">Name a map matching the prompt. Less-reacted posts go deeper. 25 seconds per round; press Enter to submit (suggestions may need a second Enter).</p>
          <div class="maplillion-result" role="status" aria-live="polite"></div>
          <button type="button" class="maplillion-start">Start</button>
          <form class="maplillion-form" hidden><label>Map name<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="maplillion-actions"><button type="submit">Submit</button><button type="button" class="maplillion-skip">Skip round</button></div></form>
          <button type="button" class="maplillion-next" hidden>Next round</button>
        </div>
        <button type="button" class="maplillion-sound" aria-pressed="true" aria-label="Game sound">Sound on</button>
        <div class="maplillion-info">
          <button type="button" class="maplillion-info-button" aria-label="About the game" aria-expanded="false" aria-controls="maplillion-info-body">i</button>
          <div id="maplillion-info-body" class="maplillion-info-body" hidden><p>Fewer reactions among matching posts with known counts mean a deeper descent. Equal counts share a rank; titles in multiple posts use their average rank. Missing or uniform counts have no rarity estimate.</p><p>Drag or use arrow keys to pan, use the zoom buttons or scroll to zoom, and double-click or press 0 to reset the camera.</p><p>Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</p></div>
        </div>
        <section class="maplillion-final" hidden aria-label="Mapillion results"><button type="button" class="maplillion-final-fullscreen" hidden>Exit fullscreen</button><div class="maplillion-final-inner">
          <h3>Mapillion</h3><p class="maplillion-final-depth"></p>
          <p class="maplillion-final-fastest"></p><p class="maplillion-final-best"></p>
          <label>Share your result<textarea class="maplillion-share-text" readonly rows="4"></textarea></label>
          <div class="maplillion-final-actions"><button type="button" class="maplillion-copy">Copy result</button><button type="button" class="maplillion-replay">Play again</button></div>
          <p class="maplillion-copy-status" role="status"></p>
        </div></section>
      </div>`;
    root.replaceChildren(shell);
    const $ = selector => shell.querySelector(selector);
    const world = window.MaplillionWorld.mount($('.ml-world'));
    const input = $('input'), form = $('form'), result = $('.maplillion-result');
    const next = $('.maplillion-next'), full = $('.maplillion-fullscreen');
    const timer = $('.maplillion-timer'), infoButton = $('.maplillion-info-button'), infoBody = $('.maplillion-info-body');
    const worldNode = $('.ml-world .ml-world');
    let remaining = 25000, deadline = 0, timerId = 0, inView = false, roundActive = false, pendingSuggestion = null;
    let splashIndex = 0;
    const splashTimer = setInterval(() => {
      splashIndex = 1 - splashIndex;
      $('.maplillion-splash').innerHTML = splashIndex ? 'Mapart Wrapped 2026' : 'Render by P529 <img src="assets/emoji/658738551944380441.png" alt=":mapart_soul:">';
    }, 5000);
    function syncTimer() {
      clearTimeout(timerId);
      if (deadline) remaining = Math.max(0, deadline - performance.now());
      deadline = 0;
      timer.hidden = !roundActive;
      if (!roundActive) return;
      if (remaining <= 0) {
        roundActive = false;
        timer.hidden = true;
        const outcome = playTurn(game, null);
        if (outcome.status === 'skipped') {
          outcome.status = 'timeout';
          world.setGlow(null);
          form.hidden = true;
          finishTurn(outcome);
        }
        return;
      }
      const seconds = Math.ceil(remaining / 1000);
      timer.textContent = seconds <= 5 ? `${seconds}s left` : `${seconds}s`;
      timer.setAttribute('aria-label', seconds <= 5 ? `${seconds} seconds left` : `${seconds} seconds remaining`);
      timer.dataset.urgent = String(seconds <= 5);
      if (inView && !document.hidden && worldNode.dataset.ready === 'true') {
        deadline = performance.now() + remaining;
        timerId = setTimeout(syncTimer, Math.min(200, remaining));
      }
    }
    function stopTimer() {
      roundActive = false;
      syncTimer();
    }
    function timeExpired() {
      if (deadline && performance.now() >= deadline) { syncTimer(); return true; }
      return false;
    }
    function message(title, detail) {
      const strong = document.createElement('strong'), span = document.createElement('span');
      delete result.dataset.category;
      delete result.dataset.suggestion;
      result.hidden = false;
      strong.textContent = title; span.textContent = detail; result.replaceChildren(strong, span);
    }
    function progress() {
      const round = form.hidden && game.round ? game.round : Math.min(game.round + 1, game.limit);
      const visibleDepth = Number(worldNode.dataset.depthBlocks) || 0;
      $('.maplillion-progress').textContent = `Round ${round}/${game.limit} · ${visibleDepth} blocks`;
    }
    function setBackgroundInert(inert) {
      for (const selector of ['.ml-world', '.maplillion-top', '.maplillion-brand', '.maplillion-prompt', '.maplillion-bottom', '.maplillion-sound', '.maplillion-info']) {
        const node = $(selector);
        if (!node) continue;
        node.inert = inert;
        if (inert) node.setAttribute('inert', '');
        else node.removeAttribute('inert');
      }
    }
    function showRound() {
      pendingSuggestion = null;
      next.hidden = true;
      if (game.round >= game.limit) {
        if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
        shell.classList.remove('maplillion-expanded');
        syncFullscreen();
        delete shell.dataset.zone;
        $('.maplillion-prompt').hidden = true;
        form.hidden = true;
        const stats = resultStats(game.history);
        $('.maplillion-final-depth').textContent = `${depthBlocks(game.depth)} blocks deep`;
        $('.maplillion-final-fastest').textContent = stats.fastest.length ? `Fastest · ${(stats.fastestTenth / 10).toFixed(1)}s · ${[...new Set(stats.fastest.map(turn => turn.item.name))].join(', ')}` : 'Fastest · No answer';
        $('.maplillion-final-best').textContent = stats.best.length ? `Best · ${stats.best[0].item.category} · ${[...new Set(stats.best.map(turn => turn.item.name))].join(', ')}` : 'Best · No ranked answer';
        const url = new URL(location.href); url.search = ''; url.hash = '';
        $('.maplillion-share-text').value = shareResult(game, url.href);
        $('.maplillion-copy-status').textContent = '';
        setBackgroundInert(true);
        $('.maplillion-final').hidden = false;
        $('.maplillion-copy').focus();
      } else {
        delete shell.dataset.zone;
        setBackgroundInert(false);
        $('.maplillion-prompt').textContent = game.questions[game.round].prompt;
        $('.maplillion-prompt').hidden = false;
        $('.maplillion-live').textContent = `Round ${game.round + 1} of ${game.limit}. ${game.questions[game.round].prompt}`;
        form.hidden = false; input.value = '';
        result.hidden = true;
        input.focus();
        remaining = 25000;
        roundActive = true;
        syncTimer();
      }
      progress();
    }
    function finishTurn(outcome) {
      if (destroyed) return;
      $('.maplillion-prompt').hidden = true;
      if (outcome.status === 'correct') {
        const item = outcome.item;
        message(`${item.name} — ${item.category || 'Rarity unavailable'}`, `${item.counts.map(n => n === null ? 'unknown' : n).join(', ')} reactions${item.counts.length > 1 ? ' across posts' : ''} · ${item.rarity === null ? 'No depth scored without a rarity estimate' : `+${outcome.descent} blocks`}`);
        if (item.category) result.dataset.category = String(categories.indexOf(item.category));
      } else message(outcome.status === 'timeout' ? 'Time’s up' : 'Round skipped', 'No depth gained.');
      progress();
      next.textContent = game.round >= game.limit ? 'See result' : 'Next round';
      next.hidden = false; next.focus();
    }
    function submit(event) {
      event.preventDefault();
      if (!roundActive || timeExpired()) return;
      const answer = pendingSuggestion && pendingSuggestion.input === input.value ? pendingSuggestion.name : input.value;
      pendingSuggestion = null;
      const outcome = playTurn(game, answer);
      if (outcome.status === 'empty') { message('Enter a map name', 'Type a name, then submit.'); return; }
      if (outcome.status === 'used') { message('Already used', 'Choose a different map.'); return; }
      if (outcome.status === 'unknown') {
        const suggestion = suggestAnswer(game.questions[game.round], input.value);
        if (suggestion && game.history.some(turn => turn.status === 'correct' && turn.item.key === suggestion.key)) {
          message('Already used', 'Choose a different map.');
        } else if (suggestion) {
          pendingSuggestion = {input: input.value, name: suggestion.name};
          message(`“${input.value}” → “${suggestion.name}”`, 'Press Enter again to confirm, or edit your answer.');
          result.dataset.suggestion = 'true';
        } else message('No unique match found', 'Type more of the name, try another answer, or skip this round.');
        return;
      }
      if (outcome.status !== 'correct') return;
      stopTimer();
      outcome.timeMs = 25000 - remaining;
      form.hidden = true;
      $('.maplillion-prompt').hidden = true;
      const current = generation;
      if (outcome.item.category) shell.dataset.zone = String(categories.indexOf(outcome.item.category));
      else delete shell.dataset.zone;
      message('Descending…', 'Your result appears when the descent finishes.');
      Promise.resolve(world.setDepth(game.depth, outcome.item.category)).then(() => {
        if (current === generation) finishTurn(outcome);
      }).catch(() => {
        if (current === generation && !destroyed) message('World unavailable', 'Reload the page to try again.');
      });
    }
    function skip() {
      if (!roundActive || timeExpired()) return;
      const outcome = playTurn(game, null);
      if (outcome.status !== 'skipped') return;
      stopTimer();
      world.setGlow(null);
      delete shell.dataset.zone;
      form.hidden = true; finishTurn(outcome);
    }
    function reset() {
      generation++; game = createGame(questions);
      delete shell.dataset.zone;
      setBackgroundInert(false);
      $('.maplillion-final').hidden = true;
      world.setDepth(0); showRound();
    }
    function syncViewport() {
      const viewport = window.visualViewport;
      if (viewport && (document.fullscreenElement === shell || shell.classList.contains('maplillion-expanded'))) {
        shell.style.top = `${viewport.offsetTop}px`;
        shell.style.height = `${viewport.height}px`;
      } else {
        shell.style.removeProperty('top');
        shell.style.removeProperty('height');
      }
    }
    let wasFullscreen = false;
    function syncFullscreen() {
      const expanded = document.fullscreenElement === shell || shell.classList.contains('maplillion-expanded');
      syncViewport();
      full.textContent = expanded ? 'Exit fullscreen' : 'Fullscreen';
      full.setAttribute('aria-pressed', String(expanded));
      $('.maplillion-final-fullscreen').hidden = !expanded;
      if (expanded && !wasFullscreen) wasFullscreen = true;
      else if (!expanded && wasFullscreen) {
        wasFullscreen = false;
        requestAnimationFrame(() => {
          if (destroyed || document.fullscreenElement === shell || shell.classList.contains('maplillion-expanded')) return;
          const target = $('.maplillion-final').hidden ? full : $('.maplillion-copy');
          target?.focus();
        });
      }
    }
    async function toggleFullscreen() {
      const status = $('.maplillion-fullscreen-status');
      status.hidden = true;
      if (document.fullscreenElement === shell) {
        try { await document.exitFullscreen(); }
        catch {
          status.textContent = 'Could not exit fullscreen. Use your browser controls.';
          status.hidden = false;
          $('.maplillion-copy-status').textContent = status.textContent;
        }
      } else if (shell.classList.contains('maplillion-expanded')) shell.classList.remove('maplillion-expanded');
      else {
        try { if (!shell.requestFullscreen) throw new Error('Unavailable'); await shell.requestFullscreen(); }
        catch { if (!destroyed) shell.classList.add('maplillion-expanded'); }
      }
      if (!destroyed) syncFullscreen();
    }
    function onKey(event) {
      if (event.key === 'Escape' && !infoBody.hidden) {
        event.preventDefault(); event.stopImmediatePropagation();
        infoBody.hidden = true; infoButton.setAttribute('aria-expanded', 'false'); infoButton.focus();
        return;
      }
      if (event.key === 'Escape' && (shell.classList.contains('maplillion-expanded') || document.fullscreenElement === shell)) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
        else shell.classList.remove('maplillion-expanded');
        syncFullscreen(); ($('.maplillion-final').hidden ? full : $('.maplillion-copy')).focus();
      }
    }
    const onShellKey = event => {
      if (event.key === 'Tab' && (document.fullscreenElement === shell || shell.classList.contains('maplillion-expanded'))) {
        const focusables = [...shell.querySelectorAll('button, input, textarea, select, a[href], [tabindex]')]
          .filter(el => !el.disabled && !el.hidden && !el.closest('[hidden]') && !el.closest('[inert]') && el.tabIndex >= 0 && el.getClientRects().length);
        if (focusables.length) {
          const first = focusables[0], last = focusables[focusables.length - 1];
          const current = document.activeElement;
          if (event.shiftKey && (current === first || !shell.contains(current))) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && (current === last || !shell.contains(current))) { event.preventDefault(); first.focus(); }
        }
      }
      event.stopPropagation();
    };
    $('.maplillion-start').addEventListener('click', () => {
      shell.classList.add('is-playing');
      shell.scrollIntoView({block: 'start', behavior: 'auto'});
      $('.maplillion-start').hidden = true;
      $('.maplillion-brand').hidden = true;
      $('.maplillion-howto').hidden = true;
      clearInterval(splashTimer);
      world.setSound($('.maplillion-sound').getAttribute('aria-pressed') === 'true');
      world.load?.();
      showRound();
    });
    $('.maplillion-replay').addEventListener('click', reset);
    $('.maplillion-copy').addEventListener('click', async () => {
      const text = $('.maplillion-share-text');
      try {
        if (!navigator.clipboard || !window.isSecureContext) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(text.value);
        $('.maplillion-copy-status').textContent = 'Copied!';
      } catch {
        text.focus(); text.select();
        $('.maplillion-copy-status').textContent = 'Select and copy your result above.';
      }
    });
    input.addEventListener('input', () => {
      if (pendingSuggestion) { pendingSuggestion = null; result.hidden = true; }
    });
    form.addEventListener('submit', submit);
    $('.maplillion-skip').addEventListener('click', skip);
    next.addEventListener('click', showRound);
    full.addEventListener('click', toggleFullscreen);
    $('.maplillion-final-fullscreen').addEventListener('click', toggleFullscreen);
    $('.maplillion-sound').addEventListener('click', event => {
      const enabled = event.currentTarget.getAttribute('aria-pressed') !== 'true';
      event.currentTarget.setAttribute('aria-pressed', String(enabled));
      event.currentTarget.textContent = enabled ? 'Sound on' : 'Sound off';
      world.setSound(enabled);
    });
    infoButton.addEventListener('click', () => {
      infoBody.hidden = !infoBody.hidden;
      infoButton.setAttribute('aria-expanded', String(!infoBody.hidden));
    });
    shell.addEventListener('keydown', onShellKey);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('visibilitychange', syncTimer);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    const depthObserver = new MutationObserver(records => {
      if (records.some(record => record.attributeName === 'data-depth-blocks')) progress();
      if (records.some(record => record.attributeName === 'data-ready')) syncTimer();
    });
    depthObserver.observe(worldNode, {attributes: true, attributeFilter: ['data-depth-blocks', 'data-ready']});
    const viewObserver = new IntersectionObserver(entries => {
      inView = entries.some(entry => entry.isIntersecting);
      syncTimer();
    });
    viewObserver.observe(shell);
    syncFullscreen(); progress(); syncTimer();
    if (!questions.length) {
      form.hidden = true;
      $('.maplillion-prompt').textContent = 'Mapillion unavailable';
      $('.maplillion-start').hidden = true;
      $('.maplillion-howto').hidden = true;
      $('.maplillion-prompt').hidden = false;
      if (artist !== null) {
        message('No linked archive posts available', 'No linked archive posts are available to build a Mapillion game yet.');
        $('.maplillion-live').textContent = 'No linked archive posts are available to build a Mapillion game yet.';
      } else {
        message('Not enough archive data', 'Twelve different answerable questions could not be built from the matched archive.');
        $('.maplillion-live').textContent = 'Not enough archive data to build a Mapillion game.';
      }
    } else {
      $('.maplillion-prompt').textContent = questions[0].prompt;
      result.hidden = true;
    }
    function hide() {
      inView = false;
      syncTimer();
      if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
      shell.classList.remove('maplillion-expanded'); syncFullscreen();
    }
    return {hide, destroy() {
      destroyed = true;
      generation++;
      clearInterval(splashTimer);
      stopTimer(); hide(); world.destroy();
      depthObserver.disconnect(); viewObserver.disconnect();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('visibilitychange', syncTimer);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
      shell.remove();
    }};
  }
  const api = {normalize, buildGame, categories, advanceDepth, depthBlocks, createGame, playTurn, suggestAnswer, resultStats, shareResult};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.Maplillion = {mount};
})();
