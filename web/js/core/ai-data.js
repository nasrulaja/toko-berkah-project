/* ==========================================================================
   TOKO BERKAH — core/ai-data.js
   Ringkasan DATA TOKO untuk bahan jawaban asisten AI.

   Sebelumnya asisten hanya diberi teks panduan, jadi pertanyaan seperti
   "brp stok bolpoin joyko" tidak mungkin dijawab: modelnya memang tidak
   pernah menerima daftar produk. Berkas ini menyusun data asli dari db
   menjadi teks ringkas yang ikut dikirim sebagai bahan jawaban.

   Aturan penting:
   - Angka selalu diambil dari db, bukan dari model.
   - Ukuran teks dibatasi supaya tidak melebihi jatah token model.
   - Bila data belum termuat, kembalikan teks kosong (bukan galat).
   ========================================================================== */

import { db } from './db.js?v=20261212g';

/* Versi di atas HARUS sama dengan pages.js/app.js/db.js lain. Bila berbeda,
   browser memuat db.js sebagai modul kedua yang db-nya tidak pernah diisi. */

/** Batas jumlah produk yang dirinci per bagian. | type: number */
const MAKS_PRODUK = 40;
/** Batas jumlah transaksi terakhir yang dirinci. | type: number */
const MAKS_TRANSAKSI = 8;

/** Format rupiah ringkas tanpa desimal. | param: n | return: string */
const rp = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

/** Potong teks agar tidak kepanjangan. | param: s, n | return: string */
const potong = (s, n) => {
  const t = String(s == null ? '' : s);
  return t.length > n ? t.slice(0, n) + '…' : t;
};

/**
 * Susun ringkasan data toko untuk bahan jawaban AI.
 * | param: tanya (string) — dipakai untuk memilih produk yang paling relevan
 * | return: string teks ringkasan (kosong bila data belum siap)
 */
export function ringkasData(tanya = '') {
  if (!db || !Array.isArray(db.produk)) return '';

  const produk = db.produk.filter((p) => p && typeof p.nama === 'string');
  if (!produk.length) return '';

  const baris = [];
  baris.push(`RINGKASAN DATA TOKO (per ${new Date().toLocaleDateString('id-ID')}):`);
  baris.push(`Jumlah produk: ${produk.length}`);

  /* --- Semua produk, diurutkan dari yang paling cocok dengan pertanyaan ---
     Bila pengguna menyebut nama barang, produk itulah yang harus muncul
     paling atas supaya model langsung melihat angkanya. */
  const kata = String(tanya || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    // Angka (mis. "42", "2b") tetap dipakai walau pendek: sering jadi
    // pembeda antarproduk yang namanya mirip.
    .filter((k) => k.length > 2 || /^\d+$/.test(k));

  const skor = (p) => {
    const teks = `${p.nama} ${p.barcode || ''}`.toLowerCase();
    return kata.reduce((a, k) => {
      // Angka harus cocok sebagai kata utuh: "42" jangan dianggap cocok
      // hanya karena ada di "142" atau "242".
      const cocok = /^\d+$/.test(k)
        ? new RegExp('(^|\\D)' + k + '(\\D|$)').test(teks)
        : teks.includes(k);
      return a + (cocok ? 1 : 0);
    }, 0);
  };

  const urut = produk
    .map((p) => ({ p, s: skor(p) }))
    .sort((a, b) => b.s - a.s || String(a.p.nama).localeCompare(String(b.p.nama), 'id'));

  const dipakai = urut.slice(0, MAKS_PRODUK).map((o) => o.p);
  baris.push('DAFTAR PRODUK (nama | stok | satuan | harga jual | stok minimum):');
  for (const p of dipakai) {
    const stok = Number(p.stok) || 0;
    const min = Number(p.stok_minimum) || 0;
    const tanda = stok <= min ? ' (MENIPIS)' : '';
    baris.push(
      `- ${potong(p.nama, 40)} | ${stok} | ${potong(p.satuan || 'pcs', 12)} | ${rp(p.harga)} | ${min}${tanda}`
    );
  }
  if (urut.length > dipakai.length) {
    baris.push(`(dan ${urut.length - dipakai.length} produk lain tidak dirinci)`);
  }

  /* --- Produk yang stoknya menipis --- */
  const menipis = produk.filter((p) => (Number(p.stok) || 0) <= (Number(p.stok_minimum) || 0));
  baris.push('');
  baris.push(`PRODUK STOK MENIPIS: ${menipis.length} produk`);
  for (const p of menipis.slice(0, 15)) {
    baris.push(`- ${potong(p.nama, 40)}: sisa ${Number(p.stok) || 0} (minimum ${Number(p.stok_minimum) || 0})`);
  }

  /* --- Transaksi terakhir: membantu pertanyaan soal penjualan --- */
  if (Array.isArray(db.transaksi) && db.transaksi.length) {
    const akhir = db.transaksi
      .slice()
      .sort((a, b) => String(b.waktu || b.tanggal || '').localeCompare(String(a.waktu || a.tanggal || '')))
      .slice(0, MAKS_TRANSAKSI);
    baris.push('');
    baris.push(`TRANSAKSI TERAKHIR (${akhir.length} dari ${db.transaksi.length}):`);
    for (const t of akhir) {
      const tgl = potong(String(t.waktu || t.tanggal || '').slice(0, 10), 10) || '-';
      baris.push(`- ${tgl} | ${potong(t.kode || t.id || '-', 16)} | ${rp(t.total)}`);
    }
  }

  /* --- Periode tutup buku terakhir --- */
  if (Array.isArray(db.tutup) && db.tutup.length) {
    const akhir = db.tutup
      .slice()
      .sort((a, b) => String(b.tanggal || b.waktu || '').localeCompare(String(a.tanggal || a.waktu || '')))
      .slice(0, 5);
    baris.push('');
    baris.push('TUTUP BUKU TERAKHIR:');
    for (const t of akhir) {
      const tgl = potong(String(t.tanggal || t.waktu || '').slice(0, 10), 10) || '-';
      const sel = Number(t.selisih) || 0;
      const ket = sel === 0 ? 'sesuai' : sel < 0 ? 'kurang ' + rp(-sel) : 'lebih ' + rp(sel);
      baris.push(`- ${tgl} | penjualan ${rp(t.pendapatan ?? t.total_sistem)} | selisih: ${ket}`);
    }
  }

  return baris.join('\n');
}
