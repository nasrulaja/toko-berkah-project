# demo/desktop/Kasir — Aplikasi Desktop Siap Pakai

Folder ini berisi **hasil build** aplikasi kasir Windows (`desktop/`),
supaya bisa dicoba tanpa perlu install .NET 8 SDK.

- Jalankan `Kasir.exe` langsung dari folder ini (semua file `.dll` harus ada di folder yang sama).
- Wajib Windows 64-bit + [.NET 8 Runtime (Desktop)](https://dotnet.microsoft.com/download/dotnet/8.0).
- Login: `kasir@gmail.com` / `kasir123`.
- `kasir.db` dibuat otomatis di folder ini saat pertama dijalankan; hapus untuk reset data.

> Folder ini **tidak perlu diedit**. Untuk mengubah kode, edit
> [`desktop/`](../../../desktop/) lalu build ulang:

```bash
cd desktop/Kasir
dotnet publish -c Release -r win-x64 --self-contained true ^
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true
```

Setelah build, salin isi `bin/Release/net8.0-windows/win-x64/publish/` ke folder ini.
