# PRD Macvis Personal

Draf untuk ditinjau · Versi 1.1 · 19 Desember 2026

## 1. Tujuan produk

Macvis membantu satu pengguna berlatih percakapan bahasa Inggris dari browser pribadi. Pengguna bisa mulai lewat teks, beralih ke percakapan suara tanpa menekan Kirim setiap giliran, lalu meninjau koreksi dan kosakata setelah latihan. Progres tetap tersedia setelah server dimulai ulang atau aplikasi diperbarui.

Rilis ini mengganti frontend vanilla JS dengan Svelte dan memindahkan progres dari JSON ke SQLite melalui Drizzle ORM. Express tetap melayani API dan aplikasi produksi. [Draf Call Mode](./call-mode.md) menjadi referensi detail audio. Jika ada perbedaan, keputusan rilis di PRD ini berlaku.

## 2. Batas produk dan ukuran keberhasilan

Target awal adalah satu pengguna, satu tab aktif, satu proses utama Express dengan proses MCP pendamping, dan satu direktori data persisten. Penggunaan utama melalui localhost atau host privat dengan HTTPS. Layanan AI tetap membutuhkan internet.

| Sasaran | Syarat lulus |
| --- | --- |
| Latihan tanpa menekan Kirim | Selesaikan 10 giliran suara berturut-turut tanpa memulai ulang mikrofon secara manual atau memutar jawaban dua kali. |
| Kendali pengguna | Setelah End Call, semua track mikrofon berhenti. Respons terlambat tidak memutar audio atau mengaktifkan mikrofon lagi. |
| Progres utuh | Setelah impor dan restart, level, isi dan urutan catatan, statistik per tanggal, serta coaching terakhir cocok dengan data sumber. |
| Deploy sederhana | Setelah `npm run build`, satu perintah `npm start` menjalankan Express dan MCP. Frontend dan API memakai origin yang sama. |
| Fitur lama tetap tersedia | Semua skenario P0 di bagian 3 dan tes backend lulus sebelum UI lama dilepas. |

Di luar rilis ini termasuk akun dan sinkronisasi multi-user, penyimpanan rekaman atau transkrip permanen, SvelteKit, SSR, penulisan ulang backend, streaming realtime, interupsi otomatis, serta latihan di latar belakang.

## 3. Kebutuhan pengguna

### P0 — Latihan yang sudah berjalan

| ID | Kebutuhan | Kriteria penerimaan |
| --- | --- | --- |
| P0-1 | Mengobrol lewat teks | Pesan dan balasan tampil berurutan. Indikator proses berakhir saat sukses maupun gagal. Pengguna dapat memulai sesi baru tanpa kehilangan progres. |
| P0-2 | Mengirim voice message manual | Pengguna bisa merekam dan mengirim audio. Transkrip dan coaching tampil bila tersedia. Jika izin mikrofon ditolak, chat teks tetap berfungsi. |
| P0-3 | Mendengarkan dan memahami jawaban | Pilihan suara, pemutaran ulang, fallback TTS browser dan terjemahan Inggris ke Indonesia tetap berfungsi. Kegagalan TTS tidak menghilangkan teks. |
| P0-4 | Meninjau hasil latihan | Tampilkan statistik harian, lima catatan terbaru per kategori dan sisanya di arsip. Hapus satu catatan atau bersihkan kategori tanpa menghapus statistik historis. |
| P0-5 | Melanjutkan preferensi | Tema Light, Warm, Dark dan suara tetap terbaca dari penyimpanan browser lama pada origin yang sama. Kunci lama `mentor_palette`, `mentor_voice`, dan `gemini_key` tetap dipakai. Pertahankan pengaturan API key dan dukungan GEMINI_API_KEY di server. |
| P0-6 | Berlatih di ponsel dan desktop | Pada lebar 360 px dan desktop, input serta kontrol utama tetap terjangkau. Tombol berikon punya nama aksesibel, fokus keyboard terlihat dan status dapat dibaca pembaca layar. |

### P1 — Call Mode, wajib untuk rilis latihan hands-free

**Skenario utama.** Pengguna membahas topik lewat teks, menekan Call dan mengizinkan mikrofon. Setelah pengguna selesai bicara, Macvis menampilkan transkrip bila tersedia, menjawab dengan suara, lalu mendengarkan lagi. End Call mengembalikan pengguna ke chat dengan konteks yang sama.

