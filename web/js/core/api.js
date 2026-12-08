/* ==========================================================================
   TOKO BERKAH — core/api.js
   Penghubung ke basis data Supabase (REST/PostgREST).
   Lokasi: js/core/api.js — dipakai oleh core/db.js.

   Peran file ini:
   - Menyimpan alamat & kunci project Supabase.
   - Mengambil (muat) seluruh data dari tabel Supabase lalu MENYUSUNNYA
     menjadi satu objek DB yang bentuknya sama persis dengan yang dipakai
     aplikasi (lihat db.js), sehingga halaman tidak perlu diubah.
   - Mengirim perubahan (simpan) dari objek DB kembali ke tabel Supabase.

   Catatan penting soal nama kolom:
   Tabel di Supabase memakai nama kolom bahasa Indonesia yang sedikit berbeda
   dengan properti di aplikasi. Semua perbedaan itu diterjemahkan di sini
   (fungsi muatDB & simpanDB di bawah), jadi db.js & pages.js tetap memakai
   nama lamanya.

   PETA NAMA KOLOM (Supabase  ->  aplikasi):
     produk.harga_jual             -> produk.harga
     produk.harga_beli             -> produk.harga_beli (bila kolomnya ada; bila tidak, dari stok_mutasi.harga_kulak)
     stok_mutasi.harga_kulak       -> mutasi.harga_beli
     transaksi.kode_transaksi      -> transaksi.kode
     transaksi.status              -> transaksi.status ('berhasil' / 'gagal')
     transaksi.rekap_id            -> transaksi.terkunci (penanda periode)
     detail_transaksi.harga_jual   -> detail.harga_satuan
     tutup_buku.*                  -> tutup.*
   ========================================================================== */

/* ==========================================================================
   BAGIAN 1 — ALAMAT & KUNCI PROJECT
   Kunci ini adalah "publishable/anon key", aman dipakai di browser karena
   hak aksesnya dibatasi oleh Row Level Security di Supabase.
   ========================================================================== */

export const SUPA_URL = 'https://ejohssqnhhtaveelmter.supabase.co';
export const SUPA_KEY = 'sb_publishable_PGbNjr7ySv7Mvwh0hGn8Uw_lz7uAGLs';

/** Alamat dasar REST API. | param: - | return: string */
const BASE = SUPA_URL + '/rest/v1';

/** Header wajib untuk setiap permintaan. | param: extra (objek header tambahan) | return: objek header */
function head(extra = {}) {
  return {
    apikey: SUPA_KEY,
    Authorization: 'Bearer ' + SUPA_KEY,
    'Content-Type': 'application/json',
    ...extra
  };
}

/* ---------- Pesan galat berbahasa Indonesia ----------
 * Galat mentah dari peramban / Supabase berbahasa Inggris ("Failed to fetch", "duplicate key ...").
 * Semua yang tampil ke pengguna lewat sini; teks aslinya hanya dicatat di konsol untuk pengembang. */
