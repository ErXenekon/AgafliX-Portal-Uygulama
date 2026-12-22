// ============================================================
//  AgafliX — Main Application Logic
// ============================================================

const pages = document.querySelectorAll('.page');
const navBtns = document.querySelectorAll('.nav-btn[data-page]');
const bottomNavBtns = document.querySelectorAll('.bnav-btn[data-page]');

let selectedProdId = AGAFLIX_DATA.productions[0]?.id || null;
let activeSeriesFilter = 'Tümü';
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();

const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

/* ===== NAVİGASYON ===== */
function showPage(pageId) {
  const adminPageActive = document.getElementById('page-admin')?.classList.contains('active');
  if (
    adminPageActive &&
    pageId !== 'page-admin' &&
    typeof window.hasUnsavedAdminContent === 'function' &&
    window.hasUnsavedAdminContent() &&
    window.AgafliXAdmin &&
    typeof window.AgafliXAdmin.socialConfirm === 'function'
  ) {
    window.AgafliXAdmin.socialConfirm(
      'Kaydedilmemiş Değişiklikler',
      'Kaydedilmemiş değişiklikler var. Bu sayfadan çıkarsan değişiklikler kaybolacak. Devam edilsin mi?',
      'Değişiklikleri Bırak'
    ).then(ok => {
      if (!ok) return;
      if (typeof window.clearUnsavedAdminContent === 'function') window.clearUnsavedAdminContent();
      showPage(pageId);
    });
    return;
  }

  if (typeof closeShorts === 'function') closeShorts();
  if (typeof leaveSocialPages === 'function') leaveSocialPages(pageId);

  pages.forEach(p => p.classList.toggle('active', p.id === pageId));
  navBtns.forEach(b => b.classList.toggle('active', b.dataset.page === pageId));
  bottomNavBtns.forEach(b => {
    b.classList.toggle('active', b.dataset.page === pageId);
    if (b.dataset.page === pageId) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  // Mobilde yatay kayan menüde seçili sekme görünür kalsın
  document.querySelector(`.nav-btn[data-page="${pageId}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (pageId === 'page-home') {
    animateHeroStats();
    renderProductionStudio('home-production-studio', 'home-prod-selector');
    renderHomeVideos();
    if (typeof renderHomeAnnouncementBar === 'function') renderHomeAnnouncementBar();
  }
  if (pageId === 'page-videos') renderVideos();
  if (pageId === 'page-tracker') renderProductionStudio('tracker-studio', 'tracker-prod-selector');
  if (pageId === 'page-calendar') {
    renderCalGrid();
    renderUpcoming();
  }
  if (pageId === 'page-games') renderGames();
  if (pageId === 'page-writer' && typeof initWriterPage === 'function') initWriterPage();
  if (pageId === 'page-agalar' && typeof initAgalarPage === 'function') initAgalarPage();
  if (pageId === 'page-wrapped' && typeof initWrappedPage === 'function') initWrappedPage();
  if (pageId === 'page-chat' && typeof initChatPage === 'function') initChatPage();
  if (pageId === 'page-announcements' && typeof initAnnouncementsPage === 'function') initAnnouncementsPage();
  if (pageId === 'page-admin' && typeof initAdminPage === 'function') initAdminPage();
}

[...navBtns, ...bottomNavBtns].forEach(btn => {
  btn.addEventListener('click', () => showPage(btn.dataset.page));
});

// Klavye açık mı: odağa değil ekran yüksekliğine bakılır, çünkü Android'de geri tuşu
// klavyeyi kapatır ama yazı kutusu odakta kalır.
{
  const vv = window.visualViewport || window;
  const size = () => window.visualViewport
    ? [Math.round(vv.width * vv.scale), vv.height * vv.scale]
    : [innerWidth, innerHeight];
  let [fullW, fullH] = size();
  vv.addEventListener('resize', () => {
    const [w, h] = size();
    if (w !== fullW) { fullW = w; fullH = h; } // ekran döndü
    fullH = Math.max(fullH, h);
    const typing = document.activeElement?.matches('input, textarea');
    document.body.classList.toggle('kb-open', Boolean(typing) && h < fullH * 0.8);
  });
}

document.querySelectorAll('[data-nav]').forEach(el => {
  el.addEventListener('click', () => {
    if (el.dataset.filter) {
      activeSeriesFilter = el.dataset.filter;
    }
    showPage(el.dataset.nav);
  });
});

/* ===== HERO STATS ===== */
function animateHeroStats() {
  const totVideos = AGAFLIX_DATA.videos.filter(v => v.status === 'published').length;
  const totSeries = [...new Set(AGAFLIX_DATA.videos.map(v => v.series))].length;
  const totGames = AGAFLIX_DATA.games.length;
  const inProd = AGAFLIX_DATA.productions.length;

  animCount('stat-videos', totVideos);
  animCount('stat-series', totSeries);
  animCount('stat-games', totGames);
  animCount('stat-inprod', inProd);
}

function animCount(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let current = 0;
  const step = Math.max(1, Math.ceil(target / 20));
  const timer = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current;
    if (current >= target) clearInterval(timer);
  }, 30);
}

/* ===== STÜDYO İKONLARI (SVG) ===== */
function getStageIconSVG(key) {
  const icons = {
    planlama: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    duyurulma: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>`,
    toplama: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`,
    derleme: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
    yayinlama: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>`
  };
  return icons[key] || icons.planlama;
}

/* ===== GELİŞTİRME AŞAMASINDAKİ VİDEO STÜDYOSU ===== */
function renderProductionStudio(containerId, selectorId) {
  const container = document.getElementById(containerId);
  const selector = document.getElementById(selectorId);
  if (!container) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));

  const productions = AGAFLIX_DATA.productions || [];
  if (productions.length === 0) {
    container.innerHTML = `<p style="color:var(--text-muted)">Şu anda yapım aşamasında proje yok.</p>`;
    return;
  }

  const currentProd = productions.find(p => p.id === selectedProdId) || productions[0];
  selectedProdId = currentProd.id;

  if (selector) {
    selector.innerHTML = productions.map(p => `
      <button class="prod-select-btn ${p.id === selectedProdId ? 'active' : ''}" data-prod-id="${esc(p.id)}">
        ${esc(String(p.title || '').replace(/^AGAFLİX( BÜYÜK PROJE)?:\s*/i, ''))}
      </button>
    `).join('');

    selector.querySelectorAll('.prod-select-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedProdId = btn.dataset.prodId;
        renderProductionStudio(containerId, selectorId);
      });
    });
  }

  const pillMap = {
    done: { cls: 'done', label: 'TAMAMLANDI' },
    active: { cls: 'active', label: 'CANLI AŞAMA' },
    pending: { cls: 'pending', label: 'SIRADA' }
  };

  const stagesHTML = (currentProd.stages || []).map(st => {
    const stStatus = pillMap[st.status] ? st.status : 'pending';
    const pill = pillMap[stStatus];
    const pct = Math.max(0, Math.min(100, Number(st.percent) || 0));
    return `
      <div class="stage-row ${stStatus}">
        <div class="stage-row-left">
          <div class="stage-icon-box">
            ${getStageIconSVG(st.key)}
          </div>
          <div class="stage-info">
            <div class="stage-title">${esc(st.title)}</div>
            <div class="stage-desc">${esc(st.desc)}</div>
            <span class="stage-pill ${pill.cls}">${pill.label}</span>
          </div>
        </div>

        <div class="stage-row-right">
          <div class="stage-time">${esc(st.timeLabel)}</div>
          <div class="stage-percent">${pct}%</div>
          <div class="stage-mini-bar">
            <div class="stage-mini-fill" style="transform:scaleX(${pct / 100})"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const thumbUrl = cleanUrl(currentProd.thumbnail) || 'assets/logo.png';
  const progressVal = Math.max(0, Math.min(100, Number(currentProd.progress) || 0));

  container.innerHTML = `
    <div class="studio-wrapper">
      <!-- Sol: Proje Kartı -->
      <div class="studio-left-card">
        <div class="studio-thumb-box" data-rate-item="yapim:${esc(currentProd.id)}">
          <img src="${esc(thumbUrl)}" alt="${esc(currentProd.title)}" />
          <div class="studio-thumb-overlay"></div>
          <div class="studio-badge-top">
            <span class="dot"></span>
            YAPIM AŞAMASINDA
          </div>
          <button class="studio-play-btn" data-open-prod="${esc(currentProd.id)}" aria-label="Detayları aç">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style="margin-left:2px">
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
          </button>
        </div>

        <div class="studio-left-body">
          <div class="studio-stage-indicator">
            ⚡ ${esc(currentProd.activeStageLabel)} (%${progressVal})
          </div>
          <h3 class="studio-project-title">${esc(currentProd.title)}</h3>
          <p class="studio-project-desc">${esc(currentProd.description)}</p>

          <div class="studio-left-footer">
            <button class="studio-detail-btn" data-open-prod="${esc(currentProd.id)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
              </svg>
              Detay &amp; Notlar
            </button>
            <span class="studio-series-pill">${currentProd.game ? `🎮 ${esc(currentProd.game)}` : `🎬 ${esc(currentProd.series)}`}</span>
          </div>
        </div>
      </div>

      <!-- Sağ: İstatistikler ve Aşamalar -->
      <div class="studio-right-col">
        <div class="studio-stats-row">
          <div class="studio-stat-card">
            <span class="studio-stat-label">TOPLANAN EDİT / KLİP</span>
            <span class="studio-stat-value yellow">${esc(currentProd.clipsCount)}</span>
          </div>
          <div class="studio-stat-card">
            <span class="studio-stat-label">ÖZEL EDİT</span>
            <span class="studio-stat-value yellow">${esc(currentProd.specialEdits || '--')}</span>
          </div>
          <div class="studio-stat-card">
            <span class="studio-stat-label">YAYINLANMA TARİHİ</span>
            <span class="studio-stat-value">${esc(currentProd.publishDateLabel)}</span>
          </div>
          <div class="studio-stat-card">
            <span class="studio-stat-label">BÖLÜM DAKİKASI</span>
            <span class="studio-stat-value">${esc(currentProd.durationLabel)}</span>
          </div>
        </div>

        <h4 class="studio-stages-heading">Yapım Aşamaları</h4>
        <div class="studio-stages-list">
          ${stagesHTML}
        </div>
      </div>
    </div>
  `;

  if (typeof applyScores === 'function') applyScores(container);

  container.querySelectorAll('[data-open-prod]').forEach(btn => {
    btn.addEventListener('click', () => openProductionModal(currentProd));
  });
}

function openProductionModal(prod) {
  const overlay = document.getElementById('popup-overlay');
  const popup = document.getElementById('event-popup');
  if (!overlay || !popup) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const progressVal = Math.max(0, Math.min(100, Number(prod.progress) || 0));

  popup.innerHTML = `
    <button class="popup-close" id="popup-close-btn" aria-label="Kapat">✕</button>
    <span class="upcoming-type-badge type-video">YAPIM DETAYI</span>
    <h3 class="popup-title">${esc(prod.title)}</h3>
    <div data-rating-slot></div>
    <div class="popup-meta">📁 Seri: <strong style="color:var(--text)">${esc(prod.series)}</strong>${prod.game ? ` · 🎮 Oyun: <strong style="color:var(--text)">${esc(prod.game)}</strong>` : ''}</div>
    <div class="popup-meta">📅 Hedef Yayın: <strong style="color:var(--yellow)">${esc(prod.publishDateLabel)}</strong> · ⚡ İlerleme: <strong style="color:var(--yellow)">%${progressVal}</strong> · ✨ Özel Edit: <strong style="color:var(--yellow)">${esc(prod.specialEdits || '--')}</strong></div>
    <div class="popup-desc">
      <strong style="display:block;margin-bottom:6px;color:var(--yellow)">Editör Notu:</strong>
      ${esc(prod.notes).replace(/\r?\n/g, '<br>')}
    </div>
    <div id="video-comments"></div>
  `;

  overlay.classList.add('visible');
  popup.classList.add('visible');

  document.getElementById('popup-close-btn')?.addEventListener('click', closePopup);
  overlay.onclick = closePopup;

  if (prod.id && typeof renderVideoComments === 'function') {
    renderVideoComments(document.getElementById('video-comments'), `yapim:${prod.id}`);
  }
}

/* ===== VİDEOLAR ===== */
function renderHomeVideos() {
  const grid = document.getElementById('home-videos-grid');
  if (!grid) return;

  renderShortsStrip('home-shorts');
  const latest = AGAFLIX_DATA.videos.filter(v => !isShort(v)).slice(0, 4);
  grid.innerHTML = latest.map(v => videoCardHTML(v)).join('');
  bindVideoClicks(grid);
}

function renderVideos() {
  const grid = document.getElementById('videos-grid');
  const seriesTabs = document.getElementById('series-tabs');
  if (!grid || !seriesTabs) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  renderShortsStrip('videos-shorts');
  const videos = AGAFLIX_DATA.videos.filter(v => !isShort(v)); // short'lar yalnız şeritte
  const allSeries = ['Tümü', ...new Set(videos.map(v => v.series))];

  seriesTabs.innerHTML = allSeries.map(s => `
    <button class="series-tab ${s === activeSeriesFilter ? 'active' : ''}" data-series="${esc(s)}">${esc(s)}</button>
  `).join('');

  seriesTabs.querySelectorAll('.series-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeSeriesFilter = btn.dataset.series;
      renderVideos();
    });
  });

  const filtered = activeSeriesFilter === 'Tümü'
    ? videos
    : videos.filter(v => v.series === activeSeriesFilter);

  grid.innerHTML = filtered.map(v => videoCardHTML(v)).join('');
  bindVideoClicks(grid);
}

function bindVideoClicks(container) {
  if (typeof applyWatchedTicks === 'function') applyWatchedTicks(container);
  if (typeof applyScores === 'function') applyScores(container);
  container.querySelectorAll('.video-card[data-video-id]').forEach(card => {
    card.addEventListener('click', () => {
      const video = AGAFLIX_DATA.videos.find(v => v.id === card.dataset.videoId);
      if (video) openVideoDetailModal(video);
    });
  });
}

function formatVideoDate(v) {
  if (v.dateLabel) return v.dateLabel;
  if (v.publishDate) {
    return new Date(v.publishDate).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  return 'Tarih Yok';
}

function openVideoDetailModal(v) {
  const overlay = document.getElementById('popup-overlay');
  const popup = document.getElementById('event-popup');
  if (!overlay || !popup) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));

  const isPublished = v.status === 'published';
  const statusText = isPublished ? '✓ Yayında' : '⚙ Yapım Aşamasında';
  const statusClass = isPublished ? 'status-published' : 'status-in-production';
  const dateText = formatVideoDate(v);

  const ytUrl = cleanUrl(v.youtubeUrl);
  const thumbUrl = cleanUrl(v.thumbnail) || 'assets/logo.png';
  const ytId = typeof youtubeId === 'function' ? youtubeId(ytUrl) : null;

  const mediaHTML = ytId
    ? `<div class="popup-video-embed">
        <iframe src="https://www.youtube-nocookie.com/embed/${esc(ytId)}" title="${esc(v.title)}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>`
    : `<img src="${esc(thumbUrl)}" alt="${esc(v.title)}" class="popup-video-cover" />`;

  const actionBtn = isPublished && ytUrl
    ? `<a href="${esc(ytUrl)}" target="_blank" rel="noopener" class="btn btn-primary">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1C4.5 20.5 12 20.5 12 20.5s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.8zM9.75 15.5v-7l6.5 3.5-6.5 3.5z"/>
        </svg>
        YouTube'da İzle
      </a>`
    : `<button class="btn btn-primary" id="modal-go-tracker">⚙ Yapım Sürecini Gör</button>`;

  const gameBox = v.game
    ? `<div class="popup-info-box">
        <span class="popup-info-label">Oyun</span>
        <span class="popup-info-val">🎮 ${esc(v.game)}</span>
      </div>`
    : `<div class="popup-info-box">
        <span class="popup-info-label">Seri</span>
        <span class="popup-info-val">🎬 ${esc(v.series)}</span>
      </div>`;

  popup.innerHTML = `
    <button class="popup-close" id="popup-close-btn" aria-label="Kapat">✕</button>
    <div class="popup-top">
      ${mediaHTML}
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <span class="upcoming-type-badge type-video">${esc(v.series)}</span>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
        <h3 class="popup-title">${esc(v.title)}</h3>
        <div data-rating-slot></div>
      </div>
    </div>

    <div class="popup-info-grid">
      ${gameBox}
      <div class="popup-info-box">
        <span class="popup-info-label">Tarih</span>
        <span class="popup-info-val">${esc(dateText)}</span>
      </div>
      <div class="popup-info-box">
        <span class="popup-info-label">Süre</span>
        <span class="popup-info-val" style="color:var(--yellow)">${esc(v.duration || '--')}</span>
      </div>
    </div>

    <div class="popup-desc" style="margin-top:4px">${esc(v.description)}</div>

    <div class="popup-actions">
      ${actionBtn}
    </div>

    <div id="video-marks" class="video-marks"></div>
    <div id="video-comments"></div>
  `;

  overlay.classList.add('visible');
  popup.classList.add('visible');

  document.getElementById('popup-close-btn')?.addEventListener('click', closePopup);
  document.getElementById('modal-go-tracker')?.addEventListener('click', () => {
    closePopup();
    showPage('page-tracker');
  });
  overlay.onclick = closePopup;

  if (typeof renderVideoMarks === 'function') renderVideoMarks(document.getElementById('video-marks'), v.id);

  if (typeof renderVideoComments === 'function') {
    renderVideoComments(document.getElementById('video-comments'), v.id);
  }
}

function videoCardHTML(v) {
  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));

  const statusClass = v.status === 'published' ? 'status-published' : 'status-in-production';
  const statusText = v.status === 'published' ? '✓ Yayında' : '⚙ Yapımda';
  const dateText = v.dateLabel
    ? v.dateLabel
    : (v.publishDate
      ? new Date(v.publishDate).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Tarih Yok');
  const metaLeft = v.game ? `🎮 ${esc(v.game)} · ${esc(dateText)}` : `📅 ${esc(dateText)}`;
  const thumbUrl = cleanUrl(v.thumbnail) || 'assets/logo.png';

  return `
    <article class="video-card" data-video-id="${esc(v.id)}" style="cursor:pointer">
      <div class="video-thumb-wrap" data-rate-item="${esc(v.id)}">
        <img src="${esc(thumbUrl)}" alt="${esc(v.title)}" class="video-thumb" loading="lazy" />
        <span class="video-thumb-badge">${esc(v.series)}</span>
        ${v.duration && v.duration !== '--' ? `<span class="video-duration-badge">${esc(v.duration)}</span>` : ''}
      </div>
      <div class="video-info">
        <h3 class="video-title">${esc(v.title)}</h3>
        <p class="video-desc">${esc(v.description)}</p>
        <div class="video-meta">
          <span class="video-game-tag">${metaLeft}</span>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
      </div>
    </article>
  `;
}

