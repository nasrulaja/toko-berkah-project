/* ==========================================================================
   TOKO BERKAH — core/ai-laporan.js
   Deteksi permintaan "buatkan Excel" dari pertanyaan pengguna.

   KENAPA DIKERJAKAN DI SINI, BUKAN DI MODEL
   Model bahasa tidak boleh diberi tugas membuat berkas: ia bisa mengarang
   nama produk, angka, atau tanggal. Yang benar adalah aplikasi membaca data
   asli dari database lalu menyusun Excel-nya sendiri. Model hanya bertugas
   membalas dengan sopan. Jadi di sini kita hanya MENDETEKSI NIAT, lalu
   pemanggilnya (pages.js) yang membuat berkas dari data sungguhan.
   ========================================================================== */

import { bacaPeriode } from './ai-analisis.js?v=20261212a';

/** Kata yang menandakan pengguna ingin berkas Excel, bukan sekadar bertanya. */
const MINTA_BERKAS =
  /\b(excel|xls|xlsx|unduh|download|ekspor|export|kirim(kan)?|buat(kan)?|cetak|simpan|minta|kasih|kasi|berikan|tampilkan|sediakan|mau|pengen|ingin)\b/i;

/** Jenis laporan yang bisa dibuat beserta kata pemicunya. */
const JENIS = [
  {
    id: 'belanja',
    judul: 'Saran Belanja',
    pola: /\b(saran belanja|rencana belanja|daftar belanja|belanja ulang|perlu (dibeli|restock)|harus dibeli)\b/i
  },
  {
    id: 'margin',
    judul: 'Margin Produk',
    pola: /\b(margin|untung tipis|laba tipis)\b/i
  },
  {
    id: 'janggal',
    judul: 'Hasil Pemeriksaan Toko',
    pola: /\b(janggal|kejanggalan|anomali|mencurigakan|pemeriksaan)\b/i
  },
  {
    id: 'terlaris',
    judul: 'Produk Terlaris',
    pola: /\b(terlaris|paling laku|paling laris|best ?seller)\b/i
  },
  {
    id: 'menipis',
    judul: 'Stok Menipis',
    pola: /\b(menipis|hampir habis|stok habis|perlu diisi|isi ulang|restock|low stock)\b/i
  },
  {
    id: 'transaksi',
    judul: 'Riwayat Transaksi',
    pola: /\b(transaksi|penjualan|struk|omzet|riwayat jual)\b/i
  },
  {
    id: 'produk',
    judul: 'Daftar Produk',
    pola: /\b(produk|barang|katalog|daftar harga)\b/i
  },
  {
    id: 'mutasi',
    judul: 'Mutasi Stok',
    pola: /\b(mutasi|pergerakan stok|barang masuk|barang keluar)\b/i
  },
  {
    id: 'tutupbuku',
    judul: 'Riwayat Tutup Buku',
    pola: /\b(tutup buku|tutupbuku|tutup kas|penutupan kas|selisih kas|uang laci)\b/i
  }
];

/** Nomor bulan (1-12) dari nama bulan lengkap atau singkatan (nov, des, agu, sept...). | param: nama (string) | return: number, 0 bila tidak dikenal */
function nomorBulan(nama) {
  const n = String(nama || '').toLowerCase().replace(/\./g, '');
  const daftar = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
  const alias = { jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, agu: 8, agt: 8, agust: 8, sep: 9, sept: 9, okt: 10, nov: 11, nop: 11, des: 12, dec: 12 };
  const i = daftar.indexOf(n);
  return i !== -1 ? i + 1 : alias[n] || 0;
}

/**
 * Ubah teks tanggal Indonesia jadi 'YYYY-MM-DD'.
 * Menerima: 2026-11-01, 1/11/2026, 1-11-2026, "1 November 2026", "20 nov" (tahun ini).
 * | param: s (string) | return: string 'YYYY-MM-DD' atau ''
 */
function keTanggal(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  const dua = (x) => String(x).padStart(2, '0');

  // Sudah format ISO
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${dua(m[2])}-${dua(m[3])}`;

  // 1/11/2026 atau 1-11-2026 (hari dulu, gaya Indonesia)
  m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${dua(m[2])}-${dua(m[1])}`;

  // "1 November 2026", "20 nov 2026", atau "20 nov" (tanpa tahun = tahun ini)
  m = t.toLowerCase().match(/^(\d{1,2})\s+([a-z.]+)(?:\s+(\d{4}))?$/);
  if (m) {
    const b = nomorBulan(m[2]);
    if (b) return `${m[3] || new Date().getFullYear()}-${dua(b)}-${dua(m[1])}`;
  }
  return '';
}

/**
 * Cari rentang tanggal di dalam pertanyaan.
 * Contoh yang dikenali:
 *   "dari 2026-11-01 sampai 2026-11-15"
 *   "1 November 2026 sampai 15 November 2026"
 *   "tanggal 5/11/2026"
 * | param: teks (string) | return: {dari, sampai} — string 'YYYY-MM-DD' (boleh kosong)
 */
