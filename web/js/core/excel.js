/* ==========================================================================
   TOKO BERKAH — core/excel.js
   Unduh data tabel sebagai berkas Excel (.xlsx) lengkap dengan logo toko.
   --------------------------------------------------------------------------
   KENAPA XLSX BUATAN SENDIRI: logo hanya bisa disisipkan ke format .xlsx
   (format .xls lama tidak punya tempat untuk gambar). Pustaka luar seperti
   SheetJS berukuran ratusan KB dan butuh internet, jadi berkas .xlsx disusun
   langsung di sini: .xlsx hanyalah kumpulan berkas XML yang dibungkus ZIP,
   dan pembungkus ZIP tanpa kompresi cukup ditulis sekitar 40 baris.

   Catatan penting: nilai uang dan angka dikirim sebagai NUMBER, bukan teks.
   Kalau dikirim sebagai teks ("Rp56.500"), Excel tidak bisa menjumlahkannya.
   ========================================================================== */

/* ---------------------------------------------------------------- ZIP ---- */

const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 sebuah deretan byte (dipakai oleh format ZIP). | param: b (Uint8Array) | return: number */
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABEL_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Bungkus berkas-berkas menjadi satu ZIP (tanpa kompresi).
 * | param: berkas (array {nama, isi: Uint8Array}) | return: Uint8Array
 */
function buatZip(berkas) {
  const bagian = [],
    pusat = [];
  let posisi = 0;
  const u16 = (n) => [n & 255, (n >> 8) & 255];
  const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const enc = new TextEncoder();
  // Waktu tetap (1 Jan 2026 00:00) — isi berkas tidak bergantung pada jam komputer.
  const waktu = u16(0),
    tanggal = u16(((2026 - 1980) << 9) | (1 << 5) | 1);
  for (const { nama, isi } of berkas) {
    const n = enc.encode(nama),
      crc = crc32(isi);
    const kepala = [
      ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...waktu, ...tanggal,
      ...u32(crc), ...u32(isi.length), ...u32(isi.length), ...u16(n.length), ...u16(0)
    ];
    bagian.push(new Uint8Array(kepala), n, isi);
    pusat.push(
      new Uint8Array([
        ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...waktu, ...tanggal,
        ...u32(crc), ...u32(isi.length), ...u32(isi.length), ...u16(n.length), ...u16(0), ...u16(0),
        ...u16(0), ...u16(0), ...u32(0), ...u32(posisi)
      ]),
      n
    );
    posisi += kepala.length + n.length + isi.length;
  }
  const ukuranPusat = pusat.reduce((a, x) => a + x.length, 0);
  const akhir = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(berkas.length), ...u16(berkas.length),
    ...u32(ukuranPusat), ...u32(posisi), ...u16(0)
  ]);
  const semua = [...bagian, ...pusat, akhir];
  const hasil = new Uint8Array(semua.reduce((a, x) => a + x.length, 0));
  let o = 0;
  for (const x of semua) (hasil.set(x, o), (o += x.length));
  return hasil;
}

/* ---------------------------------------------------------------- XML ---- */