/* ===== TAKVİM ===== */
function initCalendarControls() {
  document.getElementById('cal-prev')?.addEventListener('click', () => stepMonth(-1));
  document.getElementById('cal-next')?.addEventListener('click', () => stepMonth(1));
}

function stepMonth(dir) {
  calMonth += dir;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalGrid();
}

function renderCalGrid() {
  const title = document.getElementById('cal-month-title');
  if (title) title.textContent = `${MONTHS_TR[calMonth]} ${calYear}`;

  const grid = document.getElementById('cal-grid');
  if (!grid) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const validTypes = new Set(['video', 'turnuva', 'ozel', 'stream']);

  const today = new Date();
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  const eventMap = {};
  (AGAFLIX_DATA.events || []).forEach(ev => {
    if (!eventMap[ev.date]) eventMap[ev.date] = [];
    eventMap[ev.date].push(ev);
  });

  let html = '';
  for (let i = 0; i < startOffset; i++) {
    html += '<div class="cal-day empty"></div>';
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const events = eventMap[dateStr] || [];
    const isToday = today.getFullYear() === calYear && today.getMonth() === calMonth && today.getDate() === day;
    const hasEvent = events.length > 0;

    const dotsHTML = events.map(e => `<span class="cal-event-dot ${validTypes.has(e.type) ? e.type : 'video'}"></span>`).join('');
    const previewHTML = hasEvent
      ? `<div class="cal-event-mini">${esc(events[0].title)}${events.length > 1 ? ` +${events.length - 1}` : ''}</div>`
      : '';

    html += `
      <div class="cal-day ${isToday ? 'today' : ''} ${hasEvent ? 'has-event' : ''}" ${hasEvent ? `data-date="${esc(dateStr)}"` : ''}>
        <div class="cal-day-num">${day}</div>
        <div class="cal-event-dots">${dotsHTML}</div>
        ${previewHTML}
      </div>
    `;
  }

  grid.innerHTML = html;

  grid.querySelectorAll('.cal-day.has-event').forEach(cell => {
    cell.addEventListener('click', () => {
      const dateStr = cell.dataset.date;
      openEventPopup(eventMap[dateStr] || [], dateStr);
    });
  });
}

function renderUpcoming() {
  const list = document.getElementById('upcoming-list');
  if (!list) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const validTypes = new Set(['video', 'turnuva', 'ozel', 'stream']);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcoming = (AGAFLIX_DATA.events || [])
    .filter(ev => new Date(ev.date) >= today)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, 6);

  if (upcoming.length === 0) {
    list.innerHTML = `<p style="color:var(--text-muted);font-size:0.85rem">Yaklaşan etkinlik bulunmuyor.</p>`;
    return;
  }

  list.innerHTML = upcoming.map(ev => {
    const d = new Date(ev.date);
    const day = d.getDate();
    const month = MONTHS_TR[d.getMonth()].slice(0, 3);
    const evType = validTypes.has(ev.type) ? ev.type : 'video';

    return `
      <div class="upcoming-item" data-date="${esc(ev.date)}">
        <div class="upcoming-date-box">
          <span class="upcoming-date-day">${day}</span>
          <span class="upcoming-date-month">${esc(month)}</span>
        </div>
        <div class="upcoming-info">
          <span class="upcoming-type-badge type-${evType}">${esc(typeLabel(ev.type))}</span>
          <div class="upcoming-name">${esc(ev.title)}</div>
          <div class="upcoming-game">🎮 ${esc(ev.game)}</div>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.upcoming-item').forEach(item => {
    item.addEventListener('click', () => {
      const evs = (AGAFLIX_DATA.events || []).filter(e => e.date === item.dataset.date);
      openEventPopup(evs, item.dataset.date);
    });
  });
}

function typeLabel(type) {
  return { video: 'Video', turnuva: 'Turnuva', ozel: 'Özel Etkinlik', stream: 'Yayın' }[type] || type;
}

function openEventPopup(events, dateStr) {
  const overlay = document.getElementById('popup-overlay');
  const popup = document.getElementById('event-popup');
  if (!overlay || !popup || events.length === 0) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const validTypes = new Set(['video', 'turnuva', 'ozel', 'stream']);

  const ev = events[0];
  const evType = validTypes.has(ev.type) ? ev.type : 'video';
  const d = new Date(dateStr);
  const dateDisplay = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const extraHTML = events.length > 1
    ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
        ${events.slice(1).map((e, i) => `<div style="font-size:0.85rem;color:var(--text-muted);margin-top:4px">+ ${esc(e.title)} (${esc(e.game)})</div><div class="rsvp" data-rsvp="${i + 1}"></div>`).join('')}
       </div>`
    : '';

  popup.innerHTML = `
    <button class="popup-close" id="popup-close-btn" aria-label="Kapat">✕</button>
    <span class="upcoming-type-badge type-${evType}">${esc(typeLabel(ev.type))}</span>
    <h3 class="popup-title">${esc(ev.title)}</h3>
    <div class="popup-meta">📅 ${esc(dateDisplay)}</div>
    <div class="popup-meta">🎮 Oynanacak Oyun: <strong style="color:var(--yellow)">${esc(ev.game)}</strong></div>
    <div class="popup-desc">${esc(ev.description).replace(/\r?\n/g, '<br>')}</div>
    <div class="rsvp" data-rsvp="0"></div>
    ${extraHTML}
  `;

  overlay.classList.add('visible');
  popup.classList.add('visible');

  document.getElementById('popup-close-btn')?.addEventListener('click', closePopup);
  overlay.onclick = closePopup;

  if (typeof renderEventRsvps === 'function') renderEventRsvps(popup, events, dateStr);
}

function closePopup() {
  if (typeof unsubscribeVideoComments === 'function') unsubscribeVideoComments();
  document.getElementById('popup-overlay')?.classList.remove('visible');
  const popup = document.getElementById('event-popup');
  if (popup) {
    popup.scrollTop = 0; // sonraki pencere baştan açılsın
    popup.classList.remove('visible');
    // Video iframe'inin kapanınca durması için içeriği temizle
    popup.innerHTML = '';
  }
}

/* ===== OYUNLAR ===== */
function renderGames() {
  const grid = document.getElementById('games-grid');
  if (!grid) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));

  const games = AGAFLIX_DATA.games || [];
  if (typeof assignGameIds === 'function') assignGameIds(games);

  grid.innerHTML = games.map((g, i) => {
    const [statusCls, statusTxt] = gameStatus(g);
    const seriesHTML = (g.series || []).map(s => `<span class="game-series-tag">${esc(s)}</span>`).join('');
    const coverUrl = cleanUrl(g.cover) || 'assets/logo.png';

    return `
      <article class="game-card" data-game="${i}" tabindex="0" role="button" aria-label="${esc(g.name)} ayrıntıları">
        <div class="game-cover-wrap" data-rate-item="${esc(`oyun:${g.id}`.slice(0, 100))}">
          <img src="${esc(coverUrl)}" alt="${esc(g.name)}" loading="lazy" />
        </div>
        <div class="game-card-body">
          <div class="game-top-row">
            <h3 class="game-name">${esc(g.icon)} ${esc(g.name)}</h3>
            <span class="game-status ${statusCls}">${esc(statusTxt)}</span>
          </div>
          <p class="game-desc">${esc(g.description)}</p>
          <div class="game-footer">
            <span>${Number(g.contentCount) || 0} içerik</span>
            <div>${seriesHTML}</div>
          </div>
        </div>
      </article>
    `;
  }).join('');

  if (typeof applyScores === 'function') applyScores(grid);

  grid.querySelectorAll('[data-game]').forEach(card => {
    const open = () => openGameModal(games[Number(card.dataset.game)]);
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      open();
    });
  });
}

