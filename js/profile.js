// ============================================================
//  AgafliX — Profil kartı ve düzenleyici
// ============================================================

{
  const { pb, escapeHTML, safeUrl, setStatusMsg, formatError, avatarHTML, openSheet, closeSocialModal } = window.AgafliXAdmin;

  // Anahtarlar sunucudaki select değerleriyle aynı (sunucu/pb_migrations/1766301600)
  const EFFECTS = { alev: 'Alev', elektrik: 'Elektrik', kar: 'Kar', yildiz: 'Yıldızlar', sakura: 'Sakura', neon: 'Neon' };
  const FRAMES = { alev: 'Alev halkası', kafatasi: 'Kafatası', neon: 'Neon', buz: 'Buz', tac: 'Altın taç', simsek: 'Şimşek' };
  const NAME_STYLES = { '': 'Normal', gotik: 'Gotik', metal: 'Metal', neon: 'Neon', piksel: 'Piksel', altin: 'Altın' };
  const FONTS = { gotik: 'Grenze+Gotisch:wght@800', metal: 'Metal+Mania', neon: 'Tilt+Neon', piksel: 'Pixelify+Sans:wght@700', altin: 'Cinzel:wght@800' };
  const COLOR = /^#[0-9a-f]{6}$/i;
  const AVATAR_MAX = 5 * 1024 * 1024;
  const BANNER_MAX = 8 * 1024 * 1024;
  const LINK_MAX = 10;

  const pick = (map, key) => (typeof key === 'string' && Object.hasOwn(map, key) ? key : '');
  const color = c => (typeof c === 'string' && COLOR.test(c) ? c : '');

  function loadFont(style) {
    const family = FONTS[style];
    if (!family || document.getElementById(`pf-font-${style}`)) return;
    const link = document.createElement('link');
    link.id = `pf-font-${style}`;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
    document.head.appendChild(link);
  }

  /* ==================== BAĞLANTILAR ==================== */

  const G = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SITES = {
    site: ['Site', G('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18"/>')],
    youtube: ['YouTube', G('<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>')],
    instagram: ['Instagram', G('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>')],
    tiktok: ['TikTok', G('<path d="M13 4v11.5a3.5 3.5 0 1 1-3.5-3.5M13 4c.5 3 2.500 4.5 5.500 4.5"/>')],
    x: ['X', G('<path d="m4 4 16 16M20 4 4 20"/>')],
    discord: ['Discord', G('<path d="M7 6c3-1.3 7-1.3 10 0 2.5 3.5 3.5 7 3 11-1.500 1.200-3 1.8-4.5 2l-1-2.200h-5L8.500 19c-1.500-.2-3-.8-4.500-2-.5-4 .5-7.500 3-11z"/><path d="M9 12.5h.01M15 12.5h.01" stroke-width="3"/>')],
    spotify: ['Spotify', G('<circle cx="12" cy="12" r="9"/><path d="M7 9.500c3.500-1 7-.7 10 1M7.500 13c3-.8 5.800-.5 8.300 1M8.500 16c2.200-.5 4.300-.3 6 .8"/>')],
    steam: ['Steam', G('<circle cx="16" cy="8" r="4.500"/><circle cx="7.500" cy="16.500" r="3"/><path d="m2 13 4 2M10 15l3-4"/>')],
    github: ['GitHub', G('<path d="M5 9V3.500L9 6h6l4-2.500V9c2 4-.5 9-7 9s-9-5-7-9zM10 18v3.500M14 18v3.500M10 19c-3 1-4-1-5.500-2"/>')],
    twitch: ['Twitch', G('<path d="M4 3h16v11l-4 4h-4l-4 3v-3H4zM11 8v4M16 8v4"/>')],
    epic: ['Epic Games', G('<path d="M5 3h14v14l-7 4-7-4zM14 7h-4v8h4M10 11h3"/>')],
    playstation: ['PlayStation', G('<path d="M7 7h10c3 0 5 8 4 11-1 2-3 0-5-3H8c-2 3-4 5-5 3-1-3 1-11 4-11zM7 10v3M5.500 11.500h3"/><path d="M16 11.500h.01" stroke-width="3"/>')]
  };
  const HOSTS = {
    'youtube.com': 'youtube', 'm.youtube.com': 'youtube', 'youtu.be': 'youtube',
    'instagram.com': 'instagram', 'tiktok.com': 'tiktok', 'x.com': 'x', 'twitter.com': 'x',
    'discord.gg': 'discord', 'discord.com': 'discord', 'spotify.com': 'spotify', 'open.spotify.com': 'spotify',
    'steamcommunity.com': 'steam', 'store.steampowered.com': 'steam', 'github.com': 'github', 'twitch.tv': 'twitch',
    'epicgames.com': 'epic', 'store.epicgames.com': 'epic', 'playstation.com': 'playstation', 'profile.playstation.com': 'playstation'
  };

  // Yalnız https; kullanıcı adı/şifre taşıyan adres reddedilir
  function parseLink(value) {
    if (typeof value !== 'string' || value.length > 200) return null;
    try {
      const url = new URL(value.trim());
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      const host = url.hostname.replace(/^www\./, '');
      return { href: url.href, host, site: Object.hasOwn(HOSTS, host) ? HOSTS[host] : 'site' };
    } catch {
      return null;
    }
  }

  const cleanLinks = list => (Array.isArray(list) ? list.map(parseLink).filter(Boolean).slice(0, LINK_MAX) : []);
  const anchor = (href, inner, attrs = '') => `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer" ${attrs}>${inner}</a>`;

  function bioHTML(text) {
    return String(text).split(/(https:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]])/)
      .map((part, i) => {
        const link = i % 2 ? parseLink(part) : null;
        return link ? anchor(link.href, escapeHTML(part)) : escapeHTML(part);
      })
      .join('')
      .replace(/\r?\n/g, '<br>');
  }

  /* ==================== RENK ==================== */

  function hue(hex, fallback) {
    if (!color(hex)) return fallback;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 0.08) return fallback; // gri/siyah/beyazın rengi yok
    const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
  }

  /* ==================== AVATAR ÇERÇEVELERİ ==================== */

  // Resimler: assets/profil/<anahtar>.webp sabit, <anahtar>-hareketli.webp döngü
  const frameHTML = frame => `<span class="pf-sus pf-sus-${frame}" aria-hidden="true"><img src="assets/profil/${frame}.webp" alt="" /></span>`;
  // Sabit resim hemen görünür, hareketlisi inince yerine geçer. İnmezse ya da cihaz hareketi azaltıyorsa sabit kalır
  function animateFrame(wrap) {
    const img = wrap.querySelector('.pf-sus img:not([data-moving])');
    if (!img || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    img.dataset.moving = '';
    const moving = new Image();
    moving.src = img.src.replace('.webp', '-hareketli.webp');
    moving.decode().then(() => { img.src = moving.src; }, () => {});
  }
  // Seçim kutucuğu: gerçek sonuçtan alınmış küçük resim
  const thumb = (name, cls, w, h) => `<img class="${cls}" src="assets/profil/kucuk-${name}.webp" width="${w}" height="${h}" loading="lazy" alt="" />`;

  /* ==================== KART ==================== */

  const fileURL = (u, name) => escapeHTML(pb.files.getURL(u, name));

  // Kartın tek kaynağı: hem profil penceresi hem düzenleyici önizlemesi
  function cardHTML(u, { avatarSrc, bannerSrc, actions = '', extra = '' }) {
    const frame = pick(FRAMES, u.frame);
    const style = pick(NAME_STYLES, u.nameStyle);
    loadFont(style);
    const name = String(u.name || 'Üye');
    const status = String(u.status || '').trim().slice(0, 60);
    const bio = String(u.bio || '').trim();
    const since = new Date(u.created || '');
    const links = cleanLinks(u.links);
    const role = u.founder ? ['admin', 'Kurucu'] : u.role === 'admin' ? ['admin', 'Admin'] : u.approved ? ['approved', 'Üye'] : ['pending', 'Onay bekliyor'];
    return `
      <div class="pf-banner">${bannerSrc ? `<img src="${bannerSrc}" alt="" />` : ''}</div>
      <div class="pf-head">
        <div class="pf-avatar">
          ${avatarSrc ? `<img class="avatar" src="${avatarSrc}" alt="" />` : avatarHTML({ name })}
          ${frame ? frameHTML(frame) : ''}
        </div>
        ${status ? `<p class="pf-status">${escapeHTML(status)}</p>` : ''}
      </div>
      <div class="pf-body">
        <h3 class="pf-name ${style ? `pf-ns-${style}` : ''}">${escapeHTML(name)}</h3>
        <div class="pf-badges"><span class="social-role-badge ${role[0]}">${role[1]}</span></div>
        ${actions}
        ${bio ? `<section class="pf-box"><h4>Hakkında</h4><p class="pf-bio">${bioHTML(bio)}</p></section>` : ''}
        ${isNaN(since) ? '' : `<section class="pf-box"><h4>Şu tarihten beri üye</h4><p>${since.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</p></section>`}
        ${links.length ? `<section class="pf-box"><h4>Bağlantılar</h4><div class="pf-links">${links.map(l => {
          const label = `${SITES[l.site][0]}: ${l.host}`;
          return anchor(l.href, SITES[l.site][1], `aria-label="${escapeHTML(label)}" title="${escapeHTML(label)}"`);
        }).join('')}</div></section>` : ''}
        ${extra}
      </div>`;
  }

  function paintColors(el, u) {
    const h = hue(u.color1, 328);
    el.style.setProperty('--pf-c1', color(u.color1) || '#3a3320');
    el.style.setProperty('--pf-c2', color(u.color2) || '#101014');
    // Renk seçilmemişse çerçeve kendi renginde kalır
    el.style.setProperty('--pf-ton', hue(u.color1, ''));
    el.style.setProperty('--pf-hot', `hsl(${h} 95% 52%)`);
    el.style.setProperty('--pf-soft', `hsl(${h} 100% 76%)`);
  }

  const HUES = { alev: 16, elektrik: 205, yildiz: 48, neon: 285 }; // tema rengi seçilmemişse
  let stopEffect;

  // Tema renkleri ve efekt sarmalayıcıya yazılır
  function paintCard(wrap, u) {
    const c1 = color(u.color1);
    paintColors(wrap, u);
    animateFrame(wrap);
    stopEffect?.();
    stopEffect = null;
    const effect = pick(EFFECTS, u.effect);
    wrap.classList.toggle('has-fx', Boolean(effect));
    if (!effect) return;
    stopEffect = window.ProfilFx.baslat(wrap, effect, hue(c1, HUES[effect] ?? 328)); // efektler js/profile-fx.js içinde
  }

  const srcOf = (u, field) => (u[field] ? fileURL(u, u[field]) : '');
  const currentId = () => (pb.authStore.isValid ? pb.authStore.record.id : '');

  /* ==================== KİŞİSEL NOT ==================== */

  const noteState = new Map(); // "sahip hedef" -> { id, text, timer, chain }

  function saveNote(owner, target, s) {
    clearTimeout(s.timer);
    s.timer = 0;
    // Zincir: aynı anda iki create gidip tekil dizine çarpmasın
    s.chain = s.chain.then(async () => {
      if (s.text === s.saved || (!s.id && !s.text)) return;
      const text = s.text;
      const col = pb.collection('profile_notes');
      const opts = { keepalive: true, requestKey: null };
      const rec = s.id ? await col.update(s.id, { text }, opts) : await col.create({ owner, target, text }, opts);
      s.id = rec.id;
      s.saved = text;
      s.status?.('Kaydedildi');
    }).catch(() => s.status?.('Not kaydedilemedi'));
  }

  async function bindNote(box, owner, target) {
    const key = `${owner} ${target}`;
    let s = noteState.get(key);
    if (!s || (!s.timer && s.text === s.saved)) {
      try {
        // Eski sunucuda koleksiyon yoktur: bölüm gizli kalır
        const rec = (await pb.collection('profile_notes').getList(1, 1, { filter: pb.filter('owner = {:owner} && target = {:target}', { owner, target }), requestKey: null })).items[0];
        s = { id: rec?.id, text: rec?.text || '', saved: rec?.text || '', timer: 0, chain: Promise.resolve() };
        noteState.set(key, s);
      } catch {
        return;
      }
    }
    if (!box.isConnected) return;
    box.hidden = false;
    const area = box.querySelector('textarea');
    const info = box.querySelector('[role="status"]');
    s.status = text => { info.textContent = text; };
    area.value = s.text;
    area.addEventListener('input', () => {
      s.text = area.value;
      s.status('');
      clearTimeout(s.timer);
      // Kart kapansa da zamanlayıcı çalışır, son yazılan kaybolmaz
      s.timer = setTimeout(() => saveNote(owner, target, s), 700);
    });
    area.addEventListener('blur', () => saveNote(owner, target, s));
  }

  window.addEventListener('pagehide', () => {
    noteState.forEach((s, key) => { if (s.timer) saveNote(...key.split(' '), s); });
  });

  /* ==================== PROFİL PENCERESİ ==================== */

  // Özel mesaj yok: sohbeti açıp kişiyi etiketler, yazılmış taslak korunur
  function mentionInChat(name) {
    const draft = document.getElementById('chat-input')?.value || '';
    closeSocialModal();
    if (typeof closePopup === 'function') closePopup();
    if (typeof closeShorts === 'function') closeShorts();
    const onChat = () => document.getElementById('page-chat').classList.contains('active');
    if (!onChat()) showPage('page-chat');
    const input = document.getElementById('chat-input');
    if (!onChat() || !input) return; // kaydedilmemiş admin onayı bekliyor ya da sohbet kapalı
    const gap = !draft || /\s$/.test(draft) ? '' : ' ';
    input.value = `${draft}${gap}@${name} `.slice(0, input.maxLength);
    input.dispatchEvent(new Event('input'));
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function profileSheet(html, label) {
    const modal = openSheet(html);
    modal.classList.add('profile-modal');
    modal.setAttribute('aria-label', label);
    return modal;
  }

  async function openProfileCard(userId) {
    const modal = profileSheet('<div class="pf"><div class="pf-card"><div class="pf-inner"><div class="social-loading">Yükleniyor...</div></div></div></div>', 'Profil');
    const wrap = modal.querySelector('.pf');
    const inner = wrap.querySelector('.pf-inner');
    try {
      const u = await pb.collection('users').getOne(userId, { requestKey: null });
      if (!wrap.isConnected) return;
      const me = currentId();
      const own = u.id === me;
      modal.setAttribute('aria-label', `${u.name || 'Üye'} profili`);
      inner.innerHTML = cardHTML(u, {
        avatarSrc: srcOf(u, 'avatar'),
        bannerSrc: srcOf(u, 'banner'),
        actions: own
          ? '<div class="pf-actions"><button type="button" class="btn btn-primary" data-edit>Profili düzenle</button></div>'
          : u.name && u.approved && pb.authStore.record?.approved
            ? `<div class="pf-actions"><button type="button" class="btn btn-primary" data-mention>Mesaj</button>
               <button type="button" class="pf-icon" data-copy aria-label="Etiketi kopyala" title="Etiketi kopyala">@</button></div>`
            : '',
        extra: own || !me ? '' : `<section class="pf-box" data-note hidden><h4><label for="pf-note">Not</label> <small>(sadece sana görünür)</small></h4>
          <textarea id="pf-note" maxlength="500" rows="2" placeholder="Not eklemek için yaz"></textarea><small role="status"></small></section>`
      });
      paintCard(wrap, u);
      inner.querySelector('[data-edit]')?.addEventListener('click', openProfileEditor);
      inner.querySelector('[data-mention]')?.addEventListener('click', () => mentionInChat(u.name));
      inner.querySelector('[data-copy]')?.addEventListener('click', async e => {
        const btn = e.currentTarget;
        try {
          await navigator.clipboard.writeText(`@${u.name}`);
          btn.textContent = '✓';
        } catch {
          btn.textContent = '✕';
        }
        setTimeout(() => { btn.textContent = '@'; }, 1500);
      });
      const note = inner.querySelector('[data-note]');
      if (note) bindNote(note, me, u.id);
    } catch (err) {
      if (wrap.isConnected) inner.innerHTML = `<div class="social-empty">${escapeHTML(formatError(err, 'Profil yüklenemedi.'))}</div>`;
    }
  }

  /* ==================== DÜZENLEYİCİ ==================== */

  let objectUrls = [];

  async function openProfileEditor() {
    if (!pb.authStore.isValid) return;
    const modal = profileSheet('<div class="pf-editor"><div class="social-loading">Yükleniyor...</div></div>', 'Profili düzenle');
    const root = modal.querySelector('.pf-editor');
    let u;
    try {
      u = await pb.collection('users').getOne(currentId(), { requestKey: null });
    } catch (err) {
      if (root.isConnected) root.innerHTML = `<div class="social-empty">${escapeHTML(formatError(err, 'Profil yüklenemedi.'))}</div>`;
      return;
    }
    if (!root.isConnected) return;
    objectUrls.forEach(url => URL.revokeObjectURL(url));
    objectUrls = [];

    const full = u.status !== undefined; // eski sunucuda yeni alanlar yok
    const draft = {
      ...u,
      color1: color(u.color1), color2: color(u.color2),
      frame: pick(FRAMES, u.frame), effect: pick(EFFECTS, u.effect), nameStyle: pick(NAME_STYLES, u.nameStyle),
      links: cleanLinks(u.links).map(l => l.href)
    };
    const files = {}; // avatar/banner: yok = dokunma, null = kaldır, File = yükle
    const src = { avatar: srcOf(u, 'avatar'), banner: srcOf(u, 'banner') };
    Object.keys(FONTS).forEach(loadFont);

    const tiles = (field, options, art) => `<div class="pf-tiles" role="group" data-field="${field}">${Object.entries(options).map(([key, label]) =>
      `<button type="button" class="pf-tile" data-value="${key}" aria-pressed="${draft[field] === key}">${art(key)}<span>${label}</span></button>`).join('')}</div>`;
    const photoRow = (field, label) => `<div class="pf-row"><span class="pf-label">${label}</span>
      <label class="btn btn-secondary pf-file">Seç<input type="file" accept="image/*" class="sr-file" data-file="${field}" aria-label="${label} seç" /></label>
      <button type="button" class="btn btn-secondary" data-remove="${field}" aria-label="${label} kaldır">Kaldır</button></div>`;
    const group = (title, body) => `<fieldset><legend>${title}</legend>${body}</fieldset>`;

    root.innerHTML = `
      <div class="pf-preview"><div class="pf"><div class="pf-card" tabindex="0" aria-label="Canlı önizleme"><div class="pf-inner" inert></div></div></div></div>
      <form class="pf-form social-form" novalidate>
        <div class="pf-fields">
          <h3 class="popup-title">Profili düzenle</h3>
          ${group('Avatar ve kapak', `${photoRow('avatar', 'Avatar')}${full ? photoRow('banner', 'Kapak') : ''}`)}
          ${full ? `<label class="social-field"><span>Durum yazısı</span><input type="text" name="status" maxlength="60" value="${escapeHTML(u.status)}" /></label>` : ''}
          <label class="social-field"><span>Ad / Takma Ad</span><input type="text" name="name" maxlength="60" autocomplete="name" value="${escapeHTML(u.name || '')}" /></label>
          ${full ? group('Ad stili', tiles('nameStyle', NAME_STYLES, k => `<b class="pf-name ${k ? `pf-ns-${k}` : ''}">Ağa</b>`)) : ''}
          <label class="social-field"><span>Hakkında (<b data-count></b> / 160)</span><textarea name="bio" maxlength="160">${escapeHTML(u.bio || '')}</textarea></label>
          ${full ? `
          ${group('Tema renkleri', `<div class="pf-row"><label class="pf-color">Üst<input type="color" name="color1" value="${draft.color1 || '#3a3320'}" /></label>
            <label class="pf-color">Alt<input type="color" name="color2" value="${draft.color2 || '#101014'}" /></label>
            <button type="button" class="btn btn-secondary" data-reset>Varsayılan</button></div>`)}
          ${group('Avatar çerçevesi', tiles('frame', { '': 'Yok', ...FRAMES }, k => (k ? thumb(`cerceve-${k}`, 'pf-mini-frame', 58, 58) : '<span class="pf-mini-avatar"></span>')))}
          ${group('Profil efekti', tiles('effect', { '': 'Yok', ...EFFECTS }, k => (k ? thumb(`efekt-${k}`, 'pf-mini-fx', 76, 58) : '<span class="pf-mini-fx"></span>')))}
          ${group(`Bağlantılar (en çok ${LINK_MAX})`, `<ul class="pf-link-list"></ul><div class="pf-row">
            <input type="url" name="link" maxlength="200" placeholder="https://..." aria-label="Bağlantı adresi" />
            <button type="button" class="btn btn-secondary" data-add>Ekle</button></div>`)}` : ''}
        </div>
        <div class="pf-save">
          <div class="social-msg hidden" data-msg role="status"></div>
          <button type="submit" class="btn btn-primary social-submit-btn">Kaydet</button>
        </div>
      </form>`;

    const form = root.querySelector('form');
    const msg = root.querySelector('[data-msg]');
    const wrap = root.querySelector('.pf');
    const inner = wrap.querySelector('.pf-inner');
    const saveBtn = form.querySelector('[type="submit"]');
    const linkInput = form.elements.link;
    const linkList = root.querySelector('.pf-link-list');
    let painted = '';

    const preview = () => {
      const data = { ...draft, name: form.elements.name.value, bio: form.elements.bio.value, status: form.elements.status?.value };
      inner.innerHTML = cardHTML(data, { avatarSrc: src.avatar, bannerSrc: src.banner });
      // Efekt yalnız rengi ya da türü değişince yeniden kurulur
      const look = `${data.effect} ${data.color1} ${data.color2}`;
      if (look !== painted) {
        paintColors(root, data); // çerçeve ve ad stili kutucukları da aynı renkte
        paintCard(wrap, data);
      }
      painted = look;
      root.querySelector('[data-count]').textContent = form.elements.bio.value.length;
      ['avatar', 'banner'].forEach(f => root.querySelector(`[data-remove="${f}"]`)?.toggleAttribute('disabled', !src[f]));
    };

    const paintLinks = () => {
      if (!linkList) return;
      linkList.innerHTML = cleanLinks(draft.links).map((l, i) => `<li>${SITES[l.site][1]}<span>${escapeHTML(l.href)}</span>
        <button type="button" class="pf-icon" data-unlink="${i}" aria-label="${escapeHTML(SITES[l.site][0])} bağlantısını kaldır">✕</button></li>`).join('');
    };

    const addLink = () => {
      if (!linkInput.value.trim()) return true;
      const link = parseLink(linkInput.value);
      if (!link) setStatusMsg(msg, 'Bağlantı https:// ile başlayan geçerli bir adres olmalı.', 'error');
      else if (draft.links.length >= LINK_MAX) setStatusMsg(msg, `En çok ${LINK_MAX} bağlantı eklenebilir.`, 'error');
      else {
        setStatusMsg(msg, '');
        draft.links.push(link.href);
        linkInput.value = '';
        paintLinks();
        preview();
        return true;
      }
      return false;
    };

    paintLinks();
    preview();

    form.addEventListener('input', e => {
      const t = e.target;
      if (t === linkInput || t.type === 'file') return;
      if (t.type === 'color') draft[t.name] = t.value;
      preview();
    });

    form.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target === linkInput) {
        e.preventDefault();
        addLink();
      }
    });

    form.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const field = btn.parentElement.dataset.field;
      if (field) {
        draft[field] = btn.dataset.value;
        btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      } else if (btn.dataset.remove) {
        files[btn.dataset.remove] = null;
        src[btn.dataset.remove] = '';
      } else if (btn.hasAttribute('data-reset')) {
        draft.color1 = draft.color2 = '';
        form.elements.color1.value = '#3a3320';
        form.elements.color2.value = '#101014';
      } else if (btn.dataset.unlink) {
        draft.links.splice(Number(btn.dataset.unlink), 1);
        paintLinks();
      } else if (btn.hasAttribute('data-add')) {
        addLink();
        return;
      } else return;
      preview();
    });

    form.addEventListener('change', async e => {
      const field = e.target.dataset.file;
      if (!field) return;
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      setStatusMsg(msg, '');
      saveBtn.disabled = true;
      try {
        const gif = file.type === 'image/gif';
        const max = field === 'avatar' ? AVATAR_MAX : BANNER_MAX;
        // GIF küçültülürse hareketi kaybolur: olduğu gibi yüklenir
        if (gif && file.size > max) {
          setStatusMsg(msg, `Bu GIF çok büyük. ${field === 'avatar' ? 'Avatar' : 'Kapak'} için en çok ${max / 1024 / 1024} MB olabilir.`, 'error');
          return;
        }
        if (gif && !full) {
          setStatusMsg(msg, 'Hareketli resim için sunucunun güncellenmesi gerekiyor.', 'error');
          return;
        }
        const ready = gif ? file : await editPhoto(file, field === 'avatar' ? { max: 512, ratio: 1, round: true } : { max: 1200, ratio: 2.5 });
        if (!ready) return;
        files[field] = ready;
        src[field] = URL.createObjectURL(files[field]);
        objectUrls.push(src[field]);
        preview();
      } catch {
        setStatusMsg(msg, 'Bu resim açılamadı. JPEG, PNG, WebP ya da GIF seç.', 'error');
      } finally {
        saveBtn.disabled = false;
      }
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      setStatusMsg(msg, '');
      const name = form.elements.name.value.trim();
      if (!name) {
        setStatusMsg(msg, 'Lütfen bir ad gir.', 'error');
        return;
      }
      if (linkInput && !addLink()) return; // kutuda unutulan bağlantı da kaydedilir
      saveBtn.disabled = true;
      saveBtn.textContent = 'Kaydediliyor...';
      try {
        // SDK kendi kaydını güncelleyince authStore'u yeniler; onChange arayüzü tazeler
        await pb.collection('users').update(u.id, {
          name,
          bio: form.elements.bio.value.trim(),
          ...(full && {
            status: form.elements.status.value.trim(),
            color1: draft.color1, color2: draft.color2,
            frame: draft.frame, effect: draft.effect, nameStyle: draft.nameStyle,
            links: draft.links
          }),
          ...files
        });
        if (form.isConnected) closeSocialModal();
      } catch (err) {
        setStatusMsg(msg, formatError(err, 'Profil kaydedilemedi.'), 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Kaydet';
      }
    });
  }

  window.openProfileCard = openProfileCard;
  window.openProfileEditor = openProfileEditor;
}
