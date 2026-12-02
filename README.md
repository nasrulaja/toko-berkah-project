# Toko Berkah — Sistem Stok & Transaksi

Repositori ini berisi **tiga versi aplikasi Toko Berkah** dalam satu tempat:
versi **Web** (prototipe stok & transaksi), versi **Desktop** (aplikasi kasir
native Windows), dan versi **Mobile/Android** — kode ketiganya ada di repo ini.
APK jadi juga tersedia di [`demo/android/`](demo/android/) — lihat
[bagian Mobile](#-versi-mobile-android).

## 📦 Daftar Platform

| Platform | Status | Teknologi | Lokasi |
|---|---|---|---|
| **Web** | ✅ Tersedia | HTML + CSS + JS (ES Module, `localStorage`) | root repo (`index.html`, `js/`, `css/`) |
| **Desktop** | ✅ Tersedia | C# WinForms (.NET 8) + SQLite | folder `Toko-Berkah-Dekstop/` |
| **Mobile (Android)** | ✅ Tersedia | Kotlin + XML (Android Views), offline data dummy | folder `TokoBerkah-Android-App/` |

**Semua paket siap pakai ada di satu tempat: [`demo/`](demo/) — APK Android, aplikasi Desktop (zip & folder), lengkap dengan petunjuk pasang.**

---

## 🖥️ Versi Desktop (Windows)

Aplikasi kasir native. **Full bahasa Indonesia** (Surel / Kata Sandi). Detail
lengkap ada di [`Toko-Berkah-Dekstop/README.md`](Toko-Berkah-Dekstop/README.md).

- **Teknologi:** C# WinForms (.NET 8) + SQLite (`Microsoft.Data.Sqlite`), ekspor laporan via ClosedXML
- **Fitur:** input barcode, keranjang, kembalian otomatis, struk, stok berkurang otomatis, kelola produk (hanya-baca untuk kasir), tutup kasir, laporan harian/bulanan + ekspor Excel

### Cara tercepat mencoba (tanpa build)

| Untuk | Ambil ini | Cara pakai |
|---|---|---|
| **Paling mudah** | [`Kasir-Demo.zip`](https://github.com/nasrulaja/toko-berkah-project/raw/main/demo/desktop/Kasir-Demo.zip) | Unduh, ekstrak, jalankan `Kasir.exe` |
| **Tanpa zip** | folder [`demo/desktop/Kasir/`](demo/desktop/Kasir/) | Unduh seluruh isi folder, lalu jalankan `Kasir.exe` |

> Wajib **diekstrak dulu**. Jangan jalankan `Kasir.exe` dari dalam ZIP: aplikasi tidak akan menemukan file pendampingnya dan langsung error.

Syarat: Windows 64-bit + [.NET 8 Runtime (Desktop)](https://dotnet.microsoft.com/download/dotnet/8.0).

Yang bisa dicoba: login kasir, cari barang lewat barcode, keranjang, bayar + kembalian, struk, laporan harian/bulanan (ekspor Excel), tutup kasir, dan **sinkron otomatis ke database web** (bilah status hijau di bawah jendela). Bila internet mati, transaksi tetap tersimpan dan terkirim sendiri saat online kembali.

### Login desktop
- Surel: `kasir@gmail.com`
- Kata sandi: `kasir123`

### Menjalankan (butuh .NET 8 SDK)
```bash
cd Toko-Berkah-Dekstop/Kasir
dotnet run
```

### Membuat .exe mandiri (tanpa perlu install .NET di PC tujuan)
```bash
cd Toko-Berkah-Dekstop/Kasir
dotnet publish -c Release -r win-x64 --self-contained true ^
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true
```

### Catatan penting desktop
- Database `kasir.db` dibuat otomatis **di samping `Kasir.exe`**. Backup file ini kalau data penting.
- Hapus `kasir.db` untuk reset ke data awal.
- Kata sandi disimpan ter-hash (PBKDF2-SHA256), bukan teks polos.

---

## 🌐 Versi Web

Prototipe web sesuai PRD (bagian Web 4.1). Fitur kasir/POS tidak disertakan karena
tidak ada di PRD; riwayat transaksi tetap ditampilkan sebagai data historis.

**Demo hosting:** https://nasrulaja.github.io/toko-berkah-project/
*(Perlu internet untuk Google Fonts dan animasi spring physics)*

### Menjalankan lokal
1. Clone atau download repo ini
2. Jalankan server statis di folder proyek, mis. `python3 -m http.server 8000` (atau `npx serve`)
3. Buka `http://localhost:8000` di browser (Chrome/Firefox/Edge terbaru)
4. Login dengan: `berkah@gmail.com` / `berkah123`

> Jangan membuka `index.html` langsung lewat `file://`: aplikasi memakai ES module (`type="module"`)
> yang diblokir browser untuk file lokal, sehingga halaman tampil kosong.

### Fitur web (v2.0)
- ✅ **Navigasi responsif** — Rail kaca mengambang di kiri laptop/desktop, bar menu liquid glass di bawah HP
- ✅ **Liquid Glass v2** — Full-app clear glassmorphism (`backdrop-filter blur 12-24px`)
- ✅ **Spring Physics** — Drag vertikal + lateral rubber banding
- ✅ **Polling Sync** — Indikator aktif kebal re-render `#app`
- ✅ **Mobile Responsive** — Bar menu bawah ramah sentuh dengan safe area dan state aktif
- ✅ **Hasil Tutup Buku** — Web menampilkan laporan hasil proses tutup buku desktop dalam mode hanya-baca; data saat ini masih contoh/dummy

### Login demo web
- Surel: `berkah@gmail.com`
- Kata sandi: `berkah123`

### Struktur kode web

> Setiap berkas diawali banner **PETA FILE** dan dibagi dengan penanda
> `BAGIAN n — NAMA`. Cukup cari teks `BAGIAN` di editor untuk melompat
> antar bagian tanpa perlu membaca seluruh berkas.

- **`index.html`** — Kerangka halaman; hanya wadah kosong (`#app`, `#ov`), pemuatan font/CSS, dan pemanggilan skrip. Seluruh isi dirender oleh `js/app.js`.
- **`css/style.css`** — Gaya utama (variabel warna, sidebar, topbar, kartu, form, tabel, dashboard, modal, login) dalam 9 `BAGIAN`.
- **`css/glass.css`** — Gaya terpusat efek glassmorphism, GX Rail desktop, mode performa mobile & fallback.
- **`css/mobile.css`** — Penataan khusus HP (< 992px): bar menu bawah, tabel jadi kartu, modal & form ramah sentuh.
- **`css/light.css`** — Penyempurnaan tema terang (latar aurora + kaca), dimuat paling akhir; tema gelap tidak disentuh.
- **`css/loader.css`** — Overlay kaca saat pindah halaman (ring + progress halus), diatur `loader()` di `js/app.js`.
- **`css/pages/dashboard.css`** — Gaya khusus halaman Dashboard.
- **`css/pages/penjualan.css`** — Gaya khusus halaman Penjualan/Transaksi.
- **`js/core/db.js`** — Interaksi `localStorage`, simpan/muat basis data, seeding data awal, pencatatan mutasi/transaksi.
- **`js/core/api.js`** — Penghubung ke database Supabase (REST/PostgREST); menyimpan alamat & kunci project, memuat seluruh data tabel lalu menyusunnya. Dipakai oleh `core/db.js`. Ikut membaca kolom `transaksi.status` (`berhasil`/`gagal`) dan menyediakan `ubahStatusTransaksi()`.
- **`js/ui.js`** — Utilitas DOM, format Rupiah & tanggal, toast, modal, escape HTML, generator ikon SVG.
- **`js/pages.js`** — Render seluruh halaman (Dashboard, Produk, Stok, Laporan, Hasil Tutup Buku, Transaksi, Pengaturan, Login). Transaksi berstatus `gagal` tetap tampil di riwayat (dengan lencana merah) tetapi tidak dihitung pada omzet, laba, jumlah penjualan, grafik, maupun notifikasi penjualan.
- **`js/app.js`** — Titik masuk (*bootstrap*): routing hash URL dan event binding utama.
- **`js/charts.js`** — Pembuatan grafik untuk dashboard/laporan.
- **`index.html`** — Kerangka halaman; splash screen kini statis di sini (CSS di `<head>`, HTML setelah `<body>`, skrip penutup sebelum `</body>`) beserta gambar potongan logo di `assets/splash/`.
- **`js/glass-rail.js`** — GX Rail vertikal di desktop dengan fisika *spring* (*rubber banding*, tetesan air).

### Catatan teknis web
- Data disimpan di `localStorage` browser (belum ada backend/database)
- Reset data: hapus data situs lewat pengaturan browser
- Kata sandi di-encode Base64 (sederhana); hash yang benar dibuat di backend
- Tidak ada build process — cukup jalankan server statis

---
## 📱 Versi Mobile (Android)

Aplikasi Android **khusus pemilik toko** — mengelola harga, stok, dan barang
masuk langsung dari HP. **Kode sumber ada di repo ini:** folder
[`TokoBerkah-Android-App/`](TokoBerkah-Android-App/) (Kotlin + XML / Android Views).

> ♻️ **Offline penuh** — versi ini berjalan **tanpa jaringan** memakai data dummy
> internal. Basis data (Supabase) belum tersedia, jadi aplikasi tidak melakukan
> panggilan jaringan apa pun. Data kembali ke kondisi awal saat aplikasi ditutup.

Fitur:

- **Login Pemilik** — form email & sandi terisi otomatis, cukup tekan **Masuk ke Toko**
- **Cek Harga** — daftar produk (EAN, harga, sisa stok) + pindai barcode
- **Cek Stok** — sisa stok per produk dalam satuan **Buah**, konversi dus
  terhitung otomatis, filter tag/kategori, lencana stok per kartu
- **Detail Produk** — ketuk kartu produk → popup berisi nama, EAN, harga, dan sisa stok
- **Barang Masuk** — catat kedatangan barang (tombol langkah −/+), stok bertambah
- **Barcode Scanner** — CameraX + ML Kit (EAN-13/8, UPC, Code128/39, QR), senter, input manual

### Login mobile
- Surel: `pemilik@tokoberkah.com` — terisi otomatis
- Kata sandi: terisi otomatis
- Cukup tekan **Masuk ke Toko**.

### Build dari source
```bash
cd TokoBerkah-Android-App
.\gradlew.bat assembleDebug      # Windows
./gradlew assembleDebug          # macOS/Linux
```
APK hasil build: `app/build/outputs/apk/debug/`.

### Tangkapan layar
Terbaru di [`docs/screenshots/`](docs/screenshots/) dengan prefiks `android-*`:
Cek Stok, Cek Harga, Barang Masuk, Scanner, Login, dan popup Detail Produk
(contoh lengkap di [`docs/DEMO-ANDROID.md`](docs/DEMO-ANDROID.md)).

### APK lama di demo/
APK di [`demo/android/`](demo/android/) adalah **build lama** (arsitektur
Jetpack Compose + Supabase) yang tetap bisa dipasang untuk referensi, tetapi
**tidak sama dengan kode sumber terkini** di repo ini.

---

## 📄 Lisensi & Kontribusi

Prototipe internal Toko Berkah. Silakan buka *Issue* atau *Pull Request* untuk
perbaikan. Untuk perubahan besar, diskusikan dulu lewat Issue.

---

## 📁 Peta Dokumentasi

| Dokumen | Isi |
|---|---|
| [`demo/README.md`](demo/README.md) | Petunjuk pasang paket siap pakai (Desktop & Android APK) |
| [`docs/DEMO-ANDROID.md`](docs/DEMO-ANDROID.md) | Tangkapan layar & alur demo aplikasi Android |
| [`docs/PRD-LENGKAP.md`](docs/PRD-LENGKAP.md) | Product Requirements Document lengkap |
| [`docs/PETA-MODUL.md`](docs/PETA-MODUL.md) | Peta modul & struktur kode web |
| [`Toko-Berkah-Dekstop/README.md`](Toko-Berkah-Dekstop/README.md) | Dokumentasi aplikasi Desktop |