const POLA_GALAT = [
  [/failed to fetch|networkerror|network request|load failed|fetch failed|err_internet|offline/i, 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.'],
  [/abort/i, 'Permintaan dibatalkan.'],
  [/timeout|timed out/i, 'Server terlalu lama menjawab. Coba lagi sebentar lagi.'],
  [/duplicate key|already exists|23505|unique/i, 'Data tersebut sudah ada (duplikat).'],
  [/foreign key|23503|still referenced/i, 'Data masih dipakai oleh data lain sehingga tidak bisa diubah atau dihapus.'],
  [/not-null|null value|23502/i, 'Ada kolom wajib yang belum diisi.'],
  [/row-level security|permission denied|jwt|42501|unauthori[sz]ed|forbidden|invalid api key/i, 'Tidak punya izin untuk tindakan ini. Coba masuk ulang.'],
  [/column .*(does not exist|not found)|could not find|pgrst204|42703|schema cache/i, 'Struktur tabel di server belum sesuai (kolom tidak ditemukan).'],
  [/relation .*does not exist|42p01|404/i, 'Tabel atau data yang dicari tidak ditemukan di server.'],
  [/too many requests|429|rate limit/i, 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'],
  [/\b5\d\d\b|server error|bad gateway|unavailable/i, 'Server sedang bermasalah. Coba lagi sebentar lagi.'],
  [/\b4\d\d\b|bad request|invalid|syntax/i, 'Permintaan ditolak server. Periksa isian lalu coba lagi.']
];
/** Ubah teks galat mentah menjadi kalimat Indonesia. | param: mentah (string) | return: string */
function terjemahGalat(mentah) {
  const m = String(mentah || '');
  for (const [pola, teks] of POLA_GALAT) if (pola.test(m)) return teks;
  return 'Terjadi kesalahan tak terduga. Coba lagi, dan hubungi pengembang bila terus berulang.';
}
/** Galat HTTP dari Supabase menjadi Error berbahasa Indonesia (teks asli hanya ke konsol). | return: Error */
function galatHttp(status, isi, konteks) {
  console.error('[Supabase]', konteks, status, isi);
  const e = new Error(terjemahGalat(`${status} ${isi}`));
  e.ramah = true;
  return e;
}
/** Pesan Indonesia dari objek galat apa pun (Error peramban, galat server, atau string). | return: string */
export function galat(e) {
  if (e && e.ramah) return e.message;
  console.error('[galat]', e);
  return terjemahGalat(e && e.message ? e.message : e);
}

/** Mengambil satu tabel dari Supabase. | param: tabel (string), q (query string opsional) | return: array baris */
async function get(tabel, q = 'select=*') {
  const res = await fetch(`${BASE}/${tabel}?${q}`, { headers: head() });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw galatHttp(res.status, t.slice(0, 200), tabel);
  }
  return res.json();
}

/** Menyisipkan banyak baris sekaligus. | param: tabel (string), rows (array) | return: void */
async function insert(tabel, rows) {
  if (!rows || !rows.length) return;
  // kirim bertahap agar tidak melebihi batas ukuran permintaan
  const SIZE = 200;
  for (let i = 0; i < rows.length; i += SIZE) {
    const potong = rows.slice(i, i + SIZE);
    const res = await fetch(`${BASE}/${tabel}`, {
      method: 'POST',
      headers: head({ Prefer: 'return=minimal' }),
      body: JSON.stringify(potong)
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw galatHttp(res.status, t.slice(0, 300), 'simpan ' + tabel);
    }
  }
}
/* ==========================================================================
   BAGIAN 2 — MUAT: Supabase -> objek DB aplikasi
   ========================================================================== */

/** Waktu untuk DITULIS ke database: jam dinding WIB lengkap dengan penanda +07:00 (mis. "2026-12-07T06:56:00+07:00").
 *  Kolom waktu di database menyimpan jam tanpa zona (dianggap WIB, lihat iso() di bawah). Bila dikirim sebagai UTC
 *  ("...Z"), database membuang penandanya dan menyimpan jam UTC apa adanya, sehingga saat dibaca kembali tampil
 *  7 jam lebih awal ("8 jam lalu" padahal baru 1 jam). Dengan +07:00 hasilnya benar, baik kolomnya bertipe
 *  tanpa zona (jam WIB disimpan) maupun dengan zona (waktu mutlak yang sama).
 *  param: s (string/Date waktu, boleh kosong = sekarang) | return: string */
const waktuDb = (s) => {
  const d = s ? new Date(s) : new Date();
  const t = isNaN(d) ? new Date() : d;
  return new Date(t.getTime() + 7 * 3600e3).toISOString().replace(/\.\d{3}Z$/, '') + '+07:00';
};

/** Mengubah waktu dari Supabase menjadi ISO UTC yang benar.
 *  Supabase menyimpan waktu tanpa zona (mis. "2026-11-09T08:58:01"), padahal
 *  itu waktu lokal toko (WIB). Tanpa penanda zona, browser lain bisa
 *  menampilkannya bergeser. Karena itu ditambahkan "+07:00" secara eksplisit.
 *  param: s (string waktu) | return: string ISO */
const iso = (s) => {
  if (!s) return new Date().toISOString();
  let v = String(s).trim().replace(' ', 'T');
  // bila belum ada penanda zona waktu, anggap WIB
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(v)) v += '+07:00';
  const d = new Date(v);
  return isNaN(d) ? new Date().toISOString() : d.toISOString();
};

/** Ambil tanggal (YYYY-MM-DD) dari sebuah waktu. | param: w | return: string */
const tgl = (w) => new Date(w).toLocaleDateString('en-CA');

/** Penanda: tabel produk di Supabase punya kolom harga_beli (diisi saat muatDB). */
let HARGA_BELI_ADA = false;

/** Penanda: tabel transaksi di Supabase punya kolom status ('berhasil'/'gagal'). */
let STATUS_ADA = false;

/** Susun objek DB aplikasi dari tabel-tabel Supabase. | param: - | return: objek DB */
export async function muatDB() {
  // semua tabel diambil sekaligus agar cepat
  const [users, roles, kategori, produk, transaksiMentah, detail, mutasi, tutup] = await Promise.all([
    // users: password_hash sengaja tidak boleh dibaca anon key (RLS/column privilege),
    // jadi kolomnya ditulis satu per satu. Jangan pakai select=* — akan ditolak 401.
    get('users', 'select=id,nama,email,role_id'),
    get('roles', 'select=*'),
    get('kategori', 'select=*&order=id'),
    get('produk', 'select=*&order=id'),
    // transaksi: status dimuat eksplisit sehingga tetap terbaca walau project lain belum
    // menjalankan ALTER TABLE (kolomnya belum ada). Bila ditolak, muat ulang tanpa status.
    get('transaksi', 'select=*,status&order=id').catch(() => get('transaksi', 'select=*&order=id')),
    get('detail_transaksi', 'select=*&order=id'),
    get('stok_mutasi', 'select=*&order=id'),
    get('tutup_buku', 'select=*&order=id')
  ]);
  // riwayat perubahan harga: tabel baru, bila belum dibuat di Supabase cukup dianggap kosong
  const riwayatHarga = await get('riwayat_harga', 'select=*&order=waktu.desc&limit=2000').catch(() => []);
  const transaksi = (transaksiMentah || []).filter((t) => t && typeof t === 'object' && 'id' in t);
  STATUS_ADA = transaksi.some((t) => 'status' in t);

  // harga beli: utamakan kolom produk.harga_beli bila ada di tabel. Bila kolom
  // belum ada (atau kosong), pakai nilai terakhir dari riwayat stok masuk
  // (stok_mutasi.harga_kulak) sebagai perkiraan.
  HARGA_BELI_ADA = produk.some((p) => 'harga_beli' in p);
  const beli = new Map();
  mutasi.forEach((m) => {
    if (m.harga_kulak != null && m.harga_kulak > 0) beli.set(m.produk_id, m.harga_kulak);
  });
  produk.forEach((p) => {
    if (p.harga_beli != null && p.harga_beli > 0) beli.set(p.id, p.harga_beli);
  });

  // modal (pengeluaran) per hari = harga beli x jumlah barang terjual pada hari itu
  const trxHari = new Map();
  transaksi.forEach((t) => {
    const k = tgl(iso(t.waktu));
    if (!trxHari.has(k)) trxHari.set(k, new Set());
    trxHari.get(k).add(t.id);
  });
  const modalHari = (tg) => {
    const ids = trxHari.get(tg);
    if (!ids) return 0;
    return detail.filter((d) => ids.has(d.transaksi_id)).reduce((a, d) => a + (beli.get(d.produk_id) ?? 0) * d.jumlah, 0);
  };

  return {
    n: Math.max(0, ...[...users, ...kategori, ...produk, ...transaksi, ...detail, ...mutasi, ...tutup].map((r) => r.id || 0)) + 1000,

    users: users.map((u) => {
      const r = roles.find((x) => x.id === u.role_id) || { bisa_kelola_barang: true, bisa_transaksi: true };
      return {
        id: u.id,
        nama: u.nama,
        email: u.email,
        username: String(u.email || '').split('@')[0],
        // DB hanya menyimpan hash sandi dan sengaja tidak dikirim ke browser; nama kolomnya
        // `pw` (dipakai form login). Login sungguhan diverifikasi di server (backend/src/auth.js).
        pw: '',
        role_id: u.role_id,
        bisa_kelola_barang: !!r.bisa_kelola_barang,
        bisa_transaksi: !!r.bisa_transaksi
      };
    }),

    roles: roles.map((r) => ({ ...r })),

    kategori: kategori.map((k) => ({ id: k.id, nama: k.nama })),

    produk: produk.map((p) => ({
      id: p.id,
      nama: p.nama,
      barcode: p.barcode || '',
      harga: p.harga_jual,
      harga_beli: beli.get(p.id) ?? 0,
      stok: p.stok,
      kategori_id: p.kategori_id,
      stok_minimum: p.stok_minimum ?? 0,
      isi_pack: 1
    })),

    transaksi: transaksi.map((t) => ({
      id: t.id,
      kode: t.kode_transaksi,
      waktu: iso(t.waktu),
      total: t.total,
      uang_diterima: t.uang_diterima ?? t.total,
      kembalian: t.kembalian ?? 0,
      // status transaksi: 'berhasil' (dianggap sah) atau 'gagal' (dibatalkan, tidak dihitung).
      // Baris lama tanpa kolom status dianggap berhasil.
      status: t.status === 'gagal' ? 'gagal' : 'berhasil',
      sumber: 'kasir',
      user_id: t.user_id,
      terkunci: t.rekap_id ? 'R' + t.rekap_id : null
    })),

    detail: detail.map((d) => ({
      id: d.id,
      transaksi_id: d.transaksi_id,
      produk_id: d.produk_id,
      nama_produk: d.nama_produk,
      harga_satuan: d.harga_jual,
      harga_beli: beli.get(d.produk_id) ?? null,
      jumlah: d.jumlah,
      subtotal: d.subtotal
    })),

    riwayat_harga: (Array.isArray(riwayatHarga) ? riwayatHarga : []).map((r) => ({
      id: r.id,
      produk_id: r.produk_id,
      // tabel memakai harga_sebelum/harga_sesudah; aplikasi memakai
      // harga_lama/harga_baru. Terima keduanya agar data lama tetap terbaca.
      harga_lama: r.harga_sebelum ?? r.harga_lama ?? 0,
      harga_baru: r.harga_sesudah ?? r.harga_baru ?? 0,
      alasan: r.alasan || '',
      sumber: r.sumber || 'lainnya',
      user_id: r.user_id,
      waktu: iso(r.waktu),
      _db: true
    })),

    mutasi: mutasi.map((m) => ({
      id: m.id,
      produk_id: m.produk_id,
      // Data lama: barang keluar sempat tersimpan sebagai 'masuk'. Stok yang berkurang pasti 'keluar'.
      jenis: m.jenis === 'masuk' && m.stok_sesudah < m.stok_sebelum ? 'keluar' : m.jenis,
      jumlah: m.jumlah,
      stok_sebelum: m.stok_sebelum,
      stok_sesudah: m.stok_sesudah,
      harga_beli: m.harga_kulak,
      _db: true,
      transaksi_id: m.transaksi_id,
      catatan: m.catatan || '',
      waktu: iso(m.waktu),
      user_id: m.user_id
    })),

    tutup: tutup.map((x) => ({
      id: x.id,
      jenis: 'harian',
      tanggal: x.tanggal,
      dari: x.tanggal,
      sampai: x.tanggal,
      periode: new Date(x.tanggal + 'T00:00:00').toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }),
      kunci: 'H' + x.tanggal,
      transaksi: transaksi.filter((t) => tgl(iso(t.waktu)) === x.tanggal).length,
      total_sistem: x.total_penjualan,
      pendapatan: x.total_penjualan,
      pengeluaran: modalHari(x.tanggal),
      laba: x.total_penjualan - modalHari(x.tanggal),
      uang_fisik: x.uang_di_laci,
      selisih: x.selisih ?? 0,
      catatan: x.catatan || '',
      waktu: iso(x.ditutup_pada),
      user_id: x.user_id
    }))
  };
}


