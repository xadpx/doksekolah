/* Dokumentasi Kondisi Sekolah - logika frontend (vanilla JS) */
(() => {
  'use strict';

  const CFG = window.APP_CONFIG;
  const $ = (id) => document.getElementById(id);
  const els = {};
  [
    'schoolName','category','hint','camMode','landscape','btnCamera','btnGallery','inputCapture','inputGallery','petugas','layout',
    'count','btnClear','grid','empty','btnPreview','btnSave','barNote',
    'camera','camVideo','camFlash','camCat','camCount','camLast','camShutter','camDone',
    'viewerDlg','viewerImg','viewerClose',
    'previewDlg','previewTitle','previewMeta','previewPages','previewOpen','previewBack','previewSave',
    'busyDlg','busyText','resultDlg','resultTitle','resultMsg','resultActions',
    'toast','toastText','toastAction'
  ].forEach((id) => { els[id] = $(id); });

  const state = {
    category: '',
    photos: [],       // {id, dataUrl, w, h, caption}
    petugas: '',
    layout: 2,
    landscape: true,  // putar otomatis foto potret menjadi landscape
    camMode: 'live',  // 'live' = kamera dalam aplikasi, 'native' = kamera bawaan HP
    pdf: null,        // {blob, url, name, pages, size, rendered}
    busy: false,
    saved: false
  };

  /* ------------------------------ Util ------------------------------ */
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const pad = (n) => String(n).padStart(2, '0');
  const tick = () => new Promise((r) => setTimeout(r, 40));
  const fit = (w, h, max) => { const s = Math.min(1, max / Math.max(w, h)); return { w: Math.round(w * s), h: Math.round(h * s) }; };
  const formatBytes = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

  function stamp(d = new Date()) {
    return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}-${pad(d.getMinutes())}` };
  }

  /* --------------------- Penyimpanan draf (IndexedDB) --------------------- */
  const DB = {
    open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('dokumentasi-sekolah', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    },
    async get(k) {
      const db = await this.open();
      return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    },
    async set(k, v) {
      const db = await this.open();
      return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
    },
    async del(k) {
      const db = await this.open();
      return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; t.onerror = () => rej(t.error); });
    }
  };

  let persistTimer;
  function persist() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      if (!state.photos.length) { DB.del('draft').catch(() => {}); return; }
      DB.set('draft', { category: state.category, photos: state.photos }).catch(() => {});
    }, 400);
  }

  function savePrefs() {
    try { localStorage.setItem('dok.prefs', JSON.stringify({ petugas: state.petugas, layout: state.layout, camMode: state.camMode, landscape: state.landscape })); } catch (_) {}
  }

  /* ------------------------------ UI umum ------------------------------ */
  let toastTimer;
  function hideToast() { els.toast.hidden = true; }
  function toast(msg, action) {
    els.toastText.textContent = msg;
    els.toastAction.hidden = !action;
    if (action) {
      els.toastAction.textContent = action.label;
      els.toastAction.onclick = () => { hideToast(); action.fn(); };
    }
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6000 : 3500);
  }

  function showBusy(text) {
    state.busy = true;
    els.busyText.textContent = text;
    if (!els.busyDlg.open) els.busyDlg.showModal();
    updateUI();
  }
  function hideBusy() {
    state.busy = false;
    if (els.busyDlg.open) els.busyDlg.close();
    updateUI();
  }
  els.busyDlg.addEventListener('cancel', (e) => e.preventDefault());

  function showResult({ type, title, message, link, linkText, buttons }) {
    els.resultDlg.dataset.type = type;
    els.resultTitle.textContent = title;
    els.resultMsg.textContent = message;
    els.resultActions.replaceChildren();
    if (link) {
      const a = document.createElement('a');
      a.href = link; a.target = '_blank'; a.rel = 'noopener';
      a.className = 'btn btn-primary'; a.textContent = linkText || 'Buka';
      els.resultActions.append(a);
    }
    (buttons || [{ text: 'Tutup' }]).forEach((b) => {
      const bt = document.createElement('button');
      bt.type = 'button';
      bt.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-ghost');
      bt.textContent = b.text;
      bt.onclick = () => { els.resultDlg.close(); if (b.onClick) b.onClick(); };
      els.resultActions.append(bt);
    });
    els.resultDlg.showModal();
  }

  function updateUI() {
    const n = state.photos.length;
    const hasCat = !!state.category;
    els.count.textContent = n;
    els.btnCamera.disabled = !hasCat || state.busy;
    els.btnGallery.disabled = !hasCat || state.busy;
    els.hint.textContent = hasCat ? '' : 'Pilih kategori terlebih dahulu.';
    els.btnPreview.disabled = !(hasCat && n > 0) || state.busy;
    els.btnSave.disabled = !state.pdf || state.busy;
    els.empty.hidden = n > 0;
    els.btnClear.hidden = n === 0;
    els.barNote.textContent =
      n === 0 ? '' :
      state.saved ? 'Sudah tersimpan di Google Drive.' :
      state.pdf ? `PDF siap: ${state.pdf.pages} halaman, ${formatBytes(state.pdf.size)}. Periksa lalu simpan.` :
      'Tekan PREVIEW PDF untuk memeriksa hasil sebelum menyimpan.';
  }

  function invalidatePdf() {
    if (state.pdf) { URL.revokeObjectURL(state.pdf.url); state.pdf = null; }
    state.saved = false;
  }
  function changed() { invalidatePdf(); updateUI(); persist(); }

  /* ------------------------------ Foto ------------------------------ */
  function rotateCanvas90(c) {
    const r = document.createElement('canvas');
    r.width = c.height; r.height = c.width;
    const ctx = r.getContext('2d');
    ctx.translate(r.width, 0);
    ctx.rotate(Math.PI / 2); // 90 derajat searah jarum jam
    ctx.drawImage(c, 0, 0);
    return r;
  }

  function addPhoto(p) {
    state.photos.push({ id: uid(), caption: '', ...p });
    invalidatePdf();
    persist();
  }

  function removePhoto(id) {
    const idx = state.photos.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const [removed] = state.photos.splice(idx, 1);
    changed();
    renderGrid();
    toast('Foto dihapus.', {
      label: 'Urungkan',
      fn: () => { state.photos.splice(Math.min(idx, state.photos.length), 0, removed); changed(); renderGrid(); }
    });
  }

  function loadDataUrl(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Foto tidak bisa dibaca.'));
      img.src = url;
    });
  }

  async function rotatePhoto(id) {
    const p = state.photos.find((x) => x.id === id);
    if (!p) return;
    try {
      const img = await loadDataUrl(p.dataUrl);
      const c = document.createElement('canvas');
      c.width = p.h; c.height = p.w;
      const ctx = c.getContext('2d');
      ctx.translate(c.width, 0);
      ctx.rotate(Math.PI / 2); // putar 90 derajat searah jarum jam
      ctx.drawImage(img, 0, 0);
      p.dataUrl = c.toDataURL('image/jpeg', 0.85);
      const t = p.w; p.w = p.h; p.h = t;
      changed();
      renderGrid();
    } catch (err) {
      toast(err.message);
    }
  }

  function openViewer(p) {
    els.viewerImg.src = p.dataUrl;
    els.viewerDlg.showModal();
  }

  function renderGrid() {
    const frag = document.createDocumentFragment();
    state.photos.forEach((p, i) => {
      const li = document.createElement('li');
      li.className = 'photo';

      const wrap = document.createElement('div');
      wrap.className = 'thumb';

      const open = document.createElement('button');
      open.type = 'button'; open.className = 'thumb-open';
      open.setAttribute('aria-label', `Perbesar foto ${i + 1}`);
      const img = document.createElement('img');
      img.src = p.dataUrl; img.alt = `Foto ${i + 1}`;
      open.append(img);
      open.onclick = () => openViewer(p);

      const badge = document.createElement('span');
      badge.className = 'badge'; badge.textContent = i + 1;

      const del = document.createElement('button');
      del.type = 'button'; del.className = 'del'; del.textContent = '×';
      del.setAttribute('aria-label', `Hapus foto ${i + 1}`);
      del.onclick = () => removePhoto(p.id);

      const rot = document.createElement('button');
      rot.type = 'button'; rot.className = 'rot'; rot.textContent = '↻';
      rot.setAttribute('aria-label', `Putar foto ${i + 1}`);
      rot.onclick = () => rotatePhoto(p.id);

      wrap.append(open, badge, del, rot);

      const cap = document.createElement('input');
      cap.type = 'text'; cap.maxLength = 80; cap.value = p.caption || '';
      cap.placeholder = 'Keterangan (opsional)';
      cap.setAttribute('aria-label', `Keterangan foto ${i + 1}`);
      cap.oninput = () => { p.caption = cap.value; changed(); };

      li.append(wrap, cap);
      frag.append(li);
    });
    els.grid.replaceChildren(frag);
    updateUI();
  }

  async function decode(file) {
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) { /* fallback */ }
    }
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(u); res(img); };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Gambar tidak bisa dibaca.')); };
      img.src = u;
    });
  }

  async function fileToPhoto(file) {
    const src = await decode(file);
    const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
    const { w, h } = fit(w0, h0, CFG.IMAGE.maxSide);
    let c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    if (state.landscape && c.height > c.width) c = rotateCanvas90(c);
    return { dataUrl: c.toDataURL('image/jpeg', CFG.IMAGE.quality), w: c.width, h: c.height };
  }

  async function handleFiles(input) {
    const files = [...input.files];
    input.value = '';
    if (!files.length) return;
    showBusy(`Memproses ${files.length} foto…`);
    await tick();
    let failed = 0;
    for (const f of files) {
      try { addPhoto(await fileToPhoto(f)); } catch (_) { failed++; }
    }
    hideBusy();
    renderGrid();
    if (failed) toast(`${failed} foto gagal diproses.`);
  }

  /* ------------------------------ Kamera ------------------------------ */
  const cam = { stream: null, count: 0 };

  async function openCamera() {
    if (!state.category) return;
    if (state.camMode === 'native' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return els.inputCapture.click();
    try {
      cam.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
        audio: false
      });
    } catch (_) {
      toast('Kamera langsung tidak tersedia, memakai kamera bawaan HP.');
      return els.inputCapture.click();
    }
    els.camVideo.srcObject = cam.stream;
    try { await els.camVideo.play(); } catch (_) {}
    cam.count = 0;
    els.camCat.textContent = state.category;
    els.camLast.hidden = true;
    els.camCount.textContent = '0 foto';
    els.camera.hidden = false;
    document.body.classList.add('no-scroll');
  }

  function closeCamera() {
    if (cam.stream) cam.stream.getTracks().forEach((t) => t.stop());
    cam.stream = null;
    els.camVideo.srcObject = null;
    els.camera.hidden = true;
    document.body.classList.remove('no-scroll');
    renderGrid();
  }

  function snap() {
    const v = els.camVideo;
    if (!v.videoWidth) return;
    const { w, h } = fit(v.videoWidth, v.videoHeight, CFG.IMAGE.maxSide);
    let c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(v, 0, 0, w, h);
    if (state.landscape && c.height > c.width) c = rotateCanvas90(c);
    const dataUrl = c.toDataURL('image/jpeg', CFG.IMAGE.quality);
    addPhoto({ dataUrl, w: c.width, h: c.height });
    cam.count++;
    els.camCount.textContent = `${cam.count} foto`;
    els.camLast.src = dataUrl; els.camLast.hidden = false;
    els.camFlash.classList.remove('on'); void els.camFlash.offsetWidth; els.camFlash.classList.add('on');
    if (navigator.vibrate) navigator.vibrate(30);
  }

  /* ------------------------------ PDF ------------------------------ */
  function buildPdf() {
    if (!window.jspdf) throw new Error('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

    const PW = 210, PH = 297, M = 12, GAP = 6, CAPH = 10;
    const area = { x: M, y: 33, w: PW - 2 * M, h: 284 - 33 };
    const perPage = state.layout === 4 ? 4 : 2;
    const cols = perPage === 4 ? 2 : 1, rows = 2;
    const cellW = (area.w - GAP * (cols - 1)) / cols;
    const cellH = (area.h - GAP * (rows - 1)) / rows;
    const boxH = cellH - CAPH;

    const photos = state.photos;
    const pages = Math.ceil(photos.length / perPage);
    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) +
                    ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());

    for (let pg = 0; pg < pages; pg++) {
      if (pg > 0) doc.addPage();

      // Kop halaman
      doc.setTextColor(23, 33, 43);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
      doc.text(doc.splitTextToSize(state.category, PW - 2 * M)[0], M, 18);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(91, 103, 115);
      const sub = [CFG.SCHOOL_NAME, dateStr, state.petugas ? 'Petugas: ' + state.petugas : ''].filter(Boolean).join('  |  ');
      doc.text(doc.splitTextToSize(sub, PW - 2 * M)[0], M, 24);
      doc.setDrawColor(14, 107, 94); doc.setLineWidth(0.5); doc.line(M, 28, PW - M, 28);

      // Kaki halaman
      doc.setFontSize(8);
      doc.text(`${photos.length} foto`, M, 291);
      doc.text(`Halaman ${pg + 1} dari ${pages}`, PW - M, 291, { align: 'right' });

      // Foto
      for (let k = 0; k < perPage; k++) {
        const i = pg * perPage + k;
        if (i >= photos.length) break;
        const p = photos[i];
        const col = k % cols, row = Math.floor(k / cols);
        const cx = area.x + col * (cellW + GAP);
        const cy = area.y + row * (cellH + GAP);

        const s = Math.min(cellW / p.w, boxH / p.h);
        const iw = p.w * s, ih = p.h * s;
        const ix = cx + (cellW - iw) / 2, iy = cy + (boxH - ih) / 2;
        doc.addImage(p.dataUrl, 'JPEG', ix, iy, iw, ih, undefined, 'FAST');
        doc.setDrawColor(190, 197, 203); doc.setLineWidth(0.2); doc.rect(ix, iy, iw, ih);

        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(23, 33, 43);
        const label = `Foto ${i + 1}` + (p.caption ? ' - ' + p.caption : '');
        const lines = doc.splitTextToSize(label, cellW).slice(0, 2);
        doc.text(lines, cx, cy + boxH + 5);
      }
    }

    const t = stamp(now);
    const name = `${state.category.replace(/[\\/:*?"<>|]/g, '-')}_${t.date}_${t.time}.pdf`;
    const blob = doc.output('blob');
    return { blob, url: URL.createObjectURL(blob), name, pages, size: blob.size, rendered: false };
  }

  let pdfJsPromise;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve();
    if (!pdfJsPromise) {
      const base = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
      pdfJsPromise = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = base + 'pdf.min.js';
        s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; res(); };
        s.onerror = () => { pdfJsPromise = null; rej(new Error('pdf.js gagal dimuat')); };
        document.head.append(s);
      });
    }
    return pdfJsPromise;
  }

  async function renderPdfPages(pdfState) {
    const box = els.previewPages;
    try {
      await loadPdfJs();
      const buf = await pdfState.blob.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
      const width = box.clientWidth - 28;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const frag = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: (width / base.width) * dpr });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        frag.push(c);
        if (i === 1) box.replaceChildren(c); else box.append(c);
      }
      pdfState.rendered = true;
    } catch (_) {
      const p = document.createElement('p');
      p.className = 'note';
      p.textContent = 'Preview halaman tidak dapat ditampilkan di sini. Tekan "Buka PDF" di kanan atas untuk memeriksa hasilnya.';
      box.replaceChildren(p);
    }
  }

  function openPreviewDialog() {
    const p = state.pdf;
    els.previewTitle.textContent = state.category;
    els.previewMeta.textContent = `${p.pages} halaman | ${state.photos.length} foto | ${formatBytes(p.size)}`;
    els.previewOpen.href = p.url;
    els.previewOpen.setAttribute('download', p.name);
    if (!p.rendered) {
      const note = document.createElement('p');
      note.className = 'note'; note.textContent = 'Menyiapkan preview…';
      els.previewPages.replaceChildren(note);
    }
    els.previewDlg.showModal();
    if (!p.rendered) renderPdfPages(p);
  }

  async function showPreview() {
    if (!state.pdf) {
      showBusy('Menyusun PDF…');
      await tick();
      try {
        state.pdf = buildPdf();
      } catch (err) {
        hideBusy();
        return showResult({ type: 'error', title: 'PDF gagal dibuat', message: err.message });
      }
      hideBusy();
      if (state.pdf.size > CFG.PDF_WARN_MB * 1048576) {
        toast(`PDF besar (${formatBytes(state.pdf.size)}). Pertimbangkan membagi menjadi beberapa dokumen.`);
      }
    }
    openPreviewDialog();
  }

  /* ------------------------------ Simpan ke Drive ------------------------------ */
  function blobToBase64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1]);
      r.onerror = () => rej(new Error('Gagal membaca file PDF.'));
      r.readAsDataURL(blob);
    });
  }

  async function saveToDrive() {
    if (!state.pdf || state.busy) return;
    if (!CFG.APPS_SCRIPT_URL || CFG.APPS_SCRIPT_URL.includes('PASTE_')) {
      return showResult({ type: 'error', title: 'Backend belum diatur', message: 'Isi APPS_SCRIPT_URL di js/config.js dengan URL Web App Google Apps Script.' });
    }
    if (!navigator.onLine) {
      return showResult({ type: 'error', title: 'Tidak ada internet', message: 'Sambungkan HP ke internet, lalu coba lagi. Foto Anda tidak hilang.',
        buttons: [{ text: 'Coba lagi', primary: true, onClick: saveToDrive }, { text: 'Tutup' }] });
    }

    const pdf = state.pdf;
    showBusy(`Mengunggah PDF (${formatBytes(pdf.size)}) ke Google Drive…`);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 180000);
    try {
      const data = await blobToBase64(pdf.blob);
      const body = JSON.stringify({
        token: CFG.API_TOKEN,
        category: state.category,
        fileName: pdf.name,
        mimeType: 'application/pdf',
        photoCount: state.photos.length,
        petugas: state.petugas,
        data
      });
      // text/plain = "simple request", tidak memicu preflight CORS yang tidak didukung Apps Script
      const res = await fetch(CFG.APPS_SCRIPT_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body, signal: ctrl.signal, redirect: 'follow'
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Server menolak permintaan.');

      state.saved = true;
      hideBusy();
      updateUI();
      showResult({
        type: 'success', title: 'Tersimpan di Google Drive',
        message: `Folder: ${json.folderName}\nFile: ${json.fileName}\nUkuran: ${formatBytes(json.size)}`,
        link: json.fileUrl, linkText: 'Buka file di Drive',
        buttons: [{ text: 'Dokumentasi baru', primary: false, onClick: resetAll }, { text: 'Tutup' }]
      });
    } catch (err) {
      hideBusy();
      let msg = err.message;
      if (err.name === 'AbortError') msg = 'Waktu habis. Koneksi terlalu lambat untuk ukuran PDF ini.';
      else if (err instanceof TypeError) msg = 'Tidak dapat menghubungi server. Periksa internet, URL Apps Script, dan pastikan akses deployment "Siapa saja".';
      showResult({
        type: 'error', title: 'Gagal menyimpan', message: msg + '\n\nFoto Anda masih aman di aplikasi.',
        buttons: [{ text: 'Coba lagi', primary: true, onClick: saveToDrive }, { text: 'Tutup' }]
      });
    } finally {
      clearTimeout(timer);
    }
  }

  function resetAll() {
    invalidatePdf();
    state.photos = [];
    state.category = '';
    els.category.value = '';
    DB.del('draft').catch(() => {});
    renderGrid();
    window.scrollTo({ top: 0 });
  }

  /* ------------------------------ Inisialisasi ------------------------------ */
  async function init() {
    els.schoolName.textContent = CFG.SCHOOL_NAME;

    const ph = new Option('Pilih kategori…', '', true, true);
    ph.disabled = true;
    els.category.append(ph);
    CFG.CATEGORIES.forEach((c) => els.category.append(new Option(c, c)));

    try {
      const prefs = JSON.parse(localStorage.getItem('dok.prefs') || '{}');
      state.petugas = prefs.petugas || '';
      state.layout = prefs.layout === 4 ? 4 : 2;
      state.camMode = prefs.camMode === 'native' ? 'native' : 'live';
      state.landscape = prefs.landscape !== false;
    } catch (_) {}
    els.camMode.value = state.camMode;
    els.landscape.checked = state.landscape;
    els.petugas.value = state.petugas;
    els.layout.value = String(state.layout);

    // Pulihkan draf (mis. jika halaman dimuat ulang saat kamera bawaan dibuka)
    try {
      const draft = await DB.get('draft');
      if (draft && Array.isArray(draft.photos) && draft.photos.length) {
        state.photos = draft.photos;
        if (CFG.CATEGORIES.includes(draft.category)) { state.category = draft.category; els.category.value = draft.category; }
        toast(`Draf dipulihkan: ${state.photos.length} foto.`);
      }
    } catch (_) {}

    els.category.addEventListener('change', () => {
      const v = els.category.value;
      state.category = CFG.CATEGORIES.includes(v) ? v : '';
      changed();
    });
    els.petugas.addEventListener('input', () => { state.petugas = els.petugas.value.trim(); savePrefs(); invalidatePdf(); updateUI(); });
    els.layout.addEventListener('change', () => { state.layout = Number(els.layout.value) === 4 ? 4 : 2; savePrefs(); invalidatePdf(); updateUI(); });

    els.landscape.addEventListener('change', () => { state.landscape = els.landscape.checked; savePrefs(); });
    els.camMode.addEventListener('change', () => { state.camMode = els.camMode.value === 'native' ? 'native' : 'live'; savePrefs(); });
    els.btnCamera.addEventListener('click', openCamera);
    els.btnGallery.addEventListener('click', () => els.inputGallery.click());
    els.inputCapture.addEventListener('change', () => handleFiles(els.inputCapture));
    els.inputGallery.addEventListener('change', () => handleFiles(els.inputGallery));
    els.camShutter.addEventListener('click', snap);
    els.camDone.addEventListener('click', closeCamera);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !els.camera.hidden) closeCamera(); });

    els.btnClear.addEventListener('click', () => {
      if (confirm(`Hapus semua ${state.photos.length} foto?`)) { state.photos = []; changed(); renderGrid(); }
    });
    els.btnPreview.addEventListener('click', showPreview);
    els.btnSave.addEventListener('click', saveToDrive);
    els.previewBack.addEventListener('click', () => els.previewDlg.close());
    els.previewSave.addEventListener('click', () => { els.previewDlg.close(); saveToDrive(); });
    els.viewerClose.addEventListener('click', () => els.viewerDlg.close());

    window.addEventListener('beforeunload', (e) => {
      if (state.photos.length && !state.saved) { e.preventDefault(); e.returnValue = ''; }
    });

    renderGrid();
  }

  init();
})();
