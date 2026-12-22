// ============================================================
//  AgafliX — Shorts: şerit ve dikey kaydırmalı akış
// ============================================================

// Short: adresi youtube.com/shorts/<id> olan yayınlanmış video
function isShort(v) {
  return v.status === 'published' && /youtube\.com\/shorts\//.test(v.youtubeUrl || '') && Boolean(youtubeId(v.youtubeUrl));
}

// Dikey kapak: elle seçilmiş kapak korunur, boş ya da YouTube'un yatay varsayılanıysa oardefault denenir
function shortCoverHTML(v) {
  const own = safeUrl(v.thumbnail);
  const auto = !own || own === 'assets/logo.png' || /\/\/(img\.youtube\.com|i\.ytimg\.com)\/vi\/[^/]+\/hqdefault/.test(own);
  const src = auto ? `https://i.ytimg.com/vi/${youtubeId(v.youtubeUrl)}/oardefault.jpg` : own;
  const fallback = auto ? ` data-fallback="${escapeHTML(own || 'assets/logo.png')}"` : '';
  return `<img src="${escapeHTML(src)}"${fallback} alt="" loading="lazy" />`;
}

function watchShortCovers(root) {
  root.querySelectorAll('img[data-fallback]').forEach(img => {
    const back = () => {
      if (!img.dataset.fallback) return;
      img.src = img.dataset.fallback;
      delete img.dataset.fallback;
    };
    img.onerror = back;
    // YouTube olmayan kapak için 404 yerine 120px'lik gri resim döndürebilir
    img.onload = () => { if (img.naturalWidth <= 120) back(); };
  });
}

function renderShortsStrip(boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  const list = AGAFLIX_DATA.videos.filter(isShort);
  box.classList.toggle('hidden', !list.length);
  const strip = box.querySelector('.shorts-strip');
  strip.innerHTML = list.map(v => `
    <button type="button" class="short-card" data-short-id="${escapeHTML(v.id)}">
      <span class="short-thumb" data-rate-item="${escapeHTML(v.id)}">${shortCoverHTML(v)}</span>
      <span class="short-card-title">${escapeHTML(v.title)}</span>
    </button>
  `).join('');
  watchShortCovers(strip);
  applyScores(strip);
  strip.querySelectorAll('.short-card').forEach(btn => {
    btn.addEventListener('click', () => openShorts(btn.dataset.shortId));
  });
}

