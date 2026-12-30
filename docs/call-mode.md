# Call Mode — Dokumen Pengembangan

Status: referensi detail audio — diselaraskan dengan PRD Macvis Personal 1.1 (19 Desember 2026); jika berbeda, PRD berlaku
Target: Macvis AI English Mentor (frontend Svelte 5 + Vite di `client/`, Express backend)

## 1. Tujuan

Mode telpon memungkinkan pengguna berbicara dengan Macvis secara terus-menerus tanpa menekan tombol kirim setiap giliran.

Alur yang diinginkan:

1. Pengguna menekan **Call**.
2. Pengguna berbicara.
3. Saat pengguna berhenti bicara, rekaman dikirim ke Macvis.
4. Jawaban Macvis diputar otomatis.
5. Setelah jawaban selesai, mikrofon aktif lagi secara otomatis.
6. Pengguna menekan **End Call** untuk berhenti.

Tujuan non-fungsional:

- Tetap memakai endpoint yang sudah ada (`/api/chat`, `/api/tts`, `/api/chat/reset`), tanpa mengubah bentuk payload/respons.
- Tidak mengubah perilaku chat teks dan voice message yang sekarang.
- Tetap berfungsi saat TTS server gagal (fallback ke `speechSynthesis` browser).
- Berjalan pada secure context (localhost atau HTTPS); host privat tanpa HTTPS tidak bisa memakai mikrofon.
- Pembatalan klien tidak membatalkan kerja server: respons yang sudah dikirim bisa tetap selesai dan tercatat.

## 2. Ruang Lingkup

### MVP (fase 1)

- Tombol **Call** / **End Call** di header atau dekat input.
- Rekam otomatis dengan deteksi hening sederhana (VAD) memakai ambang terkalibrasi.
- Kirim audio ke `/api/chat`, tampilkan transkrip dan coaching seperti sekarang.
- Putar jawaban lewat `/api/tts` (fallback browser TTS).
- Indikator status: `Menyiapkan`, `Mendengarkan`, `Memproses`, `Berbicara`.
- Tombol **Mute/Unmute** untuk menjeda mikrofon.
- Tombol **Interrupt** (hanya saat Berbicara) untuk menghentikan jawaban Macvis dan langsung mendengarkan lagi.
- Jika autoplay diblokir, tombol **Putar** dan **Lewati**; mikrofon tidak aktif selama menunggu.
- Saat memulai Call, hentikan audio sebelumnya dan blokir jalur kirim teks (form chat, starter chips, Random Topic), rekaman manual, reset sesi, replay bubble lama, serta perubahan yang memicu audio kedua.

### Di luar MVP (fase berikutnya)

- Retry rekaman otomatis dan idempotency key di server.
- Streaming TTS per kalimat agar respons terasa lebih cepat.
- Barge-in otomatis (deteksi suara pengguna saat Macvis bicara).
- WebSocket / WebRTC untuk latensi lebih rendah.
- Pilihan kecepatan bicara dan mode hands-free di latar belakang.
- Ringkasan panggilan (durasi, jumlah giliran, tips) di akhir sesi.

## 3. Alur Pengguna

```text
[Idle]
  │ tekan Call
  ▼
[Requesting Mic] ── ditolak / error ──▶ [Idle] (pesan pemulihan)
  │ diizinkan
  ▼
[Listening] ◀── Unmute / audio selesai / interrupt ── [Speaking]
  │ ucapan cukup + hening 1,8 dtk / Stop     ▲          ▲
  ▼                                           │          │
[Processing] ── respons + TTS siap ──────────┘          │
  │                                            interrupt (hanya saat Speaking)
  └── error chat / mic putus / End Call ──▶ [Idle] (pesan error)
```

Aturan penting:

