# Dokumentasi Kondisi Sekolah

Foto kamera HP → kelompokkan per kategori → PDF otomatis → simpan ke Google Drive.

```
dokumentasi-sekolah/
├── index.html          Antarmuka (GitHub Pages)
├── css/style.css
├── js/config.js        ← KONFIGURASI TERPUSAT (URL backend, token, kategori)
├── js/app.js           Kamera, foto sementara, PDF (jsPDF), kirim ke backend
└── backend/
    ├── Code.gs         Google Apps Script
    └── appsscript.json Manifest (opsional)
```

## A. Pasang backend (Google Apps Script)

1. Buka https://script.google.com → **New project**. Beri nama "Dokumentasi Sekolah".
2. Hapus isi `Code.gs`, tempel seluruh isi `backend/Code.gs`.
3. (Opsional) Project Settings → centang *Show "appsscript.json" manifest file*, lalu tempel isi `backend/appsscript.json`.
4. **Project Settings → Script properties → Add script property**
   - Property: `API_TOKEN`
   - Value: kata sandi acak panjang buatan Anda (contoh: `sk-Bali-7f3a9c2e41`).
5. Pilih fungsi **`initFolders`** di menu atas → **Run**. Setujui izin Google Drive.
   (Muncul peringatan "app isn't verified": *Advanced → Go to ... (unsafe)* — ini aman, skrip milik Anda sendiri.)
   Folder `DOKUMENTASI SEKOLAH` beserta 21 subfolder akan muncul di Drive Anda.
6. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, lalu salin **Web app URL** (berakhiran `/exec`).
7. Tes: buka URL itu di browser. Harus tampil `{"ok":true,"service":"Dokumentasi Sekolah",...}`.

> Setiap kali mengubah `Code.gs`, lakukan **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. URL tetap sama.

## B. Pasang frontend (GitHub Pages)

1. Edit `js/config.js`:
   - `APPS_SCRIPT_URL` → URL dari langkah A.6
   - `API_TOKEN` → sama persis dengan Script property
   - `SCHOOL_NAME` → nama sekolah (tercetak di PDF)
2. Buat repository GitHub, lalu dari VS Code:
   ```
   git init
   git add .
   git commit -m "Aplikasi dokumentasi sekolah"
   git branch -M main
   git remote add origin https://github.com/USERNAME/dokumentasi-sekolah.git
   git push -u origin main
   ```
3. Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch `main` / `(root)` → Save.
4. Tunggu 1-2 menit, buka `https://USERNAME.github.io/dokumentasi-sekolah/` di HP.
   Tambahkan ke layar utama lewat menu browser agar mudah dibuka.

## Cara memakai

1. Pilih kategori → tombol **AMBIL FOTO** aktif.
2. Kamera belakang terbuka. Tekan tombol bulat putih untuk setiap foto, lalu **Selesai**.
   (Jika kamera langsung tidak bisa dibuka, aplikasi otomatis memakai kamera bawaan HP; tekan AMBIL FOTO lagi untuk tiap foto.)
3. Periksa foto di daftar. Ketuk untuk memperbesar, tekan **×** untuk menghapus (ada tombol Urungkan). Isi keterangan jika perlu.
4. **PREVIEW PDF** → periksa semua halaman.
5. **SIMPAN KE GOOGLE DRIVE**. Foto tidak pernah diunggah sebelum langkah ini.

Foto yang belum disimpan tersimpan sebagai draf di HP (IndexedDB), sehingga tidak hilang jika halaman termuat ulang.

## Mengubah kategori

Ubah array `CATEGORIES` di **dua tempat** dengan isi sama persis: `js/config.js` dan `backend/Code.gs`.
Backend menolak kategori yang tidak ada di daftarnya. Setelah mengubah `Code.gs`, deploy versi baru dan jalankan `initFolders` bila ingin folder baru langsung dibuat (jika tidak, folder dibuat otomatis saat PDF pertama disimpan).

## Pemecahan masalah

| Gejala | Penyebab / solusi |
|---|---|
| "Tidak dapat menghubungi server" | URL salah, atau deployment belum "Anyone", atau belum deploy versi baru setelah edit. |
| "Token tidak valid" | `API_TOKEN` di config.js ≠ Script property. |
| "Kategori tidak dikenal" | Daftar kategori frontend dan backend tidak sama. |
| Kamera tidak terbuka | Izinkan akses kamera di browser; situs harus `https://` (GitHub Pages sudah https). |
| Preview kosong | Gunakan tombol **Buka PDF** di pojok kanan atas preview. |
| PDF terlalu besar | Pakai "4 foto per halaman", atau turunkan `IMAGE.maxSide` ke 1280 di config.js. |

## Catatan keamanan

`API_TOKEN` ikut terkirim ke browser sehingga bisa dilihat siapa pun yang membuka kode situs. Ini cukup untuk mencegah penyalahgunaan iseng, tetapi bukan autentikasi sungguhan. Backend hanya bisa menulis PDF ke folder kategori yang sudah ditentukan dan memeriksa header PDF serta ukuran file. Jika repo bersifat publik, jangan memakai token yang sama dengan sandi lain.
