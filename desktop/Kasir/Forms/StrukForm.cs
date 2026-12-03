using System.Drawing;
using System.Drawing.Printing;

namespace Kasir;

public class StrukForm : Form
{
    readonly List<string> teks;      // isi nota, satu elemen per baris (dipakai layar dan printer)
    readonly string namaDokumen;
    readonly Label lblInfo;

    public StrukForm(long trxId, string waktu, List<ItemKeranjang> items, long total, long uang, long kembali)
    {
        const int w = 34;
        string Tengah(string s) => s.Length >= w ? s : new string(' ', (w - s.Length) / 2) + s;
        // "Rp" selalu di kolom yang sama, digit rata kanan di belakangnya (lebar 11 = sampai 999.999.999).
        string Uang(long v) => "Rp" + v.ToString("#,##0", System.Globalization.CultureInfo.InvariantCulture).Replace(',', '.').PadLeft(11);
        // Teks kiri + angka rata kanan: angka selalu berakhir di kolom ke-w, berapa pun digitnya.
        // Kalau tidak muat satu baris, angka pindah ke baris bawah (tetap rata kanan).
        string Kanan(string kiri, string kanan)
        {
            int spasi = w - kiri.Length - kanan.Length;
            return spasi >= 1
                ? kiri + new string(' ', spasi) + kanan
                : kiri + "\n" + kanan.PadLeft(w);
        }

        // waktu di database "2026-11-13 13:35:12" -> tampil "13/11/2026" + jam
        var wkt = DateTime.ParseExact(waktu, "yyyy-MM-dd HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture);

        var baris = new List<string>
        {
            Tengah(Db.NamaToko), Tengah(Db.AlamatToko), new string('-', w),
            $"No : {trxId:000000}",
            "Tgl: " + wkt.ToString("dd/MM/yyyy"),
            "Jam: " + wkt.ToString("HH:mm:ss"),
            new string('-', w),
        };
        foreach (var i in items)
        {
            baris.Add(i.Nama.Length > w ? i.Nama[..w] : i.Nama);
            baris.Add(Kanan($"  {i.Qty} x {Db.Rp(i.Harga)}", Uang(i.Qty * i.Harga)));
        }
        baris.Add(new string('-', w));
        baris.Add(Kanan("TOTAL", Uang(total)));
        baris.Add(Kanan("BAYAR", Uang(uang)));
        baris.Add(Kanan("KEMBALI", Uang(kembali)));
        baris.Add(new string('-', w));
        baris.Add(Tengah("Terima kasih"));
        baris.Add(Tengah("Selamat belanja lagi"));
        teks = baris.SelectMany(b => b.Split('\n')).ToList();
        namaDokumen = $"Nota {trxId:000000}";

        Text = "Nota";
        StartPosition = FormStartPosition.CenterParent;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        ShowInTaskbar = false;
        Font = new Font("Segoe UI", 10f);

        // Label monospace dengan ukuran otomatis: lebar & tinggi mengikuti isi struk,
        // jadi tidak terpotong dan tidak ada scrollbar kosong.
        var isi = new Label
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            UseMnemonic = false,
            Font = new Font("Courier New", 10f),
            ForeColor = Color.Black,
            BackColor = Color.White,
            Text = string.Join("\n", baris),
            Padding = new Padding(Ui.Px(this, 14)),
        };
        var kotak = new Panel { Dock = DockStyle.Fill, BackColor = Color.White, AutoScroll = true };
        kotak.Controls.Add(isi);

        // logo toko di bagian paling atas struk (ditambah setelah isi, jadi di-dock paling atas)
        Panel logoPanel = null;
        var gambar = LogoToko.Muat();
        if (gambar != null)
        {
            logoPanel = new Panel
            {
                Dock = DockStyle.Top,
                Height = Ui.Px(this, 92),
                BackColor = Color.White,
                Padding = new Padding(Ui.Px(this, 14), Ui.Px(this, 14), Ui.Px(this, 14), 0),
            };
            logoPanel.Controls.Add(new PictureBox { Dock = DockStyle.Fill, Image = gambar, SizeMode = PictureBoxSizeMode.Zoom, BackColor = Color.White });
            kotak.Controls.Add(logoPanel);
        }

        // bagian bawah: pesan status dan dua tombol (cetak dilakukan manual)
        var btnCetak = new Button { Text = "Cetak (Ctrl+P)", Dock = DockStyle.Fill };
        btnCetak.Click += (s, a) => Cetak();
        var tutup = new Button { Text = "Tutup (Enter)", Dock = DockStyle.Fill };
        tutup.Click += (s, a) => Close();
        var tombol = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 1 };
        tombol.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
        tombol.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
        tombol.Controls.Add(btnCetak, 0, 0);
        tombol.Controls.Add(tutup, 1, 0);