function gameStatus(g) {
  const cls = { 'tamamlandı': 'tamamlandı', 'devam ediyor': 'devam', 'yakında': 'yakında', 'planlandı': 'yakında' }[g.status] || 'yakında';
  const txt = { 'tamamlandı': '✓ Tamamlandı', 'devam ediyor': '⚙ Devam Ediyor', 'yakında': '⏳ Yakında', 'planlandı': '⏳ Planlandı' }[g.status] || (g.status || '');
  return [cls, txt];
}

function openGameModal(g) {
  const overlay = document.getElementById('popup-overlay');
  const popup = document.getElementById('event-popup');
  if (!overlay || !popup || !g) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));
  const [statusCls, statusTxt] = gameStatus(g);

  popup.innerHTML = `
    <button class="popup-close" id="popup-close-btn" aria-label="Kapat">✕</button>
    <img src="${esc(cleanUrl(g.cover) || 'assets/logo.png')}" alt="${esc(g.name)}" class="popup-video-cover" />
    <span class="game-status ${statusCls}">${esc(statusTxt)}</span>
    <h3 class="popup-title">${esc(g.icon)} ${esc(g.name)}</h3>
    <div data-rating-slot></div>
    <div class="popup-desc">${esc(g.description).replace(/\r?\n/g, '<br>')}</div>
    <div id="video-comments"></div>
  `;

  overlay.classList.add('visible');
  popup.classList.add('visible');

  const closeBtn = document.getElementById('popup-close-btn');
  closeBtn.addEventListener('click', closePopup);
  closeBtn.focus({ preventScroll: true });
  overlay.onclick = closePopup;

  if (g.id && typeof renderVideoComments === 'function') {
    renderVideoComments(document.getElementById('video-comments'), `oyun:${g.id}`.slice(0, 100));
  }
}

/* ===== BAŞLAT ===== */
document.addEventListener('DOMContentLoaded', () => {
  initCalendarControls();
  showPage('page-home');
  if (typeof loadVideosFromServer === 'function') loadVideosFromServer();
  if (typeof loadContentFromServer === 'function') loadContentFromServer();
});