| Status | Perilaku |
| --- | --- |
| Idle | Call tersedia bila browser mendukung perekaman dan tidak ada giliran lain yang berjalan. |
| Menyiapkan | Minta izin mikrofon. Jika ditolak, tampilkan cara memulihkan izin dan kembali ke Idle. |
| Mendengarkan | Rekam sebelum mendeteksi ucapan. Setelah ada ucapan yang cukup dan jeda hening, kirim satu giliran. |
| Memproses | Hentikan perekaman. Tunggu jawaban chat dan siapkan TTS. Tampilkan teks segera setelah tersedia. |
| Berbicara | Putar satu jawaban. Saat selesai atau pengguna menekan Interrupt, kembali ke Mendengarkan kecuali sedang mute. |

**Aturan kontrol dan kegagalan**

- Satu giliran aktif. Selama panggilan, cegah semua jalur kirim teks (form chat, starter chips, Random Topic), rekaman manual, reset sesi, replay bubble lama, dan perubahan yang memicu audio kedua. Hentikan audio sebelumnya saat memulai Call.
- **Mute** berlaku hingga Unmute. Buang rekaman yang belum dikirim dan hentikan deteksi suara. Jawaban yang sedang diproses atau diputar boleh selesai. Unmute melanjutkan rekaman saat giliran Macvis selesai.
- **Interrupt** hanya aktif saat Berbicara. Selama Memproses, pengguna memakai End Call. **End Call** tersedia di semua status: batalkan permintaan klien lewat `AbortController`, hentikan audio termasuk fallback, lepaskan mikrofon, timer, dan konteks audio. Jika izin baru diberikan setelah End Call, langsung hentikan stream tersebut.
- Pembatalan di klien tidak membatalkan pekerjaan server. Permintaan yang sudah terkirim dapat tetap diselesaikan Gemini, mengubah riwayat sesi, dan tercatat di progres. UI tidak boleh menampilkan atau memutar respons yang sudah dibatalkan, dan tidak boleh menganggap kegagalan jaringan berarti server tidak mencatat giliran.
- Jika mikrofon terputus atau chat gagal, akhiri panggilan dengan pesan yang jelas. Jangan kirim ulang otomatis. Retry rekaman ditunda sampai server bisa mengenali duplikat lewat idempotency key.
- Jika kedua jalur TTS gagal, tampilkan jawaban teks dan lanjutkan Mendengarkan. Jika browser memblokir autoplay, tawarkan tombol putar dan tombol lewati; jangan merekam selama pemutaran atau selama menunggu. Setelah diputar atau dilewati, kembali ke Mendengarkan.
- Rekam dengan `echoCancellation` dan `noiseSuppression` aktif. Deteksi hening memakai ambang yang dikalibrasi dari noise floor awal, bukan angka statis. Mulai uji dengan ucapan minimal 300 ms, jeda 1,8 detik, dan batas rekaman 60 detik. Setelah 10 detik tanpa ucapan, tampilkan petunjuk.
- Pada batas 60 detik: jika sudah ada ucapan, kirim giliran; jika kosong, buang rekaman dan mulai ulang. Ucapan di bawah 300 ms dibuang tanpa request. `elapsedSeconds` dihitung dari awal ucapan pertama sampai akhir ucapan yang memicu pengiriman; tidak termasuk diam sebelum ucapan pertama, waktu tunggu jawaban, atau waktu TTS, dan tetap dibatasi server di 300 detik.
- Periksa ukuran body JSON setelah enkode base64 terhadap batas Express 5 MB sebelum mengirim. Jika terlalu besar, jangan kirim; minta pengguna mengulang dengan kalimat lebih pendek. Gunakan MIME aktual dari recorder.
- Uji jeda berpikir pendek dan suara kipas. Catat waktu dari akhir ucapan sampai suara Macvis mulai pada 10 giliran. Gunakan hasilnya untuk menyetel deteksi hening dan menilai kebutuhan streaming.

## 4. Batas perubahan teknis

