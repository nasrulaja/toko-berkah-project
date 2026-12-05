/* ==========================================================================
   TOKO BERKAH — core/excel.js
   Unduh data tabel sebagai berkas Excel (.xls).
   --------------------------------------------------------------------------
   KENAPA BUKAN XLSX: pustaka xlsx (SheetJS) ukurannya ratusan KB dan dulu
   punya celah keamanan; menambah dependensi CDN juga membuat aplikasi butuh
   internet. Berkas di sini memakai SpreadsheetML 2003 — format XML resmi
   Microsoft yang dibuka Excel, LibreOffice, dan Google Sheets tanpa peringatan
   "format tidak cocok" seperti yang muncul pada CSV yang diubah namanya.

   Catatan penting: nilai uang dan angka dikirim sebagai NUMBER, bukan teks.
   Kalau dikirim sebagai teks ("Rp56.500"), Excel tidak bisa menjumlahkannya
   dan pengguna harus membersihkan datanya sendiri. Karena itu rp() TIDAK
   dipakai di sini — hanya angka mentah.
   ========================================================================== */

/** Buang karakter yang tidak sah dalam XML (mis. 0x00–0x08 dari data impor). */
const xmlBersih = (s) =>
  String(s ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

/** Escape untuk isi & atribut XML. */
const xmlEsc = (s) =>
  xmlBersih(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Nama sheet Excel tidak boleh >31 karakter atau memuat : \ / ? * [ ] */
function namaSheet(n) {
  return (String(n || 'Data').replace(/[:\\/?*[\]]/g, '-').slice(0, 31) || 'Data');
}

/** Bikin satu sel SpreadsheetML. | param: v (nilai), tipe ('Number'|'String'|'DateTime') */
function sel(v, tipe) {
  if (v === null || v === undefined || v === '') return '<Cell/>';
  if (tipe === 'Number' && Number.isFinite(v)) return `<Cell><Data ss:Type="Number">${v}</Data></Cell>`;
  return `<Cell><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`;
}

/** Nomor kolom -> huruf Excel (1 -> A, 27 -> AA). */
const hurufKolom = (n) => {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Gaya sel: jenis (t teks, n angka, u uang, c tengah) + selang-seling (z). */
const gaya = (k, zebra) => `s${k.uang ? 'U' : k.tipe === 'Number' ? (k.tengah ? 'M' : 'N') : k.tengah ? 'C' : 'T'}${zebra ? 'Z' : ''}`;

/** Bikin satu sel dengan gaya. */
function selG(v, k, zebra) {
  const id = gaya(k, zebra);
  if (v === null || v === undefined || v === '') return `<Cell ss:StyleID="${id}"/>`;
  if (k.tipe === 'Number' && Number.isFinite(v)) return `<Cell ss:StyleID="${id}"><Data ss:Type="Number">${v}</Data></Cell>`;
  return `<Cell ss:StyleID="${id}"><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`;
}

/**
 * Susun isi berkas SpreadsheetML yang rapi: judul toko, keterangan (periode/status/waktu cetak),
 * kepala tabel berwarna, garis tipis + baris selang-seling, format Rp/angka, baris jumlah untuk kolom uang,
 * kepala beku, saring otomatis (filter), dan tata letak cetak landscape selebar satu halaman.
 * @param {string} judul  nama sheet & judul laporan
 * @param {Array<{label:string, tipe?:string, lebar?:number, uang?:boolean, tengah?:boolean, jumlah?:boolean}>} kolom
 * @param {Array<Array<any>>} baris  array of array, urut sesuai kolom
 * @param {string[]} [ket]  baris keterangan di bawah judul
 * @return {string} XML siap unduh
 */
export function bikinXls(judul, kolom, baris, ket = []) {
  const n = kolom.length,
    lebar = kolom
      .map((k, i) => `<Column ss:Index="${i + 1}" ss:AutoFitWidth="0" ss:Width="${k.lebar || 110}"/>`)
      .join('');
  const gabung = (txt, id, tinggi) =>
    `<Row${tinggi ? ` ss:Height="${tinggi}"` : ''}><Cell ss:StyleID="${id}" ss:MergeAcross="${Math.max(n - 1, 0)}"><Data ss:Type="String">${xmlEsc(txt)}</Data></Cell></Row>`;
  const atas = [gabung('Toko Berkah — ' + judul, 'sJudul', 26), ...ket.map((t) => gabung(t, 'sKet')), '<Row ss:Height="6"/>'];
  const barisKepala = atas.length + 1;
  const kepala = `<Row ss:Height="24">${kolom.map((k) => `<Cell ss:StyleID="sKepala"><Data ss:Type="String">${xmlEsc(k.label)}</Data></Cell>`).join('')}</Row>`;
  const isi = baris.map((r, ri) => `<Row ss:Height="20">${kolom.map((k, i) => selG(r[i], k, ri % 2 === 1)).join('')}</Row>`).join('');
  // Baris jumlah: rumus SUM supaya ikut berubah bila pengguna mengubah angka.
  const awal = barisKepala + 1,
    akhir = barisKepala + baris.length;
  const adaJumlah = kolom.some((k) => k.jumlah);
  const total = adaJumlah
    ? `<Row ss:Height="22">${kolom
        .map((k, i) =>
          k.jumlah
            ? `<Cell ss:StyleID="sTotU" ss:Formula="=SUM(R${awal}C${i + 1}:R${akhir}C${i + 1})"><Data ss:Type="Number">${baris.reduce((a, r) => a + (Number(r[i]) || 0), 0)}</Data></Cell>`
            : i === 0
              ? `<Cell ss:StyleID="sTotT"><Data ss:Type="String">Jumlah</Data></Cell>`
              : `<Cell ss:StyleID="sTotT"/>`
        )
        .join('')}</Row>`
    : '';
  const nm = xmlEsc(namaSheet(judul)),
    rentang = `R${barisKepala}C1:R${akhir}C${n}`;
  const garis = (w, c) => `<Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="${w}" ss:Color="${c}"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="${w}" ss:Color="${c}"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="${w}" ss:Color="${c}"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="${w}" ss:Color="${c}"/></Borders>`;
  const sel1 = (id, rata, fmt, zebra) =>
    `<Style ss:ID="${id}"><Alignment ss:Horizontal="${rata}" ss:Vertical="Center"${rata === 'Center' ? '' : ' ss:Indent="1"'}/>${garis(1, '#D5E0EB')}<Font ss:FontName="Calibri" ss:Size="11" ss:Color="#1F2D3D"/>${zebra ? '<Interior ss:Color="#F3F8FD" ss:Pattern="Solid"/>' : ''}${fmt ? `<NumberFormat ss:Format="${fmt}"/>` : ''}</Style>`;
  const FUANG = '&quot;Rp&quot;#,##0;[Red]-&quot;Rp&quot;#,##0',
    FANGKA = '#,##0;[Red]-#,##0';
  const gayaSel = [
    ['T', 'Left', ''],
    ['C', 'Center', ''],
    ['M', 'Center', '0'],
    ['N', 'Right', FANGKA],
    ['U', 'Right', FUANG]
  ]
    .map(([k, r, f]) => sel1('s' + k, r, f, false) + sel1('s' + k + 'Z', r, f, true))
    .join('');
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:x="urn:schemas-microsoft-com:office:excel">
 <Styles>
  <Style ss:ID="Default"><Font ss:FontName="Calibri" ss:Size="11"/></Style>
  <Style ss:ID="sJudul"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="16" ss:Bold="1" ss:Color="#092C4C"/></Style>
  <Style ss:ID="sKet"><Font ss:FontName="Calibri" ss:Size="10" ss:Italic="1" ss:Color="#5B7188"/></Style>
  <Style ss:ID="sKepala"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>${garis(1, '#1B6FB5')}<Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1B6FB5" ss:Pattern="Solid"/></Style>
  ${gayaSel}
  <Style ss:ID="sTotT"><Alignment ss:Vertical="Center"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1B6FB5"/><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1B6FB5"/></Borders><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#092C4C"/><Interior ss:Color="#EAF2FB" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sTotU"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1B6FB5"/><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1B6FB5"/></Borders><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#092C4C"/><Interior ss:Color="#EAF2FB" ss:Pattern="Solid"/><NumberFormat ss:Format="${FUANG}"/></Style>
 </Styles>
 <Names><NamedRange ss:Name="_FilterDatabase" ss:RefersTo="='${nm}'!${rentang}" ss:Hidden="1"/></Names>
 <Worksheet ss:Name="${nm}">
  <Table>${lebar}${atas.join('')}${kepala}${isi}${total}</Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <PageSetup><Layout x:Orientation="Landscape"/><PageMargins x:Bottom="0.6" x:Left="0.5" x:Right="0.5" x:Top="0.6"/></PageSetup>
   <FitToPage/>
   <Print><FitWidth>1</FitWidth><FitHeight>0</FitHeight><ValidPrinterInfo/></Print>
   <Selected/>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>${barisKepala}</SplitHorizontal><TopRowBottomPane>${barisKepala}</TopRowBottomPane><ActivePane>2</ActivePane><Panes><Pane><Number>3</Number></Pane><Pane><Number>2</Number><ActiveRow>${barisKepala}</ActiveRow></Pane></Panes>
   <ProtectObjects>False</ProtectObjects><ProtectScenarios>False</ProtectScenarios>
  </WorksheetOptions>
  <AutoFilter x:Range="${rentang}" xmlns="urn:schemas-microsoft-com:office:excel"/>
 </Worksheet>
</Workbook>`;
}

/** Ubah "Laporan Penjualan" + tanggal jadi nama berkas aman: laporan-penjualan-2026-11-27.xls */
function namaBerkas(judul) {
  const tgl = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const dasar = String(judul || 'data')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${dasar || 'data'}-${tgl.getFullYear()}-${p(tgl.getMonth() + 1)}-${p(tgl.getDate())}.xls`;
}

/**
 * Unduh tabel sebagai berkas Excel.
 * @param {string} judul   dipakai untuk nama sheet & nama berkas
 * @param {Array<{label:string, tipe?:string, lebar?:number}>} kolom
 * @param {Array<Array<any>>} baris
 * @param {string[]} [ket]  baris keterangan di bawah judul
 * @return {boolean} true bila berhasil memicu unduhan
 */
export function unduhXls(judul, kolom, baris, ket) {
  if (!baris || !baris.length) return false;
  try {
    const xml = bikinXls(judul, kolom, baris, ket);
    // \uFEFF (BOM) supaya Excel di Windows membaca UTF-8 dengan benar;
    // tanpa ini "Rp" dan nama produk beraksen bisa jadi karakter aneh.
    const blob = new Blob(['\uFEFF' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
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
    return true;
  } catch (e) {
    return false;
  }
}
