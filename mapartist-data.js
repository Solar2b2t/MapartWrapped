(function (root) {
  'use strict';
  function parseRows(text, looseQuotes = false) {
    const rows = [], row = [];
    let field = '', quoted = false, afterQuote = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') { quoted = false; afterQuote = true; }
        else field += ch;
      } else if (ch === '"' && field === '' && !afterQuote) quoted = true;
      else if (ch === ',' || ch === '\n' || ch === '\r') {
        row.push(field); field = ''; afterQuote = false;
        if (ch !== ',') {
          if (ch === '\r' && text[i + 1] === '\n') i++;
          if (row.some(value => value !== '')) rows.push(row.slice());
          row.length = 0;
        }
      } else if (afterQuote || (ch === '"' && !looseQuotes)) throw new Error('Invalid CSV quoting.');
      else field += ch;
    }
    if (quoted) throw new Error('Unclosed quoted CSV field.');
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  function parseCSV(text) {
    const rows = parseRows(text);
    if (!rows.length) throw new Error('The CSV file is empty.');
    const header = rows.shift().map(value => value.trim().toLowerCase());
    const required = ['name', 'artist', 'width', 'height', 'type', 'palette', 'image_url'];
    if (required.some(name => !header.includes(name))) throw new Error('CSV must contain name, artist, width, height, type, palette, and image_url.');
    const indexes = Object.fromEntries(required.map(name => [name, header.indexOf(name)]));
    return rows.map(values => {
      if (values.length === 1 && values[0].includes(',')) {
        const nested = parseRows(values[0], true);
        if (nested.length === 1 && nested[0].length >= required.length) values = nested[0];
      }
      if (header.length === required.length && required.every((key, i) => header[i] === key) &&
          values.length > required.length && !/^\d+$/.test(values[2].trim())) {
        const candidates = [values.length - 5, values.length - 6].filter(i =>
          i >= 3 && values[i - 1].trim() &&
          /^\d+$/.test(values[i].trim()) && Number.isSafeInteger(Number(values[i])) && Number(values[i]) > 0 &&
          /^\d+$/.test(values[i + 1].trim()) && Number.isSafeInteger(Number(values[i + 1])) && Number(values[i + 1]) > 0 &&
          ['FLAT', 'STAIRCASED', 'DUALLAYERED', 'SEMISTAIRCASED', 'UNKNOWN'].includes(values[i + 2].trim()) &&
          ['CARPETONLY', 'FULLCOLOUR', 'GREYSCALE', 'TWOCOLOUR', 'UNKNOWN'].includes(values[i + 3].trim()) &&
          (!values[i + 4].trim() || /^https?:\/\//i.test(values[i + 4].trim())) &&
          (i + 5 === values.length || /^\d+$/.test(values[i + 5].trim())));
        if (candidates.length === 1) {
          const i = candidates[0];
          values = [values.slice(0, i - 1).join(','), ...values.slice(i - 1)];
        }
      }
      const get = key => (values[indexes[key]] || '').trim();
      const width = Number(get('width')), height = Number(get('height'));
      return {
        name: get('name') || 'Untitled',
        artists: rawArtistNames([{artists: get('artist').split(',').map(name => name.trim()).filter(Boolean)}]),
        width: Number.isSafeInteger(width) && width > 0 ? width : null,
        height: Number.isSafeInteger(height) && height > 0 ? height : null,
        type: get('type') || 'UNKNOWN', palette: get('palette') || 'UNKNOWN', url: get('image_url')
      };
    });
  }
  const artistKey = name => String(name || '').trim().toLowerCase();
  // "unknown" is a missing-credit placeholder, not a real artist.
  const isUnattributed = name => typeof name === 'string' && artistKey(name) === 'unknown';
  function rawArtistNames(rows) {
    const names = new Map();
    for (const row of rows) for (const name of row.artists) {
      const key = artistKey(name);
      if (!names.has(key)) names.set(key, name);
    }
    return [...names.values()];
  }
  function artistNames(rows) {
    const names = new Map();
    for (const name of rawArtistNames(rows)) {
      if (isUnattributed(name)) continue;
      names.set(artistKey(name), name);
    }
    return [...names.values()];
  }
  function attachmentKey(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname)) return null;
      const match = url.pathname.match(/^\/attachments\/(\d+)\/(\d+)(?:\/|$)/);
      return match ? `${match[1]}/${match[2]}` : null;
    } catch {
      return null;
    }
  }
  const counts = values => {
    const map = new Map();
    for (const value of values) map.set(value, (map.get(value) || 0) + 1);
    return [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  function summarize(rows, artist) {
    const key = artist === null ? null : artistKey(artist);
    const names = new Map(artistNames(rows).map(name => [artistKey(name), name]));
    const uniqueArtists = row => [...new Set(row.artists.map(artistKey).filter(name => name !== 'unknown'))];
    const works = key === null ? rows : rows.filter(row => row.artists.some(name => artistKey(name) === key));
    const sized = works.filter(row => row.width && row.height && Number.isSafeInteger(row.width * row.height));
    const sizes = sized.map(row => row.width * row.height).sort((a, b) => a - b);
    const totalTiles = sizes.reduce((sum, value) => sum + value, 0);
    const solo = works.filter(row => uniqueArtists(row).length === 1).length;
    const collaborative = works.filter(row => uniqueArtists(row).length > 1).length;
    const unattributed = works.filter(row => uniqueArtists(row).length === 0).length;
    const partners = key === null
      ? counts(works.flatMap(row => {
          const artists = uniqueArtists(row).sort(), pairs = [];
          for (let i = 0; i < artists.length; i++) {
            for (let j = i + 1; j < artists.length; j++) pairs.push(JSON.stringify([artists[i], artists[j]]));
          }
          return pairs;
        })).map(([pair, count]) => [JSON.parse(pair).map(name => names.get(name)).join(' & '), count])
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      : counts(works.flatMap(row => uniqueArtists(row).filter(name => name !== key).map(name => names.get(name))));
    const biggestSize = sizes[sizes.length - 1];
    const biggest = sized.filter(row => row.width * row.height === biggestSize);
    const median = sizes.length ? (sizes[Math.floor((sizes.length - 1) / 2)] + sizes[Math.floor(sizes.length / 2)]) / 2 : null;
    return { works, sized, totalTiles, median, average: sizes.length ? totalTiles / sizes.length : null, solo, collaborative, unattributed, partners, biggest,
      formats: counts(sized.map(row => `${row.width} × ${row.height}`)),
      shapes: counts(sized.map(row => row.width === row.height ? 'Square' : row.width > row.height ? 'Landscape' : 'Portrait')),
      types: counts(works.map(row => row.type)), palettes: counts(works.map(row => row.palette)),
      largestTeam: works.length ? Math.max(...works.map(row => uniqueArtists(row).length)) : 0 };
  }
  function joinArchive(rows, snapshot, artist) {
    if (!snapshot || !Number.isInteger(snapshot.year) || snapshot.year < 2015 || snapshot.year > 9998 ||
        typeof snapshot.exported_at !== 'string' || !Number.isFinite(Date.parse(snapshot.exported_at)) ||
        !Array.isArray(snapshot.posts)) throw new Error('Invalid Discord snapshot.');
    const index = new Map(), posts = new Map();
    const start = Date.UTC(snapshot.year, 0, 1), end = Date.UTC(snapshot.year + 1, 0, 1);
    for (const post of snapshot.posts) {
      if (!post || !['id', 'guild_id', 'channel_id', 'sent_at', 'observed_at'].every(key => typeof post[key] === 'string') ||
          !/^\d+$/.test(post.id) || !/^\d+$/.test(post.guild_id) || !/^\d+$/.test(post.channel_id) ||
          !Number.isFinite(Date.parse(post.sent_at)) || !Number.isFinite(Date.parse(post.observed_at)) ||
          !Array.isArray(post.attachments) || !Array.isArray(post.reactions) || posts.has(post.id)) {
        throw new Error('Invalid Discord snapshot post.');
      }
      const time = Date.parse(post.sent_at);
      if (time < start || time >= end) throw new Error('A post falls outside the snapshot year.');
      const seen = new Set();
      for (const reaction of post.reactions) {
        if (!reaction || typeof reaction.emoji_key !== 'string' || !reaction.emoji_key ||
            (reaction.name !== null && typeof reaction.name !== 'string') ||
            (reaction.discord_id !== null && (typeof reaction.discord_id !== 'string' || !/^\d+$/.test(reaction.discord_id))) ||
            !Number.isSafeInteger(reaction.count) || reaction.count < 0 || seen.has(reaction.emoji_key)) {
          throw new Error('Invalid Discord snapshot reaction.');
        }
        seen.add(reaction.emoji_key);
      }
      posts.set(post.id, post);
      for (const key of post.attachments) {
        if (typeof key !== 'string' || !/^\d+\/\d+$/.test(key)) throw new Error('Invalid Discord attachment reference.');
        if (!index.has(key)) index.set(key, new Set());
        index.get(key).add(post.id);
      }
    }
    const key = artist === null ? null : artistKey(artist);
    const works = key === null ? rows : rows.filter(row => row.artists.some(name => artistKey(name) === key)), selected = new Map();
    if (key === null) {
      for (const [id, post] of posts) selected.set(id, {...post, works: [], totalReactions: 0});
    }
    let ambiguousWorks = 0, matchedWorks = 0;
    for (const work of works) {
      const candidates = index.get(attachmentKey(work.url));
      if (!candidates) continue;
      if (candidates.size !== 1) { ambiguousWorks++; continue; }
      const id = candidates.values().next().value;
      if (!selected.has(id)) selected.set(id, {...posts.get(id), works: [], totalReactions: 0});
      selected.get(id).works.push(work);
      matchedWorks++;
    }
    const monthly = Array.from({length: 12}, (_, i) => [['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i], 0]);
    const monthlyWorks = monthly.map(([name]) => [name, 0]), daily = new Map(), emojiTotals = new Map();
    let totalReactions = 0;
    for (const post of selected.values()) {
      const date = new Date(post.sent_at), month = date.getUTCMonth(), day = date.toISOString().slice(0, 10);
      monthly[month][1]++;
      monthlyWorks[month][1] += post.works.length;
      daily.set(day, (daily.get(day) || 0) + 1);
      for (const reaction of post.reactions) {
        post.totalReactions += reaction.count;
        const existing = emojiTotals.get(reaction.emoji_key);
        if (existing) existing.count += reaction.count;
        else emojiTotals.set(reaction.emoji_key, {...reaction, name: reaction.name || 'unknown'});
      }
      totalReactions += post.totalReactions;
    }
    const emojis = [...emojiTotals.values()].filter(emoji => emoji.count > 0)
      .sort((a, b) => b.count - a.count || a.emoji_key.localeCompare(b.emoji_key));
    const rarest = emojis.length ? emojis.filter(emoji => emoji.count === emojis[emojis.length - 1].count) : [];
    const matchedPosts = [...selected.values()];
    const topPosts = totalReactions ? [...matchedPosts].sort((a, b) => b.totalReactions - a.totalReactions || a.id.localeCompare(b.id)) : [];
    return {posts: matchedPosts, matchedWorks, totalWorks: works.length, ambiguousWorks, monthly, monthlyWorks,
      days: [...daily].sort((a, b) => a[0].localeCompare(b[0])), totalReactions, topPosts, emojis, rarest};
  }
  const api = {parseCSV, artistKey, isUnattributed, rawArtistNames, artistNames, attachmentKey, summarize, joinArchive};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MapartistData = api;
})(globalThis);
