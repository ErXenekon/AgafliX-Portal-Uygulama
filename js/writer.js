// ============================================================
//  AgafliX Portal — Yazar Köşesi (Salt-Okunur Kütüphane & Matris)
// ============================================================

const writerState = {
  currentSeriesId: null,
  currentChapterId: null,
  activeSeasonId: 1,
  activeSubTab: 'chapters'
};

function writerEsc(s) {
  if (typeof escapeHTML === 'function') return escapeHTML(s);
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function writerMultiline(s) {
  return writerEsc(s).replace(/\r?\n/g, '<br>');
}

function safeImg(url) {
  if (!url || typeof url !== 'string') return '';
  const t = url.trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(t)) return t;
  if (t.startsWith('//')) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return '';
  return t;
}

function safeCssGrad(val) {
  const fallback = 'linear-gradient(135deg,#2a2105,#16161C)';
  if (!val || typeof val !== 'string') return fallback;
  const t = val.trim();
  if (!t || /[;{}<>"']|url\s*\(/i.test(t)) return fallback;
  return t;
}

function initWriterPage() {
  if (!window.AGAFLIX_STORIES && typeof AGAFLIX_STORIES === 'undefined') return;
  if (writerState.currentSeriesId) {
    renderWriterDetail();
  } else {
    showWriterHome();
  }
}

/* ===== RENK & SKOR HESAPLAMA ===== */
function getWriterScoreColor(score) {
  if (score >= 9.5) return { stroke: '#38bdf8', cls: 'tier-cinema', label: 'Cinema' };
  if (score >= 9.0) return { stroke: '#10b981', cls: 'tier-awesome', label: 'Awesome' };
  if (score >= 8.0) return { stroke: '#22c55e', cls: 'tier-great', label: 'Great' };
  if (score >= 7.0) return { stroke: '#FFD426', cls: 'tier-good', label: 'Good' };
  if (score >= 6.0) return { stroke: '#f97316', cls: 'tier-regular', label: 'Regular' };
  if (score >= 5.0) return { stroke: '#ef4444', cls: 'tier-bad', label: 'Bad' };
  return { stroke: '#a855f7', cls: 'tier-garbage', label: 'Garbage' };
}

function calcChapterAvg(chapter) {
  if (!chapter?.evaluation?.scores) return null;
  const s = chapter.evaluation.scores;
  return ((s.flow + s.characters + s.grammar + s.original) / 4).toFixed(1);
}

function calcSeriesAvg(series) {
  const rated = (series.chapters || []).filter(c => c.evaluation?.scores);
  if (rated.length === 0) return null;
  const sum = rated.reduce((acc, c) => acc + parseFloat(calcChapterAvg(c)), 0);
  return (sum / rated.length).toFixed(1);
}

function calcSeasonAvg(series, seasonId) {
  const rated = (series.chapters || []).filter(
    c => (c.season || 1) == seasonId && c.evaluation?.scores
  );
  if (rated.length === 0) return null;
  const sum = rated.reduce((acc, c) => acc + parseFloat(calcChapterAvg(c)), 0);
  return (sum / rated.length).toFixed(1);
}

function getSeriesCoverBg(item) {
  const rawImg = item?.coverImage || (
    item?.coverTheme && /^(data:|https?:|assets\/|\/)/i.test(item.coverTheme)
      ? item.coverTheme
      : null
  );
  const img = safeImg(rawImg);
  if (img) {
    const cssUrl = img.replace(/['()\\\r\n]/g, '');
    return `background-image:url('${writerEsc(cssUrl)}');background-size:cover;background-position:center;`;
  }
  const grad = safeCssGrad(item?.coverGradient || (item?.coverTheme && !rawImg ? item.coverTheme : null));
  return `background:${grad};`;
}

/* ===== ANA KÜTÜPHANE GÖRÜNÜMÜ ===== */
function showWriterHome() {
  writerState.currentSeriesId = null;
  writerState.currentChapterId = null;
  if (typeof unsubscribeVideoComments === 'function') unsubscribeVideoComments();

  document.getElementById('writer-home-view')?.classList.remove('hidden');
  document.getElementById('writer-detail-view')?.classList.add('hidden');

  const quotes = AGAFLIX_STORIES.quotes || [];
  if (quotes.length > 0) {
    const q = quotes[Math.floor(Math.random() * quotes.length)];
    const qText = document.getElementById('writer-quote-text');
    const qAuth = document.getElementById('writer-quote-author');
    if (qText) qText.textContent = q.text;
    if (qAuth) qAuth.textContent = `— ${q.author}`;
  }

  const allSeries = AGAFLIX_STORIES.series || [];
  const totSeriesEl = document.getElementById('writer-stat-series');
  const totChapEl = document.getElementById('writer-stat-chapters');
  if (totSeriesEl) totSeriesEl.textContent = allSeries.length;
  if (totChapEl) {
    totChapEl.textContent = allSeries.reduce((acc, s) => acc + (s.chapters?.length || 0), 0);
  }

  const grid = document.getElementById('writer-series-grid');
  if (!grid) return;

  if (allSeries.length === 0) {
    grid.innerHTML = `<div class="writer-empty-box">Henüz eklenmiş bir hikaye veya seri bulunmuyor.</div>`;
    return;
  }

  grid.innerHTML = allSeries.map(item => {
    const avg = calcSeriesAvg(item);
    const scoreBadge = avg
      ? (() => {
          const c = getWriterScoreColor(parseFloat(avg));
          return `<span class="writer-score-pill ${c.cls}">★ ${avg} / 10</span>`;
        })()
      : `<span class="writer-score-pill tier-none">Puan Yok</span>`;

    const bgStyle = getSeriesCoverBg(item);

    const typeLabel = item.type === 'single' ? 'Senaryo / Film' : 'Seri';
    const countLabel = item.type === 'single' ? 'Tek Senaryo' : `${item.chapters?.length || 0} Bölüm`;

    return `
      <article class="writer-series-card" data-series-id="${writerEsc(item.id)}">
        <div class="writer-series-cover" style="${bgStyle}">
          <div class="writer-series-cover-overlay"></div>
          <div class="writer-series-cover-top">
            <span class="writer-genre-tag">${writerEsc(item.genre)}</span>
            <span class="writer-type-tag">${writerEsc(typeLabel)}</span>
          </div>
          <div class="writer-series-cover-bottom">
            <h3>${writerEsc(item.name)}</h3>
            <span>${writerEsc(countLabel)}</span>
          </div>
        </div>
        <div class="writer-series-body">
          <p>${writerEsc(item.desc || 'Açıklama bulunmuyor.')}</p>
          <div class="writer-series-footer">
            <span class="writer-read-link">Okumaya Başla →</span>
            <span class="score-pair"><span class="score-member hidden" data-rate-avg="${writerEsc((item.chapters || []).map(c => `bolum:${c.id}`).join(' '))}"></span>${scoreBadge}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');

  if (typeof applyScores === 'function') applyScores(grid);

  grid.querySelectorAll('.writer-series-card').forEach(card => {
    card.addEventListener('click', () => openWriterSeries(card.dataset.seriesId));
  });
}

function openWriterSeries(seriesId) {
  const series = AGAFLIX_STORIES.series.find(s => s.id === seriesId);
  if (!series) return;
  writerState.currentSeriesId = seriesId;
  writerState.activeSeasonId = series.seasons?.[0]?.id || 1;
  writerState.currentChapterId = null;
  writerState.activeSubTab = 'chapters';
  renderWriterDetail();
}

/* ===== SERİ DETAY GÖRÜNÜMÜ ===== */
function renderWriterDetail() {
  const series = AGAFLIX_STORIES.series.find(s => s.id === writerState.currentSeriesId);
  if (!series) return showWriterHome();

  document.getElementById('writer-home-view')?.classList.add('hidden');
  document.getElementById('writer-detail-view')?.classList.remove('hidden');

  const avg = calcSeriesAvg(series);
  const scoreColor = avg ? getWriterScoreColor(parseFloat(avg)) : null;
  const circ = 2 * Math.PI * 30;
  const offset = avg ? circ - (circ * (parseFloat(avg) / 10)) : circ;

  const memberHTML = `<span class="score-member hidden" data-rate-avg="${writerEsc((series.chapters || []).map(c => `bolum:${c.id}`).join(' '))}"></span>`;

  const avgRingHTML = avg
    ? `
      <div class="writer-header-score">
        <div class="writer-ring-wrap">
          <svg width="72" height="72" viewBox="0 0 72 72">
            <circle cx="36" cy="36" r="30" stroke="rgba(255,255,255,0.08)" stroke-width="6" fill="transparent"/>
            <circle cx="36" cy="36" r="30" stroke="${scoreColor.stroke}" stroke-width="6" fill="transparent"
              class="progress-ring__circle" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
          </svg>
          <span class="writer-ring-val">${avg}</span>
        </div>
        <div>
          <span class="writer-ring-label">GENEL ORTALAMA</span>
          <strong style="color:${scoreColor.stroke};font-size:0.85rem">${scoreColor.label}</strong>
          <div>${memberHTML}</div>
        </div>
      </div>
    `
    : `<div class="writer-header-score"><span style="color:var(--text-muted);font-size:0.85rem">Henüz Puanlanmadı</span>${memberHTML}</div>`;

  const credits = [
    series.screenwriter ? `✍️ Senarist: <strong>${writerEsc(series.screenwriter)}</strong>` : '',
    series.producer ? `🎬 Yapımcı: <strong>${writerEsc(series.producer)}</strong>` : ''
  ].filter(Boolean).join(' · ');

  const headerCard = document.getElementById('writer-series-header');
  if (headerCard) {
    headerCard.innerHTML = `
      <div class="writer-header-info">
        <div class="writer-header-meta">
          <span class="writer-genre-tag">${writerEsc(series.genre)}</span>
          <span>${series.type === 'single' ? 'Tek Senaryo' : `${series.chapters?.length || 0} Bölüm`}</span>
          ${credits ? `<span>${credits}</span>` : ''}
        </div>
        <h2>${writerEsc(series.name)}</h2>
        <p>${writerMultiline(series.desc || '')}</p>
      </div>
      ${avgRingHTML}
    `;
    if (typeof applyScores === 'function') applyScores(headerCard);
  }

  switchWriterSubTab(writerState.activeSubTab);
  renderWriterSeasonsAndChapters(series);
  renderWriterWorld(series);

  // İlk bölümü otomatik aç
  const seasonChapters = (series.chapters || []).filter(
    c => series.type === 'single' || (c.season || 1) == writerState.activeSeasonId
  );
  if (!writerState.currentChapterId && seasonChapters.length > 0) {
    writerState.currentChapterId = seasonChapters[0].id;
  }
  renderWriterChapterView(series);
}

function switchWriterSubTab(tab) {
  writerState.activeSubTab = tab;
  document.querySelectorAll('.writer-subtab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.subtab === tab);
  });
  document.getElementById('writer-subtab-chapters')?.classList.toggle('hidden', tab !== 'chapters');
  document.getElementById('writer-subtab-world')?.classList.toggle('hidden', tab !== 'world');
}

function renderWriterSeasonsAndChapters(series) {
  const seasonSelect = document.getElementById('writer-season-select');
  const seasonBox = document.getElementById('writer-season-box');
  const seasons = series.seasons?.length ? series.seasons : [{ id: 1, name: '1. Sezon' }];

  if (seasonBox) {
    seasonBox.classList.toggle('hidden', series.type === 'single');
  }

  if (seasonSelect) {
    seasonSelect.innerHTML = seasons.map(s => `
      <option value="${writerEsc(s.id)}" ${s.id == writerState.activeSeasonId ? 'selected' : ''}>${writerEsc(s.name)}</option>
    `).join('');
    seasonSelect.onchange = () => {
      writerState.activeSeasonId = parseInt(seasonSelect.value, 10) || 1;
      const filtered = (series.chapters || []).filter(c => (c.season || 1) == writerState.activeSeasonId);
      writerState.currentChapterId = filtered[0]?.id || null;
      renderWriterSeasonsAndChapters(series);
      renderWriterChapterView(series);
    };
  }

  const seasonAvgEl = document.getElementById('writer-season-avg');
  if (seasonAvgEl) {
    const sAvg = calcSeasonAvg(series, writerState.activeSeasonId);
    if (sAvg) {
      const c = getWriterScoreColor(parseFloat(sAvg));
      seasonAvgEl.innerHTML = `<strong style="color:${c.stroke}">${sAvg} / 10</strong>`;
    } else {
      seasonAvgEl.textContent = 'Puan Yok';
    }
  }

  const listEl = document.getElementById('writer-chapters-list');
  if (!listEl) return;

  const chapters = series.type === 'single'
    ? (series.chapters || [])
    : (series.chapters || []).filter(c => (c.season || 1) == writerState.activeSeasonId);

  if (chapters.length === 0) {
    listEl.innerHTML = `<div class="writer-empty-box">Bu sezonda henüz bölüm bulunmuyor.</div>`;
    return;
  }

  listEl.innerHTML = chapters.map((ch, idx) => {
    const avg = calcChapterAvg(ch);
    const active = ch.id === writerState.currentChapterId ? 'active' : '';
    const badge = avg
      ? (() => {
          const c = getWriterScoreColor(parseFloat(avg));
          return `<span class="writer-chap-score" style="color:${c.stroke};border-color:${c.stroke}44">${avg}</span>`;
        })()
      : `<span class="writer-chap-score muted">--</span>`;

    return `
      <button class="writer-chapter-item ${active}" data-chap-id="${writerEsc(ch.id)}">
        <div class="writer-chap-text">
          <span class="writer-chap-num">BÖLÜM ${idx + 1}</span>
          <strong>${writerEsc(ch.title)}</strong>
        </div>
        <span class="score-pair">${badge}<span class="score-member hidden" data-rate-avg="bolum:${writerEsc(ch.id)}"></span></span>
      </button>
    `;
  }).join('');

  if (typeof applyScores === 'function') applyScores(listEl);

  listEl.querySelectorAll('.writer-chapter-item').forEach(btn => {
    btn.addEventListener('click', () => {
      writerState.currentChapterId = btn.dataset.chapId;
      renderWriterSeasonsAndChapters(series);
      renderWriterChapterView(series);
    });
  });
}

function renderWriterChapterView(series) {
  const readerEl = document.getElementById('writer-chapter-reader');
  if (!readerEl) return;

  const ch = (series.chapters || []).find(c => c.id === writerState.currentChapterId);
  if (!ch) {
    if (typeof unsubscribeVideoComments === 'function') unsubscribeVideoComments();
    readerEl.innerHTML = `
      <div class="writer-empty-box" style="min-height:320px;display:flex;flex-direction:column;justify-content:center;align-items:center">
        <p>Okumak için soldan bir bölüm seçin.</p>
      </div>
    `;
    return;
  }

  const wordCount = (ch.content || '').trim().split(/\s+/).filter(Boolean).length;
  const readMin = Math.max(1, Math.ceil(wordCount / 200));

  let evalHTML = '';
  if (ch.evaluation?.scores) {
    const s = ch.evaluation.scores;
    const avg = calcChapterAvg(ch);
    const avgColor = getWriterScoreColor(parseFloat(avg));

    const metrics = [
      { label: 'Akıcılık', val: s.flow },
      { label: 'Karakterler', val: s.characters },
      { label: 'Dilbilgisi', val: s.grammar },
      { label: 'Özgünlük', val: s.original }
    ];

    const circ = 2 * Math.PI * 30;
    const ringsHTML = metrics.map(m => {
      const col = getWriterScoreColor(m.val);
      const offset = circ - (m.val / 10) * circ;
      return `
        <div class="writer-metric-card">
          <span class="writer-metric-label">${m.label}</span>
          <div class="writer-ring-wrap small">
            <svg width="68" height="68" viewBox="0 0 72 72">
              <circle cx="36" cy="36" r="30" stroke="rgba(255,255,255,0.08)" stroke-width="6" fill="transparent"/>
              <circle cx="36" cy="36" r="30" stroke="${col.stroke}" stroke-width="6" fill="transparent"
                class="progress-ring__circle" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
            </svg>
            <span class="writer-ring-val" style="color:${col.stroke};font-size:0.8rem">${m.val}/10</span>
          </div>
        </div>
      `;
    }).join('');

    evalHTML = `
      <div class="writer-eval-card">
        <div class="writer-eval-header">
          <div>
            <h4>Değerlendirme Karnesi</h4>
            <p>Bölüm puanları ve yazar/editör değerlendirmesi</p>
          </div>
          <span class="writer-score-pill ${avgColor.cls}">Skor: ${avg} / 10</span>
        </div>

        <div class="writer-metrics-grid">${ringsHTML}</div>

        ${ch.evaluation.feedback ? `
          <div class="writer-feedback-box">
            <h5>Değerlendirme Notu</h5>
            <p>${writerMultiline(ch.evaluation.feedback)}</p>
          </div>
        ` : ''}
      </div>
    `;
  } else {
    evalHTML = `
      <div class="writer-eval-card">
        <div class="writer-eval-header">
          <div>
            <h4>Değerlendirme Karnesi</h4>
            <p>Bu bölüm için henüz puan ve değerlendirme girilmedi.</p>
          </div>
          <span class="writer-score-pill tier-none">Puan Yok</span>
        </div>
      </div>
    `;
  }

  readerEl.innerHTML = `
    <div data-rating-slot data-karne="${calcChapterAvg(ch) || ''}"></div>
    <article class="writer-story-card">
      <div class="writer-story-top">
        <div>
          <h3>${writerEsc(ch.title)}</h3>
          <span class="writer-story-meta">📅 ${writerEsc(ch.createdDate || '--')} · 📖 ${wordCount} kelime · ~${readMin} dk okuma</span>
        </div>
        <button class="btn btn-secondary btn-sm" id="writer-copy-btn">📋 Kopyala</button>
      </div>
      <div class="writer-story-content">${writerMultiline(ch.content || '')}</div>
    </article>
    ${evalHTML}
    <div id="writer-social" class="writer-eval-card"></div>
  `;

  if (typeof renderVideoComments === 'function') {
    renderVideoComments(document.getElementById('writer-social'), `bolum:${ch.id}`);
  }

  document.getElementById('writer-copy-btn')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(`${ch.title}\n\n${ch.content || ''}`).then(() => {
      showWriterToast('Kopyalandı', 'Bölüm metni panoya kopyalandı.');
    });
  });
}

/* ===== EVREN & KARAKTERLER ===== */
function renderWriterWorld(series) {
  const grid = document.getElementById('writer-world-grid');
  if (!grid) return;

  const elements = series.worldElements || [];
  if (elements.length === 0) {
    grid.innerHTML = `<div class="writer-empty-box">Bu seri için henüz evren veya karakter kartı eklenmemiş.</div>`;
    return;
  }

  const iconMap = {
    'Karakter': '👤',
    'Mekan': '🏰',
    'Önemli Nesne': '🔮',
    'Kural / Tarikat': '📜'
  };

  grid.innerHTML = elements.map(el => {
    const rels = (el.relations || []).map(r => {
      const target = elements.find(t => t.id === r.targetId);
      return target ? `<span class="writer-relation-chip">🔗 ${writerEsc(r.relationType)}: <strong>${writerEsc(target.name)}</strong></span>` : '';
    }).join('');
    const imgSrc = safeImg(el.image);

    return `
      <article class="writer-world-card">
        ${imgSrc ? `<img src="${writerEsc(imgSrc)}" alt="${writerEsc(el.name)}" class="writer-world-img" />` : ''}
        <div class="writer-world-body">
          <div class="writer-world-top">
            <span class="writer-world-icon">${iconMap[el.type] || '✨'}</span>
            <div>
              <h4>${writerEsc(el.name)}</h4>
              <span>${writerEsc(el.type)}</span>
            </div>
          </div>
          <p>${writerMultiline(el.desc || '')}</p>
          ${rels ? `<div class="writer-relations-wrap">${rels}</div>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

/* ===== SEZON MATRİSİ (ISI HARİTASI) MODALI ===== */
function openWriterMatrixModal() {
  const series = AGAFLIX_STORIES.series.find(s => s.id === writerState.currentSeriesId);
  if (!series) return;

  const overlay = document.getElementById('writer-matrix-overlay');
  const modal = document.getElementById('writer-matrix-modal');
  if (!overlay || !modal) return;

  const seasons = [...(series.seasons || [{ id: 1, name: '1. Sezon' }])].sort((a, b) => a.id - b.id);
  const seasonMap = {};
  seasons.forEach(s => {
    seasonMap[s.id] = (series.chapters || []).filter(c => (c.season || 1) == s.id);
  });

  const maxEp = Math.max(...seasons.map(s => seasonMap[s.id].length), 0);
  const avg = calcSeriesAvg(series);

  let gridHTML = '';
  if (maxEp === 0) {
    gridHTML = `<p style="color:var(--text-muted);padding:32px;text-align:center">Henüz bölüm bulunmuyor.</p>`;
  } else {
    let rows = '';
    for (let r = 0; r < maxEp; r++) {
      const cells = seasons.map(s => {
        const ch = seasonMap[s.id][r];
        if (!ch) return `<td></td>`;
        const cAvg = calcChapterAvg(ch);
        if (cAvg) {
          const col = getWriterScoreColor(parseFloat(cAvg));
          return `<td><button class="matrix-cell ${col.cls}" data-matrix-chap="${writerEsc(ch.id)}" title="${writerEsc(ch.title)}">${cAvg}</button></td>`;
        }
        return `<td><span class="matrix-cell tier-none" title="${writerEsc(ch.title)}">--</span></td>`;
      }).join('');
      rows += `<tr><td class="matrix-ep-label">E${r + 1}</td>${cells}</tr>`;
    }

    const avgCells = seasons.map(s => {
      const sAvg = calcSeasonAvg(series, s.id);
      if (!sAvg) return `<td><span style="color:var(--text-dim)">--</span></td>`;
      const col = getWriterScoreColor(parseFloat(sAvg));
      return `<td><span class="matrix-avg-cell" style="border-color:${col.stroke}">${sAvg}</span></td>`;
    }).join('');

    gridHTML = `
      <table class="matrix-table">
        <thead>
          <tr>
            <th>EP</th>
            ${seasons.map(s => `<th>S${writerEsc(s.id)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr class="matrix-avg-row">
            <td class="matrix-ep-label">AVG</td>
            ${avgCells}
          </tr>
        </tbody>
      </table>
    `;
  }

  const posterBg = getSeriesCoverBg(series);

  modal.innerHTML = `
    <div class="matrix-modal-head">
      <h3>📊 Değerlendirme &amp; Sezon Matrisi</h3>
      <button class="popup-close" id="matrix-close-btn" style="position:static">✕</button>
    </div>

    <div id="writer-matrix-capture" class="matrix-capture-grid">
      <div class="matrix-poster-col">
        <div class="matrix-poster-box" style="${posterBg}">
          <div class="matrix-poster-overlay"></div>
          <div class="matrix-poster-caption">
            <span>${writerEsc(series.genre)}</span>
            <h4>${writerEsc(series.name)}</h4>
          </div>
        </div>
        <div class="matrix-meta-row">
          <span class="writer-score-pill tier-good">★ ${avg || '--'}</span>
          <span>(${series.chapters?.length || 0} bölüm)</span>
        </div>
        <div class="matrix-export-btns">
          <button class="btn btn-primary btn-sm" id="matrix-png-btn">🖼 PNG İndir</button>
          <button class="btn btn-secondary btn-sm" id="matrix-json-btn">⬇ JSON İndir</button>
        </div>
      </div>

      <div class="matrix-grid-col">
        <div class="matrix-legend">
          <span><i style="background:#38bdf8"></i> Cinema</span>
          <span><i style="background:#10b981"></i> Awesome</span>
          <span><i style="background:#22c55e"></i> Great</span>
          <span><i style="background:#FFD426"></i> Good</span>
          <span><i style="background:#f97316"></i> Regular</span>
          <span><i style="background:#ef4444"></i> Bad</span>
          <span><i style="background:#a855f7"></i> Garbage</span>
        </div>
        <div class="matrix-table-wrap">${gridHTML}</div>
      </div>
    </div>
  `;

  overlay.classList.add('visible');
  modal.classList.add('visible');

  document.getElementById('matrix-close-btn')?.addEventListener('click', closeWriterMatrixModal);
  overlay.onclick = closeWriterMatrixModal;

  modal.querySelectorAll('[data-matrix-chap]').forEach(btn => {
    btn.addEventListener('click', () => {
      writerState.currentChapterId = btn.dataset.matrixChap;
      closeWriterMatrixModal();
      renderWriterSeasonsAndChapters(series);
      renderWriterChapterView(series);
    });
  });

  document.getElementById('matrix-json-btn')?.addEventListener('click', () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(series, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `${series.name.toLowerCase().replace(/\s+/g, '_')}_matris.json`;
    a.click();
  });

  document.getElementById('matrix-png-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('matrix-png-btn');
    const capture = document.getElementById('writer-matrix-capture');
    const filename = `${series.name.toLowerCase().replace(/\s+/g, '_')}_matris.png`;
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Hazırlanıyor...';
    }
    try {
      if (capture && typeof html2canvas !== 'undefined') {
        const canvas = await html2canvas(capture, {
          backgroundColor: '#121216',
          scale: 2,
          useCORS: true,
          ignoreElements: el => el.classList?.contains('matrix-export-btns')
        });
        await downloadCanvasPng(canvas, filename);
      } else {
        await exportMatrixCanvasFallback(series, filename);
      }
      showWriterToast('PNG İndirildi', `${series.name} skor matrisi indirildi.`);
    } catch {
      try {
        await exportMatrixCanvasFallback(series, filename);
        showWriterToast('PNG İndirildi', `${series.name} skor matrisi indirildi.`);
      } catch (err) {
        showWriterToast('Hata', 'PNG oluşturulurken bir sorun oluştu.');
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🖼 PNG İndir';
      }
    }
  });
}

function downloadCanvasPng(canvas, filename) {
  return new Promise((resolve, reject) => {
    try {
      if (canvas.toBlob) {
        canvas.toBlob(blob => {
          if (!blob) return reject(new Error('toBlob failed'));
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve();
        }, 'image/png');
      } else {
        const dataUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        resolve();
      }
    } catch (e) {
      reject(e);
    }
  });
}

async function exportMatrixCanvasFallback(series, filename) {
  const seasons = [...(series.seasons || [{ id: 1, name: '1. Sezon' }])].sort((a, b) => a.id - b.id);
  const seasonMap = {};
  seasons.forEach(s => {
    seasonMap[s.id] = (series.chapters || []).filter(c => (c.season || 1) == s.id);
  });
  const maxEp = Math.max(...seasons.map(s => seasonMap[s.id].length), 0);
  const avg = calcSeriesAvg(series);

  const scale = 2;
  const pad = 28;
  const colW = 64;
  const rowH = 38;
  const labelW = 54;
  const leftW = 220;
  const tableW = Math.max(320, labelW + seasons.length * colW);
  const width = pad * 2 + leftW + 28 + tableW;
  const height = Math.max(340, pad * 2 + 64 + (maxEp + 2) * rowH + 20);

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#121216';
  ctx.fillRect(0, 0, width, height);

  // Sol bilgi/poster kartı
  const grad = ctx.createLinearGradient(pad, pad, pad + leftW, pad + 240);
  grad.addColorStop(0, '#2a2105');
  grad.addColorStop(1, '#1a1a22');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, leftW, 240);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.strokeRect(pad, pad, leftW, 240);

  ctx.fillStyle = '#FFD426';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(series.genre || '', pad + 16, pad + 185);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(series.name || '', pad + 16, pad + 214, leftW - 32);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`Genel Ort: ★ ${avg || '--'} (${series.chapters?.length || 0} bölüm)`, pad, pad + 272);

  // Sağ matris tablosu
  const tx = pad + leftW + 28;
  let ty = pad;

  const legend = [
    ['Cinema', '#38bdf8'], ['Awesome', '#10b981'], ['Great', '#22c55e'],
    ['Good', '#FFD426'], ['Regular', '#f97316'], ['Bad', '#ef4444'], ['Garbage', '#a855f7']
  ];
  let lx = tx;
  ctx.font = '11px sans-serif';
  legend.forEach(([lbl, col]) => {
    ctx.fillStyle = col;
    ctx.fillRect(lx, ty + 4, 8, 8);
    ctx.fillStyle = '#9ca3af';
    ctx.fillText(lbl, lx + 12, ty + 12);
    lx += ctx.measureText(lbl).width + 24;
  });

  ty += 34;
  ctx.fillStyle = '#9ca3af';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EP', tx + labelW / 2, ty + 20);
  seasons.forEach((s, idx) => {
    ctx.fillText(`S${s.id}`, tx + labelW + idx * colW + colW / 2, ty + 20);
  });

  ty += rowH;
  for (let r = 0; r < maxEp; r++) {
    ctx.fillStyle = '#9ca3af';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`E${r + 1}`, tx + labelW / 2, ty + 23);

    seasons.forEach((s, idx) => {
      const ch = seasonMap[s.id][r];
      if (!ch) return;
      const cAvg = calcChapterAvg(ch);
      const bx = tx + labelW + idx * colW + 6;
      const by = ty + 4;
      const bw = colW - 12;
      const bh = rowH - 8;
      if (cAvg) {
        const col = getWriterScoreColor(parseFloat(cAvg));
        ctx.fillStyle = col.stroke;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#09090C';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(cAvg, bx + bw / 2, by + 20);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#9ca3af';
        ctx.fillText('--', bx + bw / 2, by + 20);
      }
    });
    ty += rowH;
  }

  ctx.fillStyle = '#FFD426';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('AVG', tx + labelW / 2, ty + 23);
  seasons.forEach((s, idx) => {
    const sAvg = calcSeasonAvg(series, s.id);
    const bx = tx + labelW + idx * colW + 6;
    const by = ty + 4;
    const bw = colW - 12;
    const bh = rowH - 8;
    ctx.strokeStyle = sAvg ? getWriterScoreColor(parseFloat(sAvg)).stroke : 'rgba(255,255,255,0.2)';
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sAvg || '--', bx + bw / 2, by + 20);
  });

  await downloadCanvasPng(canvas, filename);
}

function closeWriterMatrixModal() {
  document.getElementById('writer-matrix-overlay')?.classList.remove('visible');
  document.getElementById('writer-matrix-modal')?.classList.remove('visible');
}

function showWriterToast(title, msg) {
  const toast = document.getElementById('writer-toast');
  if (!toast) return;
  toast.innerHTML = `<strong>${writerEsc(title)}</strong><span>${writerEsc(msg)}</span>`;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 3000);
}

/* ===== OLAY BAĞLANTILARI ===== */
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('writer-back-btn')?.addEventListener('click', showWriterHome);
  document.getElementById('writer-matrix-btn')?.addEventListener('click', openWriterMatrixModal);
  document.querySelectorAll('.writer-subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchWriterSubTab(btn.dataset.subtab));
  });
});