{
  const YT = 'https://www.youtube-nocookie.com';
  const icon = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SPEAKER = '<path d="M11 5 6 9H2v6h4l5 4z"/>';
  const SOUND_ON = icon(`${SPEAKER}<path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>`);
  const SOUND_OFF = icon(`${SPEAKER}<path d="m22 9-6 6M16 9l6 6"/>`);

  let soundOn = false; // seçim sonraki videolarda da sürer
  let feed = null;     // açık akış: { el, scroller, list, index, player, opener, held }
  let settleTimer = 0;

  const windowOnTop = () => Boolean(document.querySelector('.event-popup.visible'));
  const slide = i => feed.scroller.children[i];
  const pageInert = on => document.querySelectorAll('#navbar, .page, .bottom-nav').forEach(n => { n.inert = on; });

  const send = (func, args = []) => feed?.player?.frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), YT);

  function paintSound() {
    const on = soundOn && !feed.player?.blocked;
    const btn = feed.el.querySelector('[data-act="sound"]');
    btn.innerHTML = on ? SOUND_ON : SOUND_OFF;
    btn.setAttribute('aria-label', on ? 'Sesi kapat' : 'Sesi aç');
  }

  function unmount() {
    const p = feed?.player;
    if (!p) return;
    clearInterval(p.hello);
    p.frame.remove();
    feed.player = null;
  }

  // Yalnız görünen videonun iframe'i olur
  function mount() {
    if (!feed || feed.player || document.hidden || windowOnTop()) return;
    const v = feed.list[feed.index];
    const id = youtubeId(v.youtubeUrl);
    const frame = document.createElement('iframe');
    frame.title = v.title;
    frame.allow = 'autoplay; encrypted-media';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.tabIndex = -1;
    // Hep sessiz başlar: sesli otomatik oynatma engellenebilir, ses oynamaya başlayınca açılır
    frame.src = `${YT}/embed/${id}?autoplay=1&mute=1&playsinline=1&enablejsapi=1&controls=0&rel=0&loop=1&playlist=${id}&origin=${encodeURIComponent(location.origin)}`;
    const p = { frame, state: -1, ready: false, blocked: false, unmutedAt: 0, started: false, hello: 0 };
    feed.player = p;
    frame.addEventListener('load', () => {
      let tries = 0;
      // Oynatıcı durum bildirsin diye el sıkışma; yanıt gelene kadar yinelenir
      p.hello = setInterval(() => {
        if (p.ready || ++tries > 20) clearInterval(p.hello);
        else frame.contentWindow?.postMessage('{"event":"listening","id":1,"channel":"widget"}', YT);
      }, 250);
      setTimeout(() => frame.classList.add('on'), 3000); // durum hiç gelmezse de YouTube'un kendi ekranı görünsün
    });
    slide(feed.index).querySelector('.short-frame img').after(frame);
    paintSound();
  }

  function unmute(p) {
    p.blocked = false;
    p.unmutedAt = Date.now();
    send('unMute');
    send('playVideo');
  }

  window.addEventListener('message', e => {
    const p = feed?.player;
    if (!p || e.origin !== YT || e.source !== p.frame.contentWindow) return;
    let data;
    try { data = JSON.parse(e.data); } catch { return; }
    p.ready = true;
    if (data.event === 'onError') p.frame.classList.add('on');
    const state = data.info?.playerState;
    if (typeof state !== 'number' || state === p.state) return;
    p.state = state;
    if (state === 1) {
      if (feed.held) { send('pauseVideo'); return; }
      p.frame.classList.add('on');
      if (!p.started) {
        p.started = true;
        if (soundOn) unmute(p);
      }
    } else if (state === 2 && !feed.held && Date.now() - p.unmutedAt < 1500) {
      // Tarayıcı sesli oynatmayı engelledi: sessiz devam
      p.blocked = true;
      p.unmutedAt = 0;
      send('mute');
      send('playVideo');
      paintSound();
    }
  });

  function togglePlay() {
    const p = feed.player;
    if (!p) return mount();
    p.unmutedAt = 0; // kullanıcının duraklatması engel sanılmasın
    send(p.state === 1 || p.state === 3 ? 'pauseVideo' : 'playVideo');
  }

  // Üstte pencere açıkken ya da uygulama arka plandayken video durur
  function hold() {
    if (!feed) return;
    const p = feed.player;
    if (!feed.held) feed.wasPaused = p?.state === 2; // kullanıcının duraklattığı video öyle kalır
    feed.held = true;
    if (!p) return;
    p.unmutedAt = 0;
    if (p.ready) send('pauseVideo');
    else unmount();
  }

  function release() {
    if (!feed || windowOnTop() || !feed.held) return;
    feed.held = false;
    if (!feed.player) mount();
    else if (!feed.wasPaused) send('playVideo');
  }

  function paintCurrent() {
    const v = feed.list[feed.index];
    feed.el.querySelector('[data-act="youtube"]').href = safeUrl(v.youtubeUrl);
    feed.el.querySelector('[data-act="prev"]').disabled = feed.index === 0;
    feed.el.querySelector('[data-act="next"]').disabled = feed.index === feed.list.length - 1;
    // Komşu kapaklar önceden hazır olsun
    [feed.index - 1, feed.index, feed.index + 1].forEach(i => {
      const img = slide(i)?.querySelector('img');
      if (img) img.loading = 'eager';
    });
    paintSound();
  }

  function onScroll() {
    const i = Math.round(feed.scroller.scrollTop / feed.scroller.clientHeight);
    if (i !== feed.index && feed.list[i]) {
      unmount();
      feed.index = i;
      paintCurrent();
    }
    // Kaydırma durunca yüklenir: hızlı geçişte aradaki videolar açılmaz
    clearTimeout(settleTimer);
    settleTimer = setTimeout(mount, 200);
  }

  function go(step) {
    const i = Math.max(0, Math.min(feed.list.length - 1, feed.index + step));
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    feed.scroller.scrollTo({ top: i * feed.scroller.clientHeight, behavior: smooth ? 'smooth' : 'auto' });
  }

  // Fare tekerleğinin tek çentiği yarım ekranı geçemediği için geri yaylanır: her hareket bir video
  let lastWheel = 0;
  function onWheel(e) {
    e.preventDefault();
    if (e.timeStamp - lastWheel > 200 && e.deltaY) go(Math.sign(e.deltaY));
    lastWheel = e.timeStamp;
  }

  function openShorts(startId) {
    if (feed) return;
    // Liste açılışta kopyalanır: sunucudan yenileme akışı bozmaz
    const list = AGAFLIX_DATA.videos.filter(isShort);
    const index = Math.max(0, list.findIndex(v => v.id === startId));
    if (!list.length) return;

    const el = document.createElement('div');
    el.id = 'shorts-feed';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Shorts');
    el.innerHTML = `
      <div class="shorts-scroller">
        ${list.map(v => `
          <section class="short-slide" aria-label="${escapeHTML(v.title)}">
            <div class="short-frame">
              ${shortCoverHTML(v)}
              <div class="short-touch"></div>
              <h2 class="short-title">${escapeHTML(v.title)}</h2>
            </div>
          </section>
        `).join('')}
      </div>
      <button type="button" class="short-btn shorts-close" data-act="close" aria-label="Kapat">✕</button>
      <div class="shorts-actions">
        <button type="button" class="short-btn short-nav" data-act="prev" aria-label="Önceki video">${icon('<path d="m6 15 6-6 6 6"/>')}</button>
        <button type="button" class="short-btn short-nav" data-act="next" aria-label="Sonraki video">${icon('<path d="m6 9 6 6 6-6"/>')}</button>
        <button type="button" class="short-btn" data-act="sound"></button>
        <button type="button" class="short-btn" data-act="detail" aria-label="Yorum ve puan" title="Yorum ve puan">${icon('<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>')}</button>
        <a class="short-btn" data-act="youtube" target="_blank" rel="noopener" aria-label="YouTube'da aç" title="YouTube'da aç">${icon('<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>')}</a>
      </div>
    `;

    feed = { el, list, index, player: null, held: false, opener: list[index].id, scroller: el.querySelector('.shorts-scroller') };
    watchShortCovers(el);
    document.body.appendChild(el);
    document.documentElement.classList.add('shorts-open');
    pageInert(true);

    // Telefonun geri tuşu (Capacitor: webView.goBack) akışı kapatsın
    history.scrollRestoration = 'manual';
    history.pushState({ shorts: true }, '');

    feed.scroller.scrollTop = index * feed.scroller.clientHeight;
    feed.scroller.addEventListener('scroll', onScroll, { passive: true });
    feed.scroller.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('click', e => {
      if (e.target.closest('.short-touch')) return togglePlay();
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') closeShorts();
      if (act === 'prev') go(-1);
      if (act === 'next') go(1);
      if (act === 'sound') {
        soundOn = !(soundOn && !feed.player?.blocked);
        if (feed.player) {
          if (soundOn) unmute(feed.player);
          else { feed.player.blocked = false; send('mute'); }
        }
        paintSound();
      }
      if (act === 'detail') {
        hold();
        openVideoDetailModal(feed.list[feed.index]);
        el.inert = true;
        document.getElementById('popup-close-btn')?.focus({ preventScroll: true });
      }
    });

    paintCurrent();
    el.focus({ preventScroll: true });
    mount();
  }

  function closeShorts() {
    if (!feed) return;
    if (windowOnTop()) closePopup();
    clearTimeout(settleTimer);
    unmount();
    const { el, opener } = feed;
    feed = null;
    el.remove();
    document.documentElement.classList.remove('shorts-open');
    pageInert(false);
    // Liste yeniden çizildiyse de aynı kart bulunur
    document.querySelector(`.page.active .short-card[data-short-id="${CSS.escape(opener)}"]`)?.focus({ preventScroll: true });
    if (history.state?.shorts) history.back();
  }

  window.addEventListener('popstate', e => {
    if (!feed || e.state?.shorts) return;
    // Üstte pencere varsa geri tuşu önce onu kapatır, akış kaydında kalınır
    const top = [...document.querySelectorAll('.event-popup.visible')].pop();
    if (!top) return closeShorts();
    if (top.id === 'event-popup') closePopup();
    else top.querySelector('.popup-close')?.click();
    history.forward();
  });

  document.addEventListener('keydown', e => {
    if (!feed) return;
    if (windowOnTop()) {
      if (e.key === 'Escape') closePopup();
      return;
    }
    if (e.key === 'Escape') closeShorts();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); go(e.key === 'ArrowUp' ? -1 : 1); }
    else if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); togglePlay(); }
  });

  // Video penceresi kapanınca akış kaldığı yerden sürer
  new MutationObserver(() => {
    if (!feed || windowOnTop() || !feed.el.inert) return;
    feed.el.inert = false;
    feed.el.focus({ preventScroll: true });
    release();
  }).observe(document.getElementById('event-popup'), { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hold();
    else release();
  });

  window.addEventListener('resize', () => {
    if (feed) feed.scroller.scrollTop = feed.index * feed.scroller.clientHeight;
  });

  // Akış açıkken sayfa yenilendiyse geçmişte kalan kayıt atılır
  if (history.state?.shorts) history.back();

  window.openShorts = openShorts;
  window.closeShorts = closeShorts;
}
