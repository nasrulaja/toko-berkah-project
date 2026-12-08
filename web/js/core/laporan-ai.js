/* ==========================================================================
   TOKO BERKAH — core/laporan-ai.js
   Menyusun data laporan dari database untuk diunduh sebagai Excel.

   Semua angka diambil dari db (Supabase), BUKAN dari jawaban model.
   Jadi berkas yang diunduh selalu cocok dengan isi aplikasi.
   ========================================================================== */

import { db, sah } from './db.js?v=20261212a';
import { dataTerlaris, saranBelanja, dataMargin, cariJanggal } from './ai-analisis.js?v=20261212a';

/* Versi di atas HARUS sama dengan yang dipakai pages.js/app.js. Bila berbeda,
   browser memuat db.js sebagai modul kedua dengan variabel db sendiri yang
   tidak pernah diisi load(), sehingga db tetap undefined dan laporan gagal
   dengan galat "Cannot read properties of undefined". */

/** Pastikan data sudah termuat sebelum menyusun laporan. | param: - | return: true bila siap */
const siap = () =>
  !!db &&
  Array.isArray(db.tutup) &&
  Array.isArray(db.produk) &&
  Array.isArray(db.kategori) &&
  Array.isArray(db.transaksi) &&
  Array.isArray(db.mutasi);


/** Nama kategori dari id. | param: id | return: string */
const namaKategori = (id) => (db.kategori.find((k) => k.id == id) || {}).nama || '-';