- Hanya satu giliran berjalan pada satu waktu. Mikrofon tidak merekam saat status `Processing`, `Speaking`, atau `muted`.
- VAD hanya menutup giliran setelah ada ucapan minimal 300 ms (`hasSpeech`). Hening sebelum ucapan pertama tidak memicu pengiriman.
- Pada batas 60 detik: jika sudah ada ucapan, kirim giliran; jika kosong, buang rekaman dan mulai ulang.
- **End Call** tersedia di semua status: menghentikan rekaman, membatalkan fetch klien lewat `AbortController`, menghentikan audio, menjeda timer, melepas mikrofon, dan kembali ke `Idle`. Abort klien tidak membatalkan kerja server; giliran bisa saja tetap tercatat.
- Jika izin mikrofon baru diberikan setelah End Call, langsung hentikan stream tersebut.
- **Interrupt** hanya aktif saat `Speaking`: menghentikan audio dan fallback-nya, membuang antrean, lalu masuk `Listening` kecuali sedang `muted`.
- **Mute** menghentikan rekaman tanpa mengirim, mematikan VAD, dan tetap berlaku sampai Unmute. Jawaban yang sedang diproses atau diputar boleh selesai; Unmute melanjutkan rekaman setelah giliran Macvis selesai.
- Chat gagal atau mikrofon terputus: akhiri panggilan dengan pesan jelas, tanpa retry otomatis.

## 4. Arsitektur

### 4.1 Gambaran komponen

```text
┌──────────────────────────── Browser ────────────────────────────┐
│                                                                  │
│  CallController (state machine)                                  │
│    ├── MicRecorder      : getUserMedia + MediaRecorder           │
│    ├── SilenceDetector  : AnalyserNode + RMS threshold           │
│    ├── ChatClient       : POST /api/chat (audioBase64)           │
│    ├── AudioPlayer      : POST /api/tts → Audio / speechSynthesis│
│    └── CallUI           : tombol, status, timer, transkrip       │
│                                                                  │
└───────────────────────────────┬──────────────────────────────────┘
                                │ HTTP (JSON / audio/mpeg)
┌───────────────────────────────▼──────────────────────────────────┐
│ Express                                                          │
│  POST /api/chat  → chat.service → Gemini + MCP + progress        │
│  POST /api/tts   → tts.service (msedge-tts)                      │
│  POST /api/chat/reset                                            │
└──────────────────────────────────────────────────────────────────┘
```

Server tidak perlu diubah untuk MVP. Semua orkestrasi ada di klien.

### 4.2 Modul klien (usulan)

Logika klien ada di `client/src/lib/` sebagai ESM framework-free agar bisa diuji dengan `node:test`; UI Svelte ada di `client/src/`. `public/app.js` lama tidak diubah untuk Call Mode; fitur dibangun di `client/` setelah migrasi frontend Tahap 3 PRD.

| File usulan | Tanggung jawab |
| --- | --- |
| `client/src/lib/call/call-controller.js` | State machine, transisi, pembatalan, siklus hidup panggilan |
| `client/src/lib/voice/mic-recorder.js` | Izin mikrofon, `getUserMedia` (`echoCancellation`, `noiseSuppression`), `MediaRecorder`, Blob → base64, mime aktual. Dipakai bersama voice message |
| `client/src/lib/voice/silence-detector.js` | Analisis level suara, kalibrasi noise floor, keputusan akhir bicara |
| `client/src/lib/voice/audio-player.js` | Putar audio TTS, fallback `speechSynthesis`, stop/interrupt, status selesai |
| `client/src/lib/call/call-ui` / komponen Svelte | Render status, tombol, timer, transkrip sementara |

`CallController` menerima dependensi lewat konstruktor agar mudah diuji dengan mock. Modul chat bersama memakai ulang alur `dispatchChat` dengan opsi `playReply: false`; pemutaran diatur `AudioPlayer` agar tidak dobel.

### 4.3 State machine

State: `idle`, `requesting-mic`, `listening`, `processing`, `speaking`, `error`. `muted` adalah flag pada `listening`, bukan state terpisah.

Transisi utama:

| Dari | Kejadian | Ke |
| --- | --- | --- |
| `idle` | `start()` | `requesting-mic` |
| `requesting-mic` | izin diberikan | `listening` |
| `requesting-mic` | izin ditolak / error | `error` → `idle` (pesan pemulihan) |
| `listening` | `hasSpeech` + hening 1,8 dtk / `stopTurn()` | `processing` |
| `listening` | hening / batas 60 dtk tanpa ucapan | `listening` (buang rekaman, mulai ulang) |
| `listening` | `mute()` | `listening` (muted, rekaman dibuang) |
| `processing` | respons sukses | `speaking` |
| `processing` | error chat / mic putus | `error` → `idle` (akhiri panggilan) |
| `processing` | `mute()` | jawaban boleh selesai → `speaking` → `listening` (muted) |
| `speaking` | audio selesai / kedua jalur TTS gagal | `listening` (atau `listening` muted) |
| `speaking` | `interrupt()` | `listening` (atau `listening` muted) |
| `speaking` | `mute()` | audio lanjut; selesai → `listening` (muted) |
| semua | `end()` | `idle` |

Gunakan satu objek state + fungsi `transition(next)`. Setiap transisi membatalkan timer dan audio yang tidak relevan. Simpan `AbortController` untuk request aktif dan `callId` (counter) agar respons lama yang terlambat datang diabaikan. Abort hanya menghentikan sisi klien; server tetap bisa menyelesaikan pekerjaan dan mencatat giliran, jadi status error tidak boleh memicu kirim ulang otomatis.

## 5. Detail Teknis

### 5.1 Rekaman dan format audio

- Gunakan `MediaRecorder` dengan `audio/webm` bila didukung; jika tidak, pakai mime default dan kirim `mimeType` hasil `mediaRecorder.mimeType` ke server.
- Minta stream dengan `echoCancellation: true` dan `noiseSuppression: true` agar suara Macvis tidak bocor ke mikrofon dan noise lingkungan berkurang.
- Kirim `audioBase64` tanpa prefix data URL, sama seperti alur voice message sekarang.
- Batasi durasi satu giliran maksimal 60 detik. Pada batas: jika sudah ada ucapan, kirim giliran; jika kosong, buang rekaman dan mulai lagi.
- Periksa panjang JSON setelah base64 terhadap batas body Express 5 MB sebelum mengirim. Jika terlalu besar, jangan kirim; minta pengguna mengulang dengan kalimat lebih pendek.
- Hentikan semua track mikrofon saat panggilan berakhir.

### 5.2 Deteksi hening (VAD sederhana)

Gunakan `AudioContext` + `AnalyserNode` pada stream yang sama. Panggil `audioContext.resume()` saat masuk `listening`; tangani tab tersembunyi yang men-suspend context.

Parameter awal yang disarankan (perlu disetel saat uji coba):

- `fftSize`: 1024 atau 2048.
- Hitung RMS dari data time-domain.
- Kalibrasi noise floor sekitar 500 ms saat mulai, lalu ambang suara = `max(0.015, noiseFloor * 3)`, bukan angka statis.
- `hasSpeech`: hanya dianggap bicara setelah suara melewati ambang minimal `minSpeechMs` 300 ms. Hening sebelum ucapan pertama tidak menutup giliran.
- `minSpeechMs`: 300 ms.
- `silenceMs`: 1800 ms — hening selama ini setelah ucapan menutup giliran.
- `maxTurnMs`: 60000 ms — jika `hasSpeech` kirim, jika belum buang dan mulai ulang.
- `noSpeechTimeoutMs`: 10000 ms — tampilkan petunjuk "Silakan bicara..."; tetap `listening` sampai batas 60 detik.

Mulai `MediaRecorder` saat masuk `listening`, sebelum pengguna bicara, agar kata pertama tidak terpotong; kata pertama dan buffer pra-ucapan otomatis ikut terekam.

### 5.3 Pengiriman ke server

Request sama dengan voice message sekarang:

```json
POST /api/chat
{
  "audioBase64": "...",
  "mimeType": "audio/webm",
  "elapsedSeconds": 12,
  "apiKey": "..."
}
```

