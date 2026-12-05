/* ==========================================================================
   TOKO BERKAH — ai.js
   Asisten Panduan (opsional) memakai Groq. Dipakai halaman Panduan untuk
   menjawab pertanyaan dan meringkas bagian.

   PENTING — KUNCI API TIDAK PERNAH DITARUH DI KODE INI.
   Web ini situs statis: semua berkas JavaScript bisa dibaca siapa pun lewat
   View Source. Kunci yang ditulis di sini akan langsung dicuri orang lain.
   Karena itu kunci disimpan di localStorage PERANGKAT pemilik toko (diisi
   sendiri lewat halaman Panduan), jadi tidak pernah ikut terkirim ke GitHub.
   Bila perangkat lain dipakai, isi kuncinya lagi di sana.

   BAGIAN 1  KUNCI          kunciAI(), simpanKunci(), hapusKunci()
   BAGIAN 2  PANGGIL GROQ   tanyaAI()
   ========================================================================== */

/* ==========================================================================
   BAGIAN 1 — KUNCI (disimpan di perangkat, bukan di kode)
   ========================================================================== */
const KK = 'berkah_groq_key';

/** Kunci Groq tersimpan di perangkat ini. | param: - | return: string ('' bila belum diisi) */
export function kunciAI() {
  try {
    return (localStorage.getItem(KK) || '').trim();
  } catch {
    return '';
  }
}

/** Simpan kunci Groq di perangkat ini. | param: k (string) | return: boolean berhasil */
export function simpanKunci(k) {
  try {
    const v = String(k || '').trim();
    if (!v) localStorage.removeItem(KK);
    else localStorage.setItem(KK, v);
    return true;
  } catch {
    return false;
  }
}

/** Hapus kunci Groq dari perangkat ini. | param: - | return: void */
export function hapusKunci() {
  try {
    localStorage.removeItem(KK);
  } catch {
    /* penyimpanan tidak tersedia */
  }
}

/* ==========================================================================
   BAGIAN 2 — PANGGIL GROQ
   Model gpt-oss-120b dari Groq. Permintaan dibatasi ketat pada isi panduan
   supaya jawabannya tidak mengarang di luar fitur Toko Berkah.
   ========================================================================== */
const URL_GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'openai/gpt-oss-120b';

/** Ubah pesan error HTTP Groq jadi kalimat Indonesia yang bisa dibaca pemilik toko. */
function pesanGalat(status, teks) {
  if (status === 401) return 'Kunci API ditolak. Periksa lagi kuncinya di halaman ini.';
  if (status === 403) return 'Kunci API tidak punya izin memakai model ini.';
  if (status === 429) return 'Kuota atau batas permintaan habis. Coba lagi beberapa saat lagi.';
  if (status === 400) return 'Permintaan ditolak Groq. Coba pertanyaan yang lebih singkat.';
  if (status >= 500) return 'Server Groq sedang bermasalah. Coba lagi nanti.';
  return 'Gagal menghubungi Groq (' + status + '). ' + (teks || '').slice(0, 160);
}

/**
 * Tanya AI berdasarkan isi panduan.
 * | param: { tanya, konteks, riwayat } — konteks = teks panduan yang relevan
 * | return: Promise<string> jawaban teks
 */
export async function tanyaAI({ tanya, konteks, riwayat = [] }) {
  const kunci = kunciAI();
  if (!kunci) throw new Error('Kunci API belum diisi. Isi dulu di kotak pengaturan di atas.');

  const sistem =
    'Kamu asisten Panduan aplikasi Toko Berkah (sistem stok & transaksi toko kelontong). ' +
    'Jawab HANYA memakai ISI PANDUAN di bawah. Bila jawabannya tidak ada di sana, katakan ' +
    'bahwa hal itu belum ada di panduan dan sarankan menu yang paling dekat. ' +
    'Jangan mengarang fitur, tombol, atau angka. Pakai bahasa Indonesia yang ramah, ' +
    'singkat (maksimal 3 kalimat atau 4 langkah bernomor), dan sebut menu yang harus dibuka. ' +
    'Jangan memakai Markdown tebal atau judul; cukup teks biasa.\n\n' +
    'ISI PANDUAN:\n' +
    konteks;

  const badan = {
    model: MODEL,
    temperature: 0.2,
    max_tokens: 400,
    messages: [
      { role: 'system', content: sistem },
      ...riwayat.slice(-4),
      { role: 'user', content: String(tanya || '').slice(0, 600) }
    ]
  };

  let res;
  try {
    res = await fetch(URL_GROQ, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + kunci },
      body: JSON.stringify(badan)
    });
  } catch {
    throw new Error('Tidak dapat terhubung ke Groq. Periksa koneksi internet lalu coba lagi.');
  }

  const teks = await res.text();
  if (!res.ok) throw new Error(pesanGalat(res.status, teks));

  let data;
  try {
    data = JSON.parse(teks);
  } catch {
    throw new Error('Jawaban Groq tidak dapat dibaca. Coba lagi.');
  }
  const jawab = data?.choices?.[0]?.message?.content;
  if (!jawab) throw new Error('Groq tidak mengirim jawaban. Coba pertanyaan lain.');
  return String(jawab).trim();
}