/** Buang karakter yang tidak sah dalam XML (mis. 0x00–0x08 dari data impor). */
const xmlBersih = (s) =>
  String(s ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

/** Escape untuk isi & atribut XML. */
const xmlEsc = (s) =>
  xmlBersih(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Nama sheet Excel tidak boleh >31 karakter atau memuat : \ / ? * [ ] */
const namaSheet = (n) => String(n || 'Data').replace(/[:\\/?*[\]]/g, '-').slice(0, 31) || 'Data';

/** Nomor kolom -> huruf Excel (1 -> A, 27 -> AA). */
const hurufKolom = (n) => {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Gaya sel isi: indeks di cellXfs (4 + jenis*2 + selang-seling). */
const JENIS = { T: 0, C: 1, M: 2, N: 3, U: 4 };
const idGaya = (k, zebra) => 4 + JENIS[k.uang ? 'U' : k.tipe === 'Number' ? (k.tengah ? 'M' : 'N') : k.tengah ? 'C' : 'T'] * 2 + (zebra ? 1 : 0);

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;Rp&quot;#,##0;[Red]-&quot;Rp&quot;#,##0"/><numFmt numFmtId="165" formatCode="#,##0;[Red]-#,##0"/></numFmts>
<fonts count="6">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="16"/><color rgb="FF092C4C"/><name val="Calibri"/></font>
<font><i/><sz val="10"/><color rgb="FF5B7188"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><sz val="11"/><color rgb="FF1F2D3D"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FF092C4C"/><name val="Calibri"/></font>
</fonts>
<fills count="5">
<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1B6FB5"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF3F8FD"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEAF2FB"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="4">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD5E0EB"/></left><right style="thin"><color rgb="FFD5E0EB"/></right><top style="thin"><color rgb="FFD5E0EB"/></top><bottom style="thin"><color rgb="FFD5E0EB"/></bottom><diagonal/></border>
<border><left style="thin"><color rgb="FF1B6FB5"/></left><right style="thin"><color rgb="FF1B6FB5"/></right><top style="thin"><color rgb="FF1B6FB5"/></top><bottom style="thin"><color rgb="FF1B6FB5"/></bottom><diagonal/></border>
<border><left/><right/><top style="medium"><color rgb="FF1B6FB5"/></top><bottom style="medium"><color rgb="FF1B6FB5"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="16">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
${[
  ['left', 0, 1],
  ['center', 0, 0],
  ['center', 1, 0],
  ['right', 165, 0],
  ['right', 164, 0]
]
  .map(([r, f, ind]) =>
    [0, 1]
      .map(
        (z) =>
          `<xf numFmtId="${f}" fontId="4" fillId="${z ? 3 : 0}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="${z ? 1 : 0}" applyBorder="1" applyAlignment="1"><alignment horizontal="${r}" vertical="center"${ind ? ' indent="1"' : ''}/></xf>`
      )
      .join('')
  )
  .join('\n')}
<xf numFmtId="0" fontId="5" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="5" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** Sel teks sebaris. */
const selTeks = (ref, teks, gaya) =>
  `<c r="${ref}" s="${gaya}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(teks)}</t></is></c>`;

/**
 * Susun berkas .xlsx: logo toko, judul, keterangan, kepala tabel berwarna, garis tipis + baris selang-seling,
 * format Rp/angka, baris jumlah (rumus SUM) untuk kolom uang, kepala beku, saring otomatis, dan cetak landscape.
 * @param {string} judul  nama sheet & judul laporan
 * @param {Array<{label:string, tipe?:string, lebar?:number, uang?:boolean, tengah?:boolean, jumlah?:boolean}>} kolom
 * @param {Array<Array<any>>} baris  array of array, urut sesuai kolom
 * @param {string[]} [ket]  baris keterangan di bawah judul
 * @param {Uint8Array|null} [logo]  isi berkas PNG logo (boleh kosong)
 * @return {Uint8Array} isi berkas .xlsx
 */
export function bikinXlsx(judul, kolom, baris, ket = [], logo = null) {
  const n = kolom.length,
    akhirKol = hurufKolom(Math.max(n, 1));
  const rows = [];
  let r = 1;
  // Baris 1: tempat logo. Baris 2: judul. Lalu keterangan dan jarak.
  rows.push(`<row r="${r}" ht="48" customHeight="1"/>`);
  const gabung = [];
  r++;
  rows.push(`<row r="${r}" ht="26" customHeight="1">${selTeks('A' + r, judul, 1)}</row>`);
  gabung.push(`A${r}:${akhirKol}${r}`);
  for (const t of ket) {
    r++;
    rows.push(`<row r="${r}">${selTeks('A' + r, t, 2)}</row>`);
    gabung.push(`A${r}:${akhirKol}${r}`);
  }
  r++;
  rows.push(`<row r="${r}" ht="6" customHeight="1"/>`);
  r++;
  const barisKepala = r;
  rows.push(
    `<row r="${r}" ht="24" customHeight="1">${kolom.map((k, i) => selTeks(hurufKolom(i + 1) + r, k.label, 3)).join('')}</row>`
  );
  baris.forEach((data, ri) => {
    r++;
    const sel = kolom
      .map((k, i) => {
        const ref = hurufKolom(i + 1) + r,
          v = data[i],
          g = idGaya(k, ri % 2 === 1);
        if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${g}"/>`;
        if (k.tipe === 'Number' && Number.isFinite(v)) return `<c r="${ref}" s="${g}"><v>${v}</v></c>`;
        return selTeks(ref, v, g);
      })
      .join('');
    rows.push(`<row r="${r}" ht="20" customHeight="1">${sel}</row>`);
  });
  const awal = barisKepala + 1,
    akhir = r;
  if (kolom.some((k) => k.jumlah) && baris.length) {
    r++;
    const sel = kolom
      .map((k, i) => {
        const h = hurufKolom(i + 1);
        if (k.jumlah) {
          const total = baris.reduce((a, x) => a + (Number(x[i]) || 0), 0);
          return `<c r="${h}${r}" s="15"><f>SUM(${h}${awal}:${h}${akhir})</f><v>${total}</v></c>`;
        }
        return i === 0 ? selTeks(h + r, 'Jumlah', 14) : `<c r="${h}${r}" s="14"/>`;
      })
      .join('');
    rows.push(`<row r="${r}" ht="22" customHeight="1">${sel}</row>`);
  }
  const cols = kolom
    .map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${(((k.lebar || 110) / 5.6) | 0) || 12}" customWidth="1"/>`)
    .join('');
  const rentang = `A${barisKepala}:${akhirKol}${Math.max(akhir, barisKepala)}`;
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${akhirKol}${r}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0" tabSelected="1"><pane ySplit="${barisKepala}" topLeftCell="A${barisKepala + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${barisKepala + 1}" sqref="A${barisKepala + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${rows.join('')}</sheetData>
<autoFilter ref="${rentang}"/>
<mergeCells count="${gabung.length}">${gabung.map((g) => `<mergeCell ref="${g}"/>`).join('')}</mergeCells>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
${logo ? '<drawing r:id="rId1"/>' : ''}
</worksheet>`;

  const nm = xmlEsc(namaSheet(judul));
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const enc = new TextEncoder();
  const berkas = [
    {
      nama: '[Content_Types].xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${logo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}</Types>`
    },
    {
      nama: '_rels/.rels',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    },
    {
      nama: 'xl/workbook.xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets><sheet name="${nm}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${nm}'!$A$${barisKepala}:$${akhirKol}$${Math.max(akhir, barisKepala)}</definedName></definedNames></workbook>`
    },
    {
      nama: 'xl/_rels/workbook.xml.rels',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`
    },
    { nama: 'xl/styles.xml', isi: STYLES },
    { nama: 'xl/worksheets/sheet1.xml', isi: sheet }
  ].map((b) => ({ nama: b.nama, isi: enc.encode(b.isi) }));

  if (logo) {
    // Logo 1000x366 piksel ditampilkan setinggi 52 piksel di pojok kiri atas.
    const cy = 52 * 9525,
      cx = Math.round((cy * 1000) / 366);
    berkas.push(
      {
        nama: 'xl/worksheets/_rels/sheet1.xml.rels',
        isi: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`)
      },
      {
        nama: 'xl/drawings/drawing1.xml',
        isi: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>95250</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>47625</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo Toko Berkah" descr="Logo Toko Berkah"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${REL}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`)
      },
      {
        nama: 'xl/drawings/_rels/drawing1.xml.rels',
        isi: enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/image" Target="../media/logo.png"/></Relationships>`)
      },
      { nama: 'xl/media/logo.png', isi: logo }
    );
  }
  return buatZip(berkas);
}

/* ------------------------------------------------------------ UNDUHAN ---- */

let logoCache = null;

/** Ambil berkas logo (sekali saja, lalu disimpan). Gagal = tanpa logo, unduhan tetap jalan. | return: Promise<Uint8Array|null> */
async function ambilLogo() {
  if (logoCache) return logoCache;
  try {
    const res = await fetch(new URL('../../assets/logo.png', import.meta.url));
    if (!res.ok) return null;
    logoCache = new Uint8Array(await res.arrayBuffer());
  } catch {
    logoCache = null;
  }
  return logoCache;
}

// Muat logo lebih awal supaya unduhan pertama tidak menunggu.
ambilLogo();

/** Ubah "Laporan Penjualan" + tanggal jadi nama berkas aman: laporan-penjualan-2026-11-27.xlsx */
function namaBerkas(judul) {
  const tgl = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const dasar = String(judul || 'data')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${dasar || 'data'}-${tgl.getFullYear()}-${p(tgl.getMonth() + 1)}-${p(tgl.getDate())}.xlsx`;
}

/**
 * Unduh tabel sebagai berkas Excel.
 * @param {string} judul   dipakai untuk nama sheet & nama berkas
 * @param {Array<{label:string, tipe?:string, lebar?:number}>} kolom
 * @param {Array<Array<any>>} baris
 * @param {string[]} [ket]  baris keterangan di bawah judul
 * @return {boolean} true bila unduhan dimulai (berkas disusun sesaat setelahnya)
 */
export function unduhXls(judul, kolom, baris, ket) {
  if (!baris || !baris.length) return false;
  (async () => {
    const logo = await ambilLogo();
    const isi = bikinXlsx(judul, kolom, baris, ket, logo);
    const blob = new Blob([isi], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = namaBerkas(judul);
    a.style.display = 'none';
    document.body.append(a);
    a.click();
    a.remove();
    // Beri jeda sebelum dilepas: browser butuh URL tetap hidup saat unduhan mulai.
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  })().catch((e) => console.error('Unduh Excel gagal:', e));
  return true;
}
