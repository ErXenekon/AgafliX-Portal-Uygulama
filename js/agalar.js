// ============================================================
//  AgafliX Portal — Agalar Ekibi Sayfası
// ============================================================

function safeAccentColor(c) {
  return /^#[0-9a-f]{3,8}$/i.test(String(c || '').trim()) ? String(c).trim() : '#FFD426';
}

function initAgalarPage() {
  if (typeof AGAFLIX_AGALAR === 'undefined') return;
  const grid = document.getElementById('agalar-members-grid');
  if (!grid) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));

  const countEl = document.getElementById('agalar-member-count');
  if (countEl) countEl.textContent = AGAFLIX_AGALAR.length;

  grid.innerHTML = AGAFLIX_AGALAR.map((m, i) => {
    const imgUrl = cleanUrl(m.img) ? encodeURI(cleanUrl(m.img)) : 'assets/logo.png';
    const accent = safeAccentColor(m.accent);
    return `
    <article class="agalar-card" style="--member-accent:${accent};animation-delay:${i * 55}ms" data-member-id="${esc(m.id)}">
      <div class="agalar-card-banner">
        <div class="agalar-avatar-wrap">
          <img src="${esc(imgUrl)}" alt="${esc(m.name)}" loading="lazy" decoding="async" />
        </div>
        <span class="agalar-nick-pill">${esc(m.nick)}</span>
      </div>
      <div class="agalar-card-body">
        <h3>${esc(m.name)}</h3>
        <ul class="agalar-traits-list">
          ${(m.traits || []).map(t => `<li>${esc(t)}</li>`).join('')}
        </ul>
      </div>
    </article>
  `;
  }).join('');

  grid.querySelectorAll('.agalar-card').forEach(card => {
    card.addEventListener('click', () => openAgalarModal(card.dataset.memberId));
  });
}

function openAgalarModal(memberId) {
  const member = AGAFLIX_AGALAR.find(m => m.id === memberId);
  if (!member) return;

  const overlay = document.getElementById('popup-overlay');
  const popup = document.getElementById('event-popup');
  if (!overlay || !popup) return;

  const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s || ''));
  const cleanUrl = typeof safeUrl === 'function' ? safeUrl : (u => String(u || ''));

  // Wrapped ödüllerini eşleştir (varsa)
  let awardsHTML = '';
  if (typeof AGAFLIX_WRAPPED_2026 !== 'undefined') {
    const finale = AGAFLIX_WRAPPED_2026.slides?.find(s => s.id === 'finale');
    const row = finale?.leaderboard?.find(l => String(l.name || '').toLowerCase().includes(String(member.name || '').toLowerCase()));
    if (row && row.awards?.length) {
      awardsHTML = `
        <div class="agalar-modal-awards">
          <span class="agalar-modal-label">🏆 2026 WRAPPED ÖDÜLLERİ (${Number(row.count) || row.awards.length})</span>
          <div class="agalar-modal-tags">
            ${row.awards.map(a => `<span>🏅 ${esc(a)}</span>`).join('')}
          </div>
        </div>
      `;
    }
  }

  const imgUrl = cleanUrl(member.img) ? encodeURI(cleanUrl(member.img)) : 'assets/logo.png';
  const accent = safeAccentColor(member.accent);

  popup.innerHTML = `
    <button class="popup-close" id="agalar-popup-close" aria-label="Kapat">✕</button>
    <div class="agalar-modal-head" style="--member-accent:${accent}">
      <img src="${esc(imgUrl)}" alt="${esc(member.name)}" class="agalar-modal-img" />
      <div>
        <span class="agalar-nick-pill">${esc(member.nick)}</span>
        <h3>${esc(member.name)}</h3>
      </div>
    </div>
    <ul class="agalar-traits-list modal-list">
      ${(member.traits || []).map(t => `<li>${esc(t)}</li>`).join('')}
    </ul>
    ${awardsHTML}
  `;

  overlay.classList.add('visible');
  popup.classList.add('visible');

  const close = () => {
    overlay.classList.remove('visible');
    popup.classList.remove('visible');
  };
  document.getElementById('agalar-popup-close')?.addEventListener('click', close);
  overlay.onclick = close;
}