| Bagian | Keputusan |
| --- | --- |
| Frontend | Svelte 5 + Vite + JavaScript ESM di `client/`. Pisahkan UI dari logika recorder, deteksi hening, pemutaran, dan Call controller; modul logika ditulis framework-free agar bisa diuji dengan `node:test`. Voice message dan Call berbagi implementasi. Gunakan kembali aset dan CSS yang sesuai. |
| Backend | Pertahankan Express, JavaScript ESM, Zod, Gemini beserta fallback model, MCP, TTS dan translation. Pertahankan `node:test` untuk backend dan modul logika klien. |
| API | Pertahankan POST /api/chat, /api/chat/reset, /api/tts, /api/translate, GET /api/progress dan DELETE /api/progress/:type dengan atau tanpa /:index. Pertahankan bentuk payload, respons dan error. |
| Sesi | Satu konteks percakapan di memori sesuai perilaku saat ini. Reset atau restart server menghapus konteks. End Call tidak memanggil reset. Statistik dan catatan tetap tersimpan. |
| Database | Drizzle ORM + SQLite dengan `better-sqlite3` di balik `createProgressRepository`. Express dan MCP membuka koneksi terpisah ke path absolut `DATABASE_PATH`; proses utama meneruskan env itu secara eksplisit ke child MCP (SDK tidak mewarisi env custom). Aktifkan WAL dan `busy_timeout` (5000 ms). Migrasi skema dan impor dijalankan oleh proses utama sebelum MCP dan API menerima pekerjaan. |

Saat pengembangan, Vite meneruskan /api ke Express. Saat produksi, Express menyajikan hasil build statis dari `client/dist`. Pertahankan URL aset lama yang masih dirujuk. Tidak diperlukan server frontend terpisah di produksi.

## 5. Data dan migrasi

| Tabel usulan | Isi |
| --- | --- |
| `app_meta` | Penanda impor dan metadata internal lain. |
| learning_profile | Satu baris untuk level dan lastVoiceCoaching. |
| grammar_notes | ID, posisi urutan, tanggal asli, original, corrected, rule. |
| vocabulary_notes | ID, posisi urutan, word, meaning, example. |
| daily_stats | Tanggal lokal unik, messages, voiceMessages, clearSpeechCount, grammarFixes, vocabAdded, practiceSeconds. |

Pertahankan urutan terbaru dahulu, termasuk kosakata lama tanpa tanggal. Urutan disimpan eksplisit di kolom posisi yang diimpor dari urutan array JSON (terbaru lebih kecil); catatan baru mendapat posisi lebih kecil dari yang ada, dan batas 100 grammar / 150 kosakata memotong posisi terbesar. `DELETE /api/progress/:type/:index` memakai urutan itu. Tanggal lokal memakai zona waktu proses seperti repository lama.

Pertahankan filter koreksi, batas 100 catatan grammar dan 150 kosakata saat menambah catatan, serta batas 300 detik per giliran. Gunakan transaksi untuk perubahan catatan beserta statistiknya dan penambahan penghitung secara atomik. Koneksi Express dan MCP memakai WAL dan `busy_timeout`; uji tulis bersamaan dan pastikan tidak ada `SQLITE_BUSY` yang lolos atau update hilang.

### Instalasi baru dan upgrade

1. Gunakan `DATABASE_PATH` dengan default `data/macvis.sqlite`. `DATA_FILE` tetap menunjuk sumber JSON lama, default `data/progress.json`. Kedua path di-resolve absolut dan env diteruskan eksplisit ke child MCP.
2. Sebelum upgrade, hentikan penulisan versi lama dan buat salinan cadangan. Jika sumber tidak ditemukan pada path default, mulai dengan profil awal. Jika `DATA_FILE` disetel eksplisit tetapi file hilang, laporkan kesalahan hanya selama penanda impor belum ada; setelah impor sukses, keberadaan file JSON tidak lagi memengaruhi startup.
3. Validasi sumber sebelum impor. Untuk JSON tanpa `dailyStats`, ikuti rekonstruksi tanggal lokal dari `grammarLogs` milik repository lama dengan zona waktu proses yang sama. Jangan membuat tanggal kosakata fiktif. Field statistik yang hilang dianggap nol.
4. Impor ke database kosong dalam satu transaksi. Cocokkan hasil pembacaan dengan sumber yang sudah dinormalisasi sebelum commit. Simpan penanda impor di `app_meta` dalam transaksi yang sama. Pertahankan file JSON asli.
5. Jika validasi atau penulisan gagal, batalkan impor dan hentikan startup dengan pesan pemulihan. Jangan timpa database berisi data: DB dengan tabel terisi tetapi tanpa penanda impor ditolak, bukan diimpor paksa. Restart setelah sukses tidak mengimpor ulang, termasuk setelah pengguna menghapus semua catatan.
6. Setelah migrasi, semua penulisan masuk ke SQLite. Untuk rollback, hentikan aplikasi lalu jalankan versi lama dengan cadangan JSON. Perubahan setelah migrasi tidak ikut kembali ke JSON; cadangkan SQLite sebelum rollback.

