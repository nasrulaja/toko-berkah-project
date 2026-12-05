/* Rute proxy asisten Tanya AI.
   Kunci Groq disimpan di backend (.env), jadi tidak pernah dikirim ke browser.
   Browser cukup memanggil /api/ai tanpa perlu tahu kuncinya. */

const express = require('express');
const { GROQ_KEY } = require('../config');

const router = express.Router();

const URL_GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'openai/gpt-oss-120b';

router.post('/ai', async (req, res, next) => {
  try {
    if (!GROQ_KEY) {
      return res.status(503).json({
        error: 'Kunci Groq belum diisi di server. Tambahkan GROQ_API_KEY pada backend/.env'
      });
    }

    const { pesan, riwayat } = req.body || {};
    if (!pesan || typeof pesan !== 'string') {
      return res.status(400).json({ error: 'Field "pesan" wajib diisi.' });
    }

    // Riwayat dibatasi agar biaya token tetap kecil dan jawaban fokus.
    const riwayatAman = Array.isArray(riwayat)
      ? riwayat
          .filter((m) => m && (m.peran === 'user' || m.peran === 'asisten') && typeof m.isi === 'string')
          .slice(-6)
          .map((m) => ({
            role: m.peran === 'user' ? 'user' : 'assistant',
            content: m.isi.slice(0, 2000)
          }))
      : [];

    const jawab = await fetch(URL_GROQ, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${GROQ_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.1,
        max_tokens: 400,
        messages: [...riwayatAman, { role: 'user', content: pesan.slice(0, 4000) }]
      })
    });

    if (!jawab.ok) {
      const teks = await jawab.text();
      const status = jawab.status === 401 ? 502 : jawab.status;
      return res.status(status).json({ error: `Groq menolak permintaan (${jawab.status}).`, detail: teks.slice(0, 300) });
    }

    const data = await jawab.json();
    const isi = data?.choices?.[0]?.message?.content?.trim();
    if (!isi) {
      return res.status(502).json({ error: 'Groq mengembalikan jawaban kosong. Coba lagi.' });
    }

    res.json({ jawaban: isi });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
