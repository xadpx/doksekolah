/**
 * BACKEND DOKUMENTASI SEKOLAH (Google Apps Script)
 *
 * Tugas: menerima PDF dari frontend, memvalidasi, lalu menyimpannya ke
 *   Google Drive > DOKUMENTASI SEKOLAH > [Kategori] > file.pdf
 *
 * Sebelum dipakai:
 *  1. Project Settings > Script properties > tambah API_TOKEN (sama dengan config.js)
 *  2. Jalankan fungsi initFolders() sekali (untuk memberi izin & membuat folder)
 *  3. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone)
 */

const ROOT_FOLDER_NAME = 'DOKUMENTASI SEKOLAH';
const MAX_PDF_BYTES = 40 * 1024 * 1024; // 40 MB

// HARUS sama dengan CATEGORIES di js/config.js
const CATEGORIES = [
  'Bangunan 1',
  'Bangunan 2',
  'Bangunan 3',
  'Tempat Ibadah',
  'Lapangan',
  'Perpustakaan',
  'Gudang',
  'Kamar Mandi/WC Guru Perempuan',
  'Kamar Mandi/WC Siswa Laki-Laki',
  'Kamar Mandi/WC Siswa Perempuan',
  'Ruang Guru',
  'Ruang Ibadah',
  'Ruang Kepala Sekolah',
  'Ruang Perpustakaan',
  'Ruang Kelas 1',
  'Ruang Kelas 2',
  'Ruang Kelas 3',
  'Ruang Kelas 4',
  'Ruang Kelas 5',
  'Ruang Kelas 6',
  'Ruang UKS'
];

/** Cek status layanan: buka URL /exec di browser. */
function doGet() {
  return json_({
    ok: true,
    service: 'Dokumentasi Sekolah',
    rootFolder: ROOT_FOLDER_NAME,
    categories: CATEGORIES.length
  });
}

/** Menerima PDF. Body JSON dikirim sebagai text/plain agar tidak kena preflight CORS. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const req = parseRequest_(e);
    authorize_(req.token);
    const category = validateCategory_(req.category);
    const bytes = decodePdf_(req.data);
    const baseName = safeFileName_(req.fileName, category);

    lock.waitLock(30000); // cegah folder ganda jika dua permintaan bersamaan
    const root = getRootFolder_();
    const folder = getOrCreateSubfolder_(root, category);
    const finalName = uniqueName_(folder, baseName);

    const file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', finalName));
    const note = [
      'Kategori: ' + category,
      'Jumlah foto: ' + (Number(req.photoCount) || '-'),
      'Petugas: ' + String(req.petugas || '-').slice(0, 60),
      'Diunggah: ' + new Date().toISOString()
    ].join('\n');
    file.setDescription(note);

    return json_({
      ok: true,
      fileId: file.getId(),
      fileName: finalName,
      fileUrl: file.getUrl(),
      folderName: category,
      folderUrl: folder.getUrl(),
      size: bytes.length
    });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** Jalankan SEKALI dari editor: memberi izin Drive dan membuat semua folder. */
function initFolders() {
  const root = getRootFolder_();
  CATEGORIES.forEach(function (c) { getOrCreateSubfolder_(root, c); });
  Logger.log('Folder utama: ' + root.getUrl());
  Logger.log('Jumlah folder kategori: ' + CATEGORIES.length);
}

/* ----------------------------- Helper ----------------------------- */

function parseRequest_(e) {
  if (!e || !e.postData || !e.postData.contents) throw new Error('Permintaan kosong.');
  try {
    return JSON.parse(e.postData.contents);
  } catch (_) {
    throw new Error('Format permintaan tidak valid.');
  }
}

function authorize_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  if (!expected) throw new Error('Server belum dikonfigurasi: Script property API_TOKEN belum diisi.');
  if (!token || token !== expected) throw new Error('Token tidak valid. Periksa API_TOKEN di config.js.');
}

function validateCategory_(category) {
  if (typeof category !== 'string' || CATEGORIES.indexOf(category) === -1) {
    throw new Error('Kategori tidak dikenal: ' + String(category).slice(0, 60));
  }
  return category;
}

function decodePdf_(b64) {
  if (typeof b64 !== 'string' || b64.length < 100) throw new Error('Data PDF kosong.');
  const bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAX_PDF_BYTES) {
    throw new Error('PDF terlalu besar (' + Math.round(bytes.length / 1048576) + ' MB). Maksimal 40 MB. Kurangi jumlah foto.');
  }
  // Header PDF: %PDF
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    throw new Error('File bukan PDF yang valid.');
  }
  return bytes;
}

function safeFileName_(name, category) {
  let n = String(name || '').replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 150);
  if (!n) n = category.replace(/\//g, '-') + '_' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd_HH-mm');
  if (!/\.pdf$/i.test(n)) n += '.pdf';
  return n;
}

function uniqueName_(folder, name) {
  if (!folder.getFilesByName(name).hasNext()) return name;
  const base = name.replace(/\.pdf$/i, '');
  for (let i = 2; i < 1000; i++) {
    const candidate = base + ' (' + i + ').pdf';
    if (!folder.getFilesByName(candidate).hasNext()) return candidate;
  }
  return base + ' (' + Date.now() + ').pdf';
}

function getRootFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('ROOT_FOLDER_ID');
  if (savedId) {
    try {
      const f = DriveApp.getFolderById(savedId);
      if (!f.isTrashed()) return f;
    } catch (_) { /* folder hilang, cari/buat ulang */ }
  }
  const found = DriveApp.getRootFolder().getFoldersByName(ROOT_FOLDER_NAME);
  const root = found.hasNext() ? found.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
  props.setProperty('ROOT_FOLDER_ID', root.getId());
  return root;
}

function getOrCreateSubfolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