/* ==========================================================================
   BAGIAN 3 — SIMPAN: objek DB aplikasi -> Supabase
   Strategi: tulis HANYA baris yang berubah, bukan menimpa seluruh tabel.
   - Kategori & produk: baru = POST (id dibuat database), berubah = PATCH.
   - Mutasi stok baru: ditambahkan (insert). Transaksi dibuat aplikasi komputer.
   Tabel users dan roles tidak diubah dari aplikasi.
   ========================================================================== */

/** Kirim satu permintaan tulis ke Supabase. | param: metode, path, body (opsional), balik (true = kembalikan baris) | return: array baris (bila balik) */
async function tulis(metode, path, body, balik = false) {
  const res = await fetch(`${BASE}/${path}`, {
    method: metode,
    headers: head({ Prefer: balik ? 'return=representation' : 'return=minimal' }),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw galatHttp(res.status, t.slice(0, 200), path.split('?')[0]);
  }
  return balik ? res.json() : null;
}

/**
 * Menyimpan perubahan dari objek DB ke Supabase.
 * Urutan: kategori -> produk -> hapus kategori -> mutasi stok.
 * Baris baru dikirim TANPA id; id asli dibuat database, lalu dipakai ulang
 * untuk menghubungkan produk <-> kategori <-> mutasi.
 * @param {object} data objek DB aplikasi
 * @return {Promise<{ok:boolean, pesan?:string}>}
 */
export async function simpanDB(data) {
  try {
    // 1) KATEGORI: tambah yang baru, ubah nama yang berbeda
    const katDb = await get('kategori', 'select=id,nama');
    const petaKat = new Map();
    for (const k of data.kategori || []) {
      const ada = katDb.find((r) => r.id === k.id);
      if (!ada) {
        const [b] = await tulis('POST', 'kategori', [{ nama: k.nama }], true);
        petaKat.set(k.id, b.id);
      } else if (ada.nama !== k.nama) {
        await tulis('PATCH', `kategori?id=eq.${k.id}`, { nama: k.nama });
      }
    }
    for (const p of data.produk || []) if (petaKat.has(p.kategori_id)) p.kategori_id = petaKat.get(p.kategori_id);
    (data.kategori || []).forEach((k) => petaKat.has(k.id) && (k.id = petaKat.get(k.id)));

    // 2) PRODUK: tambah yang baru, ubah hanya yang berbeda dari basis data
    const prodDb = await get('produk', 'select=*');
    const petaProd = new Map();
    for (const p of data.produk || []) {
      const badan = {
        nama: p.nama,
        barcode: p.barcode || null,
        harga_jual: p.harga,
        stok: p.stok,
        kategori_id: p.kategori_id ?? null,
        stok_minimum: p.stok_minimum ?? 0,
        ...(HARGA_BELI_ADA ? { harga_beli: p.harga_beli ?? 0 } : {})
      };
      const ada = prodDb.find((r) => r.id === p.id);
      if (!ada) {
        const [b] = await tulis('POST', 'produk', [badan], true);
        petaProd.set(p.id, b.id);
      } else if (Object.keys(badan).some((k) => (ada[k] ?? null) !== badan[k])) {
        await tulis('PATCH', `produk?id=eq.${p.id}`, { ...badan, updated_at: waktuDb() });
      }
    }
    for (const m of data.mutasi || []) if (petaProd.has(m.produk_id)) m.produk_id = petaProd.get(m.produk_id);

    // 3) HAPUS kategori yang sudah tidak ada di aplikasi (produknya sudah dikosongkan di langkah 2)
    const idKat = new Set((data.kategori || []).map((k) => k.id));
    const hapus = katDb.filter((r) => !idKat.has(r.id)).map((r) => r.id);
    if (hapus.length) await tulis('DELETE', `kategori?id=in.(${hapus.join(',')})`);

    // 4) MUTASI STOK: hanya yang baru dibuat di aplikasi (belum bertanda _db)
    const mutBaru = (data.mutasi || [])
      .filter((m) => !m._db)
      .map((m) => ({
        produk_id: petaProd.get(m.produk_id) ?? m.produk_id,
        jenis: m.jenis === 'jual' || m.jenis === 'keluar' ? 'keluar' : m.jenis === 'penyesuaian' ? 'penyesuaian' : 'masuk',
        jumlah: m.jumlah,
        stok_sebelum: m.stok_sebelum,
        stok_sesudah: m.stok_sesudah,
        harga_kulak: m.harga_beli ?? null,
        transaksi_id: m.transaksi_id ?? null,
        catatan: m.catatan || null,
        waktu: waktuDb(m.waktu),
        user_id: m.user_id || null
      }));
    await insert('stok_mutasi', mutBaru);

    // 5) RIWAYAT HARGA: hanya yang baru dicatat dari web (belum bertanda _db).
    //    Tabel ini opsional: bila belum dibuat di Supabase, JANGAN gagalkan
    //    seluruh penyimpanan — produk, stok, dan mutasi harus tetap tersimpan.
    //    Sebelumnya insert() tanpa penjaga sehingga satu galat di sini membuat
    //    perubahan produk ikut gagal ("gagal menyimpan ke basisdata").
    const rhBaru = (data.riwayat_harga || [])
      .filter((r) => !r._db && petaProd.get(r.produk_id) === undefined)
      .map((r) => ({
        produk_id: r.produk_id,
        // nama kolom di tabel Supabase: harga_sebelum / harga_sesudah
        // (bukan harga_lama / harga_baru — itu nama properti di aplikasi)
        harga_sebelum: r.harga_lama ?? 0,
        harga_sesudah: r.harga_baru ?? 0,
        alasan: r.alasan || 'Penyesuaian harga manual.',
        sumber: 'web',
        user_id: r.user_id || null,
        waktu: waktuDb(r.waktu)
      }));
    if (rhBaru.length) {
      try {
        await insert('riwayat_harga', rhBaru);
      } catch (e) {
        // simpan sebagai peringatan, bukan kegagalan: perubahan produk tetap sah
        console.warn('Riwayat harga gagal disimpan:', galat(e));
      }
    }

    return { ok: true };
  } catch (e) {
    return { ok: false, pesan: galat(e) };
  }
}

/** Menyimpan satu tutup buku ke Supabase. | param: x (objek tutup dari aplikasi) | return: Promise<{ok,pesan?}> */
export async function simpanTutup(x) {
  try {
    const res = await fetch(`${BASE}/tutup_buku`, {
      method: 'POST',
      headers: head({ Prefer: 'return=minimal' }),
      body: JSON.stringify({
        id: x.id,
        tanggal: x.tanggal,
        total_penjualan: x.total_sistem ?? x.pendapatan ?? 0,
        uang_di_laci: x.uang_fisik ?? 0,
        selisih: x.selisih ?? 0,
        status: (x.selisih ?? 0) === 0 ? 'sesuai' : x.selisih < 0 ? 'kurang' : 'lebih',
        catatan: x.catatan || null,
        user_id: x.user_id || 1,
        ditutup_pada: waktuDb(x.waktu)
      })
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      return { ok: false, pesan: galatHttp(res.status, t.slice(0, 200), 'tutup buku').message };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, pesan: galat(e) };
  }
}

/** Mengubah status satu transaksi di Supabase (mis. membatalkan transaksi yang batal).
 *  Hanya kolom status yang disentuh, jadi baris transaksi lain tidak ikut berubah.
 *  param: id (id transaksi), status ('berhasil' | 'gagal') | return: Promise<{ok,pesan?}> */
export async function ubahStatusTransaksi(id, status) {
  const baru = status === 'gagal' ? 'gagal' : 'berhasil';
  try {
    if (!STATUS_ADA) return { ok: false, pesan: 'Kolom status belum ada di tabel transaksi Supabase.' };
    await tulis('PATCH', `transaksi?id=eq.${+id}`, { status: baru });
    return { ok: true };
  } catch (e) {
    return { ok: false, pesan: galat(e) };
  }
}

/** Menghapus satu baris riwayat harga di Supabase.
 *  Dipakai tombol tempat sampah pada baris "Perubahan harga" di halaman Notifikasi.
 *  param: id (id riwayat_harga) | return: Promise<{ok,pesan?}> */
export async function hapusRiwayatHarga(id) {
  try {
    await tulis('DELETE', `riwayat_harga?id=eq.${+id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, pesan: galat(e) };
  }
}

/** Uji koneksi ke Supabase (dipakai halaman Pengaturan). | param: - | return: Promise<{ok,pesan}> */
export async function ujiKoneksi() {
  try {
    const res = await fetch(`${BASE}/produk?select=id&limit=1`, { headers: head() });
    if (!res.ok) return { ok: false, pesan: galatHttp(res.status, '', 'uji koneksi').message };
    const n = (await res.json()).length;
    return { ok: true, pesan: `Terhubung (${SUPA_URL.replace('https://', '')}), data terbaca: ${n} baris contoh` };
  } catch (e) {
    return { ok: false, pesan: galat(e) };
  }
}

