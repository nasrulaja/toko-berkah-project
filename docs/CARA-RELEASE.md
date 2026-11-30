# Cara Membuat Release (APK + EXE)

Dokumen ini menjelaskan cara mengunggah paket siap pakai ke halaman **Releases** repo,
supaya pengguna cukup mengunduh satu file tanpa perlu build sendiri.

## Berkas yang perlu diunggah

Semua berkas ada di folder `release-assets/` (sudah disiapkan, **tidak** di-commit ke Git
karena ukurannya besar — folder ini di-`.gitignore`).

| Berkas | Ukuran | Untuk siapa |
|---|---|---|
| `TokoBerkah-Android-arm64-v8a.apk` | 27 MB | HP Android modern (disarankan) |
| `TokoBerkah-Android-armeabi-v7a.apk` | 25 MB | HP Android lama (32-bit) |
| `TokoBerkah-Kasir-Windows-x64.exe` | 72 MB | Kasir Desktop — **satu file, langsung jalan** |
| `TokoBerkah-Kasir-Windows-x64.zip` | 66 MB | Sama, bentuk ZIP (lebih cepat diunduh) |

## Cara paling mudah: workflow otomatis

Buat tag lalu push — GitHub Actions akan build dan mengunggah semua berkas ke Releases:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Workflow `.github/workflows/release.yml` akan build APK Android + `Kasir.exe`
self-contained, lalu membuat Release `v1.0.0` beserta berkasnya.
Pantau di tab **Actions**. Setelah selesai, Releases langsung terisi.

## Langkah membuat release (manual)

1. Buka https://github.com/nasrulaja/toko-berkah-project/releases/new
2. **Choose a tag** → ketik `v1.0.0` → klik *Create new tag*
3. **Release title** → `Toko Berkah v1.0.0`
4. **Describe this release** → tempel isi di bawah
5. **Attach binaries** → seret keempat berkas dari `release-assets/`
6. Klik **Publish release**

## Catatan teknis

### Android

- Kedua APK adalah build **debug**, jadi **sudah ditandatangani** dan bisa langsung dipasang.
- APK `release-unsigned` sengaja **tidak** diikutkan karena butuh ditandatangani dulu.
- Jika muncul peringatan "aplikasi dari sumber tidak dikenal", pilih **Tetap pasang**.

### Desktop (EXE)

- `.exe` ini **self-contained**: .NET 8 sudah dibundel di dalamnya, jadi pengguna
  **tidak perlu** install .NET Runtime.
- Karena itu ukurannya besar (± 72 MB) — ini normal untuk self-contained.
- Dibangun dengan perintah:

```bash
cd desktop/Kasir
dotnet publish Kasir.csproj -c Release -r win-x64 --self-contained true ^
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true ^
  -p:EnableCompressionInSingleFile=true -o ../release-assets
```

- Berbeda dengan isi `demo/desktop/Kasir/` (yang butuh ± 12 file `.dll` di sebelahnya),
  berkas `.exe` ini **berdiri sendiri** — inilah yang aman dibagikan ke pengguna.
- Windows SmartScreen mungkin menampilkan peringatan karena `.exe` belum
  ditandatangani secara komersial. Pilih **More info → Run anyway**.

### Mengapa tidak di-commit ke repo?

Berkas `.exe` 72 MB dan APK 27 MB akan memperbesar repo secara permanen.
GitHub Releases menyimpan berkas besar secara terpisah dan tanpa batas repo,
jadi itulah tempat yang benar.
