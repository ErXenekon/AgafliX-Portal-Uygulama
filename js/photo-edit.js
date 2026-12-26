// Fotoğraf düzenleme penceresi: kırpma, yakınlaştırma, döndürme, çizim, yazı. Sohbet, sticker, avatar ve kapak ortak kullanır.
{
  const RATIOS = { Orijinal: 0, Kare: 1, '4:5': 4 / 5, '16:9': 16 / 9 };
  const COLORS = { Beyaz: '#ffffff', Siyah: '#000000', Kırmızı: '#ff3b30', Sarı: '#ffd426', Yeşil: '#34c759', Mavi: '#2f8cff', Pembe: '#ff4fa3' };
  // Kaydırıcı her sekmede başka şeyi ayarlar. Kalınlık ve boyut, kırpma genişliğinin yüzdesidir
  const MODES = {
    crop: { tab: 'Kırp', label: 'Yakınlaştır', min: 1, max: 4 },
    draw: { tab: 'Çiz', label: 'Kalınlık', min: 0.5, max: 8 },
    text: { tab: 'Yazı', label: 'Boyut', min: 4, max: 30 }
  };
  const turned = ([x, y], n) => [[x, y], [-y, x], [-x, -y], [y, -x]][n & 3]; // n çeyrek tur, saat yönünde

  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function wrapText(ctx, text, width) {
    const lines = [''];
    text.trim().split(/\s+/).forEach(word => {
      const joined = `${lines[lines.length - 1]} ${word}`.trim();
      if (!lines[lines.length - 1] || ctx.measureText(joined).width <= width) lines[lines.length - 1] = joined;
      else lines.push(word);
    });
    return lines;
  }

  function drawMark(ctx, m) {
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = m.color;
    if (m.points) {
      ctx.lineWidth = m.size;
      ctx.beginPath();
      ctx.moveTo(...m.points[0]);
      m.points.forEach(([x, y], i) => {
        const [nx, ny] = m.points[i + 1] || [x, y];
        ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      });
      ctx.stroke();
    } else {
      ctx.translate(m.x, m.y);
      ctx.rotate(-m.turns * Math.PI / 2); // eklendiği anda düz dursun
      ctx.font = `800 ${m.size}px 'Plus Jakarta Sans', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = m.size * 0.14;
      ctx.strokeStyle = m.color === COLORS.Siyah ? COLORS.Beyaz : COLORS.Siyah; // her zeminde okunur
      const lines = wrapText(ctx, m.text, m.width);
      const step = m.size * 1.15;
      m.box = [Math.max(...lines.map(l => ctx.measureText(l).width)) / 2, lines.length * step / 2]; // dokunma alanı
      lines.forEach((l, i) => {
        const y = (i - (lines.length - 1) / 2) * step;
        ctx.strokeText(l, 0, y);
        ctx.fillText(l, 0, y);
      });
    }
    ctx.restore();
  }

  async function encode(canvas, fallback) {
    const to = type => new Promise(res => canvas.toBlob(res, type, 0.85));
    let blob = await to('image/webp');
    if (blob && blob.type !== 'image/webp') blob = await to(fallback); // WebP üretemeyen tarayıcı PNG döndürür
    if (!blob) throw new Error('toBlob');
    return new File([blob], `foto.${blob.type.split('/')[1]}`, { type: blob.type });
  }

  // Düzenlenmiş dosyayı, vazgeçilirse null döndürür; açılamayan resimde hata fırlatır.
  // max: uzun kenar. ratio: sabit oran; verilmezse kullanıcı seçer. round: yuvarlak önizleme (avatar)
  async function editPhoto(file, { max, ratio, round = false, fallback = 'image/jpeg' }) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const nw = img.naturalWidth, nh = img.naturalHeight;
      if (!nw || !nh) throw new Error('boş resim');
      // Sürüklerken büyük telefon fotoğrafı yerine küçük kopya çizilir
      const k = Math.min(1, 1600 / Math.max(nw, nh));
      const small = canvasOf(nw * k, nh * k);
      small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);

      const dialog = document.createElement('dialog');
      dialog.className = 'photo-edit';
      dialog.setAttribute('aria-label', 'Fotoğrafı düzenle');
      dialog.innerHTML = `
        <div class="photo-edit-stage"><canvas tabindex="0" role="img" class="${round ? 'round' : ''}" aria-label="Önizleme. Ok tuşlarıyla kaydır."></canvas></div>
        <div class="photo-edit-tools">
          <div class="photo-edit-ratios" role="group" aria-label="Araç">${Object.entries(MODES).map(([key, m]) =>
            `<button type="button" class="btn btn-secondary btn-sm" data-mode="${key}" aria-pressed="${key === 'crop'}">${m.tab}</button>`).join('')}</div>
          ${ratio ? '' : `<div class="photo-edit-ratios" data-for="crop" role="group" aria-label="Kırpma oranı">${Object.keys(RATIOS).map((name, i) =>
            `<button type="button" class="btn btn-secondary btn-sm" data-ratio="${name}" aria-pressed="${!i}">${name}</button>`).join('')}</div>`}
          <div class="photo-edit-colors" data-for="draw text" role="group" aria-label="Renk" hidden>${Object.entries(COLORS).map(([name, c], i) =>
            `<button type="button" data-color="${c}" style="--c:${c}" aria-label="${name}" aria-pressed="${!i}"></button>`).join('')}</div>
          <div class="photo-edit-row" data-for="text" hidden>
            <input type="text" maxlength="120" enterkeyhint="done" placeholder="Yaz, sonra resimde sürükle" aria-label="Resme eklenecek yazı" />
            <button type="button" class="btn btn-secondary btn-sm" data-new>+ Yeni</button>
          </div>
          <div class="photo-edit-row">
            <label><span></span><input type="range" step="0.01" /></label>
            <button type="button" class="btn btn-secondary btn-sm" data-for="crop" data-rotate>↻ Döndür</button>
            <button type="button" class="btn btn-secondary btn-sm" data-for="draw text" data-undo hidden>↶ Geri al</button>
          </div>
          <div class="photo-edit-row">
            <button type="button" class="btn btn-secondary" data-cancel>Vazgeç</button>
            <button type="button" class="btn btn-primary" data-done>Bitti</button>
          </div>
        </div>`;
      const view = dialog.querySelector('canvas');
      const slider = dialog.querySelector('[type="range"]');
      const textInput = dialog.querySelector('[type="text"]');
      let aspect = ratio || 0, turns = 0, zoom = 1, x = 0, y = 0; // x, y: kırpma merkezinin resim merkezine uzaklığı
      // Çizim ve yazılar döndürülmemiş resmin pikselleriyle tutulur: kırpma ve döndürme onları da taşır
      const marks = [];
      let mode = 'crop', color = COLORS.Beyaz, pen = 1.5, textSize = 10, selected = null, stroke = null;

      // Kırpma alanı, resmin kendi pikselleriyle
      const crop = () => {
        const [w, h] = turns % 2 ? [nh, nw] : [nw, nh];
        const a = aspect || w / h;
        const cw = Math.min(w, h * a) / zoom;
        return { w, h, a, cw, ch: cw / a };
      };
      const draw = (canvas, src, cw) => {
        const ctx = canvas.getContext('2d');
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.scale(canvas.width / cw, canvas.width / cw);
        ctx.translate(-x, -y);
        ctx.rotate(turns * Math.PI / 2);
        ctx.drawImage(src, -nw / 2, -nh / 2, nw, nh);
        marks.forEach(m => drawMark(ctx, m));
      };
      const paint = () => {
        zoom = Math.min(MODES.crop.max, Math.max(1, zoom));
        const { w, h, a, cw, ch } = crop();
        x = Math.max((cw - w) / 2, Math.min((w - cw) / 2, x));
        y = Math.max((ch - h) / 2, Math.min((h - ch) / 2, y));
        slider.value = mode === 'crop' ? zoom : mode === 'draw' ? pen : selected ? selected.size / cw * 100 : textSize;
        dialog.querySelector('[data-undo]').disabled = !marks.length;
        view.width = Math.round(a >= 1 ? 1000 : 1000 * a); // boyut ataması tuvali de temizler
        view.height = Math.round(view.width / a);
        draw(view, small, cw);
        if (mode === 'text' && selected) { // seçim çerçevesi yalnız önizlemede
          const ctx = view.getContext('2d'), pad = cw * 0.015;
          const [w2, h2] = selected.box.map(v => v + pad);
          ctx.translate(selected.x, selected.y);
          ctx.rotate(-selected.turns * Math.PI / 2);
          ctx.strokeStyle = COLORS.Sarı;
          ctx.lineWidth = cw * 0.004;
          ctx.setLineDash([cw * 0.015, cw * 0.012]);
          ctx.strokeRect(-w2, -h2, w2 * 2, h2 * 2);
        }
      };
      const sourcePx = () => crop().cw / view.clientWidth; // bir ekran pikseli kaç resim pikseli
      const pan = (dx, dy) => {
        x -= dx * sourcePx();
        y -= dy * sourcePx();
      };
      const pointOf = e => {
        const r = view.getBoundingClientRect(), px = sourcePx();
        return turned([x + (e.clientX - r.left - r.width / 2) * px, y + (e.clientY - r.top - r.height / 2) * px], -turns);
      };
      const clampText = size => {
        const unit = crop().cw / 100;
        return Math.max(MODES.text.min * unit, Math.min(MODES.text.max * unit, size));
      };
      const moveText = (dx, dy) => {
        const [mx, my] = turned([dx * sourcePx(), dy * sourcePx()], -turns);
        selected.x = Math.max(-nw / 2, Math.min(nw / 2, selected.x + mx));
        selected.y = Math.max(-nh / 2, Math.min(nh / 2, selected.y + my));
      };
      const textAt = p => marks.findLast(m => {
        if (!m.text) return false;
        const pad = 12 * sourcePx(); // küçük yazı da parmakla tutulsun
        const [dx, dy] = turned([p[0] - m.x, p[1] - m.y], m.turns);
        return Math.abs(dx) <= m.box[0] + pad && Math.abs(dy) <= m.box[1] + pad;
      });
      const select = m => {
        selected = m || null;
        textInput.value = m ? m.text : '';
        if (m) setColor(m.color);
      };
      const setColor = c => {
        color = c;
        dialog.querySelectorAll('[data-color]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.color === c)));
      };
      const setMode = next => {
        mode = next;
        const { label, min, max: top } = MODES[mode];
        select(null);
        Object.assign(slider, { min, max: top });
        slider.previousElementSibling.textContent = label;
        view.dataset.mode = mode;
        dialog.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
        dialog.querySelectorAll('[data-for]').forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(mode); });
        paint();
      };

      const pointers = new Map();
      view.addEventListener('pointerdown', e => {
        view.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, e);
        if (pointers.size > 1) return;
        const p = pointOf(e);
        if (mode === 'draw') marks.push(stroke = { points: [p], color, size: pen * crop().cw / 100 });
        else if (mode === 'text') select(textAt(p));
        else return;
        paint();
      });
      view.addEventListener('pointermove', e => {
        const old = pointers.get(e.pointerId);
        if (!old) return;
        const dx = (e.clientX - old.clientX) / pointers.size, dy = (e.clientY - old.clientY) / pointers.size;
        const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
        const dist = p => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
        const pinch = other ? dist(e) / dist(old) : 1;
        if (mode === 'crop') {
          pan(dx, dy);
          zoom *= pinch;
        } else if (mode === 'text' && selected) {
          moveText(dx, dy);
          selected.size = clampText(selected.size * pinch);
        } else if (stroke && e.pointerId === pointers.keys().next().value) stroke.points.push(pointOf(e));
        pointers.set(e.pointerId, e);
        paint();
      });
      ['pointerup', 'pointercancel'].forEach(t => view.addEventListener(t, e => {
        pointers.delete(e.pointerId);
        if (!pointers.size) stroke = null;
      }));
      view.addEventListener('wheel', e => {
        e.preventDefault();
        if (mode !== 'crop') return;
        zoom *= Math.exp(-e.deltaY / 500);
        paint();
      }, { passive: false });
      view.addEventListener('keydown', e => {
        const move = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
        if (!move || mode === 'draw' || (mode === 'text' && !selected)) return;
        e.preventDefault();
        if (mode === 'text') moveText(...move);
        else pan(-move[0], -move[1]);
        paint();
      });
      slider.addEventListener('input', () => {
        const v = Number(slider.value);
        if (mode === 'crop') zoom = v;
        else if (mode === 'draw') pen = v;
        else {
          textSize = v;
          if (selected) selected.size = v * crop().cw / 100;
        }
        paint();
      });
      textInput.addEventListener('input', () => {
        const text = textInput.value;
        if (!text.trim()) {
          if (selected) marks.splice(marks.indexOf(selected), 1);
          selected = null;
        } else if (selected) selected.text = text;
        else {
          const { cw } = crop();
          const [mx, my] = turned([x, y], -turns);
          marks.push(selected = { text, color, x: mx, y: my, turns, size: textSize * cw / 100, width: cw * 0.9 });
        }
        paint();
      });
      textInput.addEventListener('keydown', e => { if (e.key === 'Enter') textInput.blur(); }); // telefonda klavyeyi kapatır
      dialog.addEventListener('keydown', e => e.stopPropagation()); // Escape alttaki pencereyi de kapatmasın

      document.body.append(dialog);
      dialog.showModal();
      setMode('crop');
      const ok = await new Promise(resolve => {
        dialog.addEventListener('close', () => resolve(false));
        dialog.addEventListener('click', e => {
          const btn = e.target.closest('button');
          if (!btn) return;
          if (btn.hasAttribute('data-done')) resolve(true);
          else if (btn.hasAttribute('data-cancel')) resolve(false);
          else if (btn.hasAttribute('data-rotate')) {
            turns = (turns + 1) % 4;
            [x, y] = [-y, x];
            paint();
          } else if (btn.dataset.mode) setMode(btn.dataset.mode);
          else if (btn.dataset.color) {
            setColor(btn.dataset.color);
            if (selected) selected.color = color;
            paint();
          } else if (btn.hasAttribute('data-undo')) {
            marks.pop();
            select(null);
            paint();
          } else if (btn.hasAttribute('data-new')) {
            select(null);
            paint();
            textInput.focus();
          } else {
            aspect = RATIOS[btn.dataset.ratio];
            dialog.querySelectorAll('[data-ratio]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
            paint();
          }
        });
      }).finally(() => dialog.remove());
      if (!ok) return null;

      const { a, cw } = crop();
      const width = Math.min(cw, a >= 1 ? max : max * a); // küçük resim büyütülmez
      const out = canvasOf(width, width / a);
      draw(out, img, cw);
      return await encode(out, fallback);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  window.editPhoto = editPhoto;
}
