// ============================================================
//  AgafliX Portal — Hesap, Yorumlar, Sohbet, Duyurular & Admin
// ============================================================

(function () {
  'use strict';

  // Geliştirme için: localStorage.pb_url_override = 'http://127.0.0.1:8091' (yalnız o tarayıcıyı etkiler)
  const PB_URL = localStorage.getItem('pb_url_override') || 'https://agaflix.aktenak.tech';
  const pb = new PocketBase(PB_URL);
  pb.autoCancellation(false);

  // Aktif realtime abonelikleri
  let unsubComments = null;
  let unsubChat = null;
  let unsubReactions = null;
  let unsubAnnouncements = null;

  // Video yorum modalı durumu
  let activeCommentSlug = null;
  let activeCommentContainer = null;
  let commentGen = 0; // yeni içerik ya da çıkışta artar; yavaş gelen eski yanıt yazamaz
  const commentDrafts = new Map(); // "üye içerik" -> yazılmakta olan yorum (yeniden çizimde kaybolmasın)

  // Sohbet durumu
  let chatMessagesCache = [];
  let chatGen = 0; // sayfadan çıkınca artar; bekleyen istek/abonelikler eskidiğini buradan anlar
  const CHAT_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
  let chatSelection = null; // mesaj seçme modu açıkken onu kapatan işlev
  // messages.video alanıyla aynı (sunucu/pb_migrations/1766301000)
  const VIDEO_TYPES = ['video/mp4', 'video/webm'];
  const VIDEO_MAX = 50 * 1024 * 1024;
  const STICKER_MAX = 1024 * 1024; // stickers.file ile aynı (sunucu/pb_migrations/1766301400)

  // Admin durumu
  let adminActiveTab = 'pending';
  let adminEditingAnnId = null;
  let adminEditingVideoId = null;
  let adminVideosCache = [];
  let adminAnnsCache = [];

  /* ==================== GÜVENLİK & YARDIMCILAR ==================== */

  function escapeHTML(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMultiline(s) {
    return escapeHTML(s).replace(/\r?\n/g, '<br>');
  }

  // Yalnızca http(s) veya güvenli göreli yol kabul eder
  function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('//')) return '';
    // Şema içeren (javascript:, data:, vbscript: vb.) URL'leri engelle
    if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return '';
    return trimmed;
  }

  function youtubeId(url) {
    if (!url || typeof url !== 'string') return null;
    const patterns = [
      /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
      /(?:youtube(?:-nocookie)?\.com\/watch\?(?:[^#]*&)?v=)([A-Za-z0-9_-]{11})/,
      /(?:youtube(?:-nocookie)?\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
      /(?:youtube(?:-nocookie)?\.com\/embed\/)([A-Za-z0-9_-]{11})/
    ];
    for (const re of patterns) {
      const m = url.match(re);
      if (m && m[1]) return m[1];
    }
    return null;
  }

  function youtubeThumb(url) {
    const id = youtubeId(url);
    return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
  }

  function currentUser() {
    return pb.authStore.isValid ? pb.authStore.record : null;
  }

  function isApproved() {
    const u = currentUser();
    return Boolean(u && u.approved === true);
  }

  function isAdmin() {
    const u = currentUser();
    return Boolean(u && u.role === 'admin');
  }

  function isFounder() {
    const u = currentUser();
    return Boolean(u && u.founder === true);
  }

  function relativeTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Az önce';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} dk önce`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour} saat önce`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay === 1) return 'Dün';
    if (diffDay < 7) return `${diffDay} gün önce`;
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatChatTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return hm;
    const dayStr = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    return `${dayStr} ${hm}`;
  }

  function formatDateTR(isoStr) {
    if (!isoStr) return 'Tarih Yok';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function formatError(err, fallback) {
    if (!err) return fallback || 'Bir hata oluştu.';
    if (err.status === 0) return 'Sunucuya bağlanılamadı. İnternetini kontrol et.';
    if (err.status === 400 || err.status === 403) {
      if (err.response && err.response.data) {
        const keys = Object.keys(err.response.data);
        if (keys.length > 0) {
          const first = err.response.data[keys[0]];
          if (first && first.message) return `${keys[0]}: ${first.message}`;
        }
      }
      if (err.message) return fallback || err.message;
    }
    return fallback || 'İşlem sırasında bir hata oluştu.';
  }

  function setStatusMsg(el, text, type) {
    if (!el) return;
    if (!text) {
      el.textContent = '';
      el.className = 'social-msg hidden';
      return;
    }
    el.textContent = text;
    el.className = `social-msg ${type || 'error'}`;
  }

  function generateSlug(title, existingSlugs, ignoreSlug) {
    const map = {
      'ç': 'c', 'Ç': 'c',
      'ğ': 'g', 'Ğ': 'g',
      'ı': 'i', 'I': 'i', 'İ': 'i',
      'ö': 'o', 'Ö': 'o',
      'ş': 's', 'Ş': 's',
      'ü': 'u', 'Ü': 'u'
    };
    let base = String(title || '')
      .replace(/[çÇğĞıIİöÖşŞüÜ]/g, ch => map[ch] || ch)
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (!base) base = 'video';

    const taken = new Set((existingSlugs || []).filter(s => s && s !== ignoreSlug));
    if (!taken.has(base)) return base;

    let n = 2;
    while (taken.has(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  // Kimliği olmayan (ya da çakışan) oyuna addan kararlı kimlik: yorum ve puanlar buna bağlı
  function assignGameIds(games) {
    const own = new Set(games.map(g => g.id && String(g.id)).filter(Boolean));
    const used = new Set();
    games.forEach(g => {
      if (!g.id || used.has(String(g.id))) g.id = generateSlug(g.name || 'oyun', [...own, ...used]);
      used.add(String(g.id));
    });
  }

  /* ==================== ÖZEL MODAL & ONAY KUTUSU ==================== */

  function ensureSocialModalDOM() {
    let overlay = document.getElementById('social-modal-overlay');
    let modal = document.getElementById('social-modal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'social-modal-overlay';
      overlay.className = 'popup-overlay social-modal-overlay';
      document.body.appendChild(overlay);
    }
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'social-modal';
      modal.className = 'event-popup social-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      document.body.appendChild(modal);
    }
    return { overlay, modal };
  }

  function closeSocialModal() {
    const overlay = document.getElementById('social-modal-overlay');
    const modal = document.getElementById('social-modal');
    if (overlay) overlay.classList.remove('visible');
    if (modal) {
      modal.classList.remove('visible', 'photo-modal');
      modal.innerHTML = '';
      modal.onkeydown = null;
    }
  }

  // Sayfa içi onay penceresi (alert/confirm yerine)
  function socialConfirm(title, message, confirmLabel) {
    return new Promise(resolve => {
      const { overlay, modal } = ensureSocialModalDOM();
      let settled = false;
      const done = val => {
        if (settled) return;
        settled = true;
        closeSocialModal();
        resolve(val);
      };

      modal.innerHTML = `
        <button class="popup-close" id="social-confirm-x" aria-label="Kapat">✕</button>
        <h3 class="popup-title">${escapeHTML(title)}</h3>
        <p class="social-confirm-text">${escapeHTML(message)}</p>
        <div class="popup-actions">
          <button class="btn btn-danger" id="social-confirm-ok">${escapeHTML(confirmLabel || 'Evet, Sil')}</button>
          <button class="btn btn-secondary" id="social-confirm-cancel">Vazgeç</button>
        </div>
      `;

      overlay.classList.add('visible');
      modal.classList.add('visible');

      document.getElementById('social-confirm-x')?.addEventListener('click', () => done(false));
      document.getElementById('social-confirm-cancel')?.addEventListener('click', () => done(false));
      document.getElementById('social-confirm-ok')?.addEventListener('click', () => done(true));
      overlay.onclick = () => done(false);
    });
  }

  /* ==================== YETKİ KAPISI KUTUSU ==================== */

  function renderAuthGate(container) {
    if (!container) return;
    const u = currentUser();
    if (!u) {
      container.innerHTML = `
        <div class="social-gate-box">
          <div class="social-gate-icon">🔒</div>
          <p class="social-gate-text">Yorumları ve sohbeti görmek için giriş yap</p>
          <button class="btn btn-primary btn-sm" data-open-auth="login">Giriş Yap</button>
        </div>
      `;
      container.querySelector('[data-open-auth]')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }
    if (!isApproved()) {
      container.innerHTML = `
        <div class="social-gate-box pending">
          <div class="social-gate-icon">⏳</div>
          <p class="social-gate-text">Hesabın admin onayı bekliyor. Onaylanınca yorum yazabilir ve sohbete katılabilirsin.</p>
        </div>
      `;
    }
  }

  /* ==================== GİRİŞ / KAYIT MODALI ==================== */

  function openAuthModal(initialTab, resetToken) {
    const { overlay, modal } = ensureSocialModalDOM();
    let tab = ['register', 'reset'].includes(initialTab) ? initialTab : 'login';

    function render() {
      modal.innerHTML = `
        <button class="popup-close" id="auth-modal-close" aria-label="Kapat">✕</button>
        ${tab === 'forgot' || tab === 'reset' ? `<h3 class="popup-title">${tab === 'forgot' ? 'Şifremi unuttum' : 'Yeni şifre belirle'}</h3>` : `
        <div class="auth-tabs" role="tablist">
          <button class="auth-tab-btn ${tab === 'login' ? 'active' : ''}" data-auth-tab="login">Giriş Yap</button>
          <button class="auth-tab-btn ${tab === 'register' ? 'active' : ''}" data-auth-tab="register">Kayıt Ol</button>
        </div>`}
        <div id="auth-msg" class="social-msg hidden"></div>
        ${tab === 'login' ? `
          <form id="auth-login-form" class="social-form" novalidate>
            <label class="social-field">
              <span>E-posta</span>
              <input type="email" name="email" required autocomplete="email" placeholder="ornek@posta.com" />
            </label>
            <label class="social-field">
              <span>Şifre</span>
              <input type="password" name="password" required autocomplete="current-password" placeholder="••••••••" />
            </label>
            <button type="submit" class="btn btn-primary social-submit-btn">Giriş Yap</button>
            <button type="button" class="auth-link" data-auth-tab="forgot">Şifremi unuttum</button>
          </form>
        ` : tab === 'forgot' ? `
          <form id="auth-forgot-form" class="social-form" novalidate>
            <label class="social-field">
              <span>E-posta</span>
              <input type="email" name="email" required autocomplete="email" placeholder="ornek@posta.com" />
            </label>
            <button type="submit" class="btn btn-primary social-submit-btn">Sıfırlama bağlantısı gönder</button>
            <button type="button" class="auth-link" data-auth-tab="login">Girişe dön</button>
          </form>
        ` : tab === 'reset' ? `
          <form id="auth-reset-form" class="social-form" novalidate>
            <label class="social-field">
              <span>Yeni şifre (en az 8 karakter)</span>
              <input type="password" name="password" required minlength="8" autocomplete="new-password" placeholder="En az 8 karakter" />
            </label>
            <label class="social-field">
              <span>Yeni şifre tekrar</span>
              <input type="password" name="passwordConfirm" required minlength="8" autocomplete="new-password" placeholder="Şifreyi tekrar gir" />
            </label>
            <button type="submit" class="btn btn-primary social-submit-btn">Şifreyi değiştir</button>
          </form>
        ` : `
          <form id="auth-register-form" class="social-form" novalidate>
            <label class="social-field">
              <span>Ad / Takma Ad</span>
              <input type="text" name="name" required maxlength="60" autocomplete="name" placeholder="Örn: Arda" />
            </label>
            <label class="social-field">
              <span>E-posta</span>
              <input type="email" name="email" required autocomplete="email" placeholder="ornek@posta.com" />
            </label>
            <label class="social-field">
              <span>Şifre (en az 8 karakter)</span>
              <input type="password" name="password" required minlength="8" autocomplete="new-password" placeholder="En az 8 karakter" />
            </label>
            <label class="social-field">
              <span>Şifre Tekrar</span>
              <input type="password" name="passwordConfirm" required minlength="8" autocomplete="new-password" placeholder="Şifreyi tekrar gir" />
            </label>
            <button type="submit" class="btn btn-primary social-submit-btn">Kayıt Ol</button>
          </form>
        `}
      `;

      document.getElementById('auth-modal-close')?.addEventListener('click', closeSocialModal);
      // Yeni şifre ekranı yanlışlıkla dışarı dokununca kapanmasın (bağlantı tekrar istenmesin)
      overlay.onclick = tab === 'reset' ? null : closeSocialModal;

      modal.querySelectorAll('[data-auth-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          tab = btn.dataset.authTab;
          render();
        });
      });

      const msgEl = document.getElementById('auth-msg');

      const loginForm = document.getElementById('auth-login-form');
      if (loginForm) {
        loginForm.addEventListener('submit', async e => {
          e.preventDefault();
          setStatusMsg(msgEl, '');
          const fd = new FormData(loginForm);
          const email = String(fd.get('email') || '').trim();
          const password = String(fd.get('password') || '');
          if (!email || !password) {
            setStatusMsg(msgEl, 'E-posta ve şifre gerekli.', 'error');
            return;
          }
          const btn = loginForm.querySelector('button[type="submit"]');
          btn.disabled = true;
          btn.textContent = 'Giriş yapılıyor...';
          try {
            await pb.collection('users').authWithPassword(email, password);
            closeSocialModal();
          } catch (err) {
            setStatusMsg(
              msgEl,
              err && err.status === 0
                ? 'Sunucuya bağlanılamadı.'
                : 'E-posta veya şifre hatalı',
              'error'
            );
            btn.disabled = false;
            btn.textContent = 'Giriş Yap';
          }
        });
      }

      const forgotForm = document.getElementById('auth-forgot-form');
      if (forgotForm) {
        forgotForm.addEventListener('submit', async e => {
          e.preventDefault();
          setStatusMsg(msgEl, '');
          const email = String(new FormData(forgotForm).get('email') || '').trim();
          if (!email.includes('@')) {
            setStatusMsg(msgEl, 'Geçerli bir e-posta adresi gir.', 'error');
            return;
          }
          const btn = forgotForm.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            await pb.collection('users').requestPasswordReset(email);
            // Hesap var mı yok mu belli etmeyen tek yanıt (PocketBase ikisinde de 204 döner)
            setStatusMsg(msgEl, 'Bu e-postayla bir hesap varsa sıfırlama bağlantısı gönderildi. Birkaç dakikada gelmezse (spam klasörüne de bak) admine yaz, yardımcı olur.', 'success');
          } catch (err) {
            setStatusMsg(msgEl, err.status === 0 ? 'Sunucuya bağlanılamadı. İnternetini kontrol et.'
              : err.status === 400 ? 'Geçerli bir e-posta adresi gir.'
              : err.status === 429 ? 'Çok sık denedin, biraz sonra tekrar dene.'
              : 'Sunucu hatası. Daha sonra tekrar dene.', 'error');
          } finally {
            btn.disabled = false;
          }
        });
      }

      const resetForm = document.getElementById('auth-reset-form');
      if (resetForm) {
        resetForm.addEventListener('submit', async e => {
          e.preventDefault();
          setStatusMsg(msgEl, '');
          const fd = new FormData(resetForm);
          const password = String(fd.get('password') || '');
          const passwordConfirm = String(fd.get('passwordConfirm') || '');
          if (password.length < 8 || password !== passwordConfirm) {
            setStatusMsg(msgEl, password.length < 8 ? 'Şifre en az 8 karakter olmalı.' : 'Şifreler birbiriyle eşleşmiyor.', 'error');
            return;
          }
          const btn = resetForm.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            await pb.collection('users').confirmPasswordReset(resetToken, password, passwordConfirm);
            pb.authStore.clear(); // şifre değişince eski oturum jetonu geçersiz
            tab = 'login';
            render();
            setStatusMsg(document.getElementById('auth-msg'), 'Şifren değişti. Yeni şifrenle giriş yap.', 'success');
          } catch (err) {
            if (err.response?.data?.token) {
              tab = 'forgot';
              render();
              setStatusMsg(document.getElementById('auth-msg'), 'Bağlantı geçersiz ya da süresi dolmuş. Aşağıdan yeni bir bağlantı iste.', 'error');
              return;
            }
            setStatusMsg(msgEl, err.status === 0 ? 'Sunucuya bağlanılamadı. İnternetini kontrol et.'
              : err.response?.data?.password ? 'Bu şifre kabul edilmedi. Daha farklı, en az 8 karakterlik bir şifre dene.'
              : 'Şifre değiştirilemedi. Daha sonra tekrar dene.', 'error');
            btn.disabled = false;
          }
        });
      }

      const regForm = document.getElementById('auth-register-form');
      if (regForm) {
        regForm.addEventListener('submit', async e => {
          e.preventDefault();
          setStatusMsg(msgEl, '');
          const fd = new FormData(regForm);
          const name = String(fd.get('name') || '').trim();
          const email = String(fd.get('email') || '').trim();
          const password = String(fd.get('password') || '');
          const passwordConfirm = String(fd.get('passwordConfirm') || '');

          if (!name) {
            setStatusMsg(msgEl, 'Lütfen bir ad gir.', 'error');
            return;
          }
          if (!email || !email.includes('@')) {
            setStatusMsg(msgEl, 'Geçerli bir e-posta adresi gir.', 'error');
            return;
          }
          if (password.length < 8) {
            setStatusMsg(msgEl, 'Şifre en az 8 karakter olmalı.', 'error');
            return;
          }
          if (password !== passwordConfirm) {
            setStatusMsg(msgEl, 'Şifreler birbiriyle eşleşmiyor.', 'error');
            return;
          }

          const btn = regForm.querySelector('button[type="submit"]');
          btn.disabled = true;
          btn.textContent = 'Kayıt olunuyor...';
          try {
            // approved veya role ASLA gönderilmez
            await pb.collection('users').create({
              name,
              email,
              password,
              passwordConfirm,
              emailVisibility: false
            });
            await pb.collection('users').authWithPassword(email, password);
            closeSocialModal();
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Kayıt başarısız. E-posta zaten kullanılıyor olabilir.'), 'error');
            btn.disabled = false;
            btn.textContent = 'Kayıt Ol';
          }
        });
      }
    }

    overlay.classList.add('visible');
    modal.classList.add('visible');
    render();
  }

  // Sıfırlama mailindeki bağlantı: /#sifre-sifirla=<token>. Jeton adres çubuğunda ve geçmişte bırakılmaz.
  function openResetFromHash() {
    const m = location.hash.match(/^#sifre-sifirla=(.*)$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    openAuthModal('reset', m[1]);
  }

  /* ==================== PROFİL & AVATAR ==================== */

  function avatarHTML(user, cls) {
    if (user?.avatar) {
      return `<img class="avatar ${cls || ''}" src="${escapeHTML(pb.files.getURL(user, user.avatar, { thumb: '96x96' }))}" alt="" />`;
    }
    const initials = String(user?.name || 'Üye').trim().split(/\s+/).slice(0, 2)
      .map(w => Array.from(w)[0] || '').join('').toLocaleUpperCase('tr-TR');
    return `<span class="avatar ${cls || ''}" aria-hidden="true">${escapeHTML(initials)}</span>`;
  }

  function openSheet(html) {
    const { overlay, modal } = ensureSocialModalDOM();
    modal.innerHTML = `<button class="popup-close" data-close aria-label="Kapat">✕</button>${html}`;
    overlay.classList.add('visible');
    modal.classList.add('visible');
    overlay.onclick = closeSocialModal;
    modal.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); closeSocialModal(); } };
    const x = modal.querySelector('[data-close]');
    x.addEventListener('click', closeSocialModal);
    x.focus();
    return modal;
  }

  // Video penceresi (#event-popup) ayrı bir DOM; bu kart onun üstünde açılır
  async function openProfileCard(userId) {
    const slot = openSheet(`<div class="profile-card"><div class="social-loading">Yükleniyor...</div></div>`).querySelector('.profile-card');
    try {
      const u = await pb.collection('users').getOne(userId, { requestKey: null });
      if (!slot.isConnected) return;
      const role = u.role === 'admin' || u.founder ? 'admin' : (u.approved ? 'approved' : 'pending');
      slot.innerHTML = `
        ${avatarHTML(u, 'avatar-lg')}
        <h3 class="popup-title">${escapeHTML(u.name || 'Üye')}</h3>
        <span class="social-role-badge ${role}">${u.founder ? 'Kurucu' : { admin: 'Admin', approved: 'Üye', pending: 'Onay bekliyor' }[role]}</span>
        ${u.bio ? `<p class="profile-bio">${formatMultiline(u.bio)}</p>` : ''}
      `;
    } catch (err) {
      if (slot.isConnected) slot.innerHTML = `<div class="social-empty">${escapeHTML(formatError(err, 'Profil yüklenemedi.'))}</div>`;
    }
  }

  // Telefon fotoğrafları 5 MB'ı aşabilir: yüklemeden önce en fazla 512 px'e küçült
  async function resizeImage(file, max = 512, fallback = 'image/jpeg') {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const encode = type => new Promise(res => canvas.toBlob(res, type, 0.85));
      let blob = await encode('image/webp');
      if (blob && blob.type !== 'image/webp') blob = await encode(fallback); // WebP üretemeyen tarayıcı PNG döndürür
      if (!blob) throw new Error('toBlob');
      return new File([blob], `foto.${blob.type.split('/')[1]}`, { type: blob.type });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function openProfileEditor() {
    const u = currentUser();
    if (!u) return;
    const modal = openSheet(`
      <h3 class="popup-title">Profili düzenle</h3>
      <div class="social-msg hidden" data-msg></div>
      <form class="social-form" novalidate>
        <div class="profile-photo-row">
          <div data-preview>${avatarHTML(u, 'avatar-lg')}</div>
          <label class="btn btn-secondary btn-sm profile-pick">Fotoğraf seç<input type="file" accept="image/*" class="sr-file" /></label>
          <button type="button" class="btn btn-secondary btn-sm profile-pick" data-remove>Fotoğrafı kaldır</button>
        </div>
        <label class="social-field"><span>Ad / Takma Ad</span><input type="text" name="name" maxlength="60" autocomplete="name" value="${escapeHTML(u.name || '')}" /></label>
        <label class="social-field"><span>Hakkında (<b data-count></b> / 160)</span><textarea name="bio" maxlength="160">${escapeHTML(u.bio || '')}</textarea></label>
        <button type="submit" class="btn btn-primary social-submit-btn">Kaydet</button>
      </form>
    `);

    const form = modal.querySelector('form');
    const msg = modal.querySelector('[data-msg]');
    const preview = modal.querySelector('[data-preview]');
    const removeBtn = modal.querySelector('[data-remove]');
    const fileInput = form.querySelector('input[type="file"]');
    const saveBtn = form.querySelector('[type="submit"]');
    let photo; // undefined: dokunma, null: kaldır, File: yükle
    let previewUrl = '';

    const count = () => { modal.querySelector('[data-count]').textContent = form.elements.bio.value.length; };
    count();
    form.elements.bio.addEventListener('input', count);
    removeBtn.classList.toggle('hidden', !u.avatar);

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      setStatusMsg(msg, '');
      saveBtn.disabled = true;
      try {
        photo = await resizeImage(file);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(photo);
        preview.innerHTML = `<img class="avatar avatar-lg" src="${previewUrl}" alt="Seçilen fotoğraf" />`;
        removeBtn.classList.remove('hidden');
      } catch (err) {
        setStatusMsg(msg, 'Bu fotoğraf açılamadı. JPEG, PNG veya WebP bir fotoğraf seç.', 'error');
      } finally {
        saveBtn.disabled = false;
      }
    });

    removeBtn.addEventListener('click', () => {
      photo = null;
      preview.innerHTML = avatarHTML({ name: form.elements.name.value }, 'avatar-lg');
      removeBtn.classList.add('hidden');
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      setStatusMsg(msg, '');
      const name = form.elements.name.value.trim();
      if (!name) {
        setStatusMsg(msg, 'Lütfen bir ad gir.', 'error');
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Kaydediliyor...';
      try {
        // SDK kendi kaydını güncelleyince authStore'u yeniler; onChange arayüzü tazeler
        await pb.collection('users').update(u.id, {
          name,
          bio: form.elements.bio.value.trim(),
          ...(photo !== undefined && { avatar: photo })
        });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        if (form.isConnected) closeSocialModal();
      } catch (err) {
        setStatusMsg(msg, formatError(err, 'Profil kaydedilemedi.'), 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Kaydet';
      }
    });
  }

  /* ==================== OKUNMAMIŞ ROZETLERİ ==================== */

  // Son okuma zamanı kullanıcı başına, sunucunun `created` değeriyle tutulur (cihaz saati değil)
  const UNREAD = {
    chat: { col: 'messages', page: 'page-chat', label: 'Sohbet' },
    ann: { col: 'announcements', page: 'page-announcements', label: 'Duyurular' }
  };
  const unreadSeq = { chat: 0, ann: 0 }; // eskimiş sayım sonuçlarını eler
  const unreadTimers = {};
  let unreadUid = null;
  let unreadUnsubs = [];
  let annNewest = '';

  const seenKey = kind => `agx_seen_${kind}_${unreadUid}`;
  const isViewing = kind => getActivePageId() === UNREAD[kind].page && document.visibilityState === 'visible';
  const newestCreated = list => list.reduce((max, r) => (r.created > max ? r.created : max), '');

  function setBadge(kind, n) {
    const { page, label } = UNREAD[kind];
    document.querySelectorAll(`.nav-btn[data-page="${page}"], .bnav-btn[data-page="${page}"]`).forEach(btn => {
      let badge = btn.querySelector('.nav-badge');
      if (!n) {
        badge?.remove();
        btn.removeAttribute('aria-label');
        return;
      }
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        badge.setAttribute('aria-hidden', 'true');
        btn.appendChild(badge);
      }
      badge.textContent = n > 99 ? '99+' : String(n);
      btn.setAttribute('aria-label', `${label}, ${n} okunmamış`);
    });
  }

  // Sunucuya "sohbeti gördüm": bildirimde okunmamışlar oradan sayılır. 3 sn'de en çok bir istek, sonuncusu kaybolmaz.
  let okunduSon = 0;
  let okunduZaman = null;

  function okunduGonder() {
    clearTimeout(okunduZaman);
    okunduZaman = null;
    if (!unreadUid) return;
    okunduSon = Date.now();
    pb.send('/api/agaflix/sohbet-okundu', { method: 'POST', requestKey: null }).catch(() => {}); // eski sunucu: sessiz geç
  }

  function okunduBildir() {
    if (!okunduZaman) okunduZaman = setTimeout(okunduGonder, Math.max(0, okunduSon + 3000 - Date.now()));
  }

  function markSeen(kind, created) {
    if (!unreadUid) return;
    if (kind === 'chat' && created) okunduBildir();
    if (created && created > (localStorage.getItem(seenKey(kind)) || '')) localStorage.setItem(seenKey(kind), created);
    unreadSeq[kind]++;
    clearTimeout(unreadTimers[kind]);
    setBadge(kind, 0);
  }

  async function countUnread(kind) {
    const uid = unreadUid;
    if (!uid) return;
    const seq = ++unreadSeq[kind];
    const seen = localStorage.getItem(seenKey(kind));
    const col = pb.collection(UNREAD[kind].col);
    try {
      // requestKey: null -> sayfanın kendi istekleriyle birbirini iptal etmesin
      const res = await col.getList(1, 1, !seen
        ? { sort: '-created', fields: 'created', requestKey: null }
        : {
          filter: pb.filter(kind === 'chat' ? 'created > {:s} && user != {:u}' : 'created > {:s}', { s: seen, u: uid }),
          fields: 'id',
          requestKey: null
        });
      if (uid !== unreadUid || seq !== unreadSeq[kind]) return;
      // İlk kullanım: en yeni kayıttan başla, geçmiş okunmamış sayılmasın
      if (!seen) localStorage.setItem(seenKey(kind), res.items[0]?.created || '1970-01-01 00:00:00.000Z');
      setBadge(kind, seen ? res.totalItems : 0);
    } catch (err) {
      console.warn('Okunmamış sayısı alınamadı:', err);
    }
  }

  function recountLater(kind) {
    clearTimeout(unreadTimers[kind]);
    unreadTimers[kind] = setTimeout(() => countUnread(kind), 500);
  }

  function syncUnread() {
    const uid = isApproved() ? currentUser().id : null;
    if (uid === unreadUid) return;
    unreadUnsubs.forEach(safeUnsub);
    unreadUnsubs = [];
    unreadUid = uid;
    clearTimeout(okunduZaman); // bekleyen istek yeni hesaba yazılmasın
    okunduZaman = null;
    okunduSon = 0;
    Object.keys(UNREAD).forEach(kind => {
      markSeen(kind, ''); // bekleyen zamanlayıcıyı ve rozeti temizle
      setBadge(kind, 0);
      if (!uid) return;
      countUnread(kind);
      // Sayfa aboneliklerinden bağımsız dinleyici: dönen fonksiyon yalnız bunu kaldırır
      pb.collection(UNREAD[kind].col).subscribe('*', e => {
        if (uid !== unreadUid || !e.record) return;
        if (e.action === 'delete') recountLater(kind);
        else if (e.action === 'create' && !(kind === 'chat' && e.record.user === uid)) {
          if (isViewing(kind)) markSeen(kind, e.record.created);
          else recountLater(kind);
        }
      }).then(unsub => {
        if (uid === unreadUid) unreadUnsubs.push(unsub);
        else safeUnsub(unsub);
      }).catch(err => console.warn('Okunmamış aboneliği başlatılamadı:', err));
    });
  }

  document.addEventListener('visibilitychange', () => {
    // Arka plana geçerken bekleyen hemen gitsin: geç giderse görmediklerini de okunmuş sayar
    if (document.visibilityState !== 'visible' && okunduZaman) okunduGonder();
    if (document.visibilityState !== 'visible' || !unreadUid) return;
    Object.keys(UNREAD).forEach(kind => {
      if (isViewing(kind)) markSeen(kind, kind === 'chat' ? newestCreated(chatMessagesCache) : annNewest);
      else countUnread(kind);
    });
  });

  /* ==================== NAV HESAP MENÜSÜ ==================== */

  function closeAccountMenu() {
    const menu = document.getElementById('nav-account-menu');
    if (menu) menu.classList.add('hidden');
  }

  function updateNavAuth() {
    const adminBtn = document.getElementById('nav-admin-btn');
    if (adminBtn) {
      adminBtn.classList.toggle('hidden', !isAdmin());
    }
    document.getElementById('games-add-btn')?.classList.toggle('hidden', !isAdmin());

    const accBtn = document.getElementById('nav-account-btn');
    if (!accBtn) return;

    const u = currentUser();
    if (!u) {
      accBtn.classList.remove('logged-in');
      accBtn.innerHTML = `<span class="nav-acc-label">Giriş Yap</span>`;
      closeAccountMenu();
      return;
    }

    accBtn.classList.add('logged-in');
    const displayName = u.name || u.email || 'Üye';
    accBtn.innerHTML = `
      ${avatarHTML(u, 'avatar-xs')}
      <span class="nav-acc-dot ${isAdmin() ? 'admin' : (isApproved() ? 'approved' : 'pending')}"></span>
      <span class="nav-acc-label">${escapeHTML(displayName)}</span>
    `;
  }

  function toggleAccountMenu(fromBottom) {
    const u = currentUser();
    if (!u) {
      openAuthModal('login');
      return;
    }

    let menu = document.getElementById('nav-account-menu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'nav-account-menu';
      menu.className = 'nav-account-menu hidden';
      document.body.appendChild(menu);
    }

    const wasHidden = menu.classList.contains('hidden');
    if (!wasHidden) {
      closeAccountMenu();
      return;
    }

    const roleLabel = isFounder() ? 'Kurucu' : isAdmin() ? 'Admin' : (isApproved() ? 'Üye' : 'Onay bekliyor');
    const roleCls = isAdmin() || isFounder() ? 'admin' : (isApproved() ? 'approved' : 'pending');

    menu.innerHTML = `
      <div class="nav-acc-menu-head">
        ${avatarHTML(u)}
        <strong class="nav-acc-menu-name">${escapeHTML(u.name || 'Üye')}</strong>
        <span class="social-role-badge ${roleCls}">${roleLabel}</span>
      </div>
      ${u.email ? `<div class="nav-acc-menu-email">${escapeHTML(u.email)}</div>` : ''}
      ${pushEklentisi() ? `<button class="btn btn-secondary btn-sm nav-acc-logout-btn" id="nav-push-btn">Bildirimler…</button>
      <p class="nav-acc-push-hint hidden" id="nav-push-hint" role="status"></p>` : ''}
      <button class="btn btn-secondary btn-sm nav-acc-logout-btn" id="nav-profile-edit-btn">Profili düzenle</button>
      <button class="btn btn-secondary btn-sm nav-acc-logout-btn" id="nav-logout-btn">Çıkış Yap</button>
    `;

    // Konumlandır
    const accBtn = document.getElementById('nav-account-btn');
    menu.classList.toggle('from-bottom', fromBottom === true);
    menu.style.top = menu.style.right = '';
    if (accBtn && fromBottom !== true) {
      const rect = accBtn.getBoundingClientRect();
      menu.style.top = `${rect.bottom + 8}px`;
      menu.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
    }

    menu.classList.remove('hidden');

    renderPushDurum();
    document.getElementById('nav-push-btn')?.addEventListener('click', e => {
      e.stopPropagation();
      pushDokun(document.getElementById('nav-push-hint'));
    });
    document.getElementById('nav-profile-edit-btn').addEventListener('click', () => {
      closeAccountMenu();
      openProfileEditor();
    });
    document.getElementById('nav-logout-btn')?.addEventListener('click', () => {
      closeAccountMenu();
      pb.authStore.clear();
    });
  }

  function bindNavAccount() {
    document.getElementById('games-add-btn')?.addEventListener('click', () => {
      adminActiveTab = 'content:games';
      showPage('page-admin');
    });
    const accBtn = document.getElementById('nav-account-btn');
    if (accBtn) {
      accBtn.addEventListener('click', e => {
        e.stopPropagation();
        toggleAccountMenu();
      });
    }
    document.getElementById('bnav-profile')?.addEventListener('click', e => {
      e.stopPropagation();
      toggleAccountMenu(true);
    });
    document.addEventListener('click', e => {
      const menu = document.getElementById('nav-account-menu');
      const accBtnEl = document.getElementById('nav-account-btn');
      if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target) && (!accBtnEl || !accBtnEl.contains(e.target))) {
        closeAccountMenu();
      }
    });
  }

  function getActivePageId() {
    const active = document.querySelector('.page.active');
    return active ? active.id : 'page-home';
  }

  function refreshActiveSocialUI() {
    const pageId = getActivePageId();
    renderHomeAnnouncementBar();
    if (pageId === 'page-chat') initChatPage();
    if (pageId === 'page-announcements') initAnnouncementsPage();
    // Profil kaydı da buraya düşer: kaydedilmemiş admin değişikliklerini silme
    if (pageId === 'page-admin' && !window.hasUnsavedAdminContent?.()) initAdminPage();

    // Açık yorum alanı (pencere ya da senaryo bölümü) varsa yenile
    const box = activeCommentContainer;
    if (box && box.isConnected && activeCommentSlug) {
      const marks = document.getElementById('video-marks');
      if (marks) renderVideoMarks(marks, activeCommentSlug);
      renderVideoComments(box, activeCommentSlug);
    }
  }

  /* ==================== VİDEOLAR VERİTABANINDAN ==================== */

  async function loadVideosFromServer() {
    try {
      const records = await pb.collection('videos').getFullList({
        sort: 'sort,-publishDate'
      });
      if (!Array.isArray(records) || records.length === 0) return;

      const mapped = records.map(r => ({
        id: r.slug || r.id,
        pbId: r.id,
        title: r.title || '',
        series: r.series || 'Diğer',
        thumbnail: r.thumbnail || youtubeThumb(r.youtubeUrl) || 'assets/logo.png',
        youtubeUrl: r.youtubeUrl || '',
        publishDate: r.publishDate || null,
        status: r.status || 'published',
        game: r.game || null,
        duration: r.duration || '--',
        description: r.description || '',
        sort: typeof r.sort === 'number' ? r.sort : 0
      }));

      if (typeof AGAFLIX_DATA !== 'undefined') {
        AGAFLIX_DATA.videos = mapped;
      }

      const activePage = getActivePageId();
      if (activePage === 'page-home') {
        if (typeof renderHomeVideos === 'function') renderHomeVideos();
        if (typeof animateHeroStats === 'function') animateHeroStats();
      } else if (activePage === 'page-videos') {
        if (typeof renderVideos === 'function') renderVideos();
      }
    } catch (err) {
      console.warn('Videolar sunucudan yüklenemedi, yerel veri kullanılıyor:', err);
    }
  }

  /* ==================== TÜM İÇERİK VERİTABANINDAN ==================== */

  function applyChannelLinks(url) {
    const clean = safeUrl(url);
    if (!clean) return;
    document.querySelectorAll('a[data-channel-link], a.nav-yt, .hero-actions a[href*="youtube.com"]').forEach(a => {
      a.href = clean;
    });
  }

  async function loadContentFromServer() {
    try {
      const records = await pb.collection('content').getFullList();
      if (!Array.isArray(records) || records.length === 0) return;

      let updated = false;
      for (const rec of records) {
        if (!rec || !rec.key || rec.data == null) continue;
        const { key, data } = rec;

        if (key === 'site') {
          if (typeof data === 'object' && data.channelUrl) {
            if (typeof AGAFLIX_DATA !== 'undefined') {
              AGAFLIX_DATA.channelUrl = data.channelUrl;
            }
            applyChannelLinks(data.channelUrl);
            updated = true;
          }
        } else if (key === 'productions') {
          if (typeof AGAFLIX_DATA !== 'undefined' && Array.isArray(data)) {
            AGAFLIX_DATA.productions = data;
            updated = true;
          }
        } else if (key === 'events') {
          if (typeof AGAFLIX_DATA !== 'undefined' && Array.isArray(data)) {
            AGAFLIX_DATA.events = data;
            updated = true;
          }
        } else if (key === 'games') {
          if (typeof AGAFLIX_DATA !== 'undefined' && Array.isArray(data)) {
            AGAFLIX_DATA.games = data;
            updated = true;
          }
        } else if (key === 'agalar') {
          if (typeof AGAFLIX_AGALAR !== 'undefined' && Array.isArray(data)) {
            AGAFLIX_AGALAR.splice(0, AGAFLIX_AGALAR.length, ...data);
            updated = true;
          }
        } else if (key === 'stories') {
          if (typeof AGAFLIX_STORIES !== 'undefined' && data && typeof data === 'object') {
            Object.keys(AGAFLIX_STORIES).forEach(k => delete AGAFLIX_STORIES[k]);
            Object.assign(AGAFLIX_STORIES, data);
            updated = true;
          }
        } else if (key === 'wrapped2026') {
          if (typeof AGAFLIX_WRAPPED_2026 !== 'undefined' && data && typeof data === 'object') {
            Object.keys(AGAFLIX_WRAPPED_2026).forEach(k => delete AGAFLIX_WRAPPED_2026[k]);
            Object.assign(AGAFLIX_WRAPPED_2026, data);
            updated = true;
          }
        }
      }

      if (updated) {
        const activeId = getActivePageId();
        if (activeId && activeId !== 'page-admin' && typeof showPage === 'function') {
          showPage(activeId);
        }
      }
    } catch (err) {
      console.warn('İçerik sunucudan yüklenemedi, yerel veri kullanılıyor:', err);
    }
  }

  /* ==================== REALTIME ABONELİK TEMİZLİĞİ ==================== */

  function safeUnsub(fn) {
    if (typeof fn === 'function') {
      try {
        fn();
      } catch (e) {
        // sessiz geç
      }
    }
  }

  function unsubscribeVideoComments() {
    commentGen++;
    safeUnsub(unsubComments);
    unsubComments = null;
    activeCommentSlug = null;
    activeCommentContainer = null;
  }

  function leaveSocialPages(nextPageId) {
    if (nextPageId !== 'page-writer' && activeCommentContainer?.closest('#page-writer')) unsubscribeVideoComments();
    if (nextPageId !== 'page-chat') {
      chatSelection?.();
      document.querySelectorAll('.chat-video').forEach(v => v.pause());
      safeUnsub(unsubChat);
      unsubChat = null;
      safeUnsub(unsubReactions);
      unsubReactions = null;
      chatGen++;
    }
    if (nextPageId !== 'page-announcements') {
      stopPolls();
      safeUnsub(unsubAnnouncements);
      unsubAnnouncements = null;
    }
  }

  /* ==================== VİDEO YORUMLARI ==================== */

  function commentItemHTML(c) {
    const u = currentUser();
    const author = (c.expand && c.expand.user && c.expand.user.name) ? c.expand.user.name : 'Üye';
    const canDelete = Boolean(u && (c.user === u.id || isAdmin()));
    return `
      <div class="comment-item" data-comment-id="${escapeHTML(c.id)}">
        <div class="comment-head">
          <button type="button" class="comment-author author-btn" data-profile="${escapeHTML(c.user)}">${avatarHTML(c.expand?.user, 'avatar-sm')}<span>${escapeHTML(author)}</span></button>
          <div class="comment-head-right">
            <span class="comment-time">${escapeHTML(relativeTime(c.created))}</span>
            ${canDelete ? `<button class="comment-del-btn" data-del-comment="${escapeHTML(c.id)}" title="Yorumu sil">Sil</button>` : ''}
          </div>
        </div>
        <div class="comment-body">${formatMultiline(c.text)}</div>
      </div>
    `;
  }

  /* ==================== PUAN GÖRÜNÜMÜ ==================== */

  // Ortalama, renk ve söz tek yerden; renk ve söz ekranda görünen yuvarlanmış değere göre
  function scoreLook(avg) {
    if (avg == null) return { style: '', text: '–', word: 'Henüz puan yok' };
    const v = Math.round(avg * 10) / 10;
    const tier = getWriterScoreColor(v); // Gelişim Matrisi ile aynı kademeler (writer.js)
    return {
      style: `--score-bg:${tier.stroke}`,
      text: v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      word: tier.label
    };
  }

  const averageOf = list => list.length ? list.reduce((sum, r) => sum + r.score, 0) / list.length : null;

  let scoresUid = null;
  let scoresSeq = 0;
  let ratingsByItem = new Map(); // içerik anahtarı -> [{ user, score }]

  function applyScores(root = document) {
    root.querySelectorAll('[data-rate-item]').forEach(wrap => {
      const list = ratingsByItem.get(wrap.dataset.rateItem) || [];
      const look = list.length ? scoreLook(averageOf(list)) : null;
      const mine = list.find(r => r.user === scoresUid)?.score;
      wrap.querySelector('.score-cards')?.remove();
      if (look) wrap.insertAdjacentHTML('beforeend', `<div class="score-cards"><span class="score-badge score-card" style="${look.style}" role="img" aria-label="Üye puanı ${look.text}, ${look.word}">${look.text}</span>${mine ? `<span class="score-mine" style="${scoreLook(mine).style}">Sen <strong>${mine}</strong></span>` : ''}</div>`);
      // role="button" kartta içerik okunmaz: puan kartın adına da yazılır
      const button = wrap.closest('[role="button"][aria-label]');
      if (!button) return;
      button.dataset.label ||= button.getAttribute('aria-label');
      button.setAttribute('aria-label', button.dataset.label + (look ? `, üye puanı ${look.text}` : '') + (mine ? `, senin puanın ${mine}` : ''));
    });
    // Yazar Köşesi: editör puanının yanında üye puanı (seride bütün bölümlerin puanları birlikte)
    root.querySelectorAll('[data-rate-avg]').forEach(el => {
      const list = el.dataset.rateAvg.split(' ').flatMap(item => ratingsByItem.get(item) || []);
      const look = scoreLook(averageOf(list));
      el.classList.toggle('hidden', !list.length);
      el.style.cssText = look.style;
      el.innerHTML = `Üye <strong>${look.text}</strong>`;
    });
  }

  // Bütün puanlar tek istekle alınır, kart başına istek yok
  async function syncScores() {
    const uid = isApproved() ? currentUser().id : null;
    if (uid === scoresUid) return;
    scoresUid = uid;
    const seq = ++scoresSeq;
    ratingsByItem = new Map();
    applyScores();
    if (!uid) return;
    try {
      const rows = await pb.collection('ratings').getFullList({ fields: 'item,user,score', requestKey: null });
      if (seq !== scoresSeq) return;
      rows.forEach(r => ratingsByItem.set(r.item, [...(ratingsByItem.get(r.item) || []), r]));
      applyScores();
    } catch (err) {
      if (err.status !== 404) console.warn('Puanlar alınamadı:', err);
    }
  }

  // Puan satırları: ratings koleksiyonu yoksa (eski sunucu) gizli kalır.
  // Dönen işlev puanları yeniden yükler; onList her yüklemede listeyi alır.
  function renderRating(box, item, alive, onList) {
    let list = [];
    let busy = false;
    const msgEl = box.querySelector('.social-msg');
    const membersEl = box.querySelector('.rating-members');
    const ownEl = box.querySelector('.rating-own');
    const bigEl = membersEl.querySelector('.score-lg');
    const wordEl = membersEl.querySelector('.rating-word');
    const countEl = membersEl.querySelector('.rating-count');
    const distEl = membersEl.querySelector('.rating-bar');
    const votersEl = membersEl.querySelector('.rating-voters');
    let seq = 0;
    const uid = currentUser().id;
    const mine = () => list.find(r => r.user === uid);
    const slider = box.querySelector('.rating-slider');
    const mineEl = ownEl.querySelector('.score-lg');
    const mineWord = ownEl.querySelector('.rating-word');
    const removeBtn = ownEl.querySelector('.rating-remove');
    const segsEl = ownEl.querySelector('.rating-segs');
    segsEl.innerHTML = Array.from({ length: 10 }, (_, i) => `<span style="${scoreLook(i + 1).style}"></span>`).join('');
    let dragging = false;
    let wanted = null; // kaydedilecek değer, 0 = puanı kaldır
    let saveTimer = null;
    let cancelled = false; // dokunuş sayfa kaydırmaya döndü

    // Yalnız görünüm: üzerine gelme önizlemesi girişin değerini değiştirmez, yoksa tıklama olayı doğmaz
    const showMine = score => {
      mineEl.style.cssText = score ? scoreLook(score).style : '';
      mineEl.textContent = score || '';
      mineWord.textContent = score ? scoreLook(score).word : 'Tıkla ya da kaydır';
      [...segsEl.children].forEach((seg, i) => seg.classList.toggle('on', i < score));
    };

    const paintMine = score => {
      slider.value = score;
      slider.setAttribute('aria-valuetext', score ? `${score}, ${scoreLook(score).word}` : 'Puan yok');
      removeBtn.disabled = !score;
      showMine(score);
    };

    const paint = () => {
      const look = scoreLook(averageOf(list));
      bigEl.style.cssText = list.length ? look.style : '';
      bigEl.textContent = list.length ? look.text : '';
      wordEl.textContent = look.word;
      countEl.textContent = list.length ? `${list.length} üye puanı` : '';
      const parts = [[10, 10], [9, 9], [8, 8], [7, 7], [6, 6], [5, 5], [1, 4]].map(([min, max]) => ({
        n: list.filter(r => r.score >= min && r.score <= max).length,
        look: scoreLook(max)
      })).filter(p => p.n);
      distEl.innerHTML = parts.map(p => `<span style="${p.look.style};flex-grow:${p.n}"></span>`).join('');
      distEl.setAttribute('aria-label', `Puan dağılımı: ${parts.map(p => `${p.look.word} ${p.n}`).join(', ') || 'puan yok'}`);
      // Kimin kaç verdiğini yalnız bu içeriğe puan veren görür
      votersEl.classList.toggle('hidden', !mine());
      votersEl.querySelector('ul').innerHTML = mine() ? [...list].sort((a, b) => b.score - a.score).map(r => `
        <li>${avatarHTML(r.expand?.user, 'avatar-sm')}<span>${escapeHTML(r.expand?.user?.name || 'Üye')}</span><span class="score-badge" style="${scoreLook(r.score).style}">${r.score}</span></li>`).join('') : '';
      onList(list);
      if (!dragging && wanted === null) paintMine(mine()?.score || 0);
    };
    // keep: pencere kapansa da liste güncel kalsın, sıradaki kayıt eski kayda göre yapılmasın
    const load = async keep => {
      const mySeq = ++seq;
      const res = await pb.collection('ratings').getFullList({ filter: pb.filter('item = {:i}', { i: item }), expand: 'user', requestKey: null });
      if (mySeq !== seq) return;
      // Pencere kapanmış olsa da karttaki ortalama güncellensin
      if (scoresUid === uid) {
        ratingsByItem.set(item, res);
        applyScores();
      }
      if (keep) list = res;
      if (!alive()) return;
      list = res;
      paint();
      membersEl.classList.remove('hidden');
      ownEl.classList.remove('hidden');
    };

    // Sürüklerken yalnız önizleme, bırakınca kayıt. Kayıt sürerken gelen yeni değer sıraya girer.
    const save = async () => {
      if (busy || wanted === null || currentUser()?.id !== uid) return;
      busy = true;
      setStatusMsg(msgEl, '');
      try {
        while (wanted !== null) {
          const score = wanted;
          const old = mine();
          if (score !== (old?.score || 0)) {
            if (!score) await pb.collection('ratings').delete(old.id);
            else if (old) await pb.collection('ratings').update(old.id, { score });
            else await pb.collection('ratings').create({ item, user: uid, score });
          }
          if (wanted === score) wanted = null;
          await load(true);
        }
      } catch (err) {
        wanted = null;
        dragging = false;
        await load(true).catch(() => {}); // başka cihazda değişmiş olabilir
        setStatusMsg(msgEl, formatError(err, 'Puan kaydedilemedi.'), 'error');
      } finally {
        busy = false;
      }
    };
    const commit = score => {
      dragging = false;
      wanted = score;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 300); // ok tuşuyla art arda değişimde tek kayıt
    };
    const restore = () => {
      dragging = false;
      paintMine(wanted ?? (mine()?.score || 0));
    };
    slider.addEventListener('pointerdown', () => { cancelled = false; });
    slider.addEventListener('keydown', () => { cancelled = false; });
    slider.addEventListener('pointercancel', () => {
      cancelled = true;
      restore();
    });
    slider.addEventListener('input', () => {
      if (cancelled) return restore();
      dragging = true;
      paintMine(Number(slider.value));
    });
    slider.addEventListener('change', () => {
      if (cancelled) return restore();
      commit(Number(slider.value));
    });
    slider.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const r = segsEl.getBoundingClientRect();
      showMine(Math.min(10, Math.max(1, Math.ceil((e.clientX - r.left) / r.width * 10))));
    });
    slider.addEventListener('pointerleave', () => showMine(Number(slider.value)));
    removeBtn.addEventListener('click', () => {
      slider.focus({ preventScroll: true }); // düğme gizlenince odak kaybolmasın
      paintMine(0);
      commit(0);
    });

    const reload = () => load().catch(err => {
      if (err.status !== 404) console.warn('Puanlar yüklenemedi:', err);
    });
    reload();
    return reload;
  }

  // Tek panel: karne (yalnız puanlı senaryo bölümü), üye puanı, benim puanım, yorum formu
  function ratingBoxHTML(karne) {
    const look = karne ? scoreLook(Number(karne)) : null;
    return `
    <div class="rating-box">
      ${look ? `<div class="rating-row">
        <div><span class="rating-label">Karne puanı</span><strong class="rating-word">${look.word}</strong></div>
        <span class="score-badge score-lg" style="${look.style}">${look.text}</span>
      </div>` : ''}
      <div class="rating-members hidden">
        <div class="rating-row" aria-live="polite">
          <div><span class="rating-label">Üye puanı</span><strong class="rating-word"></strong><span class="rating-count"></span></div>
          <span class="score-badge score-lg score-round"></span>
        </div>
        <div class="rating-bar" role="img"></div>
        <details class="rating-voters hidden"><summary>Kim kaç verdi?</summary><ul></ul></details>
      </div>
      <div class="rating-own hidden">
        <div class="rating-row">
          <div><span class="rating-label">Benim puanım</span><strong class="rating-word"></strong><button type="button" class="rating-remove">Puanı kaldır</button></div>
          <span class="score-badge score-lg score-round"></span>
        </div>
        <div class="rating-input">
          <div class="rating-segs" aria-hidden="true"></div>
          <input type="range" class="rating-slider" min="0" max="10" step="1" value="0" aria-label="Senin puanın" />
        </div>
      </div>
      <div class="social-msg hidden"></div>
      <form id="comment-form" class="comment-form">
        <textarea id="comment-input" maxlength="1000" rows="2" placeholder="Yorumunu yaz..." aria-label="Yorumun"></textarea>
        <span id="comment-char-count" class="char-count">0 / 1000</span>
        <div id="comment-form-msg" class="social-msg hidden"></div>
        <button type="submit" class="btn btn-primary" id="comment-submit-btn">Yorumumu ekle</button>
        <div class="comment-sent hidden" role="status">Yorumun eklendi. <button type="button">Yorumlar (<span></span>)</button></div>
      </form>
    </div>`;
  }

  async function renderVideoComments(container, slug) {
    if (!container || !slug) return;
    // Puan ve yorum yazma aynı panelde (başlığın altındaki yuva); liste container'da kalır
    const ratingSlot = container.closest('#event-popup, #page-writer').querySelector('[data-rating-slot]');
    const gen = ++commentGen;
    const alive = () => gen === commentGen;
    safeUnsub(unsubComments);
    unsubComments = null;
    activeCommentSlug = slug;
    activeCommentContainer = container;

    if (!currentUser() || !isApproved()) {
      ratingSlot.innerHTML = '';
      container.innerHTML = `<div class="video-comments-section"><h4 class="comments-heading">Yorumlar</h4><div class="comments-gate-slot"></div></div>`;
      renderAuthGate(container.querySelector('.comments-gate-slot'));
      return;
    }

    const draftKey = `${currentUser().id} ${slug}`;
    ratingSlot.innerHTML = ratingBoxHTML(ratingSlot.dataset.karne);
    container.innerHTML = `
      <div class="video-comments-section">
        <div class="comments-header-row">
          <h4 class="comments-heading">Yorumlar (<span id="comments-count">0</span>)</h4>
        </div>
        <div id="comments-msg" class="social-msg hidden"></div>
        <div id="comments-list" class="comments-list">
          <div class="social-loading">Yorumlar yükleniyor...</div>
        </div>
      </div>
    `;

    const listEl = container.querySelector('#comments-list');
    const countEl = container.querySelector('#comments-count');
    const msgEl = container.querySelector('#comments-msg');
    const formEl = ratingSlot.querySelector('#comment-form');
    const inputEl = formEl.querySelector('#comment-input');
    const submitBtn = formEl.querySelector('#comment-submit-btn');
    const charCountEl = formEl.querySelector('#comment-char-count');
    const formMsgEl = formEl.querySelector('#comment-form-msg');
    const sentEl = formEl.querySelector('.comment-sent');
    sentEl.querySelector('button').addEventListener('click', () => container.scrollIntoView({ behavior: 'smooth' }));

    const scores = new Map(); // üye -> bu içeriğe verdiği puan
    const paintCommentScores = () => {
      listEl.querySelectorAll('.comment-item').forEach(el => {
        const author = el.querySelector('.comment-author');
        const score = scores.get(author.dataset.profile);
        el.querySelector('.score-badge')?.remove();
        if (score) author.insertAdjacentHTML('afterend', `<span class="score-badge" style="${scoreLook(score).style}" role="img" aria-label="Verdiği puan ${score}">${score}</span>`);
      });
    };

    const updateCount = () => {
      if (!listEl || !countEl) return;
      const items = listEl.querySelectorAll('.comment-item');
      countEl.textContent = String(items.length);
      sentEl.querySelector('span').textContent = String(items.length);
      const emptyEl = listEl.querySelector('.social-empty');
      if (items.length === 0 && !emptyEl) {
        listEl.innerHTML = `<div class="social-empty">Henüz yorum yok. İlk yorumu sen yaz!</div>`;
      } else if (items.length > 0 && emptyEl) {
        emptyEl.remove();
      }
    };

    const appendComment = c => {
      if (!listEl || !c || !c.id) return;
      if (listEl.querySelector(`[data-comment-id="${CSS.escape(c.id)}"]`)) return;
      const emptyEl = listEl.querySelector('.social-empty');
      if (emptyEl) emptyEl.remove();
      listEl.insertAdjacentHTML('beforeend', commentItemHTML(c));
      updateCount();
      paintCommentScores();
    };

    // Silme delegasyonu
    listEl.addEventListener('click', async e => {
      const profileBtn = e.target.closest('[data-profile]');
      if (profileBtn) {
        openProfileCard(profileBtn.dataset.profile);
        return;
      }
      const delBtn = e.target.closest('[data-del-comment]');
      if (!delBtn) return;
      const cid = delBtn.dataset.delComment;
      const ok = await socialConfirm('Yorumu Sil', 'Bu yorumu kalıcı olarak silmek istiyor musun?', 'Sil');
      if (!ok) return;
      try {
        await pb.collection('comments').delete(cid);
        listEl.querySelector(`[data-comment-id="${CSS.escape(cid)}"]`)?.remove();
        updateCount();
      } catch (err) {
        setStatusMsg(msgEl, formatError(err, 'Yorum silinemedi.'), 'error');
      }
    });

    inputEl.value = commentDrafts.get(draftKey) || '';
    charCountEl.textContent = `${inputEl.value.length} / 1000`;
    inputEl.addEventListener('input', () => {
      charCountEl.textContent = `${inputEl.value.length} / 1000`;
      commentDrafts.set(draftKey, inputEl.value);
      sentEl.classList.add('hidden');
    });
    const reloadRating = renderRating(ratingSlot.querySelector('.rating-box'), slug, alive, list => {
      scores.clear();
      list.forEach(r => scores.set(r.user, r.score));
      paintCommentScores();
    });

    formEl.addEventListener('submit', async e => {
      e.preventDefault();
      setStatusMsg(formMsgEl, '');
      sentEl.classList.add('hidden');
      const text = inputEl.value.trim();
      if (!text) return;
      if (text.length > 1000) {
        setStatusMsg(formMsgEl, 'Yorum en fazla 1000 karakter olabilir.', 'error');
        return;
      }
      const u = currentUser();
      if (!u) return;

      submitBtn.disabled = true;
      submitBtn.textContent = 'Gönderiliyor...';
      try {
        const created = await pb.collection('comments').create(
          { video: slug, user: u.id, text },
          { expand: 'user' }
        );
        commentDrafts.delete(draftKey);
        inputEl.value = '';
        charCountEl.textContent = '0 / 1000';
        appendComment(created);
        listEl.scrollTop = listEl.scrollHeight;
        sentEl.classList.remove('hidden');
      } catch (err) {
        setStatusMsg(formMsgEl, formatError(err, 'Yorum gönderilemedi.'), 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Yorumumu ekle';
      }
    });

    try {
      const res = await pb.collection('comments').getList(1, 100, {
        filter: pb.filter('video = {:v}', { v: slug }),
        sort: 'created',
        expand: 'user'
      });
      if (!alive()) return;
      listEl.innerHTML = '';
      if (res.items.length === 0) {
        listEl.innerHTML = `<div class="social-empty">Henüz yorum yok. İlk yorumu sen yaz!</div>`;
      } else {
        listEl.innerHTML = res.items.map(c => commentItemHTML(c)).join('');
      }
      updateCount();
      paintCommentScores();
    } catch (err) {
      if (!alive()) return;
      listEl.innerHTML = '';
      setStatusMsg(msgEl, formatError(err, 'Yorumlar yüklenemedi.'), 'error');
    }
    if (!alive()) return;

    // Realtime abonelik
    try {
      const unsub = await pb.collection('comments').subscribe(
        '*',
        e => {
          if (!alive()) return;
          if (e.action === 'create' && e.record && e.record.video === slug) {
            appendComment(e.record);
            reloadRating(); // yazar bu arada puan vermiş olabilir
          } else if (e.action === 'delete' && e.record) {
            listEl.querySelector(`[data-comment-id="${CSS.escape(e.record.id)}"]`)?.remove();
            updateCount();
          }
        },
        {
          filter: pb.filter('video = {:v}', { v: slug }),
          expand: 'user'
        }
      );
      if (alive()) {
        unsubComments = unsub;
      } else {
        safeUnsub(unsub);
      }
    } catch (err) {
      console.warn('Yorum realtime aboneliği başlatılamadı:', err);
    }
  }

  /* ==================== SOHBET SAYFASI ==================== */

  function chatAuthor(m) {
    return (m.expand && m.expand.user && m.expand.user.name) ? m.expand.user.name : 'Üye';
  }

  function chatSnippet(m) {
    return String(m.text || (m.sticker ? '🏷️ Sticker' : m.image ? '📷 Fotoğraf' : m.video || m.videoGone ? '🎬 Video' : 'Sticker silindi')).replace(/\s+/g, ' ').slice(0, 120);
  }

  // Uzun ad önce denenir ("Ali Veli", "Ali"den önce)
  function mentionRegex(members) {
    const names = [...new Set(members.map(u => u.name).filter(Boolean))]
      .sort((a, b) => b.length - a.length)
      .map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return names.length ? new RegExp(`(?<![\\p{L}\\p{N}_])@(${names.join('|')})(?![\\p{L}\\p{N}_])`, 'gu') : null;
  }

  function mentionedIds(text, members) {
    const re = mentionRegex(members);
    if (!re) return [];
    const found = new Set(text.split(re).filter((_, i) => i % 2));
    return members.filter(u => found.has(u.name)).map(u => u.id).slice(0, 20);
  }

  // Önce böl, sonra her parçayı ayrı ayrı kaçışla
  function mentionHTML(text, members) {
    const re = mentionRegex(members);
    if (!re) return formatMultiline(text);
    return String(text).split(re)
      .map((part, i) => (i % 2 ? `<span class="chat-mention">@${escapeHTML(part)}</span>` : formatMultiline(part)))
      .join('');
  }

  // Ardışık aynı yazar: ad/avatar yalnız grubun ilk mesajında (CSS .grouped gizler)
  function regroupChat(listEl) {
    let prev = null;
    listEl.querySelectorAll('.chat-row').forEach(row => {
      row.classList.toggle('grouped', row.dataset.userId === prev);
      prev = row.dataset.userId;
    });
  }

  const VIDEO_GONE = '<div class="chat-video-gone">Video silindi</div>';
  const STICKER_GONE = '<div class="chat-video-gone">Sticker silindi</div>';
  const stickerImg = s => `<img src="${escapeHTML(pb.files.getURL(s, s.file))}" alt="Sticker" width="140" height="140" loading="lazy" />`;

  function stickerHTML(m) {
    if (m.sticker) return m.expand?.sticker ? `<div class="chat-sticker">${stickerImg(m.expand.sticker)}</div>` : '<div>🏷️ Sticker</div>';
    return m.text || m.image || m.video || m.videoGone ? '' : STICKER_GONE;
  }

  // SDK'nın fetch'i yükleme ilerlemesi vermiyor: video için XHR
  function progressFetch(onProgress) {
    return (url, opts) => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(opts.method, url);
      Object.entries(opts.headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.floor(e.loaded / e.total * 100)); };
      xhr.onload = () => resolve(new Response(xhr.responseText, { status: xhr.status }));
      xhr.onerror = xhr.onabort = () => reject(new TypeError('Yükleme yarıda kaldı'));
      xhr.send(opts.body);
    });
  }

  function chatBubbleHTML(m, members) {
    const u = currentUser();
    const isMine = Boolean(u && m.user === u.id);
    const canDelete = Boolean(u && (isMine || isAdmin()));
    const orig = m.replyTo && m.expand && m.expand.replyTo;
    const mentions = m.mentions || [];

    return `
      <div class="chat-row ${isMine ? 'mine' : 'other'} ${u && mentions.includes(u.id) ? 'mentioned' : ''}" data-msg-id="${escapeHTML(m.id)}" data-user-id="${escapeHTML(m.user)}">
        <div class="chat-actions">
          <button type="button" class="chat-act" data-select title="Seç" aria-label="Seç">✓</button>
          <button type="button" class="chat-act chat-extra" data-reply title="Yanıtla" aria-label="Yanıtla">↩</button>
          <button type="button" class="chat-act chat-extra" data-react title="Tepki ekle" aria-label="Tepki ekle" aria-expanded="false">☺</button>
          ${m.text ? `<button type="button" class="chat-act" data-copy title="Kopyala" aria-label="Kopyala">⧉</button>` : ''}
          ${canDelete ? `<button type="button" class="chat-act chat-del-btn" data-del-msg="${escapeHTML(m.id)}" title="Mesajı sil">Sil</button>` : ''}
        </div>
        <div class="chat-bubble${m.sticker && !m.text ? ' sticker' : ''}">
          ${!isMine ? `<button type="button" class="chat-author author-btn" data-profile="${escapeHTML(m.user)}">${avatarHTML(m.expand?.user, 'avatar-sm')}<span>${escapeHTML(chatAuthor(m))}</span></button>` : ''}
          ${orig ? `<button type="button" class="chat-quote" data-quote="${escapeHTML(orig.id)}"><strong>${escapeHTML(chatAuthor(orig))}</strong><span>${escapeHTML(chatSnippet(orig))}</span></button>` : ''}
          ${m.image ? `<button type="button" class="chat-photo" data-photo aria-label="Fotoğrafı büyüt"><img src="${escapeHTML(pb.files.getURL(m, m.image, { thumb: '480x0' }))}" alt="Fotoğraf" /></button>` : ''}
          ${m.video ? `<video class="chat-video" src="${escapeHTML(pb.files.getURL(m, m.video))}" controls playsinline preload="none" aria-label="Video"></video>` : m.videoGone ? VIDEO_GONE : ''}
          ${stickerHTML(m)}
          ${m.text ? `<div class="chat-text">${mentionHTML(m.text, members.filter(x => mentions.includes(x.id)))}</div>` : ''}
          <div class="chat-meta">
            <span class="chat-time">${escapeHTML(formatChatTime(m.created))}</span>
          </div>
        </div>
        <div class="chat-reactions"></div>
      </div>
    `;
  }

  function openPhoto(m) {
    const modal = openSheet(`<img class="photo-full" src="${escapeHTML(pb.files.getURL(m, m.image))}" alt="Fotoğraf" />`);
    modal.classList.add('photo-modal');
    modal.querySelector('.photo-full').addEventListener('click', closeSocialModal);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const prev = document.activeElement;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.readOnly = true;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      prev?.focus({ preventScroll: true });
      return ok;
    }
  }

  async function initChatPage() {
    const root = document.getElementById('chat-root');
    if (!root) return;

    safeUnsub(unsubChat);
    unsubChat = null;
    safeUnsub(unsubReactions);
    unsubReactions = null;
    const gen = ++chatGen;
    const alive = () => gen === chatGen;
    chatSelection?.();

    if (!currentUser() || !isApproved()) {
      renderAuthGate(root);
      return;
    }
    temizleSohbetBildirimleri();

    root.innerHTML = `
      <div class="chat-shell no-extras">
        <div id="chat-msg-bar" class="social-msg hidden"></div>
        <div class="chat-messages-wrap">
          <div id="chat-messages" class="chat-messages">
            <div class="social-loading">Mesajlar yükleniyor...</div>
          </div>
          <button id="chat-new-btn" class="chat-new-btn hidden">Yeni mesaj ↓</button>
          <div id="chat-toast" class="chat-new-btn chat-toast hidden" role="status">Kopyalandı</div>
          <div id="chat-select-bar" class="chat-select-bar hidden" role="toolbar" aria-label="Seçili mesajlar">
            <button type="button" data-sel="close" aria-label="Seçimi kapat" title="Kapat">✕</button>
            <span class="chat-select-count" aria-live="polite"></span>
            <button type="button" class="chat-extra" data-sel="reply" aria-label="Yanıtla" title="Yanıtla">↩</button>
            <button type="button" class="chat-extra" data-sel="react" aria-label="Tepki ekle" title="Tepki ekle">☺</button>
            <button type="button" data-sel="copy" aria-label="Kopyala" title="Kopyala">⧉</button>
            <button type="button" class="chat-del-btn" data-sel="delete" aria-label="Seçilenleri sil">Sil</button>
          </div>
        </div>
        <div id="chat-reply-bar" class="chat-reply-bar hidden">
          <div class="chat-reply-text" aria-live="polite"><strong id="chat-reply-author"></strong><span id="chat-reply-snippet"></span></div>
          <button type="button" id="chat-reply-cancel" class="chat-reply-cancel" aria-label="Yanıtı iptal et">✕</button>
        </div>
        <div id="chat-mentions" class="chat-mentions hidden" role="listbox" aria-label="Üye etiketle"></div>
        <div id="chat-photo-bar" class="chat-reply-bar hidden">
          <img id="chat-photo-preview" class="chat-photo-preview" alt="Gönderilecek fotoğraf" />
          <span id="chat-photo-status" class="chat-photo-status" aria-live="polite"></span>
          <button type="button" id="chat-photo-cancel" class="chat-reply-cancel" aria-label="Fotoğrafı kaldır">✕</button>
        </div>
        <div id="chat-stickers" class="chat-stickers hidden" role="group" aria-label="Sticker'lar">
          <div class="chat-stickers-head">
            <button type="button" class="btn btn-secondary btn-sm" data-sticker-add>+ Ekle</button>
            <button type="button" class="btn btn-secondary btn-sm" data-sticker-edit aria-pressed="false">Düzenle</button>
            <button type="button" class="chat-reply-cancel" data-sticker-close aria-label="Sticker panelini kapat">✕</button>
          </div>
          <div class="chat-sticker-grid"></div>
          <input type="file" accept="image/*" class="hidden" />
        </div>
        <form id="chat-form" class="chat-input-bar">
          <button type="button" id="chat-attach" class="chat-attach hidden" aria-label="Fotoğraf ekle" title="Fotoğraf ekle">📷</button>
          <input type="file" id="chat-file" accept="image/*" class="hidden" />
          <button type="button" id="chat-sticker-btn" class="chat-attach hidden" aria-label="Sticker" title="Sticker" aria-expanded="false" aria-controls="chat-stickers">🏷️</button>
          <textarea id="chat-input" rows="1" maxlength="1000" placeholder="Mesaj yaz..." aria-controls="chat-mentions" aria-autocomplete="list"></textarea>
          <button type="submit" class="btn btn-primary btn-sm chat-send-btn" id="chat-send-btn">Gönder</button>
        </form>
      </div>
    `;

    const listEl = document.getElementById('chat-messages');
    const newBtn = document.getElementById('chat-new-btn');
    const msgBar = document.getElementById('chat-msg-bar');
    const formEl = document.getElementById('chat-form');
    const inputEl = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send-btn');
    const replyBar = document.getElementById('chat-reply-bar');
    const replyCancel = document.getElementById('chat-reply-cancel');
    const attachBtn = document.getElementById('chat-attach');
    const fileEl = document.getElementById('chat-file');
    const photoBar = document.getElementById('chat-photo-bar');
    const photoPreview = document.getElementById('chat-photo-preview');
    const photoStatus = document.getElementById('chat-photo-status');
    const photoCancel = document.getElementById('chat-photo-cancel');
    let pendingFile = null; // fotoğraf ya da video
    let videoOk = false;
    let preparing = false;
    let longPressed = false;

    const reactions = new Map(); // tepki id -> { message, user, emoji, name }
    const pendingReactions = new Set();
    let replyTarget = null;
    let extras = false;
    let stickersOk = false;
    const mentionEl = document.getElementById('chat-mentions');
    let members = [];
    let matches = [];
    let matchIndex = 0;
    let mentionStart = -1;
    let oldest = null; // { created, id }: eski mesaj imleci
    let hasMore = false;
    let loadingOlder = false;
    let olderFailed = false;

    const isNearBottom = () => {
      if (!listEl) return true;
      return listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 90;
    };

    const scrollToBottom = () => {
      if (!listEl) return;
      listEl.scrollTop = listEl.scrollHeight;
      newBtn?.classList.add('hidden');
    };

    let atBottom = true;
    listEl.addEventListener('scroll', () => {
      atBottom = isNearBottom();
      if (atBottom) {
        newBtn?.classList.add('hidden');
      }
      if (listEl.scrollTop < 120 && !olderFailed) loadOlder();
    });

    const setOlder = html => {
      const el = listEl.querySelector('.chat-older');
      if (el) el.innerHTML = html;
    };

    const loadOlder = async () => {
      if (!hasMore || loadingOlder || !oldest || !alive()) return;
      loadingOlder = true;
      olderFailed = false;
      setOlder('<span>Eski mesajlar yükleniyor...</span>');
      try {
        const res = await pb.collection('messages').getList(1, 100, {
          filter: pb.filter('created < {:c} || (created = {:c} && id < {:i})', { c: oldest.created, i: oldest.id }),
          sort: '-created,-id',
          expand: messageExpand(),
          skipTotal: true,
          requestKey: null
        });
        if (!alive()) return;
        hasMore = res.items.length === 100;
        const last = res.items[res.items.length - 1];
        if (last) oldest = { created: last.created, id: last.id };
        const items = res.items.filter(m => !rowOf(m.id)).reverse();
        const top = listEl.scrollTop;
        const height = listEl.scrollHeight;
        setOlder(hasMore ? '' : '<span>Sohbetin başı</span>');
        listEl.querySelector('.chat-older')?.insertAdjacentHTML('afterend', items.map(m => chatBubbleHTML(m, members)).join(''));
        chatMessagesCache = items.concat(chatMessagesCache);
        items.forEach(m => m.expand?.reactions_via_message?.forEach(addReaction));
        regroupChat(listEl);
        listEl.scrollTop = top + listEl.scrollHeight - height;
        syncSelection();
      } catch (err) {
        if (!alive()) return;
        olderFailed = true;
        setOlder('<span>Eski mesajlar yüklenemedi.</span> <button type="button" data-older>Tekrar dene</button>');
      } finally {
        loadingOlder = false;
      }
    };

    const withSticker = expand => (stickersOk ? `${expand},sticker` : expand);
    const messageExpand = () => withSticker(extras ? 'user,replyTo.user,reactions_via_message.user' : 'user');
    // Klavye açılınca liste kısalır: en alttaysak son mesaj görünür kalsın
    new ResizeObserver(() => { if (atBottom) scrollToBottom(); }).observe(listEl);

    newBtn.addEventListener('click', scrollToBottom);

    /* ---- Mesaj seçme ---- */
    const shell = root.querySelector('.chat-shell');
    const selectBar = document.getElementById('chat-select-bar');
    const toast = document.getElementById('chat-toast');
    const selected = new Set(); // mesaj id'leri; boşalınca mod kapanır
    let deleting = false;

    const selectedMessages = () => chatMessagesCache.filter(m => selected.has(m.id)); // zaman sırasıyla

    const syncSelection = () => {
      const on = selected.size > 0;
      if (on !== shell.classList.contains('selecting')) {
        // Çubuk listenin üstünü örter: dolgu kadar kaydırınca mesajlar yerinde kalır
        const pad = () => parseFloat(getComputedStyle(listEl).paddingTop);
        const top = listEl.scrollTop;
        const before = pad();
        shell.classList.toggle('selecting', on);
        listEl.scrollTop = top + pad() - before;
        selectBar.classList.toggle('hidden', !on);
        chatSelection = on ? closeSelection : null;
        if (on) {
          history.scrollRestoration = 'manual';
          history.pushState({ chatSelect: true }, ''); // telefonun geri tuşu yalnız modu kapatsın
        } else if (history.state?.chatSelect) {
          history.back();
        }
      }
      listEl.querySelectorAll('.chat-row').forEach(row => {
        const picked = selected.has(row.dataset.msgId);
        row.classList.toggle('selected', picked);
        if (on) {
          row.setAttribute('role', 'checkbox');
          row.setAttribute('aria-checked', String(picked));
          row.tabIndex = 0;
        } else {
          ['role', 'aria-checked', 'tabindex'].forEach(a => row.removeAttribute(a));
        }
      });
      if (!on) return;
      const list = selectedMessages();
      const me = currentUser()?.id;
      const show = (action, visible) => selectBar.querySelector(`[data-sel="${action}"]`).classList.toggle('hidden', !visible);
      selectBar.querySelector('.chat-select-count').textContent = `${selected.size} seçili`;
      show('reply', selected.size === 1);
      show('react', selected.size === 1);
      show('copy', list.some(m => m.text));
      show('delete', isAdmin() || list.every(m => m.user === me));
    };

    const closeSelection = () => {
      closePicker();
      selected.clear();
      syncSelection();
    };

    const toggleSelect = id => {
      closePicker();
      if (!selected.delete(id)) selected.add(id);
      syncSelection();
    };

    const deleteSelected = async () => {
      const ids = selectedMessages().map(m => m.id);
      if (deleting || !ids.length) return;
      const one = ids.length === 1;
      if (!await socialConfirm(one ? 'Mesajı Sil' : 'Mesajları Sil', `${one ? 'Bu mesajı' : `${ids.length} mesajı`} silmek istediğine emin misin?`, 'Sil')) return;
      deleting = true;
      setStatusMsg(msgBar, '');
      let failed = 0;
      let error;
      for (const id of ids) {
        try {
          await pb.collection('messages').delete(id);
        } catch (err) {
          if (err.status !== 404 || rowOf(id)) { // satır gittiyse başkası silmiş
            failed++;
            error = err;
            continue;
          }
        }
        removeMessage(id);
      }
      deleting = false;
      if (failed) setStatusMsg(msgBar, formatError(error, `${failed} mesaj silinemedi.`), 'error');
      else closeSelection();
    };

    selectBar.addEventListener('click', async e => {
      const action = e.target.closest('[data-sel]')?.dataset.sel;
      const list = selectedMessages();
      if (action === 'close') closeSelection();
      if (action === 'delete') deleteSelected();
      if (!list.length) return;
      if (action === 'reply') {
        setReply(list[0].id);
        closeSelection();
        inputEl.focus();
      }
      if (action === 'react') openPicker(rowOf(list[0].id));
      if (action === 'copy') {
        const texts = list.filter(m => m.text);
        const text = texts.length > 1 ? texts.map(m => `${chatAuthor(m)}: ${m.text}`).join('\n') : texts[0].text;
        if (!await copyText(text)) return setStatusMsg(msgBar, 'Kopyalanamadı.', 'error');
        closeSelection();
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 1500);
      }
    });

    // Seçme modunda satıra dokunmak yalnız seçer (CSS içerideki öğeleri dokunulmaz yapar)
    listEl.addEventListener('click', e => {
      const row = e.target.closest('.chat-row');
      if (!selected.size || !row || e.target.closest('.chat-picker')) return;
      e.preventDefault();
      e.stopPropagation();
      toggleSelect(row.dataset.msgId);
    }, true);
    listEl.addEventListener('keydown', e => {
      if (!selected.size || !e.target.matches('.chat-row') || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      toggleSelect(e.target.dataset.msgId);
    });

    // Satırın herhangi bir yerine uzun basınca seç
    let pressTimer = null;
    let pressAt = null;
    const clearPress = () => { clearTimeout(pressTimer); pressTimer = null; };
    listEl.addEventListener('touchstart', e => {
      clearPress();
      longPressed = false;
      const row = e.target.closest('.chat-row');
      if (!row || e.touches.length > 1 || e.target.closest('.chat-picker')) return;
      pressAt = e.touches[0];
      pressTimer = setTimeout(() => {
        longPressed = true;
        if (!row.isConnected) return;
        toggleSelect(row.dataset.msgId);
        navigator.vibrate?.(10);
      }, 450);
    }, { passive: true });
    listEl.addEventListener('touchmove', e => {
      const t = e.touches[0];
      if (Math.abs(t.clientX - pressAt?.clientX) > 10 || Math.abs(t.clientY - pressAt?.clientY) > 10) clearPress();
    }, { passive: true });
    listEl.addEventListener('touchend', e => {
      clearPress();
      if (longPressed && e.cancelable) e.preventDefault(); // parmağı kaldırmak tıklamaya dönmesin
    });
    listEl.addEventListener('touchcancel', clearPress);
    // Telefonda uzun basınca tarayıcının menüsü çıkmasın
    listEl.addEventListener('contextmenu', e => {
      if ((longPressed || pressTimer || e.pointerType === 'touch') && e.target.closest('.chat-row')) e.preventDefault();
    });

    // Balonu sağa kaydırınca alıntıla. Dinleyiciler dokunulan öğede: hareket sırasında DOM'dan silinse de bitiş olayı gelir
    let endSwipe = null;
    listEl.addEventListener('touchstart', e => {
      endSwipe?.();
      if (!extras || selected.size || e.touches.length !== 1) return;
      const target = e.target;
      const bubble = target.closest('.chat-bubble');
      if (!bubble || target.closest('video')) return;
      const { clientX, clientY } = e.touches[0];
      if (clientX < 24 || clientX > window.innerWidth - 24) return; // kenardan geri hareketi
      const row = bubble.parentElement;
      let locked = false;
      let ready = false;
      const move = ev => {
        if (longPressed || ev.touches.length > 1 || !row.isConnected) return end();
        const dx = ev.touches[0].clientX - clientX;
        if (!locked) {
          const dy = Math.abs(ev.touches[0].clientY - clientY);
          if (Math.abs(dx) < 10 && dy < 10) return;
          if (!ev.cancelable || dx < dy * 1.5) return end(); // dikey, sola ya da liste zaten kayıyor
          locked = true;
          row.classList.add('swiping');
        }
        bubble.style.transform = `translateX(${Math.max(0, Math.min(dx, 72))}px)`;
        if ((dx >= 56) !== ready) {
          ready = !ready;
          row.classList.toggle('swipe-ready', ready);
          if (ready) navigator.vibrate?.(10);
        }
      };
      const finish = ev => {
        if (locked && ev.cancelable) ev.preventDefault(); // kaydırma tıklamaya dönmesin
        const reply = ready && ev.type === 'touchend' && !ev.touches.length && row.isConnected;
        end();
        if (!reply) return;
        closePicker();
        setReply(row.dataset.msgId);
        inputEl.focus();
      };
      const end = () => {
        target.removeEventListener('touchmove', move);
        target.removeEventListener('touchend', finish);
        target.removeEventListener('touchcancel', finish);
        bubble.style.transform = '';
        row.classList.remove('swiping', 'swipe-ready');
        endSwipe = null;
      };
      target.addEventListener('touchmove', move, { passive: true });
      target.addEventListener('touchend', finish);
      target.addEventListener('touchcancel', finish);
      endSwipe = end;
    }, { passive: true });

    const rowOf = id => listEl.querySelector(`[data-msg-id="${CSS.escape(id)}"]`);

    const setReply = id => {
      const m = id && chatMessagesCache.find(x => x.id === id);
      replyTarget = m ? m.id : null;
      replyBar.classList.toggle('hidden', !m);
      if (!m) return;
      document.getElementById('chat-reply-author').textContent = chatAuthor(m);
      document.getElementById('chat-reply-snippet').textContent = chatSnippet(m);
    };
    // mousedown engellenince textarea odağı (ve mobil klavye) kaybolmaz, dokunuş boşa gitmez
    [sendBtn, replyCancel, attachBtn, photoCancel].forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
    replyCancel.addEventListener('click', () => { setReply(null); inputEl.focus(); });

    const renderReactions = mid => {
      const box = rowOf(mid)?.querySelector('.chat-reactions');
      if (!box) return;
      const wasNear = isNearBottom();
      const focused = box.contains(document.activeElement) ? document.activeElement.dataset.emoji : null;
      const uid = currentUser()?.id;
      const list = [...reactions.values()].filter(r => r.message === mid);
      box.innerHTML = CHAT_EMOJIS.map(emoji => {
        const who = list.filter(r => r.emoji === emoji);
        if (!who.length) return '';
        const mine = who.some(r => r.user === uid);
        const names = escapeHTML(who.map(r => r.name).join(', '));
        return `<button type="button" class="chat-chip ${mine ? 'mine' : ''}" data-emoji="${emoji}" aria-pressed="${mine}" title="${names}" aria-label="${emoji} ${who.length}: ${names}">${emoji} <span>${who.length}</span></button>`;
      }).join('');
      if (focused) box.querySelector(`[data-emoji="${focused}"]`)?.focus({ preventScroll: true });
      if (wasNear) scrollToBottom();
    };

    const addReaction = r => {
      if (!r || !r.id || reactions.has(r.id)) return;
      const u = currentUser();
      const name = r.expand?.user?.name || (u && r.user === u.id && u.name) || 'Üye';
      reactions.set(r.id, { message: r.message, user: r.user, emoji: r.emoji, name });
      renderReactions(r.message);
    };

    const removeReaction = id => {
      const r = reactions.get(id);
      if (!r) return;
      reactions.delete(id);
      renderReactions(r.message);
    };

    const toggleReaction = async (mid, emoji) => {
      const u = currentUser();
      const key = `${mid} ${emoji}`;
      if (!u || pendingReactions.has(key)) return;
      pendingReactions.add(key);
      const mine = [...reactions].find(([, r]) => r.message === mid && r.user === u.id && r.emoji === emoji);
      try {
        if (mine) {
          try {
            await pb.collection('reactions').delete(mine[0]);
          } catch (err) {
            if (err.status !== 404) throw err;
          }
          removeReaction(mine[0]);
        } else {
          addReaction(await pb.collection('reactions').create({ message: mid, user: u.id, emoji }, { expand: 'user' }));
        }
      } catch (err) {
        setStatusMsg(msgBar, formatError(err, 'Tepki kaydedilemedi.'), 'error');
      } finally {
        pendingReactions.delete(key);
      }
    };

    const removeMessage = id => {
      rowOf(id)?.remove();
      chatMessagesCache = chatMessagesCache.filter(x => x.id !== id);
      regroupChat(listEl);
      listEl.querySelectorAll(`[data-quote="${CSS.escape(id)}"]`).forEach(q => q.remove());
      if (replyTarget === id) setReply(null);
      selected.delete(id);
      syncSelection();
    };

    const closePicker = () => {
      const picker = listEl.querySelector('.chat-picker');
      if (!picker) return;
      const btn = picker.parentElement.querySelector('[data-react]');
      btn?.setAttribute('aria-expanded', 'false');
      if (picker.contains(document.activeElement)) btn?.focus({ preventScroll: true });
      picker.remove();
    };

    // Akış içinde açılır, böylece kaydırma kutusunda kırpılmaz
    const openPicker = row => {
      const wasOpen = row.querySelector('.chat-picker');
      closePicker();
      if (wasOpen) return;
      row.insertAdjacentHTML('beforeend', `<div class="chat-picker" role="group" aria-label="Tepki seç">${CHAT_EMOJIS.map(em => `<button type="button" data-pick data-emoji="${em}" aria-label="${em} tepkisi">${em}</button>`).join('')}</div>`);
      row.querySelector('[data-react]').setAttribute('aria-expanded', 'true');
      const picker = row.querySelector('.chat-picker');
      const over = picker.getBoundingClientRect().bottom - listEl.getBoundingClientRect().bottom;
      if (over > 0) listEl.scrollTop += over + 8;
      picker.querySelector('button').focus({ preventScroll: true });
    };

    const showOriginal = id => {
      const row = rowOf(id);
      if (!row) return;
      const top = row.getBoundingClientRect().top - listEl.getBoundingClientRect().top;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      listEl.scrollTo({ top: listEl.scrollTop + top - (listEl.clientHeight - row.offsetHeight) / 2, behavior: reduce ? 'auto' : 'smooth' });
      row.classList.add('flash');
      setTimeout(() => row.classList.remove('flash'), 1600);
    };

    listEl.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !listEl.querySelector('.chat-picker')) return;
      e.preventDefault(); // ilk Escape seçiciyi kapatır, seçim kalır
      closePicker();
    });

    listEl.addEventListener('click', e => {
      if (e.target.closest('[data-older]')) {
        loadOlder();
        return;
      }
      const row = e.target.closest('.chat-row');
      const btn = e.target.closest('button');
      if (!row || !btn) {
        if (!e.target.closest('.chat-picker')) closePicker();
        return;
      }
      const mid = row.dataset.msgId;
      if (btn.hasAttribute('data-photo')) {
        const m = chatMessagesCache.find(x => x.id === mid);
        if (m) openPhoto(m);
        return;
      }
      if (btn.dataset.profile) {
        openProfileCard(btn.dataset.profile);
        return;
      }
      if (btn.hasAttribute('data-copy')) {
        const m = chatMessagesCache.find(x => x.id === mid);
        if (m) {
          copyText(m.text).then(done => {
            btn.textContent = done ? 'Kopyalandı' : 'Kopyalanamadı';
            setTimeout(() => { btn.textContent = '⧉'; }, 1500);
          });
        }
        return;
      }
      if (btn.hasAttribute('data-react')) {
        openPicker(row);
        return;
      }
      if (btn.hasAttribute('data-select')) {
        toggleSelect(mid);
        row.focus({ preventScroll: true });
        return;
      }
      if (btn.dataset.emoji) toggleReaction(mid, btn.dataset.emoji);
      closePicker();
      if (btn.hasAttribute('data-pick')) closeSelection();
      if (btn.hasAttribute('data-reply')) {
        setReply(mid);
        inputEl.focus();
      }
      if (btn.dataset.quote) showOriginal(btn.dataset.quote);
    });

    // Mesaj silme
    listEl.addEventListener('click', async e => {
      const delBtn = e.target.closest('[data-del-msg]');
      if (!delBtn) return;
      const mid = delBtn.dataset.delMsg;
      const ok = await socialConfirm('Mesajı Sil', 'Bu mesajı silmek istediğine emin misin?', 'Sil');
      if (!ok) return;
      try {
        await pb.collection('messages').delete(mid);
        removeMessage(mid);
      } catch (err) {
        setStatusMsg(msgBar, formatError(err, 'Mesaj silinemedi.'), 'error');
      }
    });

    const appendMessage = (m, forceScroll) => {
      if (!listEl || !m || !m.id) return;
      if (listEl.querySelector(`[data-msg-id="${CSS.escape(m.id)}"]`)) return;
      const wasNear = isNearBottom();
      const emptyEl = listEl.querySelector('.social-empty');
      if (emptyEl) emptyEl.remove();

      listEl.insertAdjacentHTML('beforeend', chatBubbleHTML(m, members));
      chatMessagesCache.push(m);
      regroupChat(listEl);
      syncSelection();
      if (isViewing('chat')) markSeen('chat', m.created);

      const u = currentUser();
      const isMine = Boolean(u && m.user === u.id);
      if (forceScroll || wasNear || isMine) {
        scrollToBottom();
      } else {
        newBtn?.classList.remove('hidden');
      }
    };

    // Uygulama arka plandayken canlı bağlantı kopar: dönünce kaçan mesajları tamamla
    const catchUp = async () => {
      if (!alive()) {
        document.removeEventListener('visibilitychange', catchUp);
        return;
      }
      const last = chatMessagesCache[chatMessagesCache.length - 1];
      if (document.visibilityState !== 'visible' || !last) return;
      try {
        const missed = await pb.collection('messages').getFullList({
          filter: pb.filter('created >= {:c}', { c: last.created }),
          sort: 'created,id',
          expand: messageExpand(),
          requestKey: null
        });
        if (!alive()) return;
        missed.forEach(m => {
          appendMessage(m, false);
          m.expand?.reactions_via_message?.forEach(addReaction);
        });
      } catch (err) {
        console.warn('Kaçan mesajlar alınamadı:', err);
      }
    };
    document.addEventListener('visibilitychange', catchUp);

    const clearPhoto = () => {
      if (photoPreview.src) URL.revokeObjectURL(photoPreview.src);
      photoPreview.removeAttribute('src');
      pendingFile = null;
      photoPreview.classList.remove('hidden');
      photoBar.classList.add('hidden');
    };

    attachBtn.addEventListener('click', () => fileEl.click());
    photoCancel.addEventListener('click', () => { clearPhoto(); inputEl.focus(); });
    fileEl.addEventListener('change', async () => {
      const file = fileEl.files[0];
      fileEl.value = '';
      if (!file) return;
      setStatusMsg(msgBar, '');
      if (file.type.startsWith('video/')) {
        const problem = !videoOk ? 'Sunucu henüz video desteklemiyor.'
          : !VIDEO_TYPES.includes(file.type) ? 'Bu video türü gönderilemiyor. MP4 veya WebM bir video seç.'
          : file.size > VIDEO_MAX ? `Video en fazla 50 MB olabilir (seçtiğin ${(Math.ceil(file.size / 104857.6) / 10).toFixed(1)} MB). Daha kısa bir video seç.`
          : '';
        if (problem) {
          setStatusMsg(msgBar, problem, 'error');
          return;
        }
        clearPhoto();
        pendingFile = file;
        photoPreview.classList.add('hidden');
        photoStatus.textContent = `🎬 Video hazır (${(file.size / 1048576).toFixed(1)} MB), istersen açıklama yaz`;
        photoBar.classList.remove('hidden');
        return;
      }
      preparing = true;
      attachBtn.disabled = photoCancel.disabled = sendBtn.disabled = true;
      clearPhoto();
      photoStatus.textContent = 'Fotoğraf hazırlanıyor...';
      photoBar.classList.remove('hidden');
      try {
        const small = await resizeImage(file, 1600);
        if (!alive()) return;
        pendingFile = small;
        photoPreview.src = URL.createObjectURL(small);
        photoStatus.textContent = 'Fotoğraf hazır, istersen açıklama yaz';
      } catch (err) {
        clearPhoto();
        setStatusMsg(msgBar, 'Bu fotoğraf açılamadı. JPEG, PNG veya WebP bir fotoğraf seç.', 'error');
      } finally {
        preparing = false;
        attachBtn.disabled = photoCancel.disabled = sendBtn.disabled = false;
      }
    });

    const submitChat = async () => {
      setStatusMsg(msgBar, '');
      const text = inputEl.value.trim();
      const file = pendingFile;
      const isVideo = Boolean(file && file.type.startsWith('video/'));
      const label = isVideo ? 'Video' : 'Fotoğraf';
      if ((!text && !file) || sendBtn.disabled || preparing) return;
      if (text.length > 1000) {
        setStatusMsg(msgBar, 'Mesaj en fazla 1000 karakter olabilir.', 'error');
        return;
      }
      const u = currentUser();
      if (!u) return;

      sendBtn.disabled = true;
      closeMentions();
      const target = replyTarget;
      const mentions = mentionedIds(text, members);
      if (file) {
        sendBtn.textContent = 'Gönderiliyor...';
        photoStatus.textContent = `${label} gönderiliyor...`;
        attachBtn.disabled = photoCancel.disabled = true;
      }
      try {
        const created = await pb.collection('messages').create(
          { user: u.id, text, ...(target && { replyTo: target }), ...(mentions.length && { mentions }), ...(file && { [isVideo ? 'video' : 'image']: file }) },
          { expand: 'user,replyTo.user', ...(isVideo && { fetch: progressFetch(p => { photoStatus.textContent = `Video yükleniyor... %${p}`; }) }) }
        );
        if (replyTarget === target) setReply(null);
        // Uzun yükleme sırasında yazılmaya başlanan sonraki mesaj silinmesin
        if (inputEl.value.trim() === text) {
          inputEl.value = '';
          inputEl.style.height = 'auto';
        }
        if (file) clearPhoto();
        appendMessage(created, true);
      } catch (err) {
        if (file) photoStatus.textContent = 'Gönderilemedi, tekrar dene';
        setStatusMsg(msgBar, formatError(err, 'Mesaj gönderilemedi.'), 'error');
      } finally {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Gönder';
        attachBtn.disabled = photoCancel.disabled = false;
        inputEl.focus();
      }
    };

    formEl.addEventListener('submit', e => {
      e.preventDefault();
      submitChat();
    });

    const stickerPanel = document.getElementById('chat-stickers');
    const stickerGrid = stickerPanel.querySelector('.chat-sticker-grid');
    const stickerFile = stickerPanel.querySelector('input');
    const stickerBtn = document.getElementById('chat-sticker-btn');
    const stickerEdit = stickerPanel.querySelector('[data-sticker-edit]');
    const stickerAdd = stickerPanel.querySelector('[data-sticker-add]');
    let stickers = [];
    let stickerBusy = false;

    const canRemove = s => s.user === currentUser()?.id || isAdmin();

    const renderStickers = () => {
      const editing = stickerEdit.getAttribute('aria-pressed') === 'true';
      stickerGrid.innerHTML = stickers.length
        ? stickers.map(s => `<button type="button" class="chat-sticker-item" data-sticker="${escapeHTML(s.id)}" aria-label="${editing ? 'Sticker sil' : 'Sticker gönder'}" ${editing && !canRemove(s) ? 'disabled' : ''}>${stickerImg(s)}${editing && canRemove(s) ? '<span aria-hidden="true">✕</span>' : ''}</button>`).join('')
        : '<div class="social-empty">Henüz sticker yok. + Ekle ile ilkini sen ekle.</div>';
    };

    const closeStickers = () => {
      stickerPanel.classList.add('hidden');
      stickerBtn.setAttribute('aria-expanded', 'false');
      stickerEdit.setAttribute('aria-pressed', 'false');
    };

    const openStickers = async () => {
      closeMentions();
      stickerPanel.classList.remove('hidden');
      stickerBtn.setAttribute('aria-expanded', 'true');
      stickerGrid.innerHTML = '<div class="social-loading">Yükleniyor...</div>';
      try {
        stickers = await pb.collection('stickers').getFullList({ sort: '-created', requestKey: null });
        if (alive()) renderStickers();
      } catch (err) {
        stickerGrid.innerHTML = '';
        setStatusMsg(msgBar, formatError(err, "Sticker'lar yüklenemedi."), 'error');
      }
    };

    // Sticker silinince sunucu mesajdaki alanı boşaltır
    const stickerGone = m => {
      m.sticker = '';
      if (m.expand) delete m.expand.sticker;
      const bubble = rowOf(m.id)?.querySelector('.chat-bubble');
      const el = bubble?.querySelector('.chat-sticker');
      if (el) {
        el.outerHTML = stickerHTML(m);
        bubble.classList.remove('sticker');
      }
      listEl.querySelectorAll(`[data-quote="${CSS.escape(m.id)}"] span`).forEach(q => { q.textContent = chatSnippet(m); });
      if (replyTarget === m.id) setReply(m.id);
    };

    const sendSticker = async id => {
      const u = currentUser();
      if (!u || stickerBusy) return;
      stickerBusy = true;
      closeStickers();
      setStatusMsg(msgBar, '');
      const target = replyTarget;
      try {
        const created = await pb.collection('messages').create(
          { user: u.id, sticker: id, ...(target && { replyTo: target }) },
          { expand: 'user,replyTo.user,sticker' }
        );
        if (!alive()) return;
        if (replyTarget === target) setReply(null);
        appendMessage(created, true);
      } catch (err) {
        setStatusMsg(msgBar, formatError(err, 'Sticker gönderilemedi.'), 'error');
      } finally {
        stickerBusy = false;
      }
    };

    const removeSticker = async id => {
      if (!await socialConfirm("Sticker'ı Sil", "Bu sticker ortak listeden ve gönderildiği mesajlardan kalkacak. Silinsin mi?", 'Sil')) return;
      try {
        await pb.collection('stickers').delete(id);
        stickers = stickers.filter(s => s.id !== id);
        renderStickers();
        chatMessagesCache.filter(m => m.sticker === id).forEach(stickerGone);
      } catch (err) {
        setStatusMsg(msgBar, formatError(err, 'Sticker silinemedi.'), 'error');
      }
    };

    stickerBtn.addEventListener('click', () => (stickerPanel.classList.contains('hidden') ? openStickers() : closeStickers()));
    inputEl.addEventListener('focus', closeStickers); // klavye ile panel birlikte sığmaz
    stickerPanel.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      closeStickers();
      stickerBtn.focus();
    });
    stickerPanel.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.hasAttribute('data-sticker-close')) {
        closeStickers();
        stickerBtn.focus();
      } else if (btn === stickerAdd) {
        stickerFile.click();
      } else if (btn === stickerEdit) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('aria-pressed') !== 'true'));
        renderStickers();
      } else if (btn.dataset.sticker) {
        if (stickerEdit.getAttribute('aria-pressed') === 'true') removeSticker(btn.dataset.sticker);
        else sendSticker(btn.dataset.sticker);
      }
    });

    stickerFile.addEventListener('change', async () => {
      const file = stickerFile.files[0];
      stickerFile.value = '';
      const u = currentUser();
      if (!file || !u) return;
      setStatusMsg(msgBar, '');
      stickerAdd.disabled = true;
      stickerAdd.textContent = 'Ekleniyor...';
      try {
        // GIF ve WebP hareketli olabilir: tuvalden geçirilirse tek kare kalır
        const asIs = file.type === 'image/gif' || file.type === 'image/webp';
        let out = file;
        if (!asIs) {
          try {
            out = await resizeImage(file, 512, 'image/png');
          } catch (err) {
            setStatusMsg(msgBar, 'Bu resim açılamadı. PNG, JPEG, WebP veya GIF seç.', 'error');
            return;
          }
        }
        if (out.size > STICKER_MAX) {
          setStatusMsg(msgBar, `Sticker en fazla 1 MB olabilir (${asIs ? 'seçtiğin dosya' : 'küçültülmüş hali'} ${(Math.ceil(out.size / 104857.6) / 10).toFixed(1).replace('.', ',')} MB). Daha küçük bir resim seç.`, 'error');
          return;
        }
        const fd = new FormData();
        fd.append('user', u.id);
        fd.append('file', out, `sticker.${out.type.split('/')[1]}`);
        const created = await pb.collection('stickers').create(fd);
        stickers.unshift(created);
        renderStickers();
      } catch (err) {
        setStatusMsg(msgBar, formatError(err, 'Sticker eklenemedi.'), 'error');
      } finally {
        stickerAdd.disabled = false;
        stickerAdd.textContent = '+ Ekle';
      }
    });

    const closeMentions = () => {
      matches = [];
      mentionEl.classList.add('hidden');
      mentionEl.innerHTML = '';
      inputEl.removeAttribute('aria-activedescendant');
    };

    const renderMentions = () => {
      mentionEl.innerHTML = matches.map((u, i) => `<div class="chat-mention-item" role="option" id="chat-mention-${i}" data-index="${i}" aria-selected="${i === matchIndex}">${avatarHTML(u, 'avatar-sm')}<span>${escapeHTML(u.name)}</span></div>`).join('');
      mentionEl.classList.remove('hidden');
      inputEl.setAttribute('aria-activedescendant', `chat-mention-${matchIndex}`);
      mentionEl.children[matchIndex]?.scrollIntoView({ block: 'nearest' });
    };

    const updateMentions = () => {
      const before = inputEl.value.slice(0, inputEl.selectionStart);
      mentionStart = before.lastIndexOf('@');
      const query = before.slice(mentionStart + 1);
      if (mentionStart < 0 || /\S/.test(before[mentionStart - 1] || '') || /^\s|\n/.test(query) || query.length > 60) {
        closeMentions();
        return;
      }
      const q = query.toLocaleLowerCase('tr-TR');
      const me = currentUser()?.id;
      matches = members.filter(u => u.id !== me && u.name.toLocaleLowerCase('tr-TR').includes(q));
      matchIndex = 0;
      if (matches.length) renderMentions();
      else closeMentions();
    };

    const pickMention = i => {
      const u = matches[i];
      if (!u) return;
      const after = inputEl.value.slice(inputEl.selectionStart);
      const head = `${inputEl.value.slice(0, mentionStart)}@${u.name} `;
      inputEl.value = head + after;
      inputEl.setSelectionRange(head.length, head.length);
      closeMentions();
      inputEl.focus();
    };

    mentionEl.addEventListener('mousedown', e => e.preventDefault()); // klavye kapanmasın
    mentionEl.addEventListener('click', e => {
      const item = e.target.closest('[data-index]');
      if (item) pickMention(Number(item.dataset.index));
    });
    inputEl.addEventListener('input', updateMentions);
    inputEl.addEventListener('click', updateMentions);
    inputEl.addEventListener('blur', closeMentions);

    inputEl.addEventListener('keydown', e => {
      if (matches.length) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          matchIndex = (matchIndex + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length;
          renderMentions();
          return;
        }
        if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
          e.preventDefault();
          pickMention(matchIndex);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          closeMentions();
          return;
        }
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitChat();
      }
    });

    // Otomatik textarea yüksekliği
    inputEl.addEventListener('input', () => {
      inputEl.style.height = 'auto';
      inputEl.style.height = `${Math.min(inputEl.scrollHeight, 120)}px`;
    });

    // Migration henüz çalışmadıysa reactions koleksiyonu yoktur: düz sohbet devam eder
    try {
      await pb.collection('reactions').getList(1, 1);
      extras = true;
    } catch (err) {
      console.warn('Sohbet yanıt/tepki kullanılamıyor:', err);
    }
    if (!alive()) return;
    root.querySelector('.chat-shell').classList.toggle('no-extras', !extras);

    // Mesajlardan önce bilinmeli: expand'e sticker eklenecek mi
    try {
      await pb.collection('stickers').getList(1, 1, { fields: 'id', requestKey: null });
      stickersOk = true;
    } catch (err) {
      console.warn("Sticker'lar kullanılamıyor:", err);
    }
    if (!alive()) return;
    stickerBtn.classList.toggle('hidden', !stickersOk);

    // messages.image aynı migration'da eklendi: polls yoksa fotoğraf alanı da yoktur
    pb.collection('polls').getList(1, 1, { fields: 'id', requestKey: null })
      .then(() => { if (alive()) attachBtn.classList.remove('hidden'); })
      .catch(() => {});
    // video alanı olmayan sunucu bu filtreye hata döner: seçici yalnız fotoğraf kalır
    pb.collection('messages').getList(1, 1, { filter: 'video != ""', fields: 'id', skipTotal: true, requestKey: null })
      .then(() => {
        if (!alive()) return;
        videoOk = true;
        fileEl.accept = ['image/*', ...VIDEO_TYPES].join(',');
        attachBtn.title = 'Fotoğraf veya video ekle';
        attachBtn.setAttribute('aria-label', attachBtn.title);
      })
      .catch(() => {});

    try {
      const list = await pb.collection('users').getFullList({ filter: 'approved = true', sort: 'name', requestKey: null });
      members = list.map(u => ({ ...u, name: String(u.name || '').trim() })).filter(u => u.name);
    } catch (err) {
      console.warn('Üye listesi alınamadı:', err);
    }
    if (!alive()) return;

    // Son 100 mesajı çek (eskiden yeniye çevir)
    try {
      const res = await pb.collection('messages').getList(1, 100, {
        sort: '-created,-id',
        expand: messageExpand()
      });
      if (!alive()) return;
      const items = res.items.slice().reverse();
      chatMessagesCache = items;
      if (items.length === 0) {
        listEl.innerHTML = `<div class="social-empty">Henüz mesaj yok. İlk mesajı sen at!</div>`;
      } else {
        oldest = { created: items[0].created, id: items[0].id };
        hasMore = items.length === 100;
        listEl.innerHTML = `<div class="chat-older" aria-live="polite">${hasMore ? '' : '<span>Sohbetin başı</span>'}</div>`
          + items.map(m => chatBubbleHTML(m, members)).join('');
        regroupChat(listEl);
        if (isViewing('chat')) markSeen('chat', newestCreated(items));
        items.forEach(m => m.expand?.reactions_via_message?.forEach(addReaction));
        scrollToBottom();
      }
    } catch (err) {
      if (!alive()) return;
      listEl.innerHTML = '';
      setStatusMsg(msgBar, formatError(err, 'Sohbet mesajları yüklenemedi.'), 'error');
    }

    // Realtime abonelik
    try {
      const unsub = await pb.collection('messages').subscribe(
        '*',
        e => {
          if (!alive()) return;
          if (e.action === 'create' && e.record) {
            appendMessage(e.record, false);
          } else if (e.action === 'delete' && e.record) {
            removeMessage(e.record.id);
          } else if (e.action === 'update' && e.record) {
            const m = chatMessagesCache.find(x => x.id === e.record.id);
            if (m?.sticker && !e.record.sticker) stickerGone(m);
            if (!e.record.videoGone) return;
            if (m) Object.assign(m, { video: '', videoGone: true });
            const video = rowOf(e.record.id)?.querySelector('.chat-video');
            if (video) video.outerHTML = VIDEO_GONE;
          }
        },
        { expand: withSticker(extras ? 'user,replyTo.user' : 'user') }
      );
      if (!alive()) {
        safeUnsub(unsub);
        return;
      }
      unsubChat = unsub;
    } catch (err) {
      console.warn('Sohbet realtime aboneliği başlatılamadı:', err);
    }

    if (!extras || !alive()) return;
    try {
      const unsub = await pb.collection('reactions').subscribe(
        '*',
        e => {
          if (!alive() || !e.record) return;
          if (e.action === 'create') addReaction(e.record);
          else if (e.action === 'delete') removeReaction(e.record.id);
        },
        { expand: 'user' }
      );
      if (alive()) unsubReactions = unsub;
      else safeUnsub(unsub);
    } catch (err) {
      console.warn('Tepki realtime aboneliği başlatılamadı:', err);
    }
  }

  /* ==================== DUYURULAR SAYFASI & ANA SAYFA ŞERİDİ ==================== */

  async function renderHomeAnnouncementBar() {
    const bar = document.getElementById('home-announcement-bar');
    if (!bar) return;

    if (!currentUser() || !isApproved()) {
      bar.innerHTML = '';
      bar.classList.add('hidden');
      return;
    }

    try {
      const res = await pb.collection('announcements').getList(1, 1, {
        sort: '-pinned,-created'
      });
      if (!res.items || res.items.length === 0) {
        bar.innerHTML = '';
        bar.classList.add('hidden');
        return;
      }
      const a = res.items[0];
      bar.innerHTML = `
        <button class="home-ann-inner container" id="home-ann-btn" type="button">
          <span class="home-ann-badge">${a.pinned ? '📌 SABİT DUYURU' : '📢 DUYURU'}</span>
          <span class="home-ann-title">${escapeHTML(a.title)}</span>
          <span class="home-ann-cta">Tümünü Gör →</span>
        </button>
      `;
      bar.classList.remove('hidden');
      document.getElementById('home-ann-btn')?.addEventListener('click', () => {
        if (typeof showPage === 'function') showPage('page-announcements');
      });
    } catch (err) {
      bar.innerHTML = '';
      bar.classList.add('hidden');
    }
  }

  async function loadAnnouncementsList() {
    const listEl = document.getElementById('announcements-list');
    const msgEl = document.getElementById('announcements-msg');
    if (!listEl) return;

    try {
      const items = await pb.collection('announcements').getFullList({
        sort: '-pinned,-created'
      });
      annNewest = newestCreated(items);
      if (isViewing('ann')) markSeen('ann', annNewest);
      if (items.length === 0) {
        listEl.innerHTML = `<div class="social-empty">Henüz yayınlanmış bir duyuru yok.</div>`;
        return;
      }
      listEl.innerHTML = items.map(a => `
        <article class="ann-card ${a.pinned ? 'pinned' : ''}">
          <div class="ann-card-head">
            <div class="ann-title-wrap">
              ${a.pinned ? `<span class="ann-pin-badge" title="Sabitlenmiş duyuru">📌 Sabit</span>` : ''}
              <h3 class="ann-title">${escapeHTML(a.title)}</h3>
            </div>
            <span class="ann-date">${escapeHTML(formatDateTR(a.created))}</span>
          </div>
          <div class="ann-body">${formatMultiline(a.body)}</div>
        </article>
      `).join('');
    } catch (err) {
      listEl.innerHTML = '';
      setStatusMsg(msgEl, formatError(err, 'Duyurular yüklenemedi.'), 'error');
    }
  }

  async function initAnnouncementsPage() {
    const root = document.getElementById('announcements-root');
    if (!root) return;

    safeUnsub(unsubAnnouncements);
    unsubAnnouncements = null;

    if (!currentUser() || !isApproved()) {
      renderAuthGate(root);
      return;
    }

    root.innerHTML = `
      <div id="announcements-msg" class="social-msg hidden"></div>
      <div id="announcements-list" class="ann-list">
        <div class="social-loading">Duyurular yükleniyor...</div>
      </div>
      <section id="polls-section" class="polls hidden"></section>
    `;

    initPolls(root.querySelector('#polls-section'));
    await loadAnnouncementsList();

    try {
      const unsub = await pb.collection('announcements').subscribe('*', () => {
        if (getActivePageId() === 'page-announcements') {
          loadAnnouncementsList();
        }
        renderHomeAnnouncementBar();
      });
      if (getActivePageId() === 'page-announcements') {
        unsubAnnouncements = unsub;
      } else {
        safeUnsub(unsub);
      }
    } catch (err) {
      console.warn('Duyuru realtime aboneliği başlatılamadı:', err);
    }
  }

  /* ==================== ANKETLER ==================== */

  let pollGen = 0;
  let pollUnsubs = [];
  let pollTimer = null;
  let pollTick = null;

  function stopPolls() {
    pollGen++;
    clearTimeout(pollTimer);
    clearTimeout(pollTick);
    pollUnsubs.forEach(safeUnsub);
    pollUnsubs = [];
  }

  // Süreli ankette bitişe kalan ms; süresizse (ya da sunucuda alan yoksa) Infinity
  function pollLeft(p) {
    return p.ends ? Date.parse(p.ends.replace(' ', 'T')) - Date.now() : Infinity;
  }

  function pollLeftText(ms) {
    const min = Math.ceil(ms / 60000);
    if (min >= 1440) return `${Math.floor(min / 1440)} gün ${Math.floor(min % 1440 / 60)} sa kaldı`;
    if (min >= 60) return `${Math.floor(min / 60)} sa ${min % 60} dk kaldı`;
    return `${min} dk kaldı`;
  }

  function pollHTML(p, openNames) {
    const me = currentUser()?.id;
    const options = Array.isArray(p.options) ? p.options.slice(0, 10).map(String) : [];
    const votes = (p.expand?.poll_votes_via_poll || []).filter(v => v.choice >= 0 && v.choice < options.length);
    const mine = votes.find(v => v.user === me);
    const names = i => votes.filter(v => v.choice === i).map(v => v.expand?.user?.name || 'Üye');
    const canManage = p.user === me || isAdmin();
    const left = pollLeft(p);
    const done = p.closed || left <= 0;
    const state = p.closed ? ' · Kapandı' : left <= 0 ? ' · Süre doldu' : left < Infinity ? ` · ${pollLeftText(left)}` : '';
    return `
      <article class="ann-card poll-card" data-poll="${escapeHTML(p.id)}">
        <h3 class="ann-title">${escapeHTML(p.question)}</h3>
        <span class="ann-date">${escapeHTML(p.expand?.user?.name || 'Üye')} · ${votes.length} oy${state}</span>
        ${options.map((o, i) => {
          const n = names(i).length;
          const share = votes.length ? n / votes.length : 0;
          return `<button type="button" class="poll-option ${mine?.choice === i ? 'mine' : ''}" data-choice="${i}" data-key="${escapeHTML(p.id)}-${i}" aria-pressed="${mine?.choice === i}" ${done ? 'disabled' : ''}>
            <span class="poll-bar" style="transform:scaleX(${share})"></span>
            <span class="poll-label">${escapeHTML(o)}</span>
            <span class="poll-count">${n} · %${Math.round(share * 100)}</span>
          </button>`;
        }).join('')}
        ${votes.length ? `<details class="poll-voters" ${openNames.has(p.id) ? 'open' : ''}><summary>Oy verenler</summary>${options.map((o, i) => (names(i).length ? `<div><strong>${escapeHTML(o)}:</strong> ${escapeHTML(names(i).join(', '))}</div>` : '')).join('')}</details>` : ''}
        ${canManage ? `<div class="poll-manage">
          ${done ? '' : '<button type="button" class="btn btn-secondary btn-sm" data-close-poll>Anketi kapat</button>'}
          <button type="button" class="btn btn-danger btn-sm" data-delete-poll>Sil</button>
        </div>` : ''}
      </article>
    `;
  }

  async function initPolls(box) {
    stopPolls();
    const gen = pollGen;
    const alive = () => gen === pollGen && box.isConnected;
    let polls = [];
    let seq = 0;
    const busy = new Set();

    const fetchPolls = () => pb.collection('polls').getList(1, 50, {
      sort: '-created',
      expand: 'user,poll_votes_via_poll.user',
      requestKey: null
    });

    let first;
    try {
      first = await fetchPolls();
    } catch (err) {
      console.warn('Anketler kullanılamıyor:', err); // migration henüz çalışmadıysa bölüm gizli kalır
      return;
    }
    if (!alive()) return;

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="polls-head">
        <h2 class="polls-title">Anketler</h2>
        <button type="button" class="btn btn-secondary btn-sm ${isAdmin() ? '' : 'hidden'}" data-new aria-expanded="false">Yeni anket</button>
      </div>
      <div class="social-msg hidden" data-msg></div>
      <form class="social-form ann-card hidden" novalidate>
        <label class="social-field"><span>Soru</span><input type="text" name="question" maxlength="200" /></label>
        <div class="poll-inputs" data-options></div>
        <button type="button" class="btn btn-secondary btn-sm" data-add>+ Seçenek ekle</button>
        <label class="social-field"><span>Süre</span><select name="duration">
          <option value="">Süresiz</option>
          <option value="1">1 saat</option>
          <option value="24">1 gün</option>
          <option value="72">3 gün</option>
          <option value="168">1 hafta</option>
        </select></label>
        <button type="submit" class="btn btn-primary btn-sm">Anketi aç</button>
      </form>
      <div class="ann-list" data-list></div>
    `;
    const msg = box.querySelector('[data-msg]');
    const form = box.querySelector('form');
    const optionsEl = box.querySelector('[data-options]');
    const listEl = box.querySelector('[data-list]');
    const newBtn = box.querySelector('[data-new]');
    const addBtn = box.querySelector('[data-add]');

    const render = () => {
      const openNames = new Set([...listEl.querySelectorAll('details[open]')].map(d => d.closest('[data-poll]').dataset.poll));
      const focused = listEl.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      listEl.innerHTML = polls.length ? polls.map(p => pollHTML(p, openNames)).join('') : '<div class="social-empty">Henüz anket yok.</div>';
      if (focused) listEl.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
      // Kalan süre ve "Süre doldu" sayfa yenilenmeden güncellensin
      clearTimeout(pollTick);
      const next = Math.min(...polls.filter(p => !p.closed && pollLeft(p) > 0).map(pollLeft));
      if (next < Infinity) pollTick = setTimeout(() => { if (alive()) render(); }, Math.min(next, 30000) + 100);
    };

    // Yalnız listeyi yeniler: yarım kalan form olduğu gibi durur
    const reload = async () => {
      const n = ++seq;
      try {
        const res = await fetchPolls();
        if (!alive() || n !== seq) return;
        polls = res.items;
        render();
      } catch (err) {
        console.warn('Anketler yenilenemedi:', err);
      }
    };

    const syncRows = () => {
      const count = optionsEl.children.length;
      addBtn.disabled = count >= 10;
      optionsEl.querySelectorAll('input').forEach((input, i) => {
        input.placeholder = `Seçenek ${i + 1}`;
        input.setAttribute('aria-label', `Seçenek ${i + 1}`);
      });
      optionsEl.querySelectorAll('button').forEach(b => { b.disabled = count <= 2; });
    };
    const addRow = () => {
      if (optionsEl.children.length >= 10) return;
      optionsEl.insertAdjacentHTML('beforeend', '<div class="social-field poll-input"><input type="text" maxlength="80" /><button type="button" class="chat-reply-cancel" aria-label="Seçeneği kaldır">✕</button></div>');
      syncRows();
    };
    const resetForm = () => {
      form.reset();
      optionsEl.innerHTML = '';
      addRow();
      addRow();
    };
    resetForm();

    newBtn.addEventListener('click', () => {
      const hidden = form.classList.toggle('hidden');
      newBtn.setAttribute('aria-expanded', String(!hidden));
      if (!hidden) form.elements.question.focus();
    });
    addBtn.addEventListener('click', () => {
      addRow();
      optionsEl.lastElementChild.querySelector('input').focus();
    });
    optionsEl.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      btn.parentElement.remove();
      syncRows();
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      setStatusMsg(msg, '');
      const question = form.elements.question.value.trim();
      const options = [...new Set([...optionsEl.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean))];
      if (!question || options.length < 2) {
        setStatusMsg(msg, 'Bir soru ve en az 2 farklı seçenek yaz.', 'error');
        return;
      }
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const hours = Number(form.elements.duration.value);
        const ends = hours ? new Date(Date.now() + hours * 3600000).toISOString() : '';
        const created = await pb.collection('polls').create({ question, options, user: currentUser().id, closed: false, ends });
        // Migration uygulanmamış sunucu alanı sessizce yok sayar
        if (ends && !created.ends) setStatusMsg(msg, 'Sunucu henüz anket süresini desteklemiyor; anket süresiz açıldı.', 'error');
        resetForm();
        form.classList.add('hidden');
        newBtn.setAttribute('aria-expanded', 'false');
        reload();
      } catch (err) {
        setStatusMsg(msg, formatError(err, 'Anket açılamadı.'), 'error');
      } finally {
        submit.disabled = false;
      }
    });

    listEl.addEventListener('click', async e => {
      const btn = e.target.closest('button');
      const card = btn?.closest('[data-poll]');
      const poll = card && polls.find(p => p.id === card.dataset.poll);
      const me = currentUser()?.id;
      if (!poll || !me || busy.has(poll.id)) return;
      busy.add(poll.id);
      setStatusMsg(msg, '');
      try {
        if (btn.dataset.choice !== undefined) {
          const choice = Number(btn.dataset.choice);
          const mine = poll.expand?.poll_votes_via_poll?.find(v => v.user === me);
          if (!mine) await pb.collection('poll_votes').create({ poll: poll.id, user: me, choice });
          else if (mine.choice !== choice) await pb.collection('poll_votes').update(mine.id, { choice });
        } else if (btn.hasAttribute('data-close-poll')) {
          if (!await socialConfirm('Anketi Kapat', 'Kapatılan ankete oy verilemez. Devam edilsin mi?', 'Kapat')) return;
          await pb.collection('polls').update(poll.id, { closed: true });
        } else if (btn.hasAttribute('data-delete-poll')) {
          if (!await socialConfirm('Anketi Sil', 'Anket ve tüm oylar silinecek.', 'Sil')) return;
          await pb.collection('polls').delete(poll.id);
        }
        await reload();
      } catch (err) {
        setStatusMsg(msg, formatError(err, 'İşlem yapılamadı. Anket kapanmış olabilir.'), 'error');
        reload();
      } finally {
        busy.delete(poll.id);
      }
    });

    polls = first.items;
    render();

    for (const name of ['polls', 'poll_votes']) {
      try {
        const unsub = await pb.collection(name).subscribe('*', () => {
          clearTimeout(pollTimer);
          pollTimer = setTimeout(() => { if (alive()) reload(); }, 300);
        });
        if (alive()) pollUnsubs.push(unsub);
        else safeUnsub(unsub);
      } catch (err) {
        console.warn('Anket realtime aboneliği başlatılamadı:', err);
      }
    }
  }

  /* ==================== ETKİNLİK KATILIMI ==================== */

  const RSVP = { geliyorum: 'Geliyorum', belki: 'Belki', gelemiyorum: 'Gelemiyorum' };

  // Admin panelinden eklenen etkinliklerde id var; eski/elle eklenenlerde tarih+başlık
  const eventKey = ev => String(ev.id || `${ev.date}|${ev.title}`).slice(0, 100);

  // Her kutu openEventPopup'taki data-rsvp="sıra" yuvasıdır. Başka pencere açılırsa
  // kutular DOM'dan kopar; geç gelen cevap yeni pencereye yazamaz.
  async function renderEventRsvps(popup, events, dateStr) {
    const boxes = [...popup.querySelectorAll('[data-rsvp]')];
    if (!boxes.length) return;
    if (!isApproved()) {
      boxes[0].innerHTML = '<p class="rsvp-note">Katılım durumunu görmek için onaylı üye girişi gerekir.</p>';
      return;
    }
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const past = String(dateStr) < today;
    const keys = events.map(eventKey);
    const me = currentUser().id;
    let rows = [];
    let busy = false;

    const load = async () => {
      rows = await pb.collection('event_rsvps').getFullList({
        filter: keys.map(k => pb.filter('event = {:k}', { k })).join(' || '),
        expand: 'user',
        sort: 'created',
        requestKey: null
      });
      boxes.forEach((box, i) => {
        const here = rows.filter(r => r.event === keys[i]);
        const mine = here.find(r => r.user === me);
        const focused = box.contains(document.activeElement) ? document.activeElement.dataset.status : null;
        box.innerHTML = `
          ${past ? '' : `<div class="rsvp-buttons" role="group" aria-label="Katılım">${Object.entries(RSVP).map(([s, label]) => `<button type="button" class="chat-chip ${mine?.status === s ? 'mine' : ''}" data-status="${s}" aria-pressed="${mine?.status === s}">${label}</button>`).join('')}</div>`}
          ${Object.entries(RSVP).map(([s, label]) => {
            const names = here.filter(r => r.status === s).map(r => r.expand?.user?.name || 'Üye');
            return names.length ? `<div class="rsvp-names"><strong>${label} (${names.length}):</strong> ${escapeHTML(names.join(', '))}</div>` : '';
          }).join('')}
          ${past && !here.length ? '<p class="rsvp-note">Katılım bildirilmemiş.</p>' : ''}
          <div class="social-msg hidden" data-msg></div>
        `;
        if (focused) box.querySelector(`[data-status="${focused}"]`)?.focus({ preventScroll: true });
      });
    };

    boxes.forEach((box, i) => box.addEventListener('click', async e => {
      const status = e.target.closest('[data-status]')?.dataset.status;
      if (!status || busy || past) return;
      busy = true;
      const col = pb.collection('event_rsvps');
      try {
        const mine = rows.find(r => r.event === keys[i] && r.user === me);
        if (!mine) await col.create({ event: keys[i], user: me, status });
        else if (mine.status === status) await col.delete(mine.id);
        else await col.update(mine.id, { status });
        await load();
      } catch (err) {
        await load().catch(() => {});
        setStatusMsg(box.querySelector('[data-msg]'), formatError(err, 'Katılım kaydedilemedi.'), 'error');
      } finally {
        busy = false;
      }
    }));

    try {
      await load();
    } catch (err) {
      console.warn('Katılım kullanılamıyor:', err);
    }
  }

  /* ==================== VİDEO BEĞENİ & İZLEDİM ==================== */

  let watchedUid = null;
  let watched = new Set();

  function applyWatchedTicks(root = document) {
    root.querySelectorAll('.video-card[data-video-id]').forEach(card => {
      const tick = card.querySelector('.video-watched');
      if (!watched.has(card.dataset.videoId)) tick?.remove();
      else if (!tick) card.querySelector('.video-thumb-wrap')?.insertAdjacentHTML('beforeend', '<span class="video-watched">✓ İzledin</span>');
    });
  }

  // Kendi işaretleri tek istekle alınır, kart başına istek yok
  async function syncWatched() {
    const uid = isApproved() ? currentUser().id : null;
    if (uid === watchedUid) return;
    watchedUid = uid;
    watched = new Set();
    applyWatchedTicks();
    if (!uid) return;
    try {
      const rows = await pb.collection('video_marks').getFullList({
        filter: pb.filter('user = {:u} && kind = "watched"', { u: uid }),
        fields: 'video',
        requestKey: null
      });
      if (uid !== watchedUid) return;
      rows.forEach(r => watched.add(r.video));
      applyWatchedTicks();
    } catch (err) {
      console.warn('İzlenen videolar alınamadı:', err);
    }
  }

  async function renderVideoMarks(box, video) {
    if (!box) return;
    box.innerHTML = '';
    box.onclick = null;
    if (!isApproved()) return;
    const me = currentUser().id;
    let rows = [];
    let busy = false;

    const load = async () => {
      rows = await pb.collection('video_marks').getFullList({
        filter: pb.filter('video = {:v}', { v: video }),
        expand: 'user',
        sort: 'created',
        requestKey: null
      });
      const of = kind => rows.filter(r => r.kind === kind);
      const chip = (kind, label) => {
        const mine = of(kind).some(r => r.user === me);
        return `<button type="button" class="chat-chip ${mine ? 'mine' : ''}" data-kind="${kind}" aria-pressed="${mine}">${label} <span>${of(kind).length}</span></button>`;
      };
      const names = of('watched').map(r => r.expand?.user?.name || 'Üye');
      const focused = box.contains(document.activeElement) ? document.activeElement.dataset.kind : null;
      box.innerHTML = `
        <div class="rsvp-buttons">${chip('like', '👍 Beğen')}${chip('watched', '✓ İzledim')}</div>
        ${names.length ? `<div class="rsvp-names"><strong>İzleyenler:</strong> ${escapeHTML(names.join(', '))}</div>` : ''}
        <div class="social-msg hidden" data-msg></div>
      `;
      if (focused) box.querySelector(`[data-kind="${focused}"]`)?.focus({ preventScroll: true });
      if (watchedUid === me) {
        if (of('watched').some(r => r.user === me)) watched.add(video);
        else watched.delete(video);
        applyWatchedTicks();
      }
    };

    box.onclick = async e => { // onclick: oturum değişince aynı kutu yeniden çizilebilir
      const kind = e.target.closest('[data-kind]')?.dataset.kind;
      if (!kind || busy) return;
      busy = true;
      const col = pb.collection('video_marks');
      try {
        const mine = rows.find(r => r.kind === kind && r.user === me);
        if (mine) await col.delete(mine.id);
        else await col.create({ video, user: me, kind });
        await load();
      } catch (err) {
        await load().catch(() => {});
        setStatusMsg(box.querySelector('[data-msg]'), formatError(err, 'Kaydedilemedi.'), 'error');
      } finally {
        busy = false;
      }
    };

    try {
      await load();
    } catch (err) {
      console.warn('Video işaretleri kullanılamıyor:', err);
    }
  }

  /* ==================== ADMIN PANELİ ==================== */

  function initAdminPage() {
    const root = document.getElementById('admin-root');
    if (!root) return;

    if (!isAdmin()) {
      root.innerHTML = `
        <div class="social-gate-box">
          <div class="social-gate-icon">🛡️</div>
          <p class="social-gate-text">Bu sayfa yalnız adminler içindir.</p>
        </div>
      `;
      return;
    }

    const tabs = [
      ['pending', 'Onay Bekleyenler & Üyeler'],
      ['announcements', 'Duyurular'],
      ['videos', 'Videolar'],
      ['content:productions', 'Yapım Süreci'],
      ['content:events', 'Takvim'],
      ['content:games', 'Oyunlar'],
      ['content:agalar', 'Agalar'],
      ['content:stories', 'Yazar Köşesi'],
      ['content:wrapped2026', 'Wrapped'],
      ['content:site', 'Site']
    ];

    root.innerHTML = `
      <div class="admin-tabs">
        ${tabs.map(([id, label]) => `<button class="series-tab ${adminActiveTab === id ? 'active' : ''}" data-admin-tab="${id}">${escapeHTML(label)}</button>`).join('')}
      </div>
      <div id="admin-msg" class="social-msg hidden"></div>
      <div id="admin-tab-content"></div>
    `;

    root.querySelectorAll('[data-admin-tab]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextTab = btn.dataset.adminTab;
        if (nextTab === adminActiveTab) return;
        if (typeof window.hasUnsavedAdminContent === 'function' && window.hasUnsavedAdminContent()) {
          const ok = await socialConfirm(
            'Kaydedilmemiş Değişiklikler',
            'Kaydedilmemiş değişiklikler var. Bu sekmeden çıkarsan değişiklikler kaybolacak. Devam edilsin mi?',
            'Değişiklikleri Bırak'
          );
          if (!ok) return;
          if (typeof window.clearUnsavedAdminContent === 'function') window.clearUnsavedAdminContent();
        }
        adminActiveTab = nextTab;
        initAdminPage();
      });
    });

    if (adminActiveTab === 'pending') renderAdminUsersTab();
    else if (adminActiveTab === 'announcements') renderAdminAnnouncementsTab();
    else if (adminActiveTab === 'videos') renderAdminVideosTab();
    else if (adminActiveTab.startsWith('content:')) {
      const key = adminActiveTab.slice('content:'.length);
      const tabContent = document.getElementById('admin-tab-content');
      if (typeof window.renderContentEditor === 'function') {
        window.renderContentEditor(tabContent, key);
      } else if (tabContent) {
        tabContent.innerHTML = `<div class="social-empty">İçerik düzenleyici yüklenemedi.</div>`;
      }
    }
  }

  // --- ADMIN SEKME A: ONAY BEKLEYENLER & ÜYELER ---
  async function renderAdminUsersTab() {
    const content = document.getElementById('admin-tab-content');
    const msgEl = document.getElementById('admin-msg');
    if (!content) return;

    content.innerHTML = `<div class="social-loading">Kullanıcılar yükleniyor...</div>`;

    try {
      const [pending, members] = await Promise.all([
        pb.collection('users').getFullList({ filter: 'approved = false', sort: '-created' }),
        pb.collection('users').getFullList({ filter: 'approved = true', sort: '-created' })
      ]);

      const me = currentUser();

      const pendingHTML = pending.length === 0
        ? `<div class="social-empty">Onay bekleyen kullanıcı yok.</div>`
        : pending.map(u => `
            <div class="admin-row">
              <div class="admin-row-info">
                <strong>${escapeHTML(u.name || 'İsimsiz')}</strong>
                ${u.email ? `<span class="admin-row-sub">${escapeHTML(u.email)}</span>` : ''}
                <span class="admin-row-sub">Kayıt: ${escapeHTML(formatDateTR(u.created))}</span>
              </div>
              <div class="admin-row-actions">
                <button class="btn btn-primary btn-sm" data-u-approve="${escapeHTML(u.id)}">Onayla</button>
                <button class="btn btn-danger btn-sm" data-u-delete="${escapeHTML(u.id)}" data-u-name="${escapeHTML(u.name || 'Kullanıcı')}">Sil</button>
              </div>
            </div>
          `).join('');

      const membersHTML = members.length === 0
        ? `<div class="social-empty">Onaylı üye bulunmuyor.</div>`
        : members.map(u => {
            const isSelf = Boolean(me && u.id === me.id);
            const uIsAdmin = u.role === 'admin';
            const toggleBtn = isFounder() ? `
                    <button class="btn btn-secondary btn-sm" data-u-toggle-admin="${escapeHTML(u.id)}" data-u-role="${escapeHTML(u.role || '')}">
                      ${uIsAdmin ? 'Adminliği al' : 'Admin yap'}
                    </button>` : '';
            const unapproveBtn = isFounder() || !(uIsAdmin || u.founder) ? `
                    <button class="btn btn-danger btn-sm" data-u-unapprove="${escapeHTML(u.id)}">Onayı kaldır</button>` : '';
            return `
              <div class="admin-row">
                <div class="admin-row-info">
                  <div class="admin-row-title-line">
                    <strong>${escapeHTML(u.name || 'İsimsiz')}</strong>
                    <span class="social-role-badge ${uIsAdmin || u.founder ? 'admin' : 'approved'}">${u.founder ? 'Kurucu' : uIsAdmin ? 'Admin' : 'Üye'}</span>
                    ${isSelf ? `<span class="admin-self-tag">(Sen)</span>` : ''}
                  </div>
                  ${u.email ? `<span class="admin-row-sub">${escapeHTML(u.email)}</span>` : ''}
                </div>
                <div class="admin-row-actions">
                  ${isSelf ? `<span class="admin-row-sub">Kendi hesabın</span>` : (toggleBtn + unapproveBtn || '<span class="admin-row-sub">Yalnız kurucu değiştirebilir</span>')}
                </div>
              </div>
            `;
          }).join('');

      content.innerHTML = `
        <div class="admin-section">
          <h3 class="admin-section-title">Onay Bekleyenler (${pending.length})</h3>
          <div class="admin-list">${pendingHTML}</div>
        </div>
        <div class="admin-section">
          <h3 class="admin-section-title">Üyeler (${members.length})</h3>
          <div class="admin-list">${membersHTML}</div>
        </div>
      `;

      content.querySelectorAll('[data-u-approve]').forEach(btn => {
        btn.addEventListener('click', async () => {
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('users').update(btn.dataset.uApprove, { approved: true });
            setStatusMsg(msgEl, 'Kullanıcı onaylandı.', 'success');
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Kullanıcı onaylanamadı.'), 'error');
          }
          renderAdminUsersTab();
        });
      });

      content.querySelectorAll('[data-u-delete]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const uid = btn.dataset.uDelete;
          if (me && uid === me.id) return;
          const ok = await socialConfirm('Kullanıcıyı Sil', `"${btn.dataset.uName}" hesabını kalıcı olarak silmek istiyor musun?`, 'Sil');
          if (!ok) return;
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('users').delete(uid);
            setStatusMsg(msgEl, 'Kullanıcı silindi.', 'success');
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Kullanıcı silinemedi.'), 'error');
          }
          renderAdminUsersTab();
        });
      });

      content.querySelectorAll('[data-u-toggle-admin]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const uid = btn.dataset.uToggleAdmin;
          if (me && uid === me.id) return;
          const nextRole = btn.dataset.uRole === 'admin' ? '' : 'admin';
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('users').update(uid, { role: nextRole });
            setStatusMsg(msgEl, nextRole === 'admin' ? 'Kullanıcı admin yapıldı.' : 'Adminlik alındı.', 'success');
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Rol güncellenemedi.'), 'error');
          }
          renderAdminUsersTab();
        });
      });

      content.querySelectorAll('[data-u-unapprove]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const uid = btn.dataset.uUnapprove;
          if (me && uid === me.id) return;
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('users').update(uid, { approved: false, ...(isFounder() && { role: '' }) }); // admin kuralları yalnız role bakar
            setStatusMsg(msgEl, 'Kullanıcının onayı kaldırıldı.', 'success');
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Onay kaldırılamadı.'), 'error');
          }
          renderAdminUsersTab();
        });
      });
    } catch (err) {
      content.innerHTML = '';
      setStatusMsg(msgEl, formatError(err, 'Kullanıcı listesi yüklenemedi.'), 'error');
    }
  }

  // --- ADMIN SEKME B: DUYURULAR ---
  async function renderAdminAnnouncementsTab() {
    const content = document.getElementById('admin-tab-content');
    const msgEl = document.getElementById('admin-msg');
    if (!content) return;

    content.innerHTML = `<div class="social-loading">Duyurular yükleniyor...</div>`;

    try {
      const items = await pb.collection('announcements').getFullList({
        sort: '-pinned,-created'
      });
      adminAnnsCache = items;

      const editing = adminEditingAnnId ? items.find(x => x.id === adminEditingAnnId) : null;
      if (adminEditingAnnId && !editing) adminEditingAnnId = null;

      const listHTML = items.length === 0
        ? `<div class="social-empty">Henüz duyuru yok.</div>`
        : items.map(a => `
            <div class="admin-row">
              <div class="admin-row-info">
                <div class="admin-row-title-line">
                  ${a.pinned ? `<span class="ann-pin-badge">📌 Sabit</span>` : ''}
                  <strong>${escapeHTML(a.title)}</strong>
                </div>
                <span class="admin-row-sub">${escapeHTML(formatDateTR(a.created))}</span>
                <p class="admin-row-preview">${escapeHTML(a.body).slice(0, 140)}${(a.body || '').length > 140 ? '…' : ''}</p>
              </div>
              <div class="admin-row-actions">
                <button class="btn btn-secondary btn-sm" data-ann-pin="${escapeHTML(a.id)}">${a.pinned ? 'Sabiti Kaldır' : 'Sabitle'}</button>
                <button class="btn btn-secondary btn-sm" data-ann-edit="${escapeHTML(a.id)}">Düzenle</button>
                <button class="btn btn-danger btn-sm" data-ann-del="${escapeHTML(a.id)}">Sil</button>
              </div>
            </div>
          `).join('');

      content.innerHTML = `
        <div class="admin-card">
          <h3 class="admin-section-title">${editing ? 'Duyuruyu Düzenle' : 'Yeni Duyuru'}</h3>
          <form id="admin-ann-form" class="social-form">
            <label class="social-field">
              <span>Başlık *</span>
              <input type="text" name="title" required maxlength="200" value="${escapeHTML(editing ? editing.title : '')}" placeholder="Duyuru başlığı" />
            </label>
            <label class="social-field">
              <span>Metin *</span>
              <textarea name="body" rows="4" required placeholder="Duyuru içeriği...">${escapeHTML(editing ? editing.body : '')}</textarea>
            </label>
            <label class="social-checkbox">
              <input type="checkbox" name="pinned" ${editing && editing.pinned ? 'checked' : ''} />
              <span>Üste sabitle (📌)</span>
            </label>
            <div class="admin-form-actions">
              <button type="submit" class="btn btn-primary btn-sm">${editing ? 'Güncelle' : 'Yayınla'}</button>
              ${editing ? `<button type="button" class="btn btn-secondary btn-sm" id="admin-ann-cancel">İptal</button>` : ''}
            </div>
          </form>
        </div>

        <div class="admin-section">
          <h3 class="admin-section-title">Yayınlanan Duyurular (${items.length})</h3>
          <div class="admin-list">${listHTML}</div>
        </div>
      `;

      document.getElementById('admin-ann-cancel')?.addEventListener('click', () => {
        adminEditingAnnId = null;
        renderAdminAnnouncementsTab();
      });

      const form = document.getElementById('admin-ann-form');
      form?.addEventListener('submit', async e => {
        e.preventDefault();
        setStatusMsg(msgEl, '');
        const fd = new FormData(form);
        const title = String(fd.get('title') || '').trim();
        const body = String(fd.get('body') || '').trim();
        const pinned = fd.get('pinned') === 'on';
        if (!title || !body) {
          setStatusMsg(msgEl, 'Başlık ve metin zorunlu.', 'error');
          return;
        }
        try {
          if (adminEditingAnnId) {
            await pb.collection('announcements').update(adminEditingAnnId, { title, body, pinned });
            setStatusMsg(msgEl, 'Duyuru güncellendi.', 'success');
            adminEditingAnnId = null;
          } else {
            await pb.collection('announcements').create({ title, body, pinned });
            setStatusMsg(msgEl, 'Duyuru yayınlandı.', 'success');
          }
          renderHomeAnnouncementBar();
        } catch (err) {
          setStatusMsg(msgEl, formatError(err, 'Duyuru kaydedilemedi.'), 'error');
        }
        renderAdminAnnouncementsTab();
      });

      content.querySelectorAll('[data-ann-pin]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const rec = adminAnnsCache.find(x => x.id === btn.dataset.annPin);
          if (!rec) return;
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('announcements').update(rec.id, { pinned: !rec.pinned });
            setStatusMsg(msgEl, !rec.pinned ? 'Duyuru sabitlendi.' : 'Sabitleme kaldırıldı.', 'success');
            renderHomeAnnouncementBar();
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Güncellenemedi.'), 'error');
          }
          renderAdminAnnouncementsTab();
        });
      });

      content.querySelectorAll('[data-ann-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          adminEditingAnnId = btn.dataset.annEdit;
          renderAdminAnnouncementsTab();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });

      content.querySelectorAll('[data-ann-del]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const ok = await socialConfirm('Duyuruyu Sil', 'Bu duyuruyu silmek istiyor musun?', 'Sil');
          if (!ok) return;
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('announcements').delete(btn.dataset.annDel);
            if (adminEditingAnnId === btn.dataset.annDel) adminEditingAnnId = null;
            setStatusMsg(msgEl, 'Duyuru silindi.', 'success');
            renderHomeAnnouncementBar();
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Duyuru silinemedi.'), 'error');
          }
          renderAdminAnnouncementsTab();
        });
      });
    } catch (err) {
      content.innerHTML = '';
      setStatusMsg(msgEl, formatError(err, 'Duyurular yüklenemedi.'), 'error');
    }
  }

  // --- ADMIN SEKME C: VİDEOLAR ---
  async function renderAdminVideosTab() {
    const content = document.getElementById('admin-tab-content');
    const msgEl = document.getElementById('admin-msg');
    if (!content) return;

    content.innerHTML = `<div class="social-loading">Videolar yükleniyor...</div>`;

    try {
      const items = await pb.collection('videos').getFullList({
        sort: 'sort,-publishDate'
      });
      adminVideosCache = items;

      const editing = adminEditingVideoId ? items.find(x => x.id === adminEditingVideoId) : null;
      if (adminEditingVideoId && !editing) adminEditingVideoId = null;

      // Mevcut serilerden datalist seçenekleri
      const seriesSet = new Set(['Oyun Özeti', 'Video Derlemesi', 'AgafliX Shorts']);
      items.forEach(v => { if (v.series) seriesSet.add(v.series); });
      const seriesOptionsHTML = [...seriesSet].map(s => `<option value="${escapeHTML(s)}"></option>`).join('');

      const initialThumb = editing
        ? (editing.thumbnail || youtubeThumb(editing.youtubeUrl))
        : '';

      const listHTML = items.length === 0
        ? `<div class="social-empty">Veritabanında henüz video yok.</div>`
        : items.map((v, idx) => {
            const thumb = safeUrl(v.thumbnail || youtubeThumb(v.youtubeUrl) || 'assets/logo.png');
            return `
              <div class="admin-row admin-video-row">
                <div class="admin-video-left">
                  <img src="${escapeHTML(thumb)}" alt="${escapeHTML(v.title)}" class="admin-video-thumb" loading="lazy" />
                  <div class="admin-row-info">
                    <strong>${escapeHTML(v.title)}</strong>
                    <span class="admin-row-sub">${escapeHTML(v.series || 'Seri Yok')} · ${escapeHTML(v.publishDate || 'Tarih Yok')}${v.duration ? ` · ${escapeHTML(v.duration)}` : ''}</span>
                  </div>
                </div>
                <div class="admin-row-actions">
                  <div class="admin-sort-btns">
                    <button class="btn btn-secondary btn-sm" data-vid-move="up" data-vid-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Yukarı taşı">▲</button>
                    <button class="btn btn-secondary btn-sm" data-vid-move="down" data-vid-idx="${idx}" ${idx === items.length - 1 ? 'disabled' : ''} title="Aşağı taşı">▼</button>
                  </div>
                  <button class="btn btn-secondary btn-sm" data-vid-edit="${escapeHTML(v.id)}">Düzenle</button>
                  <button class="btn btn-danger btn-sm" data-vid-del="${escapeHTML(v.id)}" data-vid-title="${escapeHTML(v.title)}">Sil</button>
                </div>
              </div>
            `;
          }).join('');

      content.innerHTML = `
        <div class="admin-card">
          <h3 class="admin-section-title">${editing ? 'Videoyu Düzenle' : 'Yeni Video Ekle'}</h3>
          <form id="admin-video-form" class="social-form">
            <div class="admin-form-grid">
              <label class="social-field">
                <span>YouTube Linki *</span>
                <input type="url" name="youtubeUrl" id="av-yt-url" required value="${escapeHTML(editing ? editing.youtubeUrl : '')}" placeholder="https://youtu.be/..." />
              </label>
              <label class="social-field">
                <span>Başlık *</span>
                <input type="text" name="title" required value="${escapeHTML(editing ? editing.title : '')}" placeholder="Video başlığı" />
              </label>
              <label class="social-field">
                <span>Seri</span>
                <input type="text" name="series" list="admin-series-datalist" value="${escapeHTML(editing ? editing.series : '')}" placeholder="Oyun Özeti" />
                <datalist id="admin-series-datalist">${seriesOptionsHTML}</datalist>
              </label>
              <label class="social-field">
                <span>Oyun</span>
                <input type="text" name="game" value="${escapeHTML(editing ? (editing.game || '') : '')}" placeholder="Örn: The Forest (opsiyonel)" />
              </label>
              <label class="social-field">
                <span>Süre</span>
                <input type="text" name="duration" value="${escapeHTML(editing ? (editing.duration || '') : '')}" placeholder="Örn: 26dk" />
              </label>
              <label class="social-field">
                <span>Yayın Tarihi</span>
                <input type="date" name="publishDate" value="${escapeHTML(editing && editing.publishDate ? String(editing.publishDate).slice(0, 10) : '')}" />
              </label>
              <label class="social-field">
                <span>Kapak URL'si (boşsa YouTube kapağı)</span>
                <input type="text" name="thumbnail" id="av-thumb-url" value="${escapeHTML(editing ? (editing.thumbnail || '') : '')}" placeholder="https://... veya assets/..." />
              </label>
              <label class="social-field">
                <span>Slug (boşsa başlıktan üretilir)</span>
                <input type="text" name="slug" value="${escapeHTML(editing ? (editing.slug || '') : '')}" placeholder="otomatik-uretilir" />
              </label>
            </div>

            <div class="admin-thumb-preview-wrap ${initialThumb ? '' : 'hidden'}" id="av-thumb-preview-wrap">
              <span class="admin-row-sub">Kapak Önizleme:</span>
              <img id="av-thumb-preview" src="${escapeHTML(safeUrl(initialThumb))}" alt="Kapak önizleme" />
            </div>

            <label class="social-field">
              <span>Açıklama</span>
              <textarea name="description" rows="3" placeholder="Video açıklaması...">${escapeHTML(editing ? (editing.description || '') : '')}</textarea>
            </label>

            <div class="admin-form-actions">
              <button type="submit" class="btn btn-primary btn-sm">${editing ? 'Değişiklikleri Kaydet' : 'Video Ekle'}</button>
              ${editing ? `<button type="button" class="btn btn-secondary btn-sm" id="admin-vid-cancel">İptal</button>` : ''}
            </div>
          </form>
        </div>

        <div class="admin-section">
          <h3 class="admin-section-title">Videolar (${items.length})</h3>
          <div class="admin-list">${listHTML}</div>
        </div>
      `;

      // Kapak önizleme güncelleme
      const ytInput = document.getElementById('av-yt-url');
      const thumbInput = document.getElementById('av-thumb-url');
      const previewWrap = document.getElementById('av-thumb-preview-wrap');
      const previewImg = document.getElementById('av-thumb-preview');

      const updateThumbPreview = () => {
        const raw = (thumbInput?.value || '').trim() || youtubeThumb(ytInput?.value || '');
        const clean = safeUrl(raw);
        if (clean && previewImg && previewWrap) {
          previewImg.src = clean;
          previewWrap.classList.remove('hidden');
        } else if (previewWrap) {
          previewWrap.classList.add('hidden');
        }
      };

      ytInput?.addEventListener('input', updateThumbPreview);
      thumbInput?.addEventListener('input', updateThumbPreview);

      document.getElementById('admin-vid-cancel')?.addEventListener('click', () => {
        adminEditingVideoId = null;
        renderAdminVideosTab();
      });

      // Video kaydet / güncelle
      const form = document.getElementById('admin-video-form');
      form?.addEventListener('submit', async e => {
        e.preventDefault();
        setStatusMsg(msgEl, '');
        const fd = new FormData(form);
        const youtubeUrl = String(fd.get('youtubeUrl') || '').trim();
        const title = String(fd.get('title') || '').trim();
        const series = String(fd.get('series') || '').trim() || 'Diğer';
        const game = String(fd.get('game') || '').trim();
        const duration = String(fd.get('duration') || '').trim();
        const publishDate = String(fd.get('publishDate') || '').trim();
        const description = String(fd.get('description') || '').trim();
        const thumbRaw = String(fd.get('thumbnail') || '').trim();
        const slugRaw = String(fd.get('slug') || '').trim();

        if (!youtubeUrl || !title) {
          setStatusMsg(msgEl, 'YouTube linki ve başlık zorunlu.', 'error');
          return;
        }
        if (!safeUrl(youtubeUrl)) {
          setStatusMsg(msgEl, 'Geçerli bir YouTube bağlantısı gir.', 'error');
          return;
        }
        if (thumbRaw && !safeUrl(thumbRaw)) {
          setStatusMsg(msgEl, 'Geçersiz kapak URL biçimi.', 'error');
          return;
        }

        const existingSlugs = adminVideosCache.map(v => v.slug);
        const slug = slugRaw
          ? generateSlug(slugRaw, existingSlugs, editing ? editing.slug : null)
          : generateSlug(title, existingSlugs, editing ? editing.slug : null);

        const payload = {
          slug,
          title,
          series,
          thumbnail: thumbRaw || youtubeThumb(youtubeUrl) || '',
          youtubeUrl,
          publishDate,
          status: 'published',
          game,
          duration,
          description
        };

        try {
          if (adminEditingVideoId) {
            await pb.collection('videos').update(adminEditingVideoId, payload);
            setStatusMsg(msgEl, 'Video güncellendi.', 'success');
            adminEditingVideoId = null;
          } else {
            const minSort = adminVideosCache.reduce(
              (min, v) => (typeof v.sort === 'number' && v.sort < min ? v.sort : min),
              0
            );
            payload.sort = adminVideosCache.length > 0 ? minSort - 1 : 0;
            await pb.collection('videos').create(payload);
            setStatusMsg(msgEl, 'Video eklendi.', 'success');
          }
          await loadVideosFromServer();
        } catch (err) {
          setStatusMsg(msgEl, formatError(err, 'Video kaydedilemedi.'), 'error');
        }
        renderAdminVideosTab();
      });

      // Düzenle
      content.querySelectorAll('[data-vid-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          adminEditingVideoId = btn.dataset.vidEdit;
          renderAdminVideosTab();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });

      // Sil
      content.querySelectorAll('[data-vid-del]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const ok = await socialConfirm('Videoyu Sil', `"${btn.dataset.vidTitle}" videosunu silmek istiyor musun?`, 'Sil');
          if (!ok) return;
          setStatusMsg(msgEl, '');
          try {
            await pb.collection('videos').delete(btn.dataset.vidDel);
            if (adminEditingVideoId === btn.dataset.vidDel) adminEditingVideoId = null;
            setStatusMsg(msgEl, 'Video silindi.', 'success');
            await loadVideosFromServer();
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Video silinemedi.'), 'error');
          }
          renderAdminVideosTab();
        });
      });

      // Sıra değiştirme (▲ / ▼)
      content.querySelectorAll('[data-vid-move]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.vidIdx);
          const dir = btn.dataset.vidMove === 'up' ? -1 : 1;
          const targetIdx = idx + dir;
          if (targetIdx < 0 || targetIdx >= adminVideosCache.length) return;

          const a = adminVideosCache[idx];
          const b = adminVideosCache[targetIdx];
          setStatusMsg(msgEl, '');

          try {
            const sortA = typeof a.sort === 'number' ? a.sort : idx;
            const sortB = typeof b.sort === 'number' ? b.sort : targetIdx;
            if (sortA !== sortB) {
              await Promise.all([
                pb.collection('videos').update(a.id, { sort: sortB }),
                pb.collection('videos').update(b.id, { sort: sortA })
              ]);
            } else {
              // Aynı sort değerine sahiplerse mevcut sırayı indeksleyip takas et
              const reordered = adminVideosCache.slice();
              reordered[idx] = b;
              reordered[targetIdx] = a;
              await Promise.all(
                reordered.map((rec, i) => pb.collection('videos').update(rec.id, { sort: i }))
              );
            }
            await loadVideosFromServer();
          } catch (err) {
            setStatusMsg(msgEl, formatError(err, 'Sıralama güncellenemedi.'), 'error');
          }
          renderAdminVideosTab();
        });
      });
    } catch (err) {
      content.innerHTML = '';
      setStatusMsg(msgEl, formatError(err, 'Video listesi yüklenemedi.'), 'error');
    }
  }

  /* ==================== BİLDİRİMLER (yalnız Android uygulamasında) ==================== */
  // Eklentisiz eski APK'da ve tarayıcıda hiçbir şey yapmaz. Her tür Android ayarlarından ayrı susturulur.
  const PUSH_KANALLAR = [['sohbet', 'Sohbet', 4], ['etiket', 'Etiketlemeler ve yanıtlar', 4], ['duyuru', 'Duyurular ve anketler', 4], ['video', 'Yeni videolar ve içerikler', 3], ['etkinlik', 'Etkinlikler', 4]];
  const PUSH_SAYFALAR = ['page-chat', 'page-announcements', 'page-videos', 'page-calendar', 'page-writer', 'page-games', 'page-tracker', 'page-admin'];
  const pushEklentisi = () => window.Capacitor?.Plugins?.PushNotifications;
  let pushUid; // ilk çalışmada undefined: çıkış yapılmış cihazın kaydı da silinsin
  let pushSira = Promise.resolve(); // hızlı çıkış/girişte işler sırayla yürür, eskisi yenisini ezmez
  let pushKayitli; // sunucunun bu cihazı kaydettiği kullanıcı

  function pushDinle() {
    const Push = pushEklentisi();
    if (!Push) return;
    const uyar = err => console.warn('Bildirim:', err);
    Push.addListener('registration', ({ value }) => {
      if (!isApproved()) return;
      const uid = currentUser().id;
      pb.send('/api/agaflix/push-token', { method: 'POST', body: { token: value } })
        .then(() => { pushKayitli = uid; renderPushDurum(); })
        .catch(uyar);
    });
    Push.addListener('registrationError', uyar);
    // Bildirimden soğuk açılışta da çalışsın diye oturumdan bağımsız
    Push.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const page = notification?.data?.page;
      if (!PUSH_SAYFALAR.includes(page)) return;
      if (page === 'page-admin') {
        // Açık admin sayfasını yeniden çizmek kaydedilmemiş değişikliği siler
        if (window.hasUnsavedAdminContent?.()) return;
        adminActiveTab = 'pending';
      }
      showPage(page);
    });
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible') return;
      temizleSohbetBildirimleri();
      // Android ayarlarından yeni izin verilip dönüldüyse cihazı kaydet
      if (isApproved() && pushKayitli !== currentUser().id && (await pushIzni()) === 'granted') yenidenKaydet();
    });
  }

  const pushIzni = () => pushEklentisi().checkPermissions().then(p => p.receive, () => '');

  function yenidenKaydet() {
    pushUid = undefined;
    syncPush();
  }

  // Yalnız sohbet, etiket ve yanıt bildirimlerini (sunucunun verdiği tag) çubuktan kaldırır
  async function temizleSohbetBildirimleri() {
    const Push = pushEklentisi();
    if (!Push || getActivePageId() !== 'page-chat' || !isApproved()) return;
    try {
      const { notifications } = await Push.getDeliveredNotifications();
      const sohbet = notifications.filter(n => n.tag === 'sohbet' || n.tag === 'etiket').map(({ id, tag }) => ({ id, tag }));
      if (sohbet.length) await Push.removeDeliveredNotifications({ notifications: sohbet });
    } catch (err) {
      console.warn('Bildirimler temizlenemedi:', err);
    }
  }

  // Profil menüsündeki durum satırı: gerçek izin + sunucudaki cihaz kaydı
  async function pushDurumu() {
    const izin = await pushIzni();
    if (izin !== 'granted') return { izin, ad: 'izin verilmedi' };
    return { izin, ad: isApproved() && pushKayitli === currentUser().id ? 'açık' : 'kapalı' };
  }

  async function renderPushDurum() {
    const btn = document.getElementById('nav-push-btn');
    if (!btn) return;
    const { ad } = await pushDurumu();
    btn.textContent = `Bildirimler: ${ad}`;
  }

  async function pushDokun(ipucu) {
    let { izin, ad } = await pushDurumu();
    if (izin === 'prompt' || izin === 'prompt-with-rationale') {
      izin = (await pushEklentisi().requestPermissions().catch(() => ({}))).receive;
    }
    const ayarlar = 'Telefonda Ayarlar › Uygulamalar › AgafliX › Bildirimler';
    let metin;
    if (izin !== 'granted') metin = `${ayarlar} bölümünden bildirimlere izin ver.`;
    else if (ad === 'açık') metin = `Kapatmak ya da tür seçmek için: ${ayarlar}.`;
    else if (!isApproved()) metin = 'Hesabın onaylanınca açılır.';
    else {
      yenidenKaydet();
      metin = 'Cihaz kaydediliyor. Açılmazsa bağlantını kontrol edip tekrar dokun.';
    }
    ipucu.textContent = metin;
    ipucu.classList.remove('hidden');
    renderPushDurum();
  }

  function syncPush() {
    const Push = pushEklentisi();
    if (!Push) return;
    const uid = isApproved() ? currentUser().id : null;
    if (uid === pushUid) return; // onChange profil kaydında da tetiklenir
    pushUid = uid;
    pushSira = pushSira.then(async () => {
      if (uid !== pushUid) return;
      if (!uid) {
        if (!localStorage.getItem('push_kayit')) return;
        await Push.unregister(); // FCM jetonu ölür; sunucu UNREGISTERED alınca siler
        localStorage.removeItem('push_kayit');
        pushKayitli = undefined;
        return;
      }
      let { receive } = await Push.checkPermissions();
      if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await Push.requestPermissions());
      if (receive !== 'granted' || uid !== pushUid) return;
      await Promise.all(PUSH_KANALLAR.map(([id, name, importance]) => Push.createChannel({ id, name, importance })));
      localStorage.setItem('push_kayit', '1');
      await Push.register();
    }).catch(err => console.warn('Bildirim kurulamadı:', err));
  }

  /* ==================== BAŞLATMA & OTURUM DİNLEYİCİSİ ==================== */

  pb.authStore.onChange(() => {
    syncUnread();
    syncWatched();
    syncScores();
    syncPush();
    updateNavAuth();
    refreshActiveSocialUI();
  });

  document.addEventListener('DOMContentLoaded', () => {
    bindNavAccount();
    updateNavAuth();
    syncUnread();
    syncWatched();
    syncScores();
    pushDinle();
    syncPush();
    renderHomeAnnouncementBar();

    // Oturum varsa sunucudan onay/rol bilgisini tazele
    if (pb.authStore.isValid) {
      pb.collection('users').authRefresh().catch(() => {
        pb.authStore.clear();
      });
    }

    checkAppUpdate();
    openResetFromHash();
  });

  window.addEventListener('hashchange', openResetFromHash);

  /* ==================== UYGULAMA GÜNCELLEME (yalnız Android uygulamasında) ==================== */
  // Sunucudaki /surum.json'daki versionCode, kurulu APK'nınkinden büyükse şerit gösterir.
  // Sessiz kurulum Android'de mümkün değil; kullanıcı indirip "Yükle"ye basar.
  async function checkAppUpdate() {
    const cap = window.Capacitor;
    if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
    try {
      const res = await fetch('/surum.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const latest = await res.json();
      const P = cap.Plugins || {};
      // İlk APK (1.0) App eklentisi içermiyordu: onu sürüm 1 say
      const current = P.App ? Number((await P.App.getInfo()).build) : 1;
      if (!(Number(latest.versionCode) > current)) return;
      if (sessionStorage.getItem('update_dismissed') === String(latest.versionCode)) return;

      const bar = document.createElement('div');
      bar.className = 'app-update-bar';
      bar.innerHTML = `
        <div class="app-update-text">
          <strong>Yeni sürüm var (${escapeHTML(latest.versionName || '')})</strong>
          <span>${escapeHTML(latest.notes || '')}</span>
        </div>
        ${P.Browser
          ? '<button class="btn btn-primary btn-sm" id="app-update-go">Güncelle</button>'
          : '<span class="app-update-manual">Yeni APK\'yı gruptan alıp kur</span>'}
        <button class="app-update-close" id="app-update-close" aria-label="Kapat">✕</button>`;
      document.body.appendChild(bar);
      document.getElementById('app-update-close').onclick = () => {
        sessionStorage.setItem('update_dismissed', String(latest.versionCode));
        bar.remove();
      };
      const go = document.getElementById('app-update-go');
      // Tarayıcıda açılınca Android indirir; indirme bitince bildirimden "Yükle"
      if (go) go.onclick = () => P.Browser.open({ url: location.origin + '/AgafliX.apk?v=' + latest.versionCode });
    } catch (e) {
      console.warn('Güncelleme kontrolü başarısız', e);
    }
  }

  /* ==================== GLOBAL DIŞA AKTARIM ==================== */
  window.escapeHTML = escapeHTML;
  window.safeUrl = safeUrl;
  window.youtubeId = youtubeId;
  window.loadVideosFromServer = loadVideosFromServer;
  window.loadContentFromServer = loadContentFromServer;
  window.assignGameIds = assignGameIds;
  window.renderVideoComments = renderVideoComments;
  window.renderVideoMarks = renderVideoMarks;
  window.renderEventRsvps = renderEventRsvps;
  window.applyWatchedTicks = applyWatchedTicks;
  window.applyScores = applyScores;
  window.unsubscribeVideoComments = unsubscribeVideoComments;
  window.leaveSocialPages = leaveSocialPages;
  // Seçme modu: geri tuşu ve Escape. Üstte pencere varsa önce o kapanır
  window.addEventListener('popstate', e => {
    if (!chatSelection || e.state?.chatSelect) return;
    const top = [...document.querySelectorAll('.event-popup.visible')].pop();
    if (!top) return chatSelection();
    top.querySelector('.popup-close')?.click();
    history.forward();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.event-popup.visible')) chatSelection?.();
  });
  // Seçim açıkken sayfa yenilendiyse geçmişte kalan kayıt atılır
  if (history.state?.chatSelect) history.back();

  window.initChatPage = initChatPage;
  window.initAnnouncementsPage = initAnnouncementsPage;
  window.initAdminPage = initAdminPage;
  window.renderHomeAnnouncementBar = renderHomeAnnouncementBar;
  window.AgafliXAdmin = {
    pb,
    escapeHTML,
    safeUrl,
    socialConfirm,
    setStatusMsg,
    formatError,
    loadContentFromServer
  };
})();