## 6. Operasional dan privasi

- Prosedur deploy: `npm install`, `npm run build`, lalu `npm start`. `npm start` tetap menjalankan Express dan MCP. Simpan direktori data di luar hasil build dan static root. Pada container, gunakan volume persisten untuk seluruh direktori data.
- Dokumentasikan backup dan pemulihan dengan menghentikan Express serta MCP sebelum menyalin seluruh direktori data, termasuk file `-wal` dan `-shm` bila ada (atau checkpoint WAL lebih dulu). Uji pemulihan pada direktori baru.
- Batasi akses ke pengguna pribadi. Untuk akses jarak jauh, gunakan HTTPS dan kontrol akses di depan Express. Rilis ini tidak menyediakan login. `getUserMedia` membutuhkan secure context; host privat tanpa HTTPS tidak didukung untuk mikrofon.
- Jangan masukkan API key ke bundle, log atau SQLite. Data suara dikirim ke Gemini untuk diproses. Jangan simpan audio mentah di disk. Jelaskan layanan eksternal di README: Gemini, Edge TTS (`msedge-tts`), Google Translate, dan MyMemory, serta batas penyimpanan sesi di memori.

## 7. Urutan pengerjaan dan verifikasi

| Tahap | Hasil yang harus bisa diuji |
| --- | --- |
| 1. Catat perilaku lama | Jalankan tes backend dan buat fixture JSON sintetis untuk data lengkap, data tanpa statistik, file rusak, profil kosong, dan urutan catatan tidak monoton. Dokumentasikan bentuk respons API, alur P0, dan kunci `localStorage`. |
| 2. Migrasi penyimpanan | Jalankan UI lama dengan SQLite. Uji kesetaraan respons (termasuk urutan dan delete per indeks), impor dua kali, rollback transaksi, restart, DB berisi tanpa penanda, `DATA_FILE` eksplisit hilang sebelum/sesudah impor, serta penulisan bersamaan Express dan MCP dengan path custom diteruskan ke child. |
| 3. Migrasi frontend | Jalankan Svelte terhadap API yang sama. Uji P0 di desktop dan ponsel (360 px), keyboard-only, nama aksesibel dan status untuk pembaca layar. Uji `localStorage` lama pada build produksi di origin yang sama. Lepas UI lama setelah semua skenario lulus. |
| 4. Tambah Call Mode | Uji transisi dengan recorder, waktu, dan pemutar tiruan memakai `node:test` (termasuk batas 60 detik, `elapsedSeconds`, autoplay ditolak, respons terlambat). Uji perangkat nyata untuk 10 giliran, mute, interrupt, tab tidak aktif, koneksi putus, izin terlambat, dan End Call di setiap status. |
| 5. Verifikasi deploy | Uji instalasi bersih (`npm run build` + `npm start`), upgrade dari JSON, redeploy dengan direktori data yang sama, serta pemulihan cadangan termasuk file WAL. Perbarui README dan pastikan `call-mode.md` selaras. |

**Keputusan setelah uji coba.** Evaluasi VAD yang lebih canggih jika ucapan sering terpotong atau suara lingkungan memicu pengiriman. Evaluasi streaming jika waktu tunggu mengganggu latihan setelah jeda hening disetel. Idempotency dan retry rekaman ditunda ke rilis berikutnya. Riwayat percakapan permanen memerlukan keputusan terpisah tentang retensi dan penghapusan data.
