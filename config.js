/* =====================================================================
   KONFIGURASI TERPUSAT
   Semua pengaturan yang sering diubah ada di file ini.
   ===================================================================== */
window.APP_CONFIG = {
  // URL Web App dari Google Apps Script (berakhiran /exec).
  // Didapat setelah Deploy > New deployment > Web app.
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbypFyhX5ahe7Y7UTR6eulpEbiTmlkXJV1saWdq_Egin1Uj8fwj43UsZNXYCGJcbcYPkCQ/exec",

  // Harus SAMA PERSIS dengan Script Property API_TOKEN di Apps Script.
  // Catatan: token ini terlihat di kode frontend, jadi fungsinya hanya
  // mencegah akses iseng, bukan pengamanan tingkat tinggi.
  API_TOKEN: "Bali321",

  SCHOOL_NAME: "SDN 6 Tejakula",

  // Daftar kategori. Urutan = urutan di dropdown.
  // Jika diubah, ubah juga array CATEGORIES di backend/Code.gs.
  CATEGORIES: [
    "Bangunan 1",
    "Bangunan 2",
    "Bangunan 3",
    "Tempat Ibadah",
    "Lapangan",
    "Perpustakaan",
    "Gudang",
    "Kamar Mandi/WC Guru Perempuan",
    "Kamar Mandi/WC Siswa Laki-Laki",
    "Kamar Mandi/WC Siswa Perempuan",
    "Ruang Guru",
    "Ruang Ibadah",
    "Ruang Kepala Sekolah",
    "Ruang Perpustakaan",
    "Ruang Kelas 1",
    "Ruang Kelas 2",
    "Ruang Kelas 3",
    "Ruang Kelas 4",
    "Ruang Kelas 5",
    "Ruang Kelas 6",
    "Ruang UKS"
  ],

  // Kompresi foto saat diambil. Sisi terpanjang 1600 px & kualitas 0.78
  // biasanya menghasilkan 200-400 KB per foto dan masih tajam di A4.
  IMAGE: { maxSide: 1600, quality: 0.78 },

  // Peringatan jika PDF lebih besar dari ini (MB). Batas keras backend: 40 MB.
  PDF_WARN_MB: 25
};
