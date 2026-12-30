(function (root) {
  'use strict';
  const data = typeof module !== 'undefined' && module.exports ? require('./mapartist-data.js') : root.MapartistData;
  const areaOf = work => Number.isSafeInteger(work.width) && work.width > 0 &&
    Number.isSafeInteger(work.height) && work.height > 0 && Number.isSafeInteger(work.width * work.height)
    ? BigInt(work.width) * BigInt(work.height) : null;
  const displayNumber = value => typeof value === 'bigint' && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value;

  function reactionCombos(posts) {
    const pairs = new Map(), seenPosts = new Set();
    for (const post of posts) {
      const id = post.id == null ? post : post.id;
      if (seenPosts.has(id)) continue;
      seenPosts.add(id);
      const emojis = new Map();
      for (const reaction of post.reactions) {
        if (reaction.count > 0 && !emojis.has(reaction.emoji_key)) emojis.set(reaction.emoji_key, reaction);
      }
      const keys = [...emojis.keys()].sort();
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
        const key = JSON.stringify([keys[i], keys[j]]);
        if (!pairs.has(key)) pairs.set(key, {emojis: [emojis.get(keys[i]), emojis.get(keys[j])], posts: 0});
        pairs.get(key).posts++;
      }
    }
    const results = [...pairs.values()];
    const max = results.reduce((value, pair) => Math.max(value, pair.posts), 0);
    return results.filter(pair => pair.posts === max);
  }

  function biggestDrops(posts) {
    let excluded = 0, max = 0n, drops = [];
    for (const post of posts) {
      let area = 0n, valid = true;
      for (const work of post.works) {
        const size = areaOf(work);
        if (size === null) { valid = false; break; }
        area += size;
      }
      if (!valid) { excluded++; continue; }
      if (area > max) { max = area; drops = []; }
      if (area === max) drops.push({post, area: displayNumber(area)});
    }
    return {drops, excluded};
  }

  function leastReactedPosts(posts) {
    const seen = new Set();
    let minimum = Infinity, result = [];
    for (const post of posts) {
      if (!post.works || !post.works.length || !Number.isInteger(post.totalReactions) || post.totalReactions < 0) continue;
      const id = post.id == null ? post : post.id;
      if (seen.has(id)) continue;
      seen.add(id);
      if (post.totalReactions < minimum) { minimum = post.totalReactions; result = []; }
      if (post.totalReactions === minimum) result.push(post);
    }
    return result.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  function longestStreak(record) {
    const days = new Set();
    for (const post of record.posts.values()) {
      const time = Date.parse(post.sent_at);
      if (Number.isFinite(time)) days.add(Math.floor(time / 86400000));
    }
    let best = 0, current = 0, previous;
    for (const day of [...days].sort((a, b) => a - b)) {
      current = day === previous + 1 ? current + 1 : 1;
      best = Math.max(best, current);
      previous = day;
    }
    return best;
  }

  function collectArtists(rows, snapshot) {
    const artists = new Map(), index = new Map();
    if (snapshot) for (const post of snapshot.posts) {
      for (const attachment of post.attachments) {
        if (!index.has(attachment)) index.set(attachment, new Map());
        index.get(attachment).set(post.id, post);
      }
    }
    for (const row of rows) {
      const size = areaOf(row);
      const candidates = snapshot && index.get(data.attachmentKey(row.url));
      const post = candidates && candidates.size === 1 ? candidates.values().next().value : null;
      const names = new Map();
      for (const name of row.artists) {
        const key = data.artistKey(name);
        if (data.isUnattributed(name)) continue;
        if (!names.has(key)) names.set(key, name);
      }
      for (const [key, name] of names) {
        if (!artists.has(key)) artists.set(key, {name, entries: 0, area: null, posts: new Map()});
        const record = artists.get(key);
        record.entries++;
        if (size !== null) record.area = (record.area === null ? 0n : record.area) + size;
        if (post) record.posts.set(post.id, post);
      }
    }
    return artists;
  }

  function reactionTotal(record) {
    let total = 0n;
    for (const post of record.posts.values()) for (const reaction of post.reactions) total += BigInt(reaction.count);
    return total;
  }

  function rankArtists(rows, snapshot, artist) {
    const artists = collectArtists(rows, snapshot);
    const target = artists.get(data.artistKey(artist));
    const rank = values => {
      const value = values.get(data.artistKey(artist));
      if (value === undefined) return null;
      let greater = 0, tied = 0;
      for (const other of values.values()) {
        if (other > value) greater++;
        if (other === value) tied++;
      }
      // Competition rank; ties share a rank and are counted in tied.
      return {rank: greater + 1, value: displayNumber(value), total: values.size, tied};
    };
    const entries = new Map(), area = new Map(), streak = new Map(), reactions = new Map();
    for (const [key, record] of artists) {
      entries.set(key, record.entries);
      if (record.area !== null) area.set(key, record.area);
      if (snapshot && record.posts.size) {
        const days = longestStreak(record);
        if (days) streak.set(key, days);
        reactions.set(key, reactionTotal(record));
      }
    }
    return {entries: target ? rank(entries) : null, area: rank(area), streak: rank(streak), reactions: rank(reactions)};
  }

  function communityLeaders(rows, snapshot) {
    const entries = [], reactions = [], streaks = [], area = [];
    for (const [key, record] of collectArtists(rows, snapshot)) {
      if (!key) continue;
      entries.push([record.name, record.entries]);
      if (record.area !== null) area.push([record.name, displayNumber(record.area)]);
      if (snapshot && record.posts.size) {
        reactions.push([record.name, displayNumber(reactionTotal(record))]);
        const days = longestStreak(record);
        if (days) streaks.push([record.name, days]);
      }
    }
    const sort = (a, b) => a[1] === b[1] ? a[0].localeCompare(b[0]) : a[1] > b[1] ? -1 : 1;
    entries.sort(sort);
    area.sort(sort);
    reactions.sort(sort);
    streaks.sort(sort);
    return {entries, reactions, streaks, area};
  }

  // Longest run of consecutive UTC days with at least one snapshot post.
  function communityStreak(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.posts)) return null;
    const days = new Set();
    for (const post of snapshot.posts) {
      const time = Date.parse(post && post.sent_at);
      if (Number.isFinite(time)) days.add(Math.floor(time / 86400000));
    }
    if (!days.size) return null;
    let best = null, startDay = null, previous = null, current = 0;
    for (const day of [...days].sort((a, b) => a - b)) {
      current = day === previous + 1 ? current + 1 : 1;
      if (current === 1) startDay = day;
      if (!best || current > best.days) best = {days: current, startDay, endDay: day};
      previous = day;
    }
    return {
      days: best.days,
      startDate: new Date(best.startDay * 86400000).toISOString().slice(0, 10),
      endDate: new Date(best.endDay * 86400000).toISOString().slice(0, 10)
    };
  }

  const api = {reactionCombos, biggestDrops, leastReactedPosts, rankArtists, communityLeaders, communityStreak};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MapartistInsights = api;
})(globalThis);