export function cariRentang(teks) {
  // "sampai skrg / sekarang / hari ini" = sampai tanggal hari ini.
  const sk = new Date(),
    hariIni = `${sk.getDate()} ${['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'][sk.getMonth()]} ${sk.getFullYear()}`;
  const t = String(teks || '').replace(/(sampai|sampe|s\.?d\.?|hingga|s\/d|-|–|—)\s*(skrg|skrng|sekarang|saat ini|hari ini|kini)\b/i, `$1 ${hariIni}`);
  const TGL = '(?:\\d{1,4}[/-]\\d{1,2}[/-]\\d{1,4}|\\d{1,2}\\s+[a-zA-Z.]+(?:\\s+\\d{4})?)';

  // Pola "X sampai/s/d/hingga/- Y". Tahun boleh hanya ditulis di akhir
  // ("20 november sampe 5 desember 2026"): tahun itu dipakai untuk kedua sisi.
  // Bulan hanya ditulis di ujung: "1-5 desember 2026", "tanggal 1 sampai 5 des", "20 s/d 25 nov 2026".
  const polaBulanAkhir = /(?:^|[^\d])(\d{1,2})\s*(?:sampai|sampe|s\.?d\.?|hingga|s\/d|to|-|–|—)\s*(\d{1,2})\s+([a-zA-Z.]+)(?:\s+(\d{4}))?/i;
  const mb = t.match(polaBulanAkhir);
  if (mb && nomorBulan(mb[3])) {
    const dari = keTanggal(`${mb[1]} ${mb[3]}${mb[4] ? ' ' + mb[4] : ''}`);
    const sampai = keTanggal(`${mb[2]} ${mb[3]}${mb[4] ? ' ' + mb[4] : ''}`);
    if (dari && sampai) return { dari, sampai };
  }

  const polaRentang = new RegExp(
    TGL + '\\s*(?:sampai|sampe|s\\.?d\\.?|hingga|s\\/d|to|-|–|—)\\s*(' + TGL + ')',
    'i'
  );
  let m = t.match(polaRentang);
  if (m) {
    const tahunAkhir = (m[1].match(/(\d{4})$/) || [])[1];
    const isiTahun = (s) => (/\d{4}\s*$/.test(s) || !tahunAkhir ? s : s + ' ' + tahunAkhir);
    const dari = keTanggal(isiTahun(m[0].slice(0, m[0].length - m[1].length).replace(/(sampai|sampe|s\.?d\.?|hingga|s\/d|to|-|–|—)\s*$/i, '').trim()));
    const sampai = keTanggal(isiTahun(m[1]));
    if (dari || sampai) return { dari, sampai };
  }

  // Tanpa batas akhir: "dari 1 desember", "sejak 20 nov 2026", "mulai tanggal 1 desember" = sampai hari ini.
  const mTerbuka = t.match(new RegExp('(?:dari|sejak|mulai)\\s+(?:tanggal\\s+)?(' + TGL + ')', 'i'));
  if (mTerbuka) {
    const d = keTanggal(mTerbuka[1]);
    if (d) return { dari: d, sampai: keTanggal(hariIni) };
  }

  // Satu tanggal saja (tahun boleh tidak ditulis: dipakai tahun ini)
  const polaSatu = new RegExp('(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{4}|\\d{1,2}\\s+[a-zA-Z.]+(?:\\s+\\d{4})?)', 'g');
  for (const x of t.matchAll(polaSatu)) {
    const d = keTanggal(x[1]);
    if (d) return { dari: d, sampai: d };
  }

  return { dari: '', sampai: '' };
}

/**
 * Periksa apakah pengguna meminta dibuatkan berkas Excel.
 * | param: teks (string pertanyaan) | return: {jenis, judul, dari, sampai, batas, urut} atau null
 */
export function deteksiMintaExcel(teks) {
  const t = String(teks || '');
  if (!MINTA_BERKAS.test(t)) return null;

  const jenis = JENIS.find((j) => j.pola.test(t));
  if (!jenis) return null;

  let { dari, sampai } = cariRentang(t);
  // Kata periode ("bulan ini", "minggu lalu", "7 hari terakhir") juga dihormati, bukan diam-diam jadi semua data.
  if (!dari && !sampai) {
    const rel = bacaPeriode(t, {}, 'tidak');
    if (rel) ({ dari, sampai } = rel);
  }

  // "3 transaksi terbesar" / "10 produk termahal" → ambil N dan arah urutnya.
  let batas = 0;
  let urut = '';
  const mN = t.match(/\b(\d{1,3})\s*(?:transaksi|produk|barang|data|baris|mutasi)?\b/i);
  if (mN && /besar|tertinggi|termahal|terbanyak|terlaris|atas/i.test(t)) {
    batas = Math.min(Math.max(Number(mN[1]) || 0, 1), 500);
    urut = 'turun';
  } else if (mN && /kecil|terendah|termurah|paling sedikit|bawah/i.test(t)) {
    batas = Math.min(Math.max(Number(mN[1]) || 0, 1), 500);
    urut = 'naik';
  }

  return { jenis: jenis.id, judul: jenis.judul, dari, sampai, batas, urut };
}

/** Nama jenis laporan untuk ditampilkan ke pengguna. | param: id (string) | return: string */
export function labelJenis(id) {
  return (JENIS.find((j) => j.id === id) || {}).judul || '';
}
