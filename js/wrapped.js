// ============================================================
//  AgafliX Portal — Agalar 2026 Wrapped Etkileşim & Animasyon
// ============================================================

const wrappedState = {
  currentSlide: 0,
  viewMode: 'story', // 'story' | 'all'
  autoPlay: false,
  timer: null,
  initialized: false
};

function wrappedEsc(s) {
  if (typeof escapeHTML === 'function') return escapeHTML(s);
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrappedSafeMedia(url) {
  if (!url || typeof url !== 'string') return '';
  const t = url.trim();
  if (!t) return '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(t)) return t;
  const clean = typeof safeUrl === 'function' ? safeUrl(t) : t;
  return clean ? encodeURI(clean) : '';
}

function wrappedSafeTheme(t) {
  return /^[a-z0-9-]+$/i.test(String(t || '')) ? String(t) : 'theme-gold';
}

function wrappedSafeAccent(c) {
  return /^#[0-9a-f]{3,8}$/i.test(String(c || '').trim()) ? String(c).trim() : '#FFD426';
}

const awardCeremony = {
  items: [],
  index: 0,
  playing: true,
  showAllList: false,
  tReveal: null,
  tNext: null,
  isContent: false
};

function initWrappedPage() {
  if (typeof AGAFLIX_WRAPPED_2026 === 'undefined') return;
  if (!wrappedState.initialized) {
    bindWrappedControls();
    wrappedState.initialized = true;
  }
  renderWrappedView();
}

function bindWrappedControls() {
  document.getElementById('wrapped-prev-btn')?.addEventListener('click', () => stepWrappedSlide(-1));
  document.getElementById('wrapped-next-btn')?.addEventListener('click', () => stepWrappedSlide(1));
  document.getElementById('wrapped-autoplay-btn')?.addEventListener('click', toggleWrappedAutoPlay);

  document.querySelectorAll('.wrapped-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      wrappedState.viewMode = btn.dataset.mode;
      stopWrappedAutoPlay();
      renderWrappedView();
    });
  });

  // Klavye navigasyonu
  document.addEventListener('keydown', e => {
    const page = document.getElementById('page-wrapped');
    if (!page || !page.classList.contains('active')) return;
    if (e.key === 'Escape') {
      closeWrappedLightbox();
      return;
    }
    if (wrappedState.viewMode !== 'story') return;
    if (e.key === 'ArrowRight') stepWrappedSlide(1);
    if (e.key === 'ArrowLeft') stepWrappedSlide(-1);
  });

  // Dokunmatik kaydırma (Mobil)
  let touchStartX = 0;
  const stage = document.getElementById('wrapped-story-stage');
  if (stage) {
    stage.addEventListener('touchstart', e => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });
    stage.addEventListener('touchend', e => {
      const diff = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(diff) > 48 && wrappedState.viewMode === 'story') {
        stepWrappedSlide(diff < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  // Lightbox kapatma
  document.getElementById('wrapped-lightbox-close')?.addEventListener('click', closeWrappedLightbox);
  document.getElementById('wrapped-lightbox')?.addEventListener('click', e => {
    if (e.target.id === 'wrapped-lightbox') closeWrappedLightbox();
  });
}

function stepWrappedSlide(dir) {
  const total = AGAFLIX_WRAPPED_2026.slides.length;
  const next = wrappedState.currentSlide + dir;
  if (next < 0) {
    wrappedState.currentSlide = 0;
  } else if (next >= total) {
    wrappedState.currentSlide = total - 1;
    stopWrappedAutoPlay();
  } else {
    wrappedState.currentSlide = next;
  }
  renderWrappedSlide();
}

function toggleWrappedAutoPlay() {
  if (wrappedState.autoPlay) {
    stopWrappedAutoPlay();
  } else {
    wrappedState.autoPlay = true;
    updateAutoPlayBtn();
    wrappedState.timer = setInterval(() => {
      const total = AGAFLIX_WRAPPED_2026.slides.length;
      if (wrappedState.currentSlide >= total - 1) {
        stopWrappedAutoPlay();
      } else {
        stepWrappedSlide(1);
      }
    }, 6500);
  }
}

function stopWrappedAutoPlay() {
  wrappedState.autoPlay = false;
  if (wrappedState.timer) {
    clearInterval(wrappedState.timer);
    wrappedState.timer = null;
  }
  updateAutoPlayBtn();
}

function stopAwardCeremony() {
  if (awardCeremony.tReveal) {
    clearTimeout(awardCeremony.tReveal);
    awardCeremony.tReveal = null;
  }
  if (awardCeremony.tNext) {
    clearTimeout(awardCeremony.tNext);
    awardCeremony.tNext = null;
  }
}

function updateAutoPlayBtn() {
  const btn = document.getElementById('wrapped-autoplay-btn');
  if (!btn) return;
  btn.textContent = wrappedState.autoPlay ? '⏸ Durdur' : '▶ Otomatik Akış';
  btn.classList.toggle('active', wrappedState.autoPlay);
}

function renderWrappedView() {
  stopAwardCeremony();
  document.querySelectorAll('.wrapped-mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === wrappedState.viewMode);
  });

  const storyWrap = document.getElementById('wrapped-story-wrap');
  const allWrap = document.getElementById('wrapped-all-wrap');

  if (wrappedState.viewMode === 'story') {
    storyWrap?.classList.remove('hidden');
    allWrap?.classList.add('hidden');
    renderWrappedSlide();
  } else {
    storyWrap?.classList.add('hidden');
    allWrap?.classList.remove('hidden');
    renderWrappedAll();
  }
}

function buildSlideInnerHTML(slide, isAllMode = false) {
  const logosHTML = slide.heroLogos
    ? `<div class="wrapped-hero-logos">
         ${slide.heroLogos.map(src => `<img src="${wrappedEsc(wrappedSafeMedia(src))}" alt="Logo" />`).join('')}
       </div>`
    : '';

  const highlightsHTML = slide.highlights
    ? `<div class="wrapped-highlights">
         ${slide.highlights.map((h, i) => `<span class="wrapped-chip" style="animation-delay:${i * 90}ms">${wrappedEsc(h)}</span>`).join('')}
       </div>`
    : '';

  const countersHTML = slide.counters
    ? `<div class="wrapped-counters-row">
         ${slide.counters.map((c, i) => `
           <div class="wrapped-counter-box" style="animation-delay:${i * 110}ms">
             <strong class="wrapped-anim-num" data-target="${Number(c.num) || 0}">${isAllMode ? (Number(c.num) || 0) : 0}</strong>
             <span>${wrappedEsc(c.label)}</span>
           </div>
         `).join('')}
       </div>`
    : '';

  const galleryHTML = slide.gallery
    ? `<div class="wrapped-gallery ${slide.gallery.length <= 2 ? 'cols-2' : slide.gallery.length === 3 ? 'cols-3' : ''}">
         ${slide.gallery.map((g, i) => {
           const mediaSrc = wrappedSafeMedia(g.src);
           return `
           <figure class="wrapped-photo-card" style="animation-delay:${i * 65}ms" data-lightbox-src="${wrappedEsc(mediaSrc)}" data-lightbox-cap="${wrappedEsc(g.caption)}">
             <img src="${wrappedEsc(mediaSrc)}" alt="${wrappedEsc(g.caption)}" loading="lazy" decoding="async" />
             <figcaption>${wrappedEsc(g.caption)}</figcaption>
           </figure>
         `;
         }).join('')}
       </div>`
    : '';

  const videosHTML = slide.videos
    ? `<div class="wrapped-videos-grid">
         ${slide.videos.map((v, i) => {
           const vSrc = wrappedSafeMedia(v.src);
           const pSrc = v.poster ? wrappedSafeMedia(v.poster) : '';
           return `
           <div class="wrapped-video-card" style="animation-delay:${i * 120}ms">
             <video src="${wrappedEsc(vSrc)}" ${pSrc ? `poster="${wrappedEsc(pSrc)}"` : ''} controls playsinline muted loop preload="none"></video>
             <div class="wrapped-video-title">🎬 ${wrappedEsc(v.title)}</div>
           </div>
         `;
         }).join('')}
       </div>`
    : '';

  const awardsHTML = slide.awards
    ? (isAllMode
        ? `<div class="wrapped-awards-grid">
             ${slide.awards.map((a, i) => `
               <article class="wrapped-award-card" style="animation-delay:${Math.min(i * 45, 500)}ms">
                 <div class="wrapped-award-avatar">
                   <img src="${wrappedEsc(wrappedSafeMedia(a.img))}" alt="${wrappedEsc(a.winner)}" loading="lazy" decoding="async" />
                 </div>
                 <div class="wrapped-award-info">
                   <span class="wrapped-award-cat">🏆 ${wrappedEsc(a.title)}</span>
                   <h4>${wrappedEsc(a.winner)}</h4>
                   <p>${wrappedEsc(a.desc)}</p>
                 </div>
               </article>
             `).join('')}
           </div>`
        : `<div id="wrapped-ceremony-root"></div>`)
    : '';

  const contentAwardsHTML = slide.contentAwards
    ? (isAllMode
        ? `<div class="wrapped-content-awards">
             ${slide.contentAwards.map((c, i) => {
               const cImg = wrappedSafeMedia(c.img);
               return `
               <article class="wrapped-oscar-card" style="animation-delay:${i * 120}ms">
                 <div class="wrapped-oscar-img" data-lightbox-src="${wrappedEsc(cImg)}" data-lightbox-cap="${wrappedEsc(c.name)}">
                   <img src="${wrappedEsc(cImg)}" alt="${wrappedEsc(c.name)}" loading="lazy" decoding="async" />
                 </div>
                 <div class="wrapped-oscar-body">
                   <span class="wrapped-award-cat">✨ ${wrappedEsc(c.category)}</span>
                   <h4>${wrappedEsc(c.name)}</h4>
                   <p>${wrappedEsc(c.desc)}</p>
                 </div>
               </article>
             `;
             }).join('')}
           </div>`
        : `<div id="wrapped-ceremony-root"></div>`)
    : '';

  const leaderboardHTML = slide.leaderboard
    ? `<div class="wrapped-leaderboard">
         ${slide.leaderboard.map((p, i) => `
           <div class="wrapped-leader-row ${i < 3 ? 'top-three' : ''}" style="animation-delay:${i * 75}ms">
             <div class="wrapped-leader-rank">#${i + 1}</div>
             <img src="${wrappedEsc(wrappedSafeMedia(p.img))}" alt="${wrappedEsc(p.name)}" class="wrapped-leader-avatar" loading="lazy" decoding="async" />
             <div class="wrapped-leader-info">
               <strong>${wrappedEsc(p.name)}</strong>
               <div class="wrapped-leader-tags">
                 ${(p.awards || []).map(t => `<span>🏅 ${wrappedEsc(t)}</span>`).join('')}
               </div>
             </div>
             <div class="wrapped-leader-count">
               <strong>${Number(p.count) || 0}</strong>
               <span>ÖDÜL</span>
             </div>
           </div>
         `).join('')}
       </div>`
    : '';

  const ctaIntro = slide.id === 'intro' && !isAllMode
    ? `<div class="wrapped-intro-cta">
         <button class="btn btn-primary" id="wrapped-start-btn">✨ Hikayeyi Başlat →</button>
       </div>`
    : '';

  return `
    <div class="wrapped-slide-card ${wrappedSafeTheme(slide.theme)}">
      <div class="wrapped-slide-glow"></div>
      <div class="wrapped-slide-content">
        <span class="wrapped-badge">${wrappedEsc(slide.badge)}</span>
        ${logosHTML}
        <h2 class="wrapped-title">${wrappedEsc(slide.title)}</h2>
        ${slide.subtitle ? `<p class="wrapped-subtitle">${wrappedEsc(slide.subtitle)}</p>` : ''}
        ${slide.body ? `<p class="wrapped-body">${wrappedEsc(slide.body).replace(/\r?\n/g, '<br>')}</p>` : ''}
        ${highlightsHTML}
        ${countersHTML}
        ${ctaIntro}
        ${galleryHTML}
        ${videosHTML}
        ${awardsHTML}
        ${contentAwardsHTML}
        ${leaderboardHTML}
      </div>
    </div>
  `;
}

function renderWrappedSlide() {
  stopAwardCeremony();
  const slides = AGAFLIX_WRAPPED_2026.slides;
  const idx = wrappedState.currentSlide;
  const slide = slides[idx];

  // Progress bar segmentleri
  const progEl = document.getElementById('wrapped-progress');
  if (progEl) {
    progEl.innerHTML = slides.map((s, i) => `
      <button class="wrapped-prog-seg ${i < idx ? 'done' : i === idx ? 'active' : ''}"
        data-slide-idx="${i}" title="${wrappedEsc(s.title)}" aria-label="${wrappedEsc(s.title)}"></button>
    `).join('');
    progEl.querySelectorAll('.wrapped-prog-seg').forEach(seg => {
      seg.addEventListener('click', () => {
        wrappedState.currentSlide = parseInt(seg.dataset.slideIdx, 10);
        renderWrappedSlide();
      });
    });
  }

  // Bölüm atlama çubuğu
  const pillsEl = document.getElementById('wrapped-chapter-pills');
  if (pillsEl) {
    pillsEl.innerHTML = slides.map((s, i) => `
      <button class="wrapped-nav-pill ${i === idx ? 'active' : ''}" data-slide-idx="${i}">
        ${i + 1}. ${wrappedEsc(s.badge)}
      </button>
    `).join('');
    pillsEl.querySelectorAll('.wrapped-nav-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        wrappedState.currentSlide = parseInt(pill.dataset.slideIdx, 10);
        renderWrappedSlide();
      });
    });
    const activePill = pillsEl.querySelector('.wrapped-nav-pill.active');
    activePill?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  const stage = document.getElementById('wrapped-story-stage');
  if (stage) {
    stage.innerHTML = buildSlideInnerHTML(slide, false);
    bindLightboxTriggers(stage);
    animateWrappedNumbers(stage);
    document.getElementById('wrapped-start-btn')?.addEventListener('click', () => stepWrappedSlide(1));
    if (slide.awards || slide.contentAwards) {
      startAwardCeremony(slide);
    }
  }

  const counterEl = document.getElementById('wrapped-slide-counter');
  if (counterEl) counterEl.textContent = `${idx + 1} / ${slides.length}`;

  const prevBtn = document.getElementById('wrapped-prev-btn');
  const nextBtn = document.getElementById('wrapped-next-btn');
  if (prevBtn) prevBtn.disabled = idx === 0;
  if (nextBtn) nextBtn.disabled = idx === slides.length - 1;
}