Respons: `{ reply, transcript?, coaching? }`.

- Tampilkan `transcript` di bubble pengguna dan `coaching` sebagai tips suara; tampilkan teks jawaban segera setelah respons tiba, sebelum TTS selesai.
- `elapsedSeconds` dihitung dari awal ucapan pertama sampai akhir ucapan yang memicu pengiriman. Diam sebelum ucapan pertama, waktu menunggu jawaban, dan waktu TTS tidak dihitung. Server membatasi di 300 detik.
- Saat panggilan aktif, jangan panggil `speak()` lama dari UI chat; modul chat bersama menerima opsi untuk tidak memutar jawaban, dan `AudioPlayer` mengatur pemutaran agar tidak dobel.
- `AbortController` hanya membatalkan fetch di klien. Server bisa tetap selesai memproses dan mencatat giliran; jangan kirim ulang otomatis.

### 5.4 Pemutaran suara

- Ambil audio dari `POST /api/tts` dengan `{ text: reply, voice }` (voice dari Settings).
- Putar lewat `new Audio(URL.createObjectURL(blob))`.
- Jika `/api/tts` gagal, fallback ke `window.speechSynthesis` (perilaku yang sudah ada).
- Selesaikan status `speaking` lewat `audio.onended`; untuk `speechSynthesis`, pasang `utterance.onend` dan `utterance.onerror`. Karena `cancel()` tidak selalu memicu `onend`, `interrupt()` wajib langsung memaksa transisi tanpa menunggu event.
- Jika kedua jalur TTS gagal, tampilkan teks jawaban dan lanjut ke `listening`.
- Jika `audio.play()` ditolak karena autoplay, tampilkan tombol **Putar** dan **Lewati**; jangan rekam selama menunggu atau selama audio diputar. Kedua tombol mengembalikan alur ke `listening` (kecuali muted).
- `interrupt()` harus memanggil `audio.pause()`, `URL.revokeObjectURL`, dan `speechSynthesis.cancel()`.
- Jangan memulai rekaman baru sebelum audio benar-benar selesai atau dilewati, agar suara Macvis tidak masuk ke mikrofon.

### 5.5 Timer dan sesi

- Timer panggilan berjalan selama status bukan `idle`; timer jeda saat `End Call`.
- **End Call** tidak otomatis memanggil `/api/chat/reset`; pengguna melanjutkan chat teks dengan riwayat yang sama. Reset sesi tetap tersedia setelah kembali ke `Idle`.
- Statistik harian (`messages`, `voiceMessages`, `practiceSeconds`) dicatat server oleh `recordPracticeTurn` dengan `elapsedSeconds` sesuai definisi di 5.3. Giliran yang dibatalkan klien tetap bisa tercatat.

## 6. Penanganan Error dan Kasus Tepi

| Kasus | Perilaku |
| --- | --- |
| Izin mikrofon ditolak | Tampilkan cara memulihkan izin, kembali ke `idle`; chat teks tetap berfungsi |
| Browser tidak mendukung `MediaRecorder` | Nonaktifkan tombol Call dengan tooltip |
| Mikrofon terputus di tengah panggilan | Akhiri panggilan, tampilkan error |
| API key kosong / 400 | Akhiri panggilan, tampilkan error |
| Jaringan putus saat `/api/chat` | Akhiri panggilan dengan pesan jelas, jangan kirim ulang otomatis; retry ditunda sampai server punya idempotency |
| Respons lama tiba setelah End Call | Abaikan lewat `callId` / `AbortController`; jangan putar audio atau aktifkan mikrofon |
| `/api/tts` gagal | Fallback ke `speechSynthesis`; jika gagal juga, tampilkan teks dan lanjut `listening` |
| Autoplay diblokir | Tawarkan Putar/Lewati, jangan rekam sampai diputar atau dilewati |
| Pengguna diam terlalu lama | Setelah 10 detik tampilkan petunjuk; tetap `listening`. Di 60 detik tanpa ucapan, buang rekaman dan mulai ulang |
| Rekaman terlalu pendek (< 300 ms) | Buang, kembali ke `listening` tanpa request |
| JSON base64 melebihi batas 5 MB | Jangan kirim; minta pengguna mengulang dengan kalimat lebih pendek |
| Tab tidak aktif | Audio tetap diputar bila diizinkan; VAD dapat terhenti/ter-throttle — tampilkan peringatan |
| End Call saat Memproses | Batalkan fetch klien; server mungkin masih selesai dan mencatat giliran |
| Jalur kirim lain saat Call | Blokir form chat, starter chips, Random Topic, rekaman manual, reset sesi, dan replay bubble lama |

