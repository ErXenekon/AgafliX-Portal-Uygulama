// ============================================================
//  AgafliX — Profil kartı ve düzenleyici
// ============================================================

{
  const { pb, escapeHTML, safeUrl, setStatusMsg, formatError, avatarHTML, openSheet, closeSocialModal, resizeImage } = window.AgafliXAdmin;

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

  /* ==================== EFEKTLER (canvas) ==================== */

  const rnd = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  function hue(hex, fallback) {
    if (!color(hex)) return fallback;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 0.08) return fallback; // gri/siyah/beyazın rengi yok
    const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
  }

  // Kartın sol yarısının kenarı: aşağıdan yukarı, köşeden üst ortaya. u: kenar boyunca uzaklık
  function edge(u, W, side, r) {
    if (u < side) return { x: 0, y: r + side - u, nx: -1, ny: 0 };
    const arc = r * Math.PI / 2;
    if (u < side + arc) {
      const a = (u - side) / r;
      return { x: r - r * Math.cos(a), y: r - r * Math.sin(a), nx: -Math.cos(a), ny: -Math.sin(a) };
    }
    return { x: r + u - side - arc, y: 0, nx: 0, ny: -1 };
  }

  // Sivri, kıvrımlı alev dilleri: her katman kenar boyunca tek, kapalı bir şekil
  function flameLayer(ctx, t, W, H, L) {
    const r = 18;
    const side = H * 0.9 - r;
    const total = side + r * Math.PI / 2 + W / 2 - r;
    const at = (u, out) => {
      const p = edge(Math.max(0, Math.min(total, u)), W, side, r);
      return { x: p.x + p.nx * out, y: p.y + p.ny * out, nx: p.nx, ny: p.ny };
    };
    // Dil genişlikleri eşit değil: düzen 23 dilde bir yinelenir ve kenar boyunca akar
    const widths = Array.from({ length: 23 }, (_, i) => L.step * (0.45 + 1.35 * rnd(i + L.seed) ** 1.5));
    const period = widths.reduce((sum, w) => sum + w, 0);
    ctx.beginPath();
    const foot = at(0, -2);
    ctx.moveTo(foot.x, foot.y);
    let u = ((t * L.speed) % period) - period;
    for (let k = 0; u < total; u += widths[k % 23], k++) {
      const w = widths[k % 23];
      if (u + w <= 0) continue;
      const id = (k % 23) + L.seed;
      const mid = at(u + w / 2, 0);
      const depth = Math.max(0, Math.min(1, (mid.y - r) / side)); // 0 üstte, 1 en altta
      const grow = (1 - depth) ** 1.3; // yanlarda aşağı indikçe incelir
      const puff = mid.y < 55 ? 1 + 0.5 * Math.max(0, 1 - mid.x / 75) : 1; // üst köşelerde kabarır
      const flick = 0.34 + 0.95 * rnd(id + 3) ** 2 + 0.2 * Math.sin(t * (4 + 5 * rnd(id + 7)) + id * 2.1);
      const len = Math.min(60, (5 + 68 * grow) * Math.max(0.2, flick) * puff) * L.len;
      const rim = L.rim * grow * puff * (0.3 + 1.1 * rnd(id + 31));
      const a = at(u, rim);
      const b = at(u + w, rim);
      // Uç dışa bakar, ateş gibi yukarı kıvrılır; her dilin eğimi ayrı
      let dx = mid.nx * 0.8 + (rnd(id + 11) - 0.5) * 0.8;
      let dy = mid.ny * 0.8 - 0.75;
      const norm = Math.hypot(dx, dy);
      dx /= norm;
      dy /= norm;
      const curl = rnd(id + 13) > 0.62 ? (rnd(id + 19) > 0.5 ? 0.55 : -0.55) : (rnd(id + 17) - 0.5) * 0.25;
      const sway = (curl + Math.sin(t * 5 + id * 1.7) * 0.18) * len;
      // Uç tuvalin yan sınırında kesilmesin
      const tx = Math.max(-17, mid.x + dx * len - dy * sway * 0.8);
      const ty = mid.y + dy * len + dx * sway * 0.8;
      ctx.lineTo(a.x, a.y);
      ctx.bezierCurveTo(a.x + a.nx * len * 0.35, a.y + a.ny * len * 0.35,
        Math.max(-18, tx - dx * len * 0.55 + dy * sway), ty - dy * len * 0.55 - dx * sway, tx, ty);
      ctx.bezierCurveTo(Math.max(-18, tx - dx * len * 0.34 + dy * sway * 0.3), ty - dy * len * 0.34 - dx * sway * 0.3,
        b.x + b.nx * len * 0.12, b.y + b.ny * len * 0.12, b.x, b.y);
    }
    for (let v = total; v > 0; v -= 12) {
      const p = at(v, -(1 + L.inner) * Math.min(1, v / side));
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  }

  // Ana alevden kopup yükselen, kıvrılan alev parçası
  function wisp(ctx, x, y, s, bend, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + bend * s, y - s * 3);
    ctx.bezierCurveTo(x + s * 0.2, y - s * 1.6, x + s * 1.3, y - s * 0.4, x + s * 0.5, y + s * 0.6);
    ctx.bezierCurveTo(x - s * 0.4, y + s * 1.3, x - s * 1.2, y, x - s * 0.5, y - s);
    ctx.bezierCurveTo(x - s * 0.1, y - s * 1.6, x - bend * s * 0.3, y - s * 2, x + bend * s, y - s * 3);
    ctx.fill();
  }

  function drawFlames(ctx, t, W, H, h) {
    const layers = [
      { len: 1, rim: 4.5, inner: 2, step: 31, speed: 34, seed: 0, fill: `hsl(${h} 95% 47%)`, glow: `hsl(${h} 100% 55% / 0.22)` },
      { len: 0.66, rim: 2.6, inner: 1, step: 25, speed: 46, seed: 71, fill: `hsl(${h} 100% 68%)` },
      { len: 0.34, rim: 0.8, inner: 0, step: 19, speed: 58, seed: 143, fill: `hsl(${h} 100% 93%)` }
    ];
    layers.forEach(L => {
      [false, true].forEach(mirror => {
        ctx.save();
        if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
        flameLayer(ctx, t, W, H, mirror ? { ...L, seed: L.seed + 500 } : L);
        if (L.glow) {
          ctx.lineJoin = 'round';
          ctx.strokeStyle = L.glow;
          ctx.lineWidth = 9;
          ctx.stroke();
        }
        ctx.fillStyle = L.fill;
        ctx.fill();
        ctx.restore();
      });
    });
    // Kopan alev parçaları: köşelerde daha sık
    for (let i = 0; i < 11; i++) {
      const life = (t * (0.45 + rnd(i) * 0.55) + rnd(i + 9)) % 1;
      const spot = i < 4 ? (i % 2 ? 6 + rnd(i) * 34 : W - 6 - rnd(i) * 34) : 20 + rnd(i + 3) * (W - 40);
      const x = spot + Math.sin(t * 3 + i * 2) * 8 * life;
      const y = -14 - rnd(i + 5) * 14 - life * 30;
      const size = (1 - life) * (2.5 + rnd(i + 2) * 5);
      const bend = Math.sin(t * 4 + i) * 1.3;
      wisp(ctx, x, y, size, bend, `hsl(${h} 95% 52%)`);
      wisp(ctx, x, y, size * 0.5, bend, `hsl(${h} 100% 84%)`);
    }
  }

  // Çevre üzerinde 0..1 konumundaki nokta (saat yönünde, sol üstten)
  function around(p, W, H) {
    let d = (((p % 1) + 1) % 1) * 2 * (W + H);
    if (d < W) return { x: d, y: 0, nx: 0, ny: -1 };
    d -= W;
    if (d < H) return { x: W, y: d, nx: 1, ny: 0 };
    d -= H;
    if (d < W) return { x: W - d, y: H, nx: 0, ny: 1 };
    return { x: 0, y: H - (d - W), nx: -1, ny: 0 };
  }

  function glowStroke(ctx, h, path, width = 1.6) {
    [[width * 6, `hsl(${h} 100% 55% / 0.18)`], [width * 2.6, `hsl(${h} 100% 62% / 0.6)`], [width, `hsl(${h} 100% 92%)`]].forEach(([w, s]) => {
      ctx.lineWidth = w;
      ctx.strokeStyle = s;
      ctx.stroke(path);
    });
  }

  const DRAW = {
    alev: (ctx, t, W, H, c1) => drawFlames(ctx, t, W, H, hue(c1, 328)),
    elektrik(ctx, t, W, H, c1) {
      const h = hue(c1, 205);
      const tick = Math.floor(t * 12);
      ctx.lineJoin = 'round';
      for (let b = 0; b < 5; b++) {
        const path = new Path2D();
        const start = b / 5 + t * 0.07 * (b % 2 ? -1 : 1);
        for (let i = 0; i <= 14; i++) {
          const p = around(start + i * 0.009, W, H);
          const j = (rnd(tick * 31 + b * 17 + i) - 0.4) * 15;
          path[i ? 'lineTo' : 'moveTo'](p.x + p.nx * j, p.y + p.ny * j);
          if (i === 7 && rnd(tick + b) > 0.5) {
            const k = 9 + rnd(tick + b * 3) * 12;
            path.lineTo(p.x + p.nx * k + 6, p.y + p.ny * k - 7);
            path.moveTo(p.x + p.nx * j, p.y + p.ny * j);
          }
        }
        glowStroke(ctx, h, path, 1.3);
      }
    },
    kar(ctx, t, W, H) {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 60; i++) {
        const y = ((rnd(i) * (H + 60) + t * (16 + rnd(i + 1) * 26)) % (H + 60)) - 50;
        const x = rnd(i + 2) * (W + 24) - 12 + Math.sin(t + i) * 9;
        ctx.globalAlpha = 0.4 + rnd(i + 3) * 0.55;
        ctx.beginPath();
        ctx.arc(x, y, 1 + rnd(i + 4) * 2.4, 0, 7);
        ctx.fill();
      }
      // Üst kenarda biriken kar
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(8, 3);
      for (let x = 8; x < W - 16; x += 22) ctx.quadraticCurveTo(x + 11, -5 - rnd(x) * 9, x + 22, 0);
      ctx.lineTo(W - 8, 3);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    yildiz(ctx, t, W, H, c1) {
      const h = hue(c1, 48);
      for (let i = 0; i < 30; i++) {
        const p = around(rnd(i), W, H);
        const out = rnd(i + 5) * 28 - 9;
        const x = p.x + p.nx * out;
        const y = p.y + p.ny * out * 1.6;
        const k = Math.max(0, Math.sin(t * (1.2 + rnd(i + 1) * 2) + rnd(i + 2) * 7));
        const s = (3 + rnd(i + 3) * 7) * k;
        ctx.fillStyle = i % 3 ? `hsl(${h} 100% 72%)` : '#fff';
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.quadraticCurveTo(x, y, x + s, y);
        ctx.quadraticCurveTo(x, y, x, y + s);
        ctx.quadraticCurveTo(x, y, x - s, y);
        ctx.quadraticCurveTo(x, y, x, y - s);
        ctx.fill();
      }
      const shot = (t * 0.35) % 1;
      const sx = W * (0.1 + shot * 0.8);
      const sy = -50 + shot * 45;
      const tail = ctx.createLinearGradient(sx - 40, sy - 22, sx, sy);
      tail.addColorStop(0, 'transparent');
      tail.addColorStop(1, '#fff');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 40, sy - 22);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    },
    sakura(ctx, t, W, H) {
      for (let i = 0; i < 30; i++) {
        const y = ((rnd(i) * (H + 60) + t * (20 + rnd(i + 1) * 22)) % (H + 60)) - 50;
        // Yapraklar kenarlara yakın düşer, yazıyı kapatmaz
        const lane = rnd(i + 2) < 0.5 ? rnd(i + 3) * 0.16 : 1 - rnd(i + 3) * 0.16;
        const x = (y < 40 ? rnd(i + 3) : lane) * W + Math.sin(t * 1.3 + i) * 14;
        const s = 4 + rnd(i + 4) * 4;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * (rnd(i + 5) - 0.5) * 3 + i);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(t * 2 + i)));
        ctx.fillStyle = `hsl(${338 + rnd(i + 6) * 14} 90% ${74 + rnd(i + 7) * 14}%)`;
        ctx.beginPath();
        ctx.moveTo(0, s);
        ctx.bezierCurveTo(-s * 1.4, 0, -s * 0.7, -s * 1.2, -s * 0.2, -s * 0.8);
        ctx.lineTo(0, -s * 0.5);
        ctx.lineTo(s * 0.2, -s * 0.8);
        ctx.bezierCurveTo(s * 0.7, -s * 1.2, s * 1.4, 0, 0, s);
        ctx.fill();
        ctx.restore();
      }
    },
    neon(ctx, t, W, H, c1) {
      const h = hue(c1, 285);
      const rect = new Path2D();
      rect.roundRect(-3, -3, W + 6, H + 6, 21);
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 3);
      glowStroke(ctx, h, rect, 2);
      ctx.globalAlpha = 1;
      const len = 2 * (W + H);
      ctx.setLineDash([70, len / 2 - 70]);
      ctx.lineDashOffset = -t * 160;
      glowStroke(ctx, (h + 140) % 360, rect, 3);
      ctx.setLineDash([]);
    }
  };

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Kart DOM'dan çıkınca döngü biter; sekme gizliyken rAF zaten durur
  function runEffect(canvas, card, effect, c1) {
    const draw = DRAW[effect];
    if (!draw) return;
    const ctx = canvas.getContext('2d');
    const still = reduced();
    let last = 0;
    let size = '';
    const frame = now => {
      if (!canvas.isConnected) return;
      const W = card.offsetWidth;
      const H = card.offsetHeight;
      const changed = size !== `${W}x${H}`;
      if (W && (changed || (!still && now - last >= 32))) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (changed) {
          size = `${W}x${H}`;
          canvas.width = (W + 40) * dpr;
          canvas.height = (H + 70) * dpr;
          canvas.style.width = `${W + 40}px`;
          canvas.style.height = `${H + 70}px`;
        }
        last = now;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W + 40, H + 70);
        ctx.translate(20, 60); // canvas CSS'te kartın 20px solundan, 60px üstünden başlar
        draw(ctx, still ? 3 : now / 1000, W, H, c1);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ==================== AVATAR ÇERÇEVELERİ (SVG) ==================== */

  // viewBox 140x140, avatar merkezde 50 yarıçaplı
  const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * 360 / n, i)).join('');
  const turn = (a, inner) => `<g transform="rotate(${a} 70 70)">${inner}</g>`;
  const circle = (r, stroke, width, extra = '') => `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
  const skull = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-10C7-10 10-5 10 0c0 3-2 5-4 6v4H-6V6c-2-1-4-3-4-6 0-5 3-10 10-10z" fill="#f4efe6" stroke="#1a1014" stroke-width="1.5"/><circle cx="-4" r="2.8" fill="#1a1014"/><circle cx="4" r="2.8" fill="#1a1014"/><path d="m0 3-1.500 3h3zM-2 10V7M2 10V7" fill="#1a1014" stroke="#1a1014"/></g>`;

  const FRAME_ART = {
    alev: () => `<g class="pf-flicker">${ring(14, (a, i) => turn(a, `<path d="M60 22C56 13 66 10 ${i % 2 ? 74 : 70} ${i % 2 ? 2 : 6}C69 12 80 13 80 23Z" fill="var(--pf-hot)"/>`))}</g>
      <g class="pf-flicker pf-late">${ring(14, a => turn(a + 13, '<path d="M64 21C63 15 70 14 72 8C72 15 77 16 76 22Z" fill="var(--pf-soft)"/>'))}</g>
      ${circle(51, 'var(--pf-hot)', 4)}${circle(50, '#fff', 1.2)}`,
    kafatasi: () => `<g class="pf-flicker">${ring(10, a => turn(a + 18, '<path d="M62 20C55 12 68 11 66 3C74 10 83 12 78 21Z" fill="var(--pf-hot)"/>'))}</g>
      ${circle(53, '#1a1014', 8)}${circle(57, 'var(--pf-soft)', 1.5, 'stroke-dasharray="3 5"')}${circle(50, 'var(--pf-hot)', 2)}
      ${skull(70, 122, 1.25)}${skull(24, 39, 0.75)}${skull(116, 39, 0.75)}`,
    neon: () => `${circle(56, 'var(--pf-hot)', 9, 'opacity=".25"')}<g class="pf-spin">${circle(56, 'var(--pf-soft)', 3, 'stroke-dasharray="90 26 40 20" stroke-linecap="round"')}</g>
      <g class="pf-spin pf-back">${circle(63, '#4de8ff', 2, 'stroke-dasharray="20 79" stroke-linecap="round"')}</g>${circle(51, '#fff', 1.5)}`,
    buz: () => `${ring(18, (a, i) => turn(a, `<path d="M65 20 ${i % 3 ? 70 : 69} ${i % 3 ? 9 : 1} 76 20 70 23Z" fill="${i % 2 ? '#bfeaff' : '#6fc6f5'}" stroke="#fff" stroke-width=".7"/>`))}
      ${circle(52, '#9fdcff', 5)}${circle(50, '#fff', 1.5)}<g class="pf-twinkle" fill="#fff"><path d="m24 26 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM112 98l1.500 4.500 4.500 1.500-4.500 1.500-1.500 4.500-1.500-4.500-4.500-1.500 4.500-1.500z"/></g>`,
    tac: () => `${circle(53, '#c8941c', 7)}${circle(53, '#ffe58a', 2)}${circle(58, '#c8941c', 1.5, 'stroke-dasharray="1 7" stroke-linecap="round"')}
      <path d="M45 25 40 2l15 11L70 0l15 13 15-11-5 23q-25-9-50 0z" fill="#f4c33d" stroke="#8a610c" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M47 21q23-8 46 0" fill="none" stroke="#fff3b8" stroke-width="2"/>
      <g class="pf-twinkle"><circle cx="70" cy="13" r="3.500" fill="#e8365d"/><circle cx="54" cy="18" r="2.200" fill="#4db8ff"/><circle cx="86" cy="18" r="2.200" fill="#4db8ff"/></g>`,
    simsek: () => `${circle(52, '#3aa8ff', 3)}<g class="pf-zap">${ring(8, a => turn(a, '<path d="m58 20 9-7-1 6 12-12-6 11 9-1-9 6" fill="none" stroke="#ffe44d" stroke-width="2.500" stroke-linejoin="round"/>'))}</g>
      <g class="pf-zap pf-late">${ring(8, a => turn(a + 22, '<path d="m62 17 6-6 1 5 8-5-5 9" fill="none" stroke="#bfe4ff" stroke-width="1.800"/>'))}</g>${circle(50, '#fff', 1.2)}`
  };

  const frameSVG = frame => `<svg class="pf-frame" viewBox="0 0 140 140" aria-hidden="true">${FRAME_ART[frame]()}</svg>`;

  /* ==================== KART ==================== */

  const fileURL = (u, name) => escapeHTML(pb.files.getURL(u, name));

  // Kartın tek kaynağı: hem profil penceresi hem düzenleyici önizlemesi
  function cardHTML(u, { avatarSrc, bannerSrc, actions = '', extra = '' }) {
    const frame = pick(FRAME_ART, u.frame);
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
          ${frame ? frameSVG(frame) : ''}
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
    el.style.setProperty('--pf-hot', `hsl(${h} 95% 52%)`);
    el.style.setProperty('--pf-soft', `hsl(${h} 100% 76%)`);
  }

  // Tema renkleri ve efekt sarmalayıcıya yazılır
  function paintCard(wrap, u) {
    const c1 = color(u.color1);
    paintColors(wrap, u);
    wrap.querySelector('canvas')?.remove();
    const effect = pick(DRAW, u.effect);
    wrap.classList.toggle('has-fx', Boolean(effect));
    if (!effect) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'pf-fx';
    canvas.setAttribute('aria-hidden', 'true');
    wrap.appendChild(canvas);
    runEffect(canvas, wrap.querySelector('.pf-card'), effect, c1);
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
      frame: pick(FRAME_ART, u.frame), effect: pick(DRAW, u.effect), nameStyle: pick(NAME_STYLES, u.nameStyle),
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
          ${group('Avatar çerçevesi', tiles('frame', { '': 'Yok', ...FRAMES }, k => `<span class="pf-mini-avatar">${k ? frameSVG(k) : ''}</span>`))}
          ${group('Profil efekti', tiles('effect', { '': 'Yok', ...EFFECTS }, k => `<canvas class="pf-mini-fx" width="160" height="128" data-fx="${k}" aria-hidden="true"></canvas>`))}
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

    const paintEffectTiles = () => root.querySelectorAll('[data-fx]').forEach(canvas => {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 160, 128);
      ctx.save();
      ctx.translate(32, 50);
      ctx.fillStyle = '#2a2a34';
      ctx.fillRect(0, 0, 96, 76);
      DRAW[canvas.dataset.fx]?.(ctx, 3, 96, 76, draft.color1);
      ctx.restore();
    });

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

    paintEffectTiles();
    paintLinks();
    preview();

    form.addEventListener('input', e => {
      const t = e.target;
      if (t === linkInput || t.type === 'file') return;
      if (t.type === 'color') {
        draft[t.name] = t.value;
        paintEffectTiles();
      }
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
        paintEffectTiles();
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
        files[field] = gif ? file : await resizeImage(file, field === 'avatar' ? 512 : 1200);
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