/** Ubah ISO/tanggal jadi 'YYYY-MM-DD' untuk dibandingkan. | param: w | return: string */
const tglDari = (w) => {
  const d = new Date(w);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Format waktu jadi teks Indonesia ringkas. | param: w | return: string */
const waktuId = (w) => {
  const d = new Date(w);
  if (Number.isNaN(d.getTime())) return '-';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Tanggal Indonesia panjang, untuk keterangan berkas. | param: s ('YYYY-MM-DD') | return: string */
export function tglPanjang(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return `${d} ${bulan[m - 1]} ${y}`;
}
/**
 * Susun kolom + baris untuk satu jenis laporan.
 * | param: jenis ('menipis'|'transaksi'|'produk'|'mutasi'), opsi {dari, sampai}
 * | return: {judul, kolom, baris, ket, kosong} — kosong=true bila tak ada data
 */
export function susunLaporan(jenis, opsi = {}) {
  const { dari = '', sampai = '' } = opsi;
  /* Data belum termuat: kembalikan laporan kosong, bukan galat teknis.
     Tanpa ini, db yang masih undefined membuat seluruh halaman gagal. */
  if (!siap()) return { judul: 'Data belum siap', kolom: [], baris: [], ket: [], kosong: true };
  const hasil = susunInti(jenis, dari, sampai);
  return potong(hasil, opsi.batas, opsi.urut);
}

/**
 * Terapkan batas jumlah baris dan urutan pada hasil laporan.
 * Kolom angka pertama sesudah kolom teks dipakai sebagai kunci urut.
 * | param: hasil (objek laporan), batas (number), urut ('turun'|'naik'|'')
 */
function potong(hasil, batas, urut) {
  const n = Number(batas) || 0;
  if (!n || !urut || !Array.isArray(hasil.baris) || hasil.baris.length < 2) return hasil;

  // Pilih kolom kunci urut: utamakan kolom bernama Total/Nilai/Omzet/Jumlah,
  // kalau tidak ada pakai kolom angka pertama (bukan kolom Nomor).
  const cariIdx = (pola) =>
    hasil.kolom.findIndex((k) => pola.test(String(k.label || '')) && !k.tengah);
  let idx = cariIdx(/total|nilai|omzet|pendapatan|subtotal/i);
  if (idx < 0) idx = cariIdx(/jual|beli|harga|stok|kurang|qty|jumlah/i);
  if (idx < 0)
    idx = hasil.kolom.reduce(
      (a, k, i) => (/Number/i.test(k.tipe || '') && !k.tengah ? i : a),
      -1
    );
  const kunci = idx >= 0 ? idx : 0;

  const baris = hasil.baris
    .slice()
    .sort((x, y) => {
      const a = Number(x[kunci]) || 0;
      const b = Number(y[kunci]) || 0;
      return urut === 'naik' ? a - b : b - a;
    })
    .slice(0, n)
    .map((r, i) => [i + 1, ...r.slice(1)]);

  return { ...hasil, baris, judul: hasil.judul + ' — ' + n + ' teratas' };
}

/** Penyusun isi laporan per jenis. Dipanggil oleh susunLaporan. */
function susunInti(jenis, dari, sampai) {

  if (jenis === 'terlaris') {
    const hari = new Date(),
      p2 = (n) => String(n).padStart(2, '0'),
      kunciHari = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const aw = dari || kunciHari(new Date(hari.getFullYear(), hari.getMonth(), 1)),
      ak = sampai || kunciHari(hari);
    const rows = dataTerlaris(aw, ak);
    return {
      judul: 'Produk Terlaris',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Produk', lebar: 220 },
        { label: 'Kategori', lebar: 130 },
        { label: 'Jumlah Terjual', tipe: 'Number', tengah: true, lebar: 100 },
        { label: 'Nilai Penjualan', tipe: 'Number', uang: true, jumlah: true, lebar: 130 }
      ],
      baris: rows,
      ket: ['Dibuat: ' + waktuId(new Date()), `Periode: ${tglPanjang(aw)} s/d ${tglPanjang(ak)}`, 'Urut dari yang paling banyak terjual. Transaksi gagal tidak dihitung'],
      kosong: rows.length === 0
    };
  }

  if (jenis === 'belanja') {
    const s = saranBelanja();
    return {
      judul: 'Saran Belanja',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Produk', lebar: 220 },
        { label: 'Kategori', lebar: 120 },
        { label: 'Stok Sekarang', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Stok Minimum', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Terjual / Hari', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Saran Beli', tipe: 'Number', tengah: true, lebar: 80 },
        { label: 'Harga Beli', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Perkiraan Biaya', tipe: 'Number', uang: true, jumlah: true, lebar: 120 },
        { label: 'Alasan', lebar: 200 }
      ],
      baris: s.map((x, i) => [
        i + 1,
        x.p.nama,
        namaKategori(x.p.kategori_id),
        x.stok,
        x.min,
        Math.round(x.laju * 10) / 10,
        x.beli,
        Number(x.p.harga_beli) || 0,
        x.biaya,
        x.alasan
      ]),
      ket: ['Dibuat: ' + waktuId(new Date()), 'Jumlah beli dihitung dari rata-rata penjualan 14 hari terakhir, untuk stok sekitar 2 minggu', 'Biaya memakai harga beli terakhir'],
      kosong: s.length === 0
    };
  }

  if (jenis === 'margin') {
    const m = dataMargin();
    return {
      judul: 'Margin Produk',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Produk', lebar: 220 },
        { label: 'Kategori', lebar: 120 },
        { label: 'Harga Beli', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Harga Jual', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Untung / pcs', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Untung (%)', tipe: 'Number', tengah: true, lebar: 90 }
      ],
      baris: m.map((x, i) => [i + 1, x.p.nama, namaKategori(x.p.kategori_id), x.beli, x.jual, x.untung, Math.round(x.persen * 10) / 10]),
      ket: ['Dibuat: ' + waktuId(new Date()), 'Urut dari untung paling tipis. Untung (%) = untung dibanding harga jual'],
      kosong: m.length === 0
    };
  }

  if (jenis === 'janggal') {
    const j = cariJanggal();
    return {
      judul: 'Hasil Pemeriksaan Toko',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Tingkat', lebar: 80 },
        { label: 'Temuan', lebar: 220 },
        { label: 'Rincian', lebar: 320 },
        { label: 'Saran', lebar: 320 }
      ],
      baris: j.map((x, i) => [i + 1, x.tingkat, x.hal, x.rinci, x.saran]),
      ket: ['Dibuat: ' + waktuId(new Date()), 'Penting = sebaiknya dibereskan segera. Perhatian = baik dicek'],
      kosong: j.length === 0
    };
  }

  if (jenis === 'menipis') {
    const rows = db.produk
      .filter((p) => Number(p.stok) <= Number(p.stok_minimum))
      .sort((a, b) => a.stok - b.stok);
    return {
      judul: 'Stok Menipis',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Produk', lebar: 200 },
        { label: 'Kode Batang', lebar: 110 },
        { label: 'Kategori', lebar: 120 },
        { label: 'Stok', tipe: 'Number', tengah: true, lebar: 60 },
        { label: 'Stok Minimum', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Kurang', tipe: 'Number', tengah: true, lebar: 70 },
        { label: 'Status', lebar: 80 },
        { label: 'Harga Beli', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Nilai Kulak', tipe: 'Number', uang: true, jumlah: true, lebar: 110 }
      ],
      baris: rows.map((p, i) => {
        const stok = Number(p.stok) || 0;
        const min = Number(p.stok_minimum) || 0;
        const kurang = Math.max(0, min - stok);
        return [
          i + 1,
          p.nama,
          p.barcode || '-',
          namaKategori(p.kategori_id),
          stok,
          min,
          kurang,
          stok <= 0 ? 'Habis' : 'Menipis',
          Number(p.harga_beli) || 0,
          kurang * (Number(p.harga_beli) || 0)
        ];
      }),
      ket: ['Dibuat: ' + waktuId(new Date()), 'Isi: produk dengan stok sama atau di bawah stok minimum'],
      kosong: rows.length === 0
    };
  }

  if (jenis === 'transaksi') {
    let rows = db.transaksi.filter(sah);
    if (dari) rows = rows.filter((t) => tglDari(t.waktu) >= dari);
    if (sampai) rows = rows.filter((t) => tglDari(t.waktu) <= sampai);
    rows = rows.slice().sort((a, b) => new Date(a.waktu) - new Date(b.waktu));

    const ket = ['Dibuat: ' + waktuId(new Date())];
    if (dari || sampai) ket.push(`Periode: ${tglPanjang(dari) || 'awal'} s/d ${tglPanjang(sampai) || 'akhir'}`);
    else ket.push('Periode: semua data');
    ket.push('Transaksi berstatus gagal tidak dihitung');

    return {
      judul: 'Riwayat Transaksi',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Kode', lebar: 130 },
        { label: 'Waktu', lebar: 120 },
        { label: 'Total', tipe: 'Number', uang: true, jumlah: true, lebar: 110 },
        { label: 'Uang Diterima', tipe: 'Number', uang: true, jumlah: true, lebar: 120 },
        { label: 'Kembalian', tipe: 'Number', uang: true, jumlah: true, lebar: 100 },
        { label: 'Status', lebar: 80 }
      ],
      baris: rows.map((t, i) => [
        i + 1,
        t.kode || '-',
        waktuId(t.waktu),
        Number(t.total) || 0,
        Number(t.uang_diterima) || 0,
        Number(t.kembalian) || 0,
        'Berhasil'
      ]),
      ket,
      kosong: rows.length === 0
    };
  }




  if (jenis === 'produk') {
    const rows = db.produk.slice().sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'id'));
    return {
      judul: 'Daftar Produk',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Produk', lebar: 200 },
        { label: 'Kode Batang', lebar: 110 },
        { label: 'Kategori', lebar: 120 },
        { label: 'Stok', tipe: 'Number', tengah: true, lebar: 60 },
        { label: 'Stok Minimum', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Harga Jual', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Harga Beli', tipe: 'Number', uang: true, lebar: 100 },
        { label: 'Nilai Stok', tipe: 'Number', uang: true, jumlah: true, lebar: 110 }
      ],
      baris: rows.map((p, i) => [
        i + 1,
        p.nama,
        p.barcode || '-',
        namaKategori(p.kategori_id),
        Number(p.stok) || 0,
        Number(p.stok_minimum) || 0,
        Number(p.harga ?? p.harga_jual) || 0,
        Number(p.harga_beli) || 0,
        (Number(p.stok) || 0) * (Number(p.harga ?? p.harga_jual) || 0)
      ]),
      ket: ['Dibuat: ' + waktuId(new Date()), `Isi: seluruh produk (${rows.length})`],
      kosong: rows.length === 0
    };
  }

  if (jenis === 'mutasi') {
    let rows = db.mutasi.slice();
    if (dari) rows = rows.filter((m) => tglDari(m.waktu) >= dari);
    if (sampai) rows = rows.filter((m) => tglDari(m.waktu) <= sampai);
    rows.sort((a, b) => new Date(a.waktu) - new Date(b.waktu));

    const ket = ['Dibuat: ' + waktuId(new Date())];
    if (dari || sampai) ket.push(`Periode: ${tglPanjang(dari) || 'awal'} s/d ${tglPanjang(sampai) || 'akhir'}`);
    else ket.push('Periode: semua data');

    return {
      judul: 'Mutasi Stok',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Waktu', lebar: 120 },
        { label: 'Produk', lebar: 190 },
        { label: 'Jenis', lebar: 100 },
        { label: 'Jumlah', tipe: 'Number', tengah: true, lebar: 70 },
        { label: 'Stok Sebelum', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Stok Sesudah', tipe: 'Number', tengah: true, lebar: 90 },
        { label: 'Catatan', lebar: 160 }
      ],
      baris: rows.map((m, i) => {
        const p = db.produk.find((x) => x.id == m.produk_id) || {};
        return [
          i + 1,
          waktuId(m.waktu),
          p.nama || '-',
          m.jenis || '-',
          Number(m.jumlah) || 0,
          Number(m.stok_sebelum) || 0,
          Number(m.stok_sesudah) || 0,
          m.catatan || '-'
        ];
      }),
      ket,
      kosong: rows.length === 0
    };
  }

  if (jenis === 'tutupbuku') {
    const jn = { harian: 'Harian', bulanan: 'Bulanan', tahunan: 'Tahunan' };
    let rows = (db.tutup || []).slice();
    // Periode ditentukan dari tanggal yang ditutup, bukan jam proses.
    const tglTutup = (x) => tglDari(x.tanggal ? x.tanggal + 'T12:00:00' : x.waktu);
    if (dari) rows = rows.filter((x) => tglTutup(x) >= dari);
    if (sampai) rows = rows.filter((x) => tglTutup(x) <= sampai);
    rows.sort((a, b) => (tglTutup(a) < tglTutup(b) ? 1 : -1));

    const ket = ['Dibuat: ' + waktuId(new Date())];
    if (dari || sampai) ket.push(`Periode: ${tglPanjang(dari) || 'awal'} s/d ${tglPanjang(sampai) || 'akhir'}`);
    else ket.push('Periode: semua data');

    let totalSistem = 0,
      totalFisik = 0;
    const baris = rows.map((x, i) => {
      const sistem = Number(x.pendapatan ?? x.total_sistem ?? 0) || 0;
      const fisik = Number(x.uang_fisik ?? x.total_sistem ?? 0) || 0;
      const selisih = Number(x.selisih) || 0;
      totalSistem += sistem;
      totalFisik += fisik;
      return [
        i + 1,
        `${x.periode || tglPanjang(tglTutup(x)) || '-'} (${jn[x.jenis] || 'Harian'})`,
        sistem,
        fisik,
        selisih,
        selisih === 0 ? 'Sesuai' : selisih < 0 ? 'Kurang' : 'Lebih'
      ];
    });

    ket.push(`Total penjualan sistem: ${baris.length ? totalSistem : 0}`);
    ket.push(`Total uang di laci: ${baris.length ? totalFisik : 0}`);
    const selisihTotal = totalFisik - totalSistem;
    ket.push(
      `Selisih keseluruhan: ${selisihTotal} (${selisihTotal === 0 ? 'sesuai' : selisihTotal < 0 ? 'kurang' : 'lebih'})`
    );

    return {
      judul: 'Riwayat Tutup Buku',
      kolom: [
        { label: 'No', tipe: 'Number', tengah: true, lebar: 40 },
        { label: 'Periode', lebar: 200 },
        { label: 'Penjualan Sistem', tipe: 'Number', uang: true, lebar: 130 },
        { label: 'Uang di Laci', tipe: 'Number', uang: true, lebar: 130 },
        { label: 'Selisih', tipe: 'Number', uang: true, lebar: 110 },
        { label: 'Status', lebar: 90 }
      ],
      baris,
      ket,
      kosong: baris.length === 0
    };
  }

  return { judul: 'Laporan', kolom: [], baris: [], ket: [], kosong: true };
}