## 7. Perubahan pada Kode yang Ada

- `client/`: tambah panel Call, tombol Call/End/Mute/Interrupt/Putar/Lewati, status panggilan, dan timer.
- `client/src/lib/voice/`: modul recorder, `silence-detector`, dan player dipakai bersama voice message manual dan Call.
- `client/src/lib/call/`: `CallController` framework-free yang mengatur state machine dan pembatalan; modul chat bersama tidak memutar jawaban saat mode Call.
- `src/mcp/server.js` + `src/services/mcp.service.js` (dari migrasi penyimpanan PRD): proses utama wajib meneruskan `DATABASE_PATH` absolut secara eksplisit ke child MCP.
- Backend API: tidak ada perubahan endpoint untuk Call Mode. Streaming TTS atau WebSocket di fase lanjutan.

## 8. Rencana Implementasi Bertahap

Call Mode dikerjakan sebagai Tahap 4 PRD, setelah migrasi SQLite dan frontend Svelte lulus P0.

1. **Fondasi**: modul voice bersama (`mic-recorder`, `audio-player`), `CallController`, UI status, tombol Call/End dengan alur manual (mulai, stop untuk kirim). Uji di browser.
2. **Otomatisasi**: `silence-detector` dengan kalibrasi noise floor dan loop `listening → processing → speaking → listening`.
3. **Kontrol**: Mute, Interrupt, batas 60 detik, batas ukuran payload, autoplay, penanganan error tanpa retry otomatis.
4. **Penyempurnaan**: setel ambang VAD, timer panggilan, dokumentasi README.
5. **Opsional**: streaming TTS, barge-in otomatis, WebSocket, retry idempotent.

## 9. Rencana Pengujian

- **Unit (node:test)**: `CallController` dengan mock recorder, chat client, player, dan timer — uji semua transisi, Mute/Unmute, pembatalan, respons terlambat, batas 60 detik, dan `elapsedSeconds`.
- **Unit**: `silence-detector` dengan deret level suara sintetis (hening, bicara pendek, bicara lalu hening, noise floor tinggi).
- **Unit**: `audio-player` untuk fallback `speechSynthesis`, `onend`/`onerror`, dan `play()` yang ditolak (autoplay).
- **Manual di browser**: izin ditolak, izin terlambat setelah End Call, TTS gagal, autoplay diblokir, jaringan putus, interrupt saat Berbicara, End Call di setiap status, tab tidak aktif, panggilan 10+ giliran berturut-turut.
- **Perangkat nyata**: jeda berpikir dan suara kipas; catat waktu akhir ucapan sampai suara Macvis mulai pada 10 giliran.
- **Regresi**: chat teks dan voice message tetap berfungsi; `npm test` tetap lulus.

## 10. Keputusan dan Pertanyaan Terbuka

Sudah diputuskan PRD:

- Panggilan memakai sesi chat yang sama; End Call tidak reset.
- Jeda hening awal 1,8 detik; kalibrasi memakai noise floor.
- Tidak ada retry otomatis sampai server punya idempotency.
- Riwayat panggilan permanen di luar lingkup rilis ini.

Masih terbuka:

- Apakah perlu tombol "push to talk" sebagai alternatif VAD untuk lingkungan bising?
- Apakah latensi dari akhir ucapan sampai suara Macvis memerlukan streaming TTS setelah setelan 1,8 detik diuji?