function renderWrappedAll() {
  const container = document.getElementById('wrapped-all-wrap');
  if (!container) return;

  const statsHTML = `
    <div class="wrapped-summary-stats">
      ${(AGAFLIX_WRAPPED_2026.stats || []).map(st => `
        <div class="wrapped-summary-stat-card" style="--accent:${wrappedSafeAccent(st.accent)}">
          <strong>${wrappedEsc(st.value)}</strong>
          <span>${wrappedEsc(st.label)}</span>
          <small>${wrappedEsc(st.sub)}</small>
        </div>
      `).join('')}
    </div>
  `;

  container.innerHTML = statsHTML + AGAFLIX_WRAPPED_2026.slides.map(s => buildSlideInnerHTML(s, true)).join('');
  bindLightboxTriggers(container);
}

function animateWrappedNumbers(scope) {
  scope.querySelectorAll('.wrapped-anim-num').forEach(el => {
    const target = parseInt(el.dataset.target, 10) || 0;
    const duration = 650;
    const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

function bindLightboxTriggers(scope) {
  scope.querySelectorAll('[data-lightbox-src]').forEach(el => {
    el.addEventListener('click', () => {
      openWrappedLightbox(el.dataset.lightboxSrc, el.dataset.lightboxCap || '');
    });
  });
}

function openWrappedLightbox(src, caption) {
  const box = document.getElementById('wrapped-lightbox');
  const img = document.getElementById('wrapped-lightbox-img');
  const cap = document.getElementById('wrapped-lightbox-cap');
  if (!box || !img) return;
  img.src = src;
  if (cap) cap.textContent = caption;
  box.classList.add('visible');
}

function closeWrappedLightbox() {
  document.getElementById('wrapped-lightbox')?.classList.remove('visible');
}

/* ===== ÖDÜL TÖRENİ VİDEO ANİMASYONU ===== */
function startAwardCeremony(slide) {
  stopAwardCeremony();
  const isContent = Boolean(slide.contentAwards);
  const raw = isContent ? slide.contentAwards : slide.awards;
  awardCeremony.isContent = isContent;
  awardCeremony.items = raw.map(item => isContent
    ? { category: item.category, winner: item.name, img: item.img, desc: item.desc }
    : { category: item.title, winner: item.winner, img: item.img, desc: item.desc }
  );
  awardCeremony.index = 0;
  awardCeremony.playing = true;
  awardCeremony.showAllList = false;
  renderCeremonyStage();
}

function renderCeremonyStage() {
  stopAwardCeremony();
  const root = document.getElementById('wrapped-ceremony-root');
  if (!root) return;

  const items = awardCeremony.items;
  const idx = awardCeremony.index;
  const item = items[idx];

  if (awardCeremony.showAllList) {
    root.innerHTML = `
      <div class="ceremony-toolbar">
        <button class="btn btn-primary btn-sm" id="ceremony-back-video">🎬 Ödül Törenini İzle</button>
      </div>
      <div class="wrapped-awards-grid">
        ${items.map((a, i) => `
          <article class="wrapped-award-card" style="animation-delay:${Math.min(i * 35, 450)}ms">
            <div class="wrapped-award-avatar ${awardCeremony.isContent ? 'wide' : ''}">
              <img src="${wrappedEsc(wrappedSafeMedia(a.img))}" alt="${wrappedEsc(a.winner)}" loading="lazy" />
            </div>
            <div class="wrapped-award-info">
              <span class="wrapped-award-cat">🏆 ${wrappedEsc(a.category)}</span>
              <h4>${wrappedEsc(a.winner)}</h4>
              <p>${wrappedEsc(a.desc)}</p>
            </div>
          </article>
        `).join('')}
      </div>
    `;
    document.getElementById('ceremony-back-video')?.addEventListener('click', () => {
      awardCeremony.showAllList = false;
      renderCeremonyStage();
    });
    return;
  }

  const progressDots = items.map((_, i) => `
    <button class="ceremony-dot ${i < idx ? 'done' : i === idx ? 'active' : ''}" data-cidx="${i}" title="${i + 1}. Ödül"></button>
  `).join('');

  root.innerHTML = `
    <div class="ceremony-stage" id="ceremony-stage-box">
      <div class="ceremony-spotlight"></div>
      <div class="ceremony-confetti" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span><span></span>
        <span></span><span></span><span></span><span></span><span></span><span></span>
      </div>

      <div class="ceremony-top-meta">
        <span class="ceremony-step-badge">🏆 ÖDÜL ${idx + 1} / ${items.length}</span>
        <div class="ceremony-dots">${progressDots}</div>
      </div>

      <div class="ceremony-announce-box" id="ceremony-announce">
        <div class="ceremony-trophy-icon">🏆</div>
        <span class="ceremony-kicker">2026 AGALAR ÖDÜLÜ</span>
        <h3 class="ceremony-cat-title">${wrappedEsc(item.category)}</h3>
        <p class="ceremony-drumroll">Ve bu yılın kazananı...</p>
      </div>

      <div class="ceremony-winner-box" id="ceremony-winner">
        <div class="ceremony-winner-photo ${awardCeremony.isContent ? 'is-wide' : ''}">
          <img src="${wrappedEsc(wrappedSafeMedia(item.img))}" alt="${wrappedEsc(item.winner)}" />
        </div>
        <div class="ceremony-winner-text">
          <span class="ceremony-winner-label">✨ KAZANAN</span>
          <h4>${wrappedEsc(item.winner)}</h4>
          <p>${wrappedEsc(item.desc)}</p>
        </div>
      </div>

      <div class="ceremony-controls">
        <button class="btn btn-secondary btn-sm" id="ceremony-prev" ${idx === 0 ? 'disabled' : ''}>← Önceki Ödül</button>
        <button class="btn btn-secondary btn-sm" id="ceremony-toggle">${awardCeremony.playing ? '⏸ Duraklat' : '▶ Devam Et'}</button>
        <button class="btn btn-primary btn-sm" id="ceremony-next">${idx === items.length - 1 ? 'Sonraki Bölüme Geç →' : 'Sonraki Ödül →'}</button>
        <button class="btn btn-secondary btn-sm" id="ceremony-list-btn">📋 Tüm Liste</button>
      </div>
    </div>
  `;

  // Kontrol bağlamaları
  root.querySelectorAll('.ceremony-dot').forEach(d => {
    d.addEventListener('click', () => {
      awardCeremony.index = parseInt(d.dataset.cidx, 10);
      renderCeremonyStage();
    });
  });

  document.getElementById('ceremony-prev')?.addEventListener('click', () => {
    if (awardCeremony.index > 0) {
      awardCeremony.index--;
      renderCeremonyStage();
    }
  });

  document.getElementById('ceremony-next')?.addEventListener('click', () => {
    if (awardCeremony.index < items.length - 1) {
      awardCeremony.index++;
      renderCeremonyStage();
    } else {
      stepWrappedSlide(1);
    }
  });

  document.getElementById('ceremony-toggle')?.addEventListener('click', () => {
    awardCeremony.playing = !awardCeremony.playing;
    if (!awardCeremony.playing) {
      stopAwardCeremony();
      document.getElementById('ceremony-stage-box')?.classList.add('revealed');
    } else {
      renderCeremonyStage();
    }
    const toggleBtn = document.getElementById('ceremony-toggle');
    if (toggleBtn) toggleBtn.textContent = awardCeremony.playing ? '⏸ Duraklat' : '▶ Devam Et';
  });

  document.getElementById('ceremony-list-btn')?.addEventListener('click', () => {
    awardCeremony.showAllList = true;
    renderCeremonyStage();
  });

  // Faz 1 -> Faz 2: Önce Ödül İsmi, 1.45 sn sonra Kazanan Açılışı!
  const stageBox = document.getElementById('ceremony-stage-box');
  awardCeremony.tReveal = setTimeout(() => {
    stageBox?.classList.add('revealed');
    if (awardCeremony.playing) {
      awardCeremony.tNext = setTimeout(() => {
        if (awardCeremony.index < items.length - 1) {
          awardCeremony.index++;
          renderCeremonyStage();
        } else {
          // Son ödülden sonra tören tamamlandı rozeti bırak
          const drum = document.querySelector('#ceremony-announce .ceremony-drumroll');
          if (drum) drum.textContent = '🎉 Tüm ödüller açıklandı!';
        }
      }, 3600);
    }
  }, 1450);
}
