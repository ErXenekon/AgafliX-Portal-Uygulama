// Fotoğraf düzenleme penceresi: kırpma, yakınlaştırma, döndürme. Sohbet, sticker, avatar ve kapak ortak kullanır.
{
  const RATIOS = { Orijinal: 0, Kare: 1, '4:5': 4 / 5, '16:9': 16 / 9 };
  const ZOOM_MAX = 4;

  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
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
          ${ratio ? '' : `<div class="photo-edit-ratios" role="group" aria-label="Kırpma oranı">${Object.keys(RATIOS).map((name, i) =>
            `<button type="button" class="btn btn-secondary btn-sm" data-ratio="${name}" aria-pressed="${!i}">${name}</button>`).join('')}</div>`}
          <div class="photo-edit-row">
            <label>Yakınlaştır<input type="range" min="1" max="${ZOOM_MAX}" step="0.01" value="1" /></label>
            <button type="button" class="btn btn-secondary btn-sm" data-rotate>↻ Döndür</button>
          </div>
          <div class="photo-edit-row">
            <button type="button" class="btn btn-secondary" data-cancel>Vazgeç</button>
            <button type="button" class="btn btn-primary" data-done>Bitti</button>
          </div>
        </div>`;
      const view = dialog.querySelector('canvas');
      const slider = dialog.querySelector('input');
      let aspect = ratio || 0, turns = 0, zoom = 1, x = 0, y = 0; // x, y: kırpma merkezinin resim merkezine uzaklığı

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
      };
      const paint = () => {
        zoom = Math.min(ZOOM_MAX, Math.max(1, zoom));
        const { w, h, a, cw, ch } = crop();
        x = Math.max((cw - w) / 2, Math.min((w - cw) / 2, x));
        y = Math.max((ch - h) / 2, Math.min((h - ch) / 2, y));
        slider.value = zoom;
        view.width = Math.round(a >= 1 ? 1000 : 1000 * a); // boyut ataması tuvali de temizler
        view.height = Math.round(view.width / a);
        draw(view, small, cw);
      };
      const pan = (dx, dy) => { // ekran pikseli
        const px = crop().cw / view.clientWidth;
        x -= dx * px;
        y -= dy * px;
      };

      const pointers = new Map();
      view.addEventListener('pointerdown', e => {
        view.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, e);
      });
      view.addEventListener('pointermove', e => {
        const old = pointers.get(e.pointerId);
        if (!old) return;
        pan((e.clientX - old.clientX) / pointers.size, (e.clientY - old.clientY) / pointers.size);
        const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
        if (other) {
          const dist = p => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
          zoom *= dist(e) / dist(old);
        }
        pointers.set(e.pointerId, e);
        paint();
      });
      ['pointerup', 'pointercancel'].forEach(t => view.addEventListener(t, e => pointers.delete(e.pointerId)));
      view.addEventListener('wheel', e => {
        e.preventDefault();
        zoom *= Math.exp(-e.deltaY / 500);
        paint();
      }, { passive: false });
      view.addEventListener('keydown', e => {
        const move = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[e.key];
        if (!move) return;
        e.preventDefault();
        pan(...move);
        paint();
      });
      slider.addEventListener('input', () => { zoom = Number(slider.value); paint(); });
      dialog.addEventListener('keydown', e => e.stopPropagation()); // Escape alttaki pencereyi de kapatmasın

      document.body.append(dialog);
      dialog.showModal();
      paint();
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