        lblInfo = new Label { Dock = DockStyle.Top, Height = Ui.Px(this, 22), TextAlign = ContentAlignment.MiddleCenter, Font = new Font("Segoe UI", 9f) };

        var bawah = new Panel { Dock = DockStyle.Bottom, Height = Ui.Px(this, 22 + 42) };
        bawah.Controls.Add(tombol);   // isi sisa ruang
        bawah.Controls.Add(lblInfo);  // pesan status di atas tombol

        Controls.Add(kotak);
        Controls.Add(bawah);
        AcceptButton = tutup;
        KeyPreview = true;
        KeyDown += (s, a) =>
        {
            if (a.Control && a.KeyCode == Keys.P) { a.SuppressKeyPress = true; Cetak(); }
        };

        var pref = isi.PreferredSize;
        int tinggiMax = Ui.Px(this, 640);
        int tinggi = pref.Height + bawah.Height + (logoPanel != null ? logoPanel.Height : 0);
        bool scroll = tinggi > tinggiMax;
        ClientSize = new Size(
            Math.Max(pref.Width, Ui.Px(this, 300)) + (scroll ? SystemInformation.VerticalScrollBarWidth : 0),
            Math.Min(tinggi, tinggiMax));

        Shown += (s, a) => tutup.Focus();
    }

    // Kirim nota ke printer bawaan Windows. Memakai driver printer, jadi printer apa pun
    // (A4, tinta, thermal 58/80 mm) bisa dipakai selama sudah terpasang di Windows.
    void Cetak()
    {
        try
        {
            using var doc = new PrintDocument { DocumentName = namaDokumen };
            if (!doc.PrinterSettings.IsValid || doc.PrinterSettings.PrinterName.Length == 0)
            {
                Info("Printer belum terpasang di Windows.", true);
                return;
            }
            doc.DefaultPageSettings.Margins = new Margins(20, 20, 20, 20); // 0,2 inci, supaya kertas kecil tidak terpotong

            int urut = 0;
            bool halamanPertama = true;
            doc.PrintPage += (s, a) =>
            {
                var g = a.Graphics!;
                float lebarTitik = a.MarginBounds.Width * 0.72f;            // satuan 1/100 inci -> titik
                int kolom = Math.Max(34, teks.Max(t => t.Length));
                float ukuran = Math.Min(9f, lebarTitik / (kolom * 0.6f));   // huruf Courier selebar 0,6 em
                if (ukuran < 5f) ukuran = 5f;
                using var huruf = new Font("Courier New", ukuran);
                using var format = new StringFormat(StringFormat.GenericTypographic)
                {
                    FormatFlags = StringFormatFlags.MeasureTrailingSpaces | StringFormatFlags.NoWrap
                };
                float x = a.MarginBounds.Left, y = a.MarginBounds.Top;
                float lebarNota = Math.Min(a.MarginBounds.Width, kolom * 0.6f * ukuran * 100f / 72f);

                var logo = halamanPertama ? LogoToko.Muat() : null;
                if (logo != null)
                {
                    float tinggiLogo = lebarNota * logo.Height / logo.Width;
                    g.DrawImage(logo, x, y, lebarNota, tinggiLogo);
                    y += tinggiLogo + 10;
                }
                halamanPertama = false;

                float tinggiBaris = huruf.GetHeight(g);
                a.HasMorePages = false;
                while (urut < teks.Count)
                {
                    if (y + tinggiBaris > a.MarginBounds.Bottom) { a.HasMorePages = true; break; }
                    g.DrawString(teks[urut], huruf, Brushes.Black, x, y, format);
                    y += tinggiBaris;
                    urut++;
                }
            };
            doc.Print();
            Info("Nota dikirim ke printer: " + doc.PrinterSettings.PrinterName, false);
        }
        catch (Exception e)
        {
            Info("Gagal mencetak: " + e.Message, true);
        }
    }

    void Info(string pesan, bool galat)
    {
        lblInfo.ForeColor = galat ? Color.Firebrick : Color.SeaGreen;
        lblInfo.Text = pesan;
    }
}