(() => {
  'use strict';

  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const slug = value => clean(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'story';
  const scope = value => {
    const encoded = Array.from(value.trim().toLowerCase(), char =>
      /^[a-z0-9_-]$/.test(char) ? char : `~${char.codePointAt(0).toString(16)}~`).join('');
    return /^(?:community|con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(encoded)
      ? `~${encoded.codePointAt(0).toString(16)}~${encoded.slice(1)}` : encoded;
  };
  const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const number = value => new Intl.NumberFormat('en', {maximumFractionDigits: 1}).format(Number(value));

  async function copy(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); return; } catch { /* Try the selection fallback. */ }
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.appendChild(input);
    input.select();
    let copied = false;
    try { copied = typeof document.execCommand === 'function' && document.execCommand('copy'); }
    catch { /* Show the manual fallback. */ }
    finally { input.remove(); }
    if (!copied) throw new Error('Clipboard access was denied. Select and copy the text below instead.');
  }

  function recapText({title, artist, recap, profile}) {
    const person = artist === null ? 'Community' : title;
    const heading = artist === null ? 'Community · Mapartist Wrapped 2026' : `${person} · Mapartist Wrapped 2026`;
    const lines = [heading];
    if (recap) {
      const stats = [`${number(recap.entries)} archive ${Number(recap.entries) === 1 ? 'entry' : 'entries'}`];
      if (recap.area !== null && recap.area !== undefined) stats.push(`${number(recap.area)} Map IDs`);
      if (recap.posts !== null && recap.posts !== undefined) stats.push(`${number(recap.posts)} ${recap.postLabel || `linked ${Number(recap.posts) === 1 ? 'post' : 'posts'}`}`);
      if (recap.reactions !== null && recap.reactions !== undefined) stats.push(`${number(recap.reactions)} ${recap.reactionsLabel || 'reactions'}`);
      lines.push(stats.join(' · '));
      if (recap.range) lines.push(`2026 snapshot: ${recap.range} (December partial)${recap.exported ? ` · exported ${recap.exported}` : ''}`);
    }
    if (profile) lines.push(profile);
    return lines.join('\n');
  }

  function mount({artist, slides, recap}) {
    const panel = document.getElementById('share-panel');
    if (!panel) throw new Error('Share panel not found.');
    const hosted = location.protocol === 'http:' || location.protocol === 'https:';
    const title = artist === null ? 'Community' : artist;
    const artistScope = artist === null ? 'community' : scope(artist);
    const profile = new URL(`p/${artistScope}.html`, location.href).href;
    const base = new URL(`s/${artistScope}/`, location.href);
    const embed = `<iframe src="${escapeHTML(profile)}" title="${escapeHTML(`${title} — Mapartist Wrapped`)}" width="100%" height="800" loading="lazy"></iframe>`;
    const recapValue = recapText({title, artist, recap, profile});
    const storyUrlFor = slide => {
      const name = clean(slide?.querySelector('h2')?.textContent) || 'Story';
      const cityElement = slide?.querySelector('#city-comparison');
      const city = cityElement?.dataset.cityId || '';
      if (city && !/^[a-zA-Z0-9_-]{1,80}$/.test(city)) throw new Error('The selected city cannot be shared.');
      const url = new URL(`${slug(name)}.html`, base);
      if (city) url.searchParams.set('city', city);
      return url.href;
    };
    const currentStoryUrl = () => storyUrlFor(slides.find(item => !item.hidden) || slides[0]);
    const initialShareIndex = Math.max(0, slides.findIndex(item => item.classList.contains('story-share-page')));
    const storyOptions = slides.map((item, index) => `<option value="${index}"${index === initialShareIndex ? ' selected' : ''}>${escapeHTML(clean(item.querySelector('h2')?.textContent) || `Story ${index + 1}`)}</option>`).join('');

    panel.replaceChildren();
    panel.innerHTML = `<div class="share-grid">
      <section class="share-card share-card-primary" aria-labelledby="share-profile-title">
        <p class="share-kicker">${artist === null ? 'Community profile' : 'Artist profile'}</p>
        <h3 id="share-profile-title">Share the full Wrapped</h3>
        <p class="share-url">${escapeHTML(profile)}</p>
        <div class="share-actions"><button type="button" class="share-button" data-share-action="profile">Copy profile link</button></div>
      </section>
      <section class="share-card" aria-labelledby="share-story-title">
        <p class="share-kicker">Story link</p>
        <h3 id="share-story-title">Link to a specific story</h3>
        <label class="share-select-label" for="share-story-select">Choose a story</label>
        <select id="share-story-select" class="share-story-select">${storyOptions}</select>
        <p class="share-url" id="share-story-url">${escapeHTML(storyUrlFor(slides[initialShareIndex] || slides[0]))}</p>
        <div class="share-actions"><button type="button" class="share-button" data-share-action="story">Copy story link</button></div>
      </section>
      <section class="share-card" aria-labelledby="share-recap-title">
        <p class="share-kicker">Recap</p>
        <h3 id="share-recap-title">Share the short version</h3>
        <p class="share-recap-text">${escapeHTML(recapValue).replace(/\n/g, '<br>')}</p>
        <div class="share-actions"><button type="button" class="share-button" data-share-action="recap">Copy recap text</button></div>
      </section>
      <section class="share-card" aria-labelledby="share-embed-title">
        <p class="share-kicker">Embed</p>
        <h3 id="share-embed-title">Put it on a page</h3>
        <textarea class="share-embed" readonly rows="3" aria-label="Iframe embed code">${escapeHTML(embed)}</textarea>
        <div class="share-actions"><button type="button" class="share-button" data-share-action="embed">Copy iframe embed</button></div>
      </section>
    </div>
    <p class="share-status" role="status" aria-live="polite"></p>
    <textarea class="share-manual" readonly rows="4" hidden aria-label="Text to copy manually"></textarea>
    ${hosted ? '' : '<p class="share-note">Sharing links and embeds requires publishing the site over HTTP or HTTPS. Copy the text below manually to share.</p>'}`;
    const status = panel.querySelector('.share-status');
    const manual = panel.querySelector('.share-manual');
    const storySelect = panel.querySelector('#share-story-select');
    const storyUrlField = panel.querySelector('#share-story-url');
    const shareStoryUrl = () => storyUrlFor(slides[Number(storySelect.value)] || slides[initialShareIndex] || slides[0]);
    const syncStoryPreview = () => { storyUrlField.textContent = shareStoryUrl(); };
    storySelect.addEventListener('change', syncStoryPreview);
    let statusTimer;
    function announce(message) {
      clearTimeout(statusTimer);
      status.textContent = message;
    }
    async function copyValue(value, success) {
      manual.hidden = true;
      try {
        await copy(value);
        announce(success);
      } catch (error) {
        manual.value = value;
        manual.hidden = false;
        manual.focus();
        manual.select();
        announce(error.message || 'Clipboard access was denied. Select and copy the text below.');
      }
    }
    panel.querySelectorAll('[data-share-action]').forEach(button => {
      const action = button.dataset.shareAction;
      button.disabled = !hosted;
      button.addEventListener('click', async () => {
        button.setAttribute('aria-busy', 'true');
        try {
          if (action === 'profile') await copyValue(profile, artist === null ? 'Community link copied.' : 'Profile link copied.');
          else if (action === 'story') await copyValue(shareStoryUrl(), 'Story link copied.');
          else if (action === 'recap') await copyValue(recapValue, 'Recap copied.');
          else if (action === 'embed') await copyValue(embed, 'Iframe HTML copied.');
        } catch (error) {
          announce(error.message || 'Something went wrong. Please try again.');
        } finally {
          button.removeAttribute('aria-busy');
        }
      });
    });

    {
      const controls = document.createElement('div');
      controls.className = 'story-share';
      const share = document.createElement('button');
      share.type = 'button';
      share.setAttribute('aria-label', 'Copy link to this story');
      share.title = 'Copy link to this story';
      share.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.6 1.6M14 10.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.6-1.6"/></svg><span class="story-share-label">Share</span>';
      const message = document.createElement('p');
      message.className = 'story-share-status';
      message.setAttribute('role', 'status');
      message.setAttribute('aria-live', 'polite');
      const fallback = document.createElement('textarea');
      fallback.readOnly = true;
      fallback.hidden = true;
      fallback.rows = 3;
      fallback.className = 'story-share-fallback';
      fallback.setAttribute('aria-label', 'Link to copy manually');
      let statusTimer;
      share.addEventListener('click', async () => {
        clearTimeout(statusTimer);
        share.setAttribute('aria-busy', 'true');
        fallback.hidden = true;
        try {
          if (!hosted) throw new Error('Publish this site over HTTP or HTTPS to share a story link.');
          const sharedUrl = currentStoryUrl();
          try { await copy(sharedUrl); }
          catch {
            fallback.value = sharedUrl;
            fallback.hidden = false;
            fallback.focus();
            fallback.select();
            throw new Error('Clipboard access was denied. Copy the link below.');
          }
          message.textContent = 'Story link copied.';
          statusTimer = setTimeout(() => { message.textContent = ''; }, 3200);
        } catch (error) {
          message.textContent = error.message || 'Could not create the share link.';
        } finally {
          share.removeAttribute('aria-busy');
        }
      });
      controls.append(share, message, fallback);
      document.getElementById('story-share').replaceChildren(controls);
    }
  }

  window.MapartistShare = {mount, slug, scope};
})();
