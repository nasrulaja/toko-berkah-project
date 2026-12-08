/* ==========================================================================
   TOKO BERKAH — core/ai-analisis.js
   Jawaban asisten untuk pertanyaan ANGKA dan SARAN: omzet, ringkasan, barang
   terlaris, jam/hari ramai, saran belanja, hal janggal, margin tipis, dan
   penyiapan isian form stok.

   ATURAN UTAMA: semua angka dihitung di sini dari data asli (db), bukan oleh
   model bahasa. Model bisa salah hitung atau mengarang; kode ini tidak.
   Karena tidak memanggil model, jawabannya juga cepat, gratis, dan tetap
   jalan walau kunci Groq belum diisi.
   ========================================================================== */

import { db, sah } from './db.js?v=20261212g';

/* Versi db.js di atas HARUS sama dengan modul lain (lihat catatan di laporan-ai.js). */

/* ------------------------------------------------------------ UTIL ------ */

const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const angka = (n) => (Math.round(Number(n) || 0)).toLocaleString('id-ID');
const dua = (n) => String(n).padStart(2, '0');
const kunci = (d) => `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
const tglDari = (w) => {
  const d = new Date(w);
  return Number.isNaN(d.getTime()) ? '' : kunci(d);
};
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const tglPanjang = (s) => {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${BULAN[m - 1]} ${y}`;
};
const geser = (s, n) => {
  const d = new Date(s + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return kunci(d);
};
const selisihHari = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5) + 1;

const siap = () => !!db && Array.isArray(db.produk) && Array.isArray(db.transaksi) && Array.isArray(db.detail);
const prod = (id) => db.produk.find((p) => p.id == id);
const namaKategori = (id) => (db.kategori || []).find((k) => k.id == id)?.nama || '-';
const hbDetail = (d) => d.harga_beli ?? prod(d.produk_id)?.harga_beli ?? d.harga_satuan;

