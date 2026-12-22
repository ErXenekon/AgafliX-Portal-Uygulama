// ============================================================
//  AgafliX Portal — Şemaya Dayalı Admin İçerik Düzenleyici
// ============================================================

(function () {
  'use strict';

  /* ==================== GÜVENLİK & YARDIMCILAR ==================== */

  function isSafeImageUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const t = url.trim();
    if (!t) return false;
    if (/^https?:\/\//i.test(t)) return true;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(t)) return true;
    if (t.startsWith('//')) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return false;
    return true;
  }

  function isSafeLinkUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const t = url.trim();
    if (!t) return false;
    if (/^https?:\/\//i.test(t)) return true;
    if (t.startsWith('//')) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return false;
    return true;
  }

  function deepClone(val) {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  }

  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'disabled' && v === true) node.disabled = true;
        else node.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function getDefaultLocalData(key) {
    if (key === 'site') {
      return { channelUrl: (typeof AGAFLIX_DATA !== 'undefined' && AGAFLIX_DATA.channelUrl) || '' };
    }
    if (key === 'productions') {
      return deepClone((typeof AGAFLIX_DATA !== 'undefined' && AGAFLIX_DATA.productions) || []);
    }
    if (key === 'events') {
      return deepClone((typeof AGAFLIX_DATA !== 'undefined' && AGAFLIX_DATA.events) || []);
    }
    if (key === 'games') {
      return deepClone((typeof AGAFLIX_DATA !== 'undefined' && AGAFLIX_DATA.games) || []);
    }
    if (key === 'agalar') {
      return deepClone(typeof AGAFLIX_AGALAR !== 'undefined' ? AGAFLIX_AGALAR : []);
    }
    if (key === 'stories') {
      return deepClone(typeof AGAFLIX_STORIES !== 'undefined' ? AGAFLIX_STORIES : { quotes: [], series: [] });
    }
    if (key === 'wrapped2026') {
      return deepClone(typeof AGAFLIX_WRAPPED_2026 !== 'undefined' ? AGAFLIX_WRAPPED_2026 : { stats: [], slides: [] });
    }
    return {};
  }

  /* ==================== ŞEMA TANIMLARI ==================== */

  const SCHEMAS = {
    site: {
      kind: 'object',
      title: 'Site Ayarları',
      fields: [
        { k: 'channelUrl', label: 'YouTube Kanal Adresi', type: 'url', placeholder: 'https://youtube.com/@agaflixofficial' }
      ]
    },

    productions: {
      kind: 'list',
      title: 'Yapım Süreci',
      itemTitle: it => it.title || it.id || 'Yeni Yapım',
      fields: [
        { k: 'id', label: 'ID', type: 'id', prefix: 'prod-' },
        { k: 'title', label: 'Başlık', type: 'text', required: true },
        { k: 'series', label: 'Seri', type: 'text' },
        { k: 'game', label: 'Oyun', type: 'text' },
        { k: 'thumbnail', label: 'Kapak Görseli', type: 'image' },
        { k: 'activeStageLabel', label: 'Aktif Aşama Etiketi', type: 'text' },
        { k: 'progress', label: 'İlerleme (%)', type: 'number', min: 0, max: 100 },
        { k: 'clipsCount', label: 'Toplanan Edit / Klip', type: 'text' },
        { k: 'specialEdits', label: 'Özel Edit', type: 'text' },
        { k: 'publishDateLabel', label: 'Hedef Yayın Tarihi', type: 'text' },
        { k: 'durationLabel', label: 'Bölüm Süresi', type: 'text' },
        { k: 'description', label: 'Açıklama', type: 'textarea' },
        { k: 'notes', label: 'Editör Notu', type: 'textarea' },
        {
          k: 'stages',
          label: 'Yapım Aşamaları',
          type: 'list',
          itemTitle: st => `${st.title || 'Yeni Aşama'} (${st.percent ?? 0}%)`,
          fields: [
            {
              k: 'key',
              label: 'Aşama İkonu',
              type: 'select',
              options: [
                ['planlama', 'Planlama'],
                ['duyurulma', 'Duyurulma'],
                ['toplama', 'Toplama'],
                ['derleme', 'Derleme'],
                ['yayinlama', 'Yayınlama']
              ]
            },
            { k: 'title', label: 'Başlık', type: 'text', required: true },
            { k: 'desc', label: 'Açıklama', type: 'textarea' },
            {
              k: 'status',
              label: 'Durum',
              type: 'select',
              options: [
                ['done', 'Tamamlandı'],
                ['active', 'Devam Ediyor'],
                ['pending', 'Bekliyor']
              ]
            },
            { k: 'timeLabel', label: 'Zaman Etiketi', type: 'text' },
            { k: 'percent', label: 'Yüzde (%)', type: 'number', min: 0, max: 100 }
          ]
        }
      ]
    },

    events: {
      kind: 'list',
      title: 'Takvim Etkinlikleri',
      itemTitle: it => `${it.date || 'Tarih yok'} · ${it.title || 'Yeni Etkinlik'}`,
      sort: (a, b) => String(a.date || '').localeCompare(String(b.date || '')),
      fields: [
        { k: 'id', label: 'ID', type: 'id', prefix: 'ev-' },
        { k: 'date', label: 'Tarih', type: 'date', required: true },
        {
          k: 'type',
          label: 'Tür',
          type: 'select',
          options: [
            ['video', 'Video'],
            ['turnuva', 'Turnuva'],
            ['ozel', 'Özel Etkinlik'],
            ['stream', 'Yayın']
          ]
        },
        { k: 'title', label: 'Başlık', type: 'text', required: true },
        { k: 'game', label: 'Oyun', type: 'text' },
        { k: 'description', label: 'Açıklama', type: 'textarea' }
      ]
    },

    games: {
      kind: 'list',
      title: 'Oyunlar',
      itemTitle: it => `${it.icon || '🎮'} ${it.name || 'Yeni Oyun'}`,
      fields: [
        { k: 'id', label: 'ID', type: 'id', prefix: 'oyun-' },
        { k: 'name', label: 'Oyun Adı', type: 'text', required: true },
        { k: 'cover', label: 'Kapak Görseli', type: 'image' },
        { k: 'icon', label: 'İkon (Emoji)', type: 'text', placeholder: '🎮' },
        {
          k: 'status',
          label: 'Durum',
          type: 'select',
          options: [
            ['tamamlandı', 'Tamamlandı'],
            ['devam ediyor', 'Devam Ediyor'],
            ['planlandı', 'Planlandı']
          ]
        },
        { k: 'contentCount', label: 'İçerik Sayısı', type: 'number', min: 0 },
        { k: 'series', label: 'Seriler', type: 'strings' },
        { k: 'description', label: 'Açıklama', type: 'textarea' }
      ]
    },

    agalar: {
      kind: 'list',
      title: 'Agalar Ekibi',
      itemTitle: it => `${it.name || 'Yeni Üye'}${it.nick ? ' · ' + it.nick : ''}`,
      fields: [
        { k: 'id', label: 'ID', type: 'id', prefix: 'aga-' },
        { k: 'name', label: 'Ad Soyad', type: 'text', required: true },
        { k: 'nick', label: 'Lakap / Unvan', type: 'text' },
        { k: 'img', label: 'Profil Görseli', type: 'image' },
        { k: 'accent', label: 'Vurgu Rengi', type: 'color' },
        { k: 'traits', label: 'Özellikler', type: 'strings' }
      ]
    },

    stories: {
      kind: 'object',
      title: 'Yazar Köşesi',
      fields: [
        {
          k: 'quotes',
          label: 'İlham Sözleri',
          type: 'list',
          itemTitle: q => {
            const t = String(q.text || '');
            return `${t.slice(0, 56)}${t.length > 56 ? '…' : ''}${q.author ? ' — ' + q.author : ''}` || 'Yeni Söz';
          },
          fields: [
            { k: 'text', label: 'Söz', type: 'textarea', required: true },
            { k: 'author', label: 'Yazar', type: 'text' }
          ]
        },
        {
          k: 'series',
          label: 'Seriler & Hikayeler',
          type: 'list',
          itemTitle: s => `${s.name || 'Yeni Seri'} (${Array.isArray(s.chapters) ? s.chapters.length : 0} bölüm)`,
          fields: [
            { k: 'id', label: 'ID', type: 'id', prefix: 'series-' },
            { k: 'name', label: 'Seri Adı', type: 'text', required: true },
            { k: 'genre', label: 'Tür', type: 'text' },
            {
              k: 'type',
              label: 'Format',
              type: 'select',
              options: [
                ['series', 'Seri'],
                ['single', 'Tek Senaryo']
              ]
            },
            { k: 'producer', label: 'Yapımcı', type: 'text' },
            { k: 'screenwriter', label: 'Senarist', type: 'text' },
            {
              k: 'coverType',
              label: 'Kapak Türü',
              type: 'select',
              options: [
                ['local', 'Görsel (local)'],
                ['gradient', 'Gradyan (gradient)']
              ]
            },
            { k: 'coverImage', label: 'Kapak Görseli', type: 'image' },
            { k: 'coverTheme', label: 'Kapak Teması', type: 'text' },
            { k: 'coverGradient', label: 'Kapak Gradyanı', type: 'text', placeholder: 'linear-gradient(135deg,#2a2105,#16161C)' },
            { k: 'desc', label: 'Açıklama', type: 'textarea' },
            {
              k: 'seasons',
              label: 'Sezonlar',
              type: 'list',
              itemTitle: sn => `Sezon ${sn.id ?? ''} · ${sn.name || 'Adsız'}`,
              fields: [
                { k: 'id', label: 'Sezon No', type: 'number', min: 1, required: true },
                { k: 'name', label: 'Sezon Adı', type: 'text', required: true }
              ]
            },
            {
              k: 'chapters',
              label: 'Bölümler',
              type: 'list',
              itemTitle: ch => `S${ch.season || 1} · ${ch.title || 'Yeni Bölüm'}`,
              fields: [
                { k: 'id', label: 'ID', type: 'id', prefix: 'chap-' },
                { k: 'title', label: 'Bölüm Başlığı', type: 'text', required: true },
                { k: 'season', label: 'Sezon No', type: 'number', min: 1 },
                { k: 'createdDate', label: 'Oluşturma Tarihi', type: 'text', placeholder: '2026-01-01' },
                { k: 'content', label: 'Bölüm Metni', type: 'longtext' },
                { k: 'evaluation', label: 'Değerlendirme (JSON veya null)', type: 'json' }
              ]
            },
            {
              k: 'worldElements',
              label: 'Evren & Karakterler',
              type: 'list',
              itemTitle: w => `${w.name || 'Yeni Öğe'}${w.type ? ' (' + w.type + ')' : ''}`,
              fields: [
                { k: 'id', label: 'ID', type: 'id', prefix: 'world-' },
                { k: 'name', label: 'Ad', type: 'text', required: true },
                { k: 'type', label: 'Tür', type: 'text', placeholder: 'Karakter, Mekan...' },
                { k: 'desc', label: 'Açıklama', type: 'textarea' },
                { k: 'image', label: 'Görsel', type: 'image' }
              ]
            }
          ]
        }
      ]
    },

    wrapped2026: {
      kind: 'jsonOnly',
      title: 'Agalar 2026 Wrapped'
    }
  };

  /* ==================== DURUM YÖNETİMİ ==================== */

  let activeDirty = false;
  let activeSessionToken = 0;

  window.addEventListener('beforeunload', e => {
    if (activeDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  function createEmptyItem(fields) {
    const obj = {};
    for (const f of fields) {
      if (f.type === 'id') {
        obj[f.k] = `${f.prefix || 'item-'}${Date.now()}`;
      } else if (f.type === 'number') {
        obj[f.k] = f.min !== undefined ? f.min : 0;
      } else if (f.type === 'select') {
        obj[f.k] = f.options && f.options[0] ? f.options[0][0] : '';
      } else if (f.type === 'color') {
        obj[f.k] = '#FFD426';
      } else if (f.type === 'strings' || f.type === 'list') {
        obj[f.k] = [];
      } else if (f.type === 'json') {
        obj[f.k] = null;
      } else {
        obj[f.k] = '';
      }
    }
    return obj;
  }

  function regenerateIds(item, fields) {
    if (!item || typeof item !== 'object') return item;
    for (const f of fields) {
      if (f.type === 'id') {
        item[f.k] = `${f.prefix || 'item-'}${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      } else if (f.type === 'list' && Array.isArray(item[f.k])) {
        item[f.k].forEach(sub => regenerateIds(sub, f.fields));
      }
    }
    return item;
  }

  /* ==================== DOĞRULAMA ==================== */

  function validateByFields(obj, fields, prefixLabel) {
    if (!obj || typeof obj !== 'object') return null;
    for (const f of fields) {
      const val = obj[f.k];
      const fullLabel = prefixLabel ? `${prefixLabel} → ${f.label}` : f.label;
      if (f.required) {
        if (f.type === 'number') {
          if (val === '' || val === null || val === undefined || isNaN(Number(val))) {
            return `"${fullLabel}" alanı zorunludur.`;
          }
        } else if (val === null || val === undefined || String(val).trim() === '') {
          return `"${fullLabel}" alanı zorunludur.`;
        }
      }
      if (f.type === 'url' && val && !isSafeLinkUrl(val)) {
        return `"${fullLabel}" geçerli bir bağlantı olmalı (http:// veya https://).`;
      }
      if (f.type === 'image' && val && !isSafeImageUrl(val)) {
        return `"${fullLabel}" geçersiz görsel adresi içeriyor.`;
      }
      if (f.type === 'list' && Array.isArray(val)) {
        for (let i = 0; i < val.length; i++) {
          const err = validateByFields(val[i], f.fields, `${fullLabel} #${i + 1}`);
          if (err) return err;
        }
      }
    }
    return null;
  }

  /* ==================== ANA DÜZENLEYİCİ ==================== */

  async function renderContentEditor(container, key) {
    if (!container) return;
    const api = window.AgafliXAdmin;
    const schema = SCHEMAS[key];
    if (!api || !schema) {
      container.innerHTML = `<div class="social-empty">Bilinmeyen içerik bölümü.</div>`;
      return;
    }

    const token = ++activeSessionToken;
    activeDirty = false;
    container.innerHTML = `<div class="social-loading">İçerik yükleniyor...</div>`;

    let recordId = null;
    let currentData = null;

    try {
      const rec = await api.pb.collection('content').getFirstListItem(
        api.pb.filter('key = {:k}', { k: key })
      );
      if (token !== activeSessionToken) return;
      recordId = rec.id;
      currentData = rec.data != null ? deepClone(rec.data) : getDefaultLocalData(key);
    } catch (err) {
      if (token !== activeSessionToken) return;
      if (err && err.status === 404) {
        recordId = null;
        currentData = getDefaultLocalData(key);
      } else {
        container.innerHTML = '';
        const errBox = el('div', { class: 'social-msg error' }, api.formatError(err, 'İçerik yüklenemedi.'));
        container.appendChild(errBox);
        return;
      }
    }

    if (schema.kind === 'list') {
      if (!Array.isArray(currentData)) currentData = [];
      if (typeof schema.sort === 'function') currentData.sort(schema.sort);
    } else if (schema.kind === 'object') {
      if (!currentData || typeof currentData !== 'object' || Array.isArray(currentData)) currentData = {};
    }

    // Kimliksiz oyunlara sayfadakiyle aynı kimlik; "kaydedilmemiş" saymaz
    if (key === 'games') window.assignGameIds(currentData);

    // Durum
    let jsonMode = schema.kind === 'jsonOnly';
    let invalidJsonCount = 0;
    let invalidFieldsSet = new Set();

    container.innerHTML = '';

    // Üst araç çubuğu
    const toolbar = el('div', { class: 'ace-toolbar' });
    const titleWrap = el('div', { class: 'ace-toolbar-left' });
    const titleEl = el('h3', { class: 'admin-section-title ace-title' }, schema.title);
    const dirtyBadge = el('span', { class: 'ace-dirty-badge hidden' }, 'Kaydedilmemiş değişiklikler var');
    titleWrap.append(titleEl, dirtyBadge);

    const actionsWrap = el('div', { class: 'ace-toolbar-right' });

    let jsonToggleInput = null;
    if (schema.kind !== 'jsonOnly') {
      const toggleLabel = el('label', { class: 'social-checkbox ace-json-toggle' });
      jsonToggleInput = el('input', { type: 'checkbox' });
      toggleLabel.append(jsonToggleInput, el('span', null, 'Gelişmiş: JSON olarak düzenle'));
      actionsWrap.appendChild(toggleLabel);
    }

    const saveBtn = el('button', { type: 'button', class: 'btn btn-primary btn-sm ace-save-btn' }, 'Kaydet');
    actionsWrap.appendChild(saveBtn);
    toolbar.append(titleWrap, actionsWrap);

    const msgEl = el('div', { class: 'social-msg hidden' });
    const bodyEl = el('div', { class: 'ace-body' });

    container.append(toolbar, msgEl, bodyEl);

    function markDirty() {
      activeDirty = true;
      dirtyBadge.classList.remove('hidden');
    }

    function clearDirty() {
      activeDirty = false;
      dirtyBadge.classList.add('hidden');
    }

    function updateSaveDisabled() {
      saveBtn.disabled = invalidJsonCount > 0 || invalidFieldsSet.size > 0;
    }

    function setFieldValidity(fieldToken, isValid) {
      if (isValid) invalidFieldsSet.delete(fieldToken);
      else invalidFieldsSet.add(fieldToken);
      updateSaveDisabled();
    }

    /* ---------- ALAN OLUŞTURUCU ---------- */
    // Etiketler <span> olduğu için alanlara erişilebilir isim burada verilir (ekran okuyucular için)
    function renderField(obj, field, onTitleChange, tokenCollector) {
      const w = renderFieldInner(obj, field, onTitleChange, tokenCollector);
      w.querySelectorAll('input:not([type=file]), select, textarea').forEach(c => {
        if (c.closest('.ace-field') === w && !c.getAttribute('aria-label')) c.setAttribute('aria-label', field.label);
      });
      return w;
    }

    function renderFieldInner(obj, field, onTitleChange, tokenCollector) {
      const fieldToken = Symbol(field.k);
      if (tokenCollector) tokenCollector.push(fieldToken);
      const wrap = el('div', { class: `ace-field ace-field-${field.type}` });
      const labelText = field.required ? `${field.label} *` : field.label;

      // ID alanı
      if (field.type === 'id') {
        if (!obj[field.k]) obj[field.k] = `${field.prefix || 'item-'}${Date.now()}`;
        const lbl = el('span', { class: 'ace-label' }, labelText);
        const valBox = el('div', { class: 'ace-id-readonly' }, obj[field.k]);
        wrap.append(lbl, valBox);
        return wrap;
      }

      // İç içe liste
      if (field.type === 'list') {
        if (!Array.isArray(obj[field.k])) obj[field.k] = [];
        const lbl = el('span', { class: 'ace-label ace-label-section' }, labelText);
        wrap.appendChild(lbl);
        wrap.appendChild(renderListEditor(obj[field.k], field, () => {
          markDirty();
          if (onTitleChange) onTitleChange();
        }, tokenCollector));
        return wrap;
      }

      // Metin listesi (strings)
      if (field.type === 'strings') {
        if (!Array.isArray(obj[field.k])) obj[field.k] = [];
        wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
        wrap.appendChild(renderStringsEditor(obj[field.k], () => markDirty()));
        return wrap;
      }

      // Görsel alanı
      if (field.type === 'image') {
        wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
        const row = el('div', { class: 'ace-image-row' });
        const input = el('input', {
          type: 'text',
          class: 'ace-input',
          placeholder: field.placeholder || 'assets/... veya https://...'
        });
        input.value = obj[field.k] || '';

        const uploadBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm ace-upload-btn' }, 'Görsel Yükle');
        const fileInput = el('input', {
          type: 'file',
          accept: 'image/jpeg,image/png,image/webp,image/gif',
          class: 'hidden'
        });

        const errLine = el('div', { class: 'ace-field-error hidden' });
        const previewWrap = el('div', { class: 'ace-img-preview-wrap hidden' });
        const previewImg = el('img', { class: 'ace-img-preview', alt: 'Önizleme' });
        previewWrap.appendChild(previewImg);

        const refreshPreview = () => {
          const val = input.value.trim();
          if (!val) {
            errLine.textContent = '';
            errLine.classList.add('hidden');
            previewWrap.classList.add('hidden');
            setFieldValidity(fieldToken, true);
            return;
          }
          if (!isSafeImageUrl(val)) {
            errLine.textContent = 'Geçersiz görsel şeması (yalnız http(s), göreli yol veya data:image kabul edilir).';
            errLine.classList.remove('hidden');
            previewWrap.classList.add('hidden');
            setFieldValidity(fieldToken, false);
            return;
          }
          errLine.textContent = '';
          errLine.classList.add('hidden');
          previewImg.src = val;
          previewWrap.classList.remove('hidden');
          setFieldValidity(fieldToken, true);
        };

        input.addEventListener('input', () => {
          obj[field.k] = input.value.trim();
          markDirty();
          refreshPreview();
        });

        uploadBtn.addEventListener('click', () => fileInput.click());

        fileInput.addEventListener('change', async () => {
          const file = fileInput.files && fileInput.files[0];
          fileInput.value = '';
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) {
            errLine.textContent = 'Dosya boyutu en fazla 10 MB olabilir.';
            errLine.classList.remove('hidden');
            return;
          }
          uploadBtn.disabled = true;
          uploadBtn.textContent = 'Yükleniyor...';
          errLine.classList.add('hidden');
          try {
            const fd = new FormData();
            fd.append('file', file);
            const rec = await api.pb.collection('media').create(fd);
            const url = api.pb.files.getURL(rec, rec.file);
            input.value = url;
            obj[field.k] = url;
            markDirty();
            refreshPreview();
          } catch (err) {
            errLine.textContent = api.formatError(err, 'Görsel yüklenemedi.');
            errLine.classList.remove('hidden');
          } finally {
            uploadBtn.disabled = false;
            uploadBtn.textContent = 'Görsel Yükle';
          }
        });

        row.append(input, uploadBtn, fileInput);
        wrap.append(row, errLine, previewWrap);
        refreshPreview();
        return wrap;
      }

      // JSON alanı
      if (field.type === 'json') {
        wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
        const ta = el('textarea', { class: 'ace-textarea ace-json-textarea', rows: '6', spellcheck: 'false' });
        ta.value = obj[field.k] === undefined ? 'null' : JSON.stringify(obj[field.k], null, 2);
        const errLine = el('div', { class: 'ace-field-error hidden' });

        ta.addEventListener('input', () => {
          const raw = ta.value.trim();
          markDirty();
          if (!raw || raw === 'null') {
            obj[field.k] = null;
            errLine.textContent = '';
            errLine.classList.add('hidden');
            setFieldValidity(fieldToken, true);
            return;
          }
          try {
            obj[field.k] = JSON.parse(raw);
            errLine.textContent = '';
            errLine.classList.add('hidden');
            setFieldValidity(fieldToken, true);
          } catch (e) {
            errLine.textContent = `Geçersiz JSON: ${e.message}`;
            errLine.classList.remove('hidden');
            setFieldValidity(fieldToken, false);
          }
        });

        wrap.append(ta, errLine);
        return wrap;
      }

      // Select alanı
      if (field.type === 'select') {
        wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
        const select = el('select', { class: 'ace-select' });
        const curVal = obj[field.k] != null ? String(obj[field.k]) : '';
        const opts = Array.isArray(field.options) ? field.options.slice() : [];
        const hasCurrent = opts.some(([v]) => String(v) === curVal);
        if (curVal && !hasCurrent) {
          opts.unshift([curVal, `${curVal} (mevcut)`]);
        }
        opts.forEach(([v, lbl]) => {
          const o = el('option', { value: v }, lbl);
          if (String(v) === curVal) o.selected = true;
          select.appendChild(o);
        });
        select.addEventListener('change', () => {
          obj[field.k] = select.value;
          markDirty();
          if (onTitleChange) onTitleChange();
        });
        wrap.appendChild(select);
        return wrap;
      }

      // Renk alanı
      if (field.type === 'color') {
        wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
        const row = el('div', { class: 'ace-color-row' });
        const cur = /^#[0-9a-f]{6}$/i.test(String(obj[field.k] || '')) ? obj[field.k] : '#FFD426';
        const picker = el('input', { type: 'color', class: 'ace-color-picker', value: cur });
        const textIn = el('input', { type: 'text', class: 'ace-input', value: obj[field.k] || cur, placeholder: '#FFD426' });

        picker.addEventListener('input', () => {
          textIn.value = picker.value;
          obj[field.k] = picker.value;
          markDirty();
        });
        textIn.addEventListener('input', () => {
          obj[field.k] = textIn.value.trim();
          if (/^#[0-9a-f]{6}$/i.test(obj[field.k])) picker.value = obj[field.k];
          markDirty();
        });
        row.append(picker, textIn);
        wrap.appendChild(row);
        return wrap;
      }

      // Longtext alanı (büyük textarea + karakter sayacı)
      if (field.type === 'longtext') {
        const head = el('div', { class: 'ace-label-row' });
        head.appendChild(el('span', { class: 'ace-label' }, labelText));
        const valStr = String(obj[field.k] || '');
        const counter = el('span', { class: 'char-count' }, `${valStr.length} karakter`);
        head.appendChild(counter);

        const ta = el('textarea', { class: 'ace-textarea ace-longtext', rows: '12' });
        ta.value = valStr;
        ta.addEventListener('input', () => {
          obj[field.k] = ta.value;
          counter.textContent = `${ta.value.length} karakter`;
          markDirty();
        });
        wrap.append(head, ta);
        return wrap;
      }

      // Textarea alanı
      if (field.type === 'textarea') {
        wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
        const ta = el('textarea', { class: 'ace-textarea', rows: '3', placeholder: field.placeholder || '' });
        ta.value = obj[field.k] != null ? String(obj[field.k]) : '';
        ta.addEventListener('input', () => {
          obj[field.k] = ta.value;
          markDirty();
          if (onTitleChange) onTitleChange();
        });
        wrap.appendChild(ta);
        return wrap;
      }

      // Number / Date / URL / Text
      wrap.appendChild(el('span', { class: 'ace-label' }, labelText));
      const inputType = field.type === 'number' ? 'number'
        : field.type === 'date' ? 'date'
        : field.type === 'url' ? 'url'
        : 'text';
      const input = el('input', {
        type: inputType,
        class: 'ace-input',
        placeholder: field.placeholder || '',
        min: field.min !== undefined ? field.min : null,
        max: field.max !== undefined ? field.max : null
      });
      input.value = obj[field.k] != null ? String(obj[field.k]) : '';
      const errLine = el('div', { class: 'ace-field-error hidden' });

      input.addEventListener('input', () => {
        if (field.type === 'number') {
          obj[field.k] = input.value === '' ? '' : Number(input.value);
        } else {
          obj[field.k] = input.value;
        }
        if (field.type === 'url') {
          const v = input.value.trim();
          if (v && !isSafeLinkUrl(v)) {
            errLine.textContent = 'Geçersiz bağlantı adresi (http:// veya https:// olmalı).';
            errLine.classList.remove('hidden');
            setFieldValidity(fieldToken, false);
          } else {
            errLine.textContent = '';
            errLine.classList.add('hidden');
            setFieldValidity(fieldToken, true);
          }
        }
        markDirty();
        if (onTitleChange) onTitleChange();
      });

      wrap.appendChild(input);
      if (field.type === 'url') wrap.appendChild(errLine);
      return wrap;
    }

    /* ---------- METİN LİSTESİ (strings) ---------- */
    function renderStringsEditor(arr, onChange) {
      const box = el('div', { class: 'ace-strings-box' });
      const listEl = el('div', { class: 'ace-strings-list' });
      const addBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm' }, '+ Satır Ekle');

      function draw() {
        listEl.innerHTML = '';
        if (arr.length === 0) {
          listEl.appendChild(el('div', { class: 'ace-empty-mini' }, 'Henüz satır yok.'));
        }
        arr.forEach((val, idx) => {
          const row = el('div', { class: 'ace-string-row' });
          const inp = el('input', { type: 'text', class: 'ace-input' });
          inp.value = val != null ? String(val) : '';
          inp.addEventListener('input', () => {
            arr[idx] = inp.value;
            onChange();
          });

          const btns = el('div', { class: 'ace-string-btns' });
          const upBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: idx === 0, title: 'Yukarı' }, '▲');
          const dnBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: idx === arr.length - 1, title: 'Aşağı' }, '▼');
          const delBtn = el('button', { type: 'button', class: 'btn btn-danger btn-sm', title: 'Sil' }, '✕');

          upBtn.addEventListener('click', () => {
            [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
            onChange();
            draw();
          });
          dnBtn.addEventListener('click', () => {
            [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
            onChange();
            draw();
          });
          delBtn.addEventListener('click', () => {
            arr.splice(idx, 1);
            onChange();
            draw();
          });

          btns.append(upBtn, dnBtn, delBtn);
          row.append(inp, btns);
          listEl.appendChild(row);
        });
      }

      addBtn.addEventListener('click', () => {
        arr.push('');
        onChange();
        draw();
      });

      draw();
      box.append(listEl, addBtn);
      return box;
    }

    /* ---------- LİSTE DÜZENLEYİCİ (LAZY KARTLAR) ---------- */
    function renderListEditor(arr, listSchema, onChange, parentTokens) {
      const box = el('div', { class: 'ace-list-box' });
      const topActions = el('div', { class: 'ace-list-top' });
      const countSpan = el('span', { class: 'ace-list-count' });
      const addBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm' }, '+ Yeni Ekle');
      topActions.append(countSpan, addBtn);

      const cardsWrap = el('div', { class: 'ace-cards-wrap' });
      const expandedItems = new WeakSet();

      function updateCount() {
        countSpan.textContent = `${arr.length} öğe`;
      }

      function draw() {
        updateCount();
        cardsWrap.innerHTML = '';

        if (arr.length === 0) {
          cardsWrap.appendChild(el('div', { class: 'social-empty ace-empty-box' }, 'Henüz öğe yok. "Yeni Ekle" ile başlayabilirsin.'));
          return;
        }

        arr.forEach((item, idx) => {
          const card = el('div', { class: 'ace-item-card' });
          const header = el('div', { class: 'ace-item-head' });

          const toggleBtn = el('button', { type: 'button', class: 'ace-item-toggle' });
          const chevron = el('span', { class: 'ace-chevron' }, expandedItems.has(item) ? '▾' : '▸');
          const titleSpan = el('span', { class: 'ace-item-title' }, listSchema.itemTitle ? listSchema.itemTitle(item) : `#${idx + 1}`);
          toggleBtn.append(chevron, titleSpan);

          const controls = el('div', { class: 'ace-item-actions' });
          const upBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: idx === 0, title: 'Yukarı taşı' }, '▲');
          const dnBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', disabled: idx === arr.length - 1, title: 'Aşağı taşı' }, '▼');
          const copyBtn = el('button', { type: 'button', class: 'btn btn-secondary btn-sm', title: 'Kopyala' }, 'Kopyala');
          const delBtn = el('button', { type: 'button', class: 'btn btn-danger btn-sm', title: 'Sil' }, 'Sil');

          upBtn.addEventListener('click', e => {
            e.stopPropagation();
            [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
            onChange();
            draw();
          });
          dnBtn.addEventListener('click', e => {
            e.stopPropagation();
            [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
            onChange();
            draw();
          });
          copyBtn.addEventListener('click', e => {
            e.stopPropagation();
            const cloned = regenerateIds(deepClone(item), listSchema.fields);
            arr.splice(idx + 1, 0, cloned);
            expandedItems.add(cloned);
            onChange();
            draw();
          });
          delBtn.addEventListener('click', async e => {
            e.stopPropagation();
            const label = listSchema.itemTitle ? listSchema.itemTitle(item) : `#${idx + 1}`;
            const ok = await api.socialConfirm('Öğeyi Sil', `"${label}" öğesini silmek istiyor musun?`, 'Sil');
            if (!ok) return;
            arr.splice(idx, 1);
            onChange();
            draw();
          });

          controls.append(upBtn, dnBtn, copyBtn, delBtn);
          header.append(toggleBtn, controls);
          card.appendChild(header);

          const formWrap = el('div', { class: 'ace-item-body hidden' });
          card.appendChild(formWrap);
          let localTokens = [];

          function clearLocalTokens() {
            localTokens.forEach(t => invalidFieldsSet.delete(t));
            localTokens = [];
            updateSaveDisabled();
          }

          function buildBody() {
            clearLocalTokens();
            formWrap.innerHTML = '';
            const grid = el('div', { class: 'ace-fields-grid' });
            const refreshTitle = () => {
              if (listSchema.itemTitle) titleSpan.textContent = listSchema.itemTitle(item);
            };
            listSchema.fields.forEach(f => {
              const fieldNode = renderField(item, f, refreshTitle, localTokens);
              if (f.type === 'textarea' || f.type === 'longtext' || f.type === 'list' || f.type === 'strings' || f.type === 'json' || f.type === 'image') {
                fieldNode.classList.add('ace-span-full');
              }
              grid.appendChild(fieldNode);
            });
            if (parentTokens) localTokens.forEach(t => parentTokens.push(t));
            formWrap.appendChild(grid);
          }

          if (expandedItems.has(item)) {
            buildBody();
            formWrap.classList.remove('hidden');
          }

          toggleBtn.addEventListener('click', () => {
            if (expandedItems.has(item)) {
              expandedItems.delete(item);
              clearLocalTokens();
              formWrap.classList.add('hidden');
              formWrap.innerHTML = '';
              chevron.textContent = '▸';
            } else {
              expandedItems.add(item);
              buildBody();
              formWrap.classList.remove('hidden');
              chevron.textContent = '▾';
            }
          });

          cardsWrap.appendChild(card);
        });
      }

      addBtn.addEventListener('click', () => {
        const fresh = createEmptyItem(listSchema.fields);
        arr.push(fresh);
        expandedItems.add(fresh);
        onChange();
        draw();
      });

      draw();
      box.append(topActions, cardsWrap);
      return box;
    }

    /* ---------- NESNE DÜZENLEYİCİ ---------- */
    function renderObjectEditor(obj, objSchema) {
      const card = el('div', { class: 'admin-card ace-object-card' });
      const grid = el('div', { class: 'ace-fields-grid' });
      objSchema.fields.forEach(f => {
        const node = renderField(obj, f);
        if (f.type === 'textarea' || f.type === 'longtext' || f.type === 'list' || f.type === 'strings' || f.type === 'json' || f.type === 'image' || objSchema.fields.length === 1) {
          node.classList.add('ace-span-full');
        }
        grid.appendChild(node);
      });
      card.appendChild(grid);
      return card;
    }

    /* ---------- HAM JSON MODU ---------- */
    function renderRawJsonEditor() {
      const card = el('div', { class: 'admin-card ace-json-card' });
      const info = el('p', { class: 'admin-row-sub ace-json-hint' }, 'Tüm veriyi ham JSON olarak düzenleyebilirsin. Geçersiz JSON durumunda kaydetme kilitlenir.');
      const ta = el('textarea', { class: 'ace-textarea ace-json-full', rows: '20', spellcheck: 'false' });
      ta.value = JSON.stringify(currentData, null, 2);
      const errLine = el('div', { class: 'ace-field-error hidden' });

      invalidJsonCount = 0;
      updateSaveDisabled();

      ta.addEventListener('input', () => {
        markDirty();
        try {
          const parsed = JSON.parse(ta.value);
          currentData = parsed;
          invalidJsonCount = 0;
          errLine.textContent = '';
          errLine.classList.add('hidden');
        } catch (e) {
          invalidJsonCount = 1;
          errLine.textContent = `JSON hatası: ${e.message}`;
          errLine.classList.remove('hidden');
        }
        updateSaveDisabled();
      });

      card.append(info, errLine, ta);
      return card;
    }

    /* ---------- GÖRÜNÜMÜ ÇİZ ---------- */
    function renderBody() {
      bodyEl.innerHTML = '';
      invalidFieldsSet.clear();
      invalidJsonCount = 0;
      updateSaveDisabled();

      if (jsonMode) {
        bodyEl.appendChild(renderRawJsonEditor());
      } else if (schema.kind === 'list') {
        bodyEl.appendChild(renderListEditor(currentData, schema, markDirty));
      } else {
        bodyEl.appendChild(renderObjectEditor(currentData, schema));
      }
    }

    if (jsonToggleInput) {
      jsonToggleInput.addEventListener('change', () => {
        if (jsonMode && invalidJsonCount > 0) {
          jsonToggleInput.checked = true;
          api.setStatusMsg(msgEl, 'Form görünümüne dönmeden önce JSON hatasını düzelt.', 'error');
          return;
        }
        api.setStatusMsg(msgEl, '');
        jsonMode = jsonToggleInput.checked;
        if (!jsonMode) {
          if (schema.kind === 'list' && !Array.isArray(currentData)) currentData = [];
          if (schema.kind === 'object' && (!currentData || typeof currentData !== 'object' || Array.isArray(currentData))) currentData = {};
        }
        renderBody();
      });
    }

    /* ---------- KAYDET ---------- */
    saveBtn.addEventListener('click', async () => {
      api.setStatusMsg(msgEl, '');
      if (invalidJsonCount > 0 || invalidFieldsSet.size > 0) {
        api.setStatusMsg(msgEl, 'Lütfen formdaki hataları düzelt.', 'error');
        return;
      }

      if (!jsonMode) {
        if (schema.kind === 'list') {
          if (typeof schema.sort === 'function') currentData.sort(schema.sort);
          for (let i = 0; i < currentData.length; i++) {
            const err = validateByFields(currentData[i], schema.fields, `#${i + 1}`);
            if (err) {
              api.setStatusMsg(msgEl, err, 'error');
              return;
            }
          }
        } else if (schema.kind === 'object') {
          const err = validateByFields(currentData, schema.fields, '');
          if (err) {
            api.setStatusMsg(msgEl, err, 'error');
            return;
          }
        }
      }

      if (key === 'games' && Array.isArray(currentData)) window.assignGameIds(currentData);

      saveBtn.disabled = true;
      const origLabel = saveBtn.textContent;
      saveBtn.textContent = 'Kaydediliyor...';

      try {
        if (recordId) {
          await api.pb.collection('content').update(recordId, { data: currentData });
        } else {
          const created = await api.pb.collection('content').create({ key, data: currentData });
          recordId = created.id;
        }
        clearDirty();
        if (typeof api.loadContentFromServer === 'function') {
          await api.loadContentFromServer();
        }
        if (!jsonMode && schema.kind === 'list' && typeof schema.sort === 'function') {
          renderBody();
        }
        api.setStatusMsg(msgEl, 'Kaydedildi.', 'success');
      } catch (err) {
        api.setStatusMsg(msgEl, api.formatError(err, 'İçerik kaydedilemedi.'), 'error');
      } finally {
        saveBtn.textContent = origLabel;
        updateSaveDisabled();
      }
    });

    renderBody();
  }

  window.renderContentEditor = renderContentEditor;
  window.hasUnsavedAdminContent = () => activeDirty;
  window.clearUnsavedAdminContent = () => { activeDirty = false; };
})();