/** Kata dasar pertanyaan (huruf kecil, tanda baca dibuang). */
const bersihkan = (q) =>
  String(q || '')
    .toLowerCase()
    .replace(/[?!,;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/* --------------------------------------------------------- PERIODE ------ */

/**
 * Baca periode dari kalimat: hari ini, kemarin, minggu ini, 7 hari terakhir, bulan ini,
 * bulan lalu, tahun ini. Tanggal eksplisit (mis. 20 nov sampai 5 des) ditangani pemanggil lewat `rentang`.
 * | param: q (teks), rentang ({dari,sampai} dari cariRentang), bawaan ('hari'|'minggu'|'bulan')
 * | return: {dari, sampai, label}
 */
export function bacaPeriode(q, rentang = {}, bawaan = 'minggu') {
  const t = bersihkan(q),
    hariIni = kunci(new Date());
  if (rentang.dari || rentang.sampai) {
    const dari = rentang.dari || rentang.sampai,
      sampai = rentang.sampai || rentang.dari;
    return { dari, sampai, label: dari === sampai ? tglPanjang(dari) : `${tglPanjang(dari)} sampai ${tglPanjang(sampai)}` };
  }
  const d = new Date();
  if (/\bkemarin\b/.test(t) && !/bulan|minggu/.test(t)) {
    const k = geser(hariIni, -1);
    return { dari: k, sampai: k, label: 'kemarin (' + tglPanjang(k) + ')' };
  }
  if (/\bhari ini\b|\bsekarang\b/.test(t)) return { dari: hariIni, sampai: hariIni, label: 'hari ini' };
  let m = t.match(/(\d{1,3})\s*hari\s*(terakhir|kemarin|belakangan|lalu)?/);
  if (m && Number(m[1]) >= 1) {
    const n = Math.min(Number(m[1]), 366);
    return { dari: geser(hariIni, -(n - 1)), sampai: hariIni, label: `${n} hari terakhir` };
  }
  if (/minggu (lalu|kemarin)/.test(t)) {
    const sen = geser(hariIni, -((d.getDay() + 6) % 7)); // Senin minggu ini
    return { dari: geser(sen, -7), sampai: geser(sen, -1), label: 'minggu lalu' };
  }
  if (/minggu ini|seminggu|pekan ini/.test(t)) {
    const sen = geser(hariIni, -((d.getDay() + 6) % 7));
    return { dari: sen, sampai: hariIni, label: 'minggu ini' };
  }
  if (/bulan (lalu|kemarin)/.test(t)) {
    const awal = new Date(d.getFullYear(), d.getMonth() - 1, 1),
      akhir = new Date(d.getFullYear(), d.getMonth(), 0);
    return { dari: kunci(awal), sampai: kunci(akhir), label: `bulan lalu (${BULAN[awal.getMonth()]} ${awal.getFullYear()})` };
  }
  if (/bulan ini|sebulan/.test(t)) return { dari: kunci(new Date(d.getFullYear(), d.getMonth(), 1)), sampai: hariIni, label: 'bulan ini' };
  if (/tahun ini/.test(t)) return { dari: `${d.getFullYear()}-01-01`, sampai: hariIni, label: 'tahun ini' };
  if (bawaan === 'tidak') return null; // tidak ada kata periode di kalimat
  if (bawaan === 'hari') return { dari: hariIni, sampai: hariIni, label: 'hari ini' };
  if (bawaan === 'bulan') return { dari: kunci(new Date(d.getFullYear(), d.getMonth(), 1)), sampai: hariIni, label: 'bulan ini' };
  return { dari: geser(hariIni, -6), sampai: hariIni, label: '7 hari terakhir' };
}

/* ---------------------------------------------------------- HITUNG ------ */

/** Ringkasan penjualan pada satu periode. | param: dari, sampai ('YYYY-MM-DD') | return: objek */
export function hitungPeriode(dari, sampai) {
  const trx = db.transaksi.filter((t) => sah(t) && tglDari(t.waktu) >= dari && tglDari(t.waktu) <= sampai);
  const idSet = new Set(trx.map((t) => t.id));
  const omzet = trx.reduce((a, t) => a + (Number(t.total) || 0), 0);
  let laba = 0;
  const perProduk = new Map(),
    perJam = {},
    perHari = {};
  for (const d of db.detail) {
    if (!idSet.has(d.transaksi_id)) continue;
    const jml = Number(d.jumlah) || 0,
      jual = Number(d.harga_satuan) || 0;
    laba += (jual - (Number(hbDetail(d)) || 0)) * jml;
    const o = perProduk.get(d.produk_id) || { id: d.produk_id, nama: prod(d.produk_id)?.nama || d.nama_produk || 'Produk dihapus', qty: 0, nilai: 0 };
    o.qty += jml;
    o.nilai += jual * jml;
    perProduk.set(d.produk_id, o);
  }
  for (const t of trx) {
    const w = new Date(t.waktu);
    perJam[w.getHours()] = (perJam[w.getHours()] || 0) + 1;
    perHari[w.getDay()] = (perHari[w.getDay()] || 0) + 1;
  }
  return { trx, omzet, laba, n: trx.length, perProduk: [...perProduk.values()].sort((a, b) => b.qty - a.qty), perJam, perHari, hari: selisihHari(dari, sampai) };
}

/** Kalimat perubahan dibanding periode sebelumnya yang sama panjang. | return: string */
function banding(dari, sampai, omzet) {
  // Hari ini belum selesai, jadi dibandingkan dengan persen akan menyesatkan: cukup sebut penjualan kemarin.
  if (dari === sampai && sampai === kunci(new Date())) {
    const kemarin = hitungPeriode(geser(dari, -1), geser(dari, -1)).omzet;
    return kemarin ? `Sebagai pembanding, penjualan kemarin sehari penuh ${rp(kemarin)}.` : '';
  }
  const n = selisihHari(dari, sampai),
    dS = geser(dari, -1),
    dD = geser(dari, -n);
  const lalu = hitungPeriode(dD, dS).omzet;
  if (!lalu) return omzet ? 'Periode sebelumnya belum ada penjualan untuk dibandingkan.' : '';
  const pc = Math.round(((omzet - lalu) / lalu) * 100);
  if (pc === 0) return `Sama dengan periode sebelumnya (${rp(lalu)}).`;
  return `${pc > 0 ? 'Naik' : 'Turun'} ${Math.abs(pc)}% dibanding periode sebelumnya (${rp(lalu)}).`;
}

const puncak = (o, n = 3) =>
  Object.entries(o)
    .map(([k, v]) => [Number(k), v])
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

/* -------------------------------------------------- DATA TABEL EXCEL ---- */

/** Terlaris per periode. | return: {baris: array, tot} */
export function dataTerlaris(dari, sampai) {
  const h = hitungPeriode(dari, sampai);
  return h.perProduk.map((p, i) => [i + 1, p.nama, namaKategori(prod(p.id)?.kategori_id), p.qty, p.nilai]);
}

/**
 * Saran belanja ulang. Kebutuhan = target stok - stok sekarang.
 * Target = yang terbesar antara 2x stok minimum dan penjualan harian rata-rata (14 hari terakhir) x 14 hari.
 * Hanya produk yang stoknya sudah menipis ATAU diperkirakan habis dalam 7 hari.
 * | return: array objek, urut paling mendesak
 */
export function saranBelanja() {
  const sampai = kunci(new Date()),
    dari = geser(sampai, -13);
  const h = hitungPeriode(dari, sampai);
  const laju = new Map(h.perProduk.map((p) => [p.id, p.qty / 14]));
  const hasil = [];
  for (const p of db.produk) {
    const stok = Number(p.stok) || 0,
      min = Number(p.stok_minimum) || 0,
      v = laju.get(p.id) || 0;
    const sisaHari = v > 0 ? stok / v : Infinity;
    const menipis = stok <= min;
    if (!menipis && sisaHari > 7) continue;
    const target = Math.max(min * 2, Math.ceil(v * 14), 1);
    const beli = Math.max(target - stok, 1);
    hasil.push({
      p,
      stok,
      min,
      laju: v,
      sisaHari,
      beli,
      biaya: beli * (Number(p.harga_beli) || 0),
      alasan: stok <= 0 ? 'Habis' : menipis ? 'Di bawah stok minimum' : `Diperkirakan habis ${Math.max(Math.ceil(sisaHari), 1)} hari lagi`
    });
  }
  return hasil.sort((a, b) => a.sisaHari - b.sisaHari || a.stok - b.stok);
}

/** Margin per produk (laba dibanding harga jual), paling tipis dulu. | return: array */
export function dataMargin() {
  return db.produk
    .map((p) => {
      const jual = Number(p.harga ?? p.harga_jual) || 0,
        beli = Number(p.harga_beli) || 0;
      return { p, jual, beli, untung: jual - beli, persen: jual ? ((jual - beli) / jual) * 100 : 0 };
    })
    .filter((x) => x.jual > 0)
    .sort((a, b) => a.persen - b.persen);
}

/** Temuan yang patut diperiksa. | return: array {tingkat:'Penting'|'Perhatian', hal, rinci, saran} */
export function cariJanggal() {
  const temuan = [],
    hariIni = kunci(new Date()),
    d30 = geser(hariIni, -29);
  // 1. Harga jual di bawah harga beli (jelas rugi)
  for (const p of db.produk) {
    const jual = Number(p.harga ?? p.harga_jual) || 0,
      beli = Number(p.harga_beli) || 0;
    if (beli > 0 && jual < beli) temuan.push({ tingkat: 'Penting', hal: 'Harga jual di bawah harga beli', rinci: `${p.nama}: jual ${rp(jual)}, beli ${rp(beli)}`, saran: 'Naikkan harga jual atau periksa harga beli.' });
  }
  // 2. Stok minus
  for (const p of db.produk) if ((Number(p.stok) || 0) < 0) temuan.push({ tingkat: 'Penting', hal: 'Stok minus', rinci: `${p.nama}: stok ${p.stok}`, saran: 'Lakukan Penyesuaian di Manajemen Stok.' });
  // 3. Tutup buku kurang berulang
  const tutup = (db.tutup || []).slice().sort((a, b) => String(b.tanggal || b.waktu).localeCompare(String(a.tanggal || a.waktu))).slice(0, 7);
  const kurang = tutup.filter((t) => (Number(t.selisih) || 0) < 0);
  if (kurang.length >= 2) {
    const tot = kurang.reduce((a, t) => a + -(Number(t.selisih) || 0), 0);
    temuan.push({ tingkat: 'Penting', hal: 'Uang di laci sering kurang', rinci: `${kurang.length} dari ${tutup.length} tutup buku terakhir kurang, total ${rp(tot)}`, saran: 'Hitung uang laci dengan teliti dan cek kembalian.' });
  } else if (kurang.length === 1) {
    temuan.push({ tingkat: 'Perhatian', hal: 'Ada tutup buku yang kurang', rinci: `Selisih ${rp(-(Number(kurang[0].selisih) || 0))} pada ${tglPanjang(tglDari(kurang[0].tanggal ? kurang[0].tanggal + 'T12:00:00' : kurang[0].waktu))}`, saran: 'Cocokkan dengan catatan penjualan hari itu.' });
  }
  // 4. Stok sering dikurangi lewat penyesuaian
  const adj = (db.mutasi || []).filter((m) => m.jenis === 'penyesuaian' && Number(m.jumlah) < 0 && tglDari(m.waktu) >= d30);
  const perProd = new Map();
  for (const m of adj) perProd.set(m.produk_id, (perProd.get(m.produk_id) || 0) + -Number(m.jumlah));
  for (const [id, jml] of [...perProd.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    if (jml >= 3) temuan.push({ tingkat: 'Perhatian', hal: 'Stok sering berkurang lewat penyesuaian', rinci: `${prod(id)?.nama || 'Produk dihapus'}: berkurang ${jml} dalam 30 hari`, saran: 'Cari tahu penyebabnya (rusak, hilang, atau salah catat).' });
  }
  // 5. Transaksi gagal
  const gagal = db.transaksi.filter((t) => !sah(t) && tglDari(t.waktu) >= d30);
  if (gagal.length >= 3) temuan.push({ tingkat: 'Perhatian', hal: 'Banyak transaksi gagal', rinci: `${gagal.length} transaksi gagal dalam 30 hari terakhir`, saran: 'Periksa di Riwayat Transaksi apa penyebabnya.' });
  // 6. Barang laku tapi stok habis
  const h7 = hitungPeriode(geser(hariIni, -6), hariIni);
  for (const x of h7.perProduk.slice(0, 15)) {
    const p = prod(x.id);
    if (p && (Number(p.stok) || 0) === 0) temuan.push({ tingkat: 'Penting', hal: 'Barang laku tetapi stok habis', rinci: `${p.nama}: terjual ${x.qty} dalam 7 hari, stok 0`, saran: 'Segera isi ulang supaya penjualan tidak hilang.' });
  }
  // 7. Penjualan hari ini jauh di bawah biasanya (hanya bila sudah sore)
  const sekarang = new Date();
  if (sekarang.getHours() >= 15) {
    const hi = hitungPeriode(hariIni, hariIni).omzet,
      rata = hitungPeriode(geser(hariIni, -7), geser(hariIni, -1)).omzet / 7;
    if (rata > 0 && hi < rata * 0.4) temuan.push({ tingkat: 'Perhatian', hal: 'Penjualan hari ini sepi', rinci: `${rp(hi)} dibanding rata-rata ${rp(rata)} per hari`, saran: 'Mungkin ada transaksi yang belum dicatat.' });
  }
  return temuan.sort((a, b) => (a.tingkat === b.tingkat ? 0 : a.tingkat === 'Penting' ? -1 : 1));
}

/* ----------------------------------------------------- ISIAN FORM ------- */

const SATUAN_UANG = (s, sat) => {
  const n = Number(String(s).replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return 0;
  return /^(ribu|rb|k)$/i.test(sat || '') ? n * 1000 : /^(juta|jt)$/i.test(sat || '') ? n * 1e6 : n;
};

/** Cari produk dari kalimat. | return: {produk, mirip:[...]} */
function cariProduk(t) {
  const kata = t
    .replace(/\d[\d.,]*/g, ' ')
    .split(/\s+/)
    .filter((k) => k.length > 2 && !/^(tambah|tambahkan|stok|barang|masuk|masukkan|catat|isi|input|beli|dengan|harga|rupiah|karung|dus|pack|pcs|buah|botol|bungkus|kg|liter|rusak|hilang|keluar|sebenarnya|rak|ada|yang|untuk|dong|ya|tolong|sesuaikan|kurangi|jadi|karena|dari|supplier|pemasok|ribu|juta|per)$/.test(k));
  if (!kata.length) return { produk: null, mirip: [] };
  const skor = db.produk
    .map((p) => {
      const n = p.nama.toLowerCase();
      return { p, s: kata.reduce((a, k) => a + (n.includes(k) ? 1 : 0), 0) / kata.length + (kata.every((k) => n.includes(k)) ? 1 : 0) };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (!skor.length) return { produk: null, mirip: [] };
  const atas = skor.filter((x) => x.s === skor[0].s);
  return atas.length === 1 || skor[0].s - (skor[1]?.s || 0) >= 0.5 ? { produk: skor[0].p, mirip: [] } : { produk: null, mirip: atas.slice(0, 4).map((x) => x.p) };
}

/** Siapkan isian form dari kalimat. | return: {ok, teks, isi?} */
function siapkanForm(t) {
  const { produk, mirip } = cariProduk(t);
  if (!produk) {
    return mirip.length
      ? { ok: false, teks: `Ada beberapa produk yang mirip: ${mirip.map((p) => p.nama).join(', ')}. Tulis nama produknya lebih lengkap ya.` }
      : { ok: false, teks: 'Produknya belum ketemu. Tulis nama produk sesuai di aplikasi, misalnya "tambah stok Beras Premium 5 kg 10 pcs harga 62 ribu".' };
  }
  let jenis = 'masuk';
  if (/rusak|hilang|dibuang|kadaluarsa|kedaluwarsa|keluar|dibawa pulang|dikonsumsi/.test(t)) jenis = 'keluar';
  if (/stok sebenarnya|di rak (ada|tinggal)|sesuaikan|samakan|hitung(an)? ulang|opname/.test(t)) jenis = 'penyesuaian';
  // harga: angka setelah kata harga / @ / rp
  let harga = 0;
  const mh = t.match(/(?:harga(?: beli)?|@|rp\.?)\s*(\d[\d.,]*)\s*(ribu|rb|k|juta|jt)?/);
  if (mh) harga = SATUAN_UANG(mh[1], mh[2]);
  const tanpaHarga = mh ? t.replace(mh[0], ' ') : t;
  // jumlah: angka pertama yang bukan bagian nama produk (angka yang sudah ada di nama produk diabaikan)
  const namaAngka = new Set((produk.nama.match(/\d+/g) || []));
  const semua = [...tanpaHarga.matchAll(/(\d[\d.,]*)\s*(pcs|pack|dus|karung|botol|bungkus|buah|kg|liter|biji|sachet)?/g)];
  let jumlah = 0;
  for (const m of semua) {
    const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) continue;
    // angka yang merupakan bagian nama produk (mis. "5 kg" pada "Beras Premium 5 kg") bukan jumlah
    if (produk.nama.toLowerCase().includes(`${m[1]} ${m[2] || ''}`.trim()) && (namaAngka.has(m[1]) || m[2])) continue;
    if (namaAngka.has(m[1]) && !m[2]) continue;
    jumlah = n;
    break;
  }
  if (!jumlah && jenis !== 'penyesuaian') {
    return { ok: false, teks: `Produknya ketemu: ${produk.nama}. Tinggal sebutkan jumlahnya, misalnya "tambah stok ${produk.nama} 10 pcs".` };
  }
  const cat = jenis === 'keluar' ? (/rusak/.test(t) ? 'Rusak' : /hilang/.test(t) ? 'Hilang' : 'Barang keluar') : jenis === 'penyesuaian' ? 'Penyesuaian dari asisten' : 'Barang masuk';
  const isi = { produkId: produk.id, jenis, jumlah: Math.round(jumlah), hargaBeli: jenis === 'masuk' ? harga || Number(produk.harga_beli) || 0 : null, catatan: cat };
  const nm = jenis === 'masuk' ? 'Barang Masuk' : jenis === 'keluar' ? 'Barang Keluar' : 'Penyesuaian';
  const baris = [`Formulir sudah kusiapkan. Isinya:`, `• Produk: ${produk.nama} (stok sekarang ${produk.stok})`, `• Jenis: ${nm}`, `• ${jenis === 'penyesuaian' ? 'Stok sebenarnya di rak' : 'Jumlah'}: ${isi.jumlah}`];
  if (jenis === 'masuk') baris.push(`• Harga beli: ${rp(isi.hargaBeli)}${harga ? '' : ' (memakai harga beli terakhir)'}`);
  baris.push('Tekan tombol di bawah untuk membuka formulirnya. Periksa dulu, lalu tekan Simpan. Belum ada yang tersimpan.');
  return { ok: true, teks: baris.join('\n'), isi };
}

/* ------------------------------------------------------ PENJAWAB -------- */

const TANYA_CARA = /\b(cara|bagaimana|gimana|apa itu|apa arti|maksud|kenapa|mengapa|fungsi)\b/;

/**
 * Cocokkan pertanyaan dengan kemampuan analisis. Mengembalikan null bila bukan pertanyaan angka/saran
 * (supaya dilanjutkan ke panduan/model).
 * | param: tanya (string), rentang ({dari,sampai}) dari cariRentang
 * | return: null | {teks, lampiran?: {jenis, dari, sampai, label}, aksi?: {tipe:'isiForm', isi, label}}
 */
export function jawabAnalisis(tanya, rentang = {}) {
  if (!siap()) return null;
  const t = bersihkan(tanya);
  if (!t) return null;

  /* --- Isi formulir stok --- */
  if (!TANYA_CARA.test(t) && /\b(tambah(kan)?|masuk(kan)?|catat(kan)?|input|isi(kan)?|kurangi|sesuaikan|samakan)\b/.test(t) && /\bstok\b|\bbarang masuk\b|\bbarang keluar\b/.test(t) && /\d/.test(t)) {
    const f = siapkanForm(t);
    return f.ok ? { teks: f.teks, aksi: { tipe: 'isiForm', isi: f.isi, label: 'Buka formulir stok yang sudah terisi' } } : { teks: f.teks };
  }
  // Pertanyaan arti/cara ("apa itu laba kotor?", "cara tutup buku") dijawab panduan, bukan angka toko.
  if (/\b(apa itu|apa arti|apa maksud|maksud|arti|pengertian|definisi|fungsi|caranya|cara|bagaimana cara|gimana cara)\b/.test(t)) return null;
  if (TANYA_CARA.test(t) && !/(omzet|terlaris|laba|belanja|ramai|sibuk|janggal|margin)/.test(t)) return null;

  /* --- Saran belanja --- */
  if (/saran belanja|rencana belanja|daftar belanja|(harus|perlu|mesti|sebaiknya|apa|barang apa|produk apa).{0,25}(beli|dibeli|belanja|dibelanjakan|kulak|restock|isi ulang|diisi ulang)|belanja ulang|perlu restock/.test(t)) {
    const s = saranBelanja();
    if (!s.length) return { teks: 'Belum ada yang perlu dibeli. Semua stok masih aman untuk 7 hari ke depan.' };
    const total = s.reduce((a, x) => a + x.biaya, 0);
    const baris = [`Ada ${s.length} produk yang sebaiknya dibeli ulang. Yang paling mendesak:`];
    s.slice(0, 7).forEach((x, i) => baris.push(`${i + 1}. ${x.p.nama}: stok ${x.stok}, beli sekitar ${x.beli} (${x.alasan.toLowerCase()})`));
    if (s.length > 7) baris.push(`…dan ${s.length - 7} produk lain. Minta "dalam bentuk Excel" kalau mau daftar lengkapnya.`);
    baris.push(`Perkiraan biaya belanja: ${rp(total)} (memakai harga beli terakhir).`);
    baris.push('Jumlah beli dihitung dari rata-rata penjualan 14 hari terakhir, untuk stok sekitar 2 minggu.');
    return { teks: baris.join('\n'), lampiran: { jenis: 'belanja', dari: '', sampai: '', label: `Unduh Saran Belanja (${s.length} baris)`, n: s.length } };
  }

  /* --- Hal janggal --- */
  if (/janggal|anomali|mencurigakan|\baneh\b|ada masalah|ada yang salah|periksa (toko|data|stok)|cek (toko|data)|kejanggalan|perlu diperhatikan/.test(t)) {
    const j = cariJanggal();
    if (!j.length) return { teks: 'Tidak ada yang janggal. Stok, harga, dan tutup buku terlihat wajar.' };
    const baris = [`Ada ${j.length} hal yang perlu dicek:`];
    j.slice(0, 6).forEach((x, i) => baris.push(`${i + 1}. ${x.hal}. ${x.rinci}. ${x.saran}`));
    if (j.length > 6) baris.push(`…dan ${j.length - 6} temuan lain. Minta "dalam bentuk Excel" kalau mau daftar lengkapnya.`);
    return { teks: baris.join('\n'), lampiran: { jenis: 'janggal', dari: '', sampai: '', label: `Unduh Hasil Pemeriksaan (${j.length} baris)`, n: j.length } };
  }

  /* --- Margin / untung tipis --- */
  if (/margin|(untung|laba)\w*\s+(yang\s+)?(paling\s+)?(tipis|kecil|sedikit)|\brugi\b|paling tidak untung/.test(t) && !/omzet/.test(t)) {
    const m = dataMargin();
    if (!m.length) return { teks: 'Belum ada produk dengan harga jual untuk dihitung.' };
    const baris = ['Produk dengan untung paling tipis (untung dibanding harga jual):'];
    m.slice(0, 5).forEach((x, i) => baris.push(`${i + 1}. ${x.p.nama}: untung ${rp(x.untung)} per pcs (${x.persen.toFixed(1).replace('.', ',')}%)${x.untung < 0 ? ', RUGI' : ''}`));
    const rugi = m.filter((x) => x.untung < 0).length;
    if (rugi) baris.push(`Perhatian: ${rugi} produk dijual di bawah harga beli.`);
    return { teks: baris.join('\n'), lampiran: { jenis: 'margin', dari: '', sampai: '', label: `Unduh Margin Produk (${m.length} baris)`, n: m.length } };
  }

  /* --- Jam / hari ramai --- */
  if (/(jam|hari|waktu|kapan).{0,20}(ramai|sibuk|laris)|(ramai|sibuk).{0,15}(jam|hari|kapan)/.test(t)) {
    const p = bacaPeriode(t, rentang, 'bulan');
    const h = hitungPeriode(p.dari, p.sampai);
    if (!h.n) return { teks: `Belum ada transaksi pada ${p.label}, jadi belum bisa dilihat kapan paling ramai.` };
    const jam = puncak(h.perJam),
      hari = puncak(h.perHari);
    return {
      teks: [
        `Berdasarkan ${h.n} transaksi (${p.label}):`,
        `Jam paling ramai: ${jam.map(([j, c]) => `pukul ${dua(j)}.00 (${c} transaksi)`).join(', ')}.`,
        `Hari paling ramai: ${hari.map(([d, c]) => `${HARI[d]} (${c} transaksi)`).join(', ')}.`
      ].join('\n')
    };
  }

  /* --- Terlaris --- */
  if (/terlaris|paling laku|paling laris|paling banyak (terjual|dibeli)|best ?seller|produk favorit/.test(t)) {
    const p = bacaPeriode(t, rentang, 'bulan');
    const h = hitungPeriode(p.dari, p.sampai);
    if (!h.perProduk.length) return { teks: `Belum ada penjualan pada ${p.label}.` };
    const baris = [`Produk terlaris ${p.label}:`];
    h.perProduk.slice(0, 5).forEach((x, i) => baris.push(`${i + 1}. ${x.nama}: ${angka(x.qty)} terjual (${rp(x.nilai)})`));
    return { teks: baris.join('\n'), lampiran: { jenis: 'terlaris', dari: p.dari, sampai: p.sampai, label: `Unduh Produk Terlaris (${h.perProduk.length} baris)`, n: h.perProduk.length } };
  }

  /* --- Ringkasan --- */
  if (/ringkas|rangkum|rekap|kabar toko|kondisi toko|gimana toko|bagaimana (kabar|kondisi) toko|laporan (hari|minggu|bulan)|performa toko/.test(t)) {
    const p = bacaPeriode(t, rentang, 'hari');
    const h = hitungPeriode(p.dari, p.sampai);
    const baris = [`Ringkasan ${p.label}:`];
    if (!h.n) baris.push('Belum ada penjualan.');
    else {
      baris.push(`• Penjualan: ${rp(h.omzet)} dari ${h.n} transaksi (rata-rata ${rp(h.omzet / h.n)} per transaksi)`);
      baris.push(`• Laba kotor: ${rp(h.laba)} (${h.omzet ? ((h.laba / h.omzet) * 100).toFixed(1).replace('.', ',') : 0}% dari penjualan)`);
      const b = banding(p.dari, p.sampai, h.omzet);
      if (b) baris.push(`• ${b}`);
      if (h.perProduk[0]) baris.push(`• Terlaris: ${h.perProduk.slice(0, 3).map((x) => `${x.nama} (${x.qty})`).join(', ')}`);
      if (h.n >= 3) {
        const j = puncak(h.perJam, 1)[0];
        if (j) baris.push(`• Paling ramai pukul ${dua(j[0])}.00`);
      }
    }
    const menipis = db.produk.filter((x) => (Number(x.stok) || 0) <= (Number(x.stok_minimum) || 0)).length;
    baris.push(menipis ? `• Stok: ${menipis} produk perlu diisi ulang` : '• Stok: semua masih aman');
    const tb = (db.tutup || []).slice().sort((a, b) => String(b.tanggal || b.waktu).localeCompare(String(a.tanggal || a.waktu)))[0];
    if (tb) {
      const s = Number(tb.selisih) || 0;
      baris.push(`• Tutup buku terakhir: ${s === 0 ? 'uang laci sesuai' : s < 0 ? 'uang laci kurang ' + rp(-s) : 'uang laci lebih ' + rp(s)}`);
    }
    return { teks: baris.join('\n'), lampiran: h.n ? { jenis: 'transaksi', dari: p.dari, sampai: p.sampai, label: `Unduh Riwayat Transaksi (${h.n} baris)`, n: h.n } : undefined };
  }

  /* --- Omzet / laba / jumlah transaksi --- */
  if (/omzet|penjualan|pendapatan|pemasukan|\blaba\b|untung|berapa.{0,15}(transaksi|terjual|jual)|jumlah transaksi/.test(t)) {
    const p = bacaPeriode(t, rentang, 'minggu');
    const h = hitungPeriode(p.dari, p.sampai);
    if (!h.n) return { teks: `Belum ada penjualan pada ${p.label}.` };
    const baris = [`Penjualan ${p.label}: ${rp(h.omzet)} dari ${h.n} transaksi.`, `Laba kotor: ${rp(h.laba)} (${h.omzet ? ((h.laba / h.omzet) * 100).toFixed(1).replace('.', ',') : 0}% dari penjualan).`];
    const b = banding(p.dari, p.sampai, h.omzet);
    if (b) baris.push(b);
    baris.push('Laba kotor belum dikurangi biaya toko seperti listrik, gaji, dan sewa.');
    return { teks: baris.join('\n'), lampiran: { jenis: 'transaksi', dari: p.dari, sampai: p.sampai, label: `Unduh Riwayat Transaksi (${h.n} baris)`, n: h.n } };
  }

  return null;
}

/**
 * Pertanyaan "kamu bisa apa?" — dijawab dengan daftar kemampuan asisten.
 * Dicek SEBELUM saringan penolakan, supaya pertanyaan tentang asisten sendiri tidak ditolak.
 * | param: tanya (string) | return: string jawaban, atau null bila bukan pertanyaan kemampuan
 */
export function jawabKemampuan(tanya) {
  const t = bersihkan(tanya);
  if (!t || t.length > 80) return null;
  // Hanya pertanyaan murni tentang kemampuan asisten. Kata sapaan/pengisi dibuang dulu, sisanya harus
  // persis salah satu bentuk di bawah; "bisa bantu hitung pajak?" sengaja TIDAK lolos (di luar konteks toko).
  const inti = t
    .replace(/\b(kamu|lu|lo|anda|kau|kalian|itu|yang|ini|ya|dong|sih|deh|nih|aja|saja|tuh|sebenarnya|sebenernya|sekarang|halo|hai|hi|hey|bot|ai|asisten)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const BENTUK = /^(bisa|dapat|mampu) (apa|ngapain|bantu apa|membantu apa)$|^apa bisa (dibantu|bantu)$|^(bantu|membantu) apa$|^apa (bisa|fitur|kemampuan|fungsi|tugas|kerja)( (kamu|lu|asisten))?$|^(apa|fitur|kemampuan|fungsi) (fitur|kemampuan|bisa)( (apa|kamu))?$|^(fitur|kemampuan|fungsi|tugas|help|bantuan|menu|siapa|apa)$|^siapa( (kamu|lu|asisten))?$|^(fitur|kemampuan) apa$/;
  if (!BENTUK.test(inti)) return null;
  return [
    'Aku asisten Toko Berkah. Yang bisa kubantu:',
    '1. Membaca data toko: "Ringkas toko hari ini", "Berapa omzet minggu ini?", "Produk apa yang paling laku bulan ini?", "Jam berapa toko paling ramai?"',
    '2. Saran: "Barang apa yang perlu dibeli?", "Produk mana untungnya paling tipis?", "Cek apa ada yang janggal di toko"',
    '3. Membuat Excel: "Minta riwayat transaksi dari 20 nov sampai 5 des 2026", atau tekan tombol unduh di bawah jawaban',
    '4. Menyiapkan formulir stok: "Tambah stok Beras Premium 5 kg 10 pcs harga 62 ribu" (kamu tinggal cek lalu Simpan)',
    '5. Cara memakai aplikasi: stok, produk, laporan, tutup buku, dan pemindai kode batang',
    'Semua angka kuambil langsung dari data tokomu, bukan kutebak.'
  ].join('\n');
}
