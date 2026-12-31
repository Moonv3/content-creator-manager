# Studio Konten — Content Creator Manager

Aplikasi manajemen produksi konten **100% lokal di browser** dengan gaya **Neo-Brutalism + Zine Studio**. Catat ide mentah, pecah jadi checklist, atur jadwal tayang, dan biarkan bentrok jadwal ketahuan lebih awal.

**Versi stabil terbaru: `v0.5`** · Rilis `v0.1`–`v0.5` tersedia di tag dan release GitHub.

## Fitur

- CRUD konten lengkap: judul, platform, format, status pipeline, tanggal target, *hook*, target audiens, dan catatan produksi.
- **Zine Hidup — SFX & micro-interaction opt-in (v0.5):** panel **ZINE HIDUP** di dekat navigasi Studio/Arsip/Laporan berisi dua tombol toggle — **SFX** dan **Animasi** — yang **mati secara default**. Saat SFX dinyalakan, aksi penting dibunyikan lembut dengan nada sintetis Web Audio API (tanpa file audio atau aset eksternal): toggle, navigasi/dialog, simpan, lanjut tahap, checklist, snapshot, arsip/restore, hapus, ekspor/impor, dan nada error. Saat Animasi dinyalakan, panel masuk beranimasi, tombol view “pop”, centang checklist bergoyang, toast melenting, kartu terangkat saat hover, dan aksi sukses memicu percikan kertas dekoratif yang langsung dibersihkan. Keduanya diingat lintas reload lewat `content-creator-manager:prefs` (`{ view, sfx, motion }`), tetap menghormati `prefers-reduced-motion`, dan tetap aman bila Web Audio tidak tersedia. Preferensi lama `{ view }` dari v0.4 tetap terbaca.
- **Empat mode tampilan Studio (v0.4):** **Fokus** (default, kartu lebar dengan *checklist* inline; dua kolom di desktop), **Galeri** (grid kartu 2–3 kolom berisi blok warna status/platform, judul, hook, tanggal, progres, badge, aksi utama), **Tabel** (baris padat 7 kolom: Judul konten, Status, Tanggal, Progres, Metrik, Pendapatan, Aksi; di ≤ 640px menumpuk jadi kartu label–nilai), dan **Papan** ikhtisar. Pilihan mode diingat setelah reload lewat key terpisah `content-creator-manager:prefs`.
- **Papan ikhtisar:** pipeline 5 kolom (`Idea → Scripting → Production → Ready → Published`) dengan kartu ringkas, scroll horizontal di dalam kontainer, dan maksimal 6 kartu per kolom + tombol `+N lainnya`.
- **Mode di Arsip:** Fokus, Galeri, dan Tabel mengikuti preferensi yang sama dengan Studio; bila Studio sedang di Papan, Arsip merender Tabel tanpa menimpa preferensi. Tabel arsip memuat kolom Judul konten, Diarsipkan, Terbit, Progres, Metrik, Pendapatan, dan Aksi.
- **Tracker & Evaluasi (v0.4):** di dialog Detail tiap konten (aktif maupun arsip) tersedia panel **Tracker & Evaluasi** untuk mencatat snapshot metrik manual (tanggal, views, likes, komentar), melihat metrik terbaru + delta terhadap snapshot sebelumnya + tingkat interaksi, menghapus snapshot, menulis catatan evaluasi (maks. 1000 karakter), dan mencatat monetisasi manual (pendapatan Rupiah + catatan). Snapshot terbaru dipakai di kartu, tabel, dan laporan.
- **Laporan:** tab ketiga **Laporan** merangkum seluruh konten Studio + Arsip — total views/likes/komentar, tingkat interaksi, total pendapatan, jumlah konten terukur, tabel per platform dengan baris total, dan tabel per konten yang judulnya membuka Detail.
- **Ekspor/impor JSON:** tombol **Ekspor JSON** mengunduh `content-creator-manager-backup-YYYYMMDD.json` (payload v3, tanpa preferensi tampilan); **Impor JSON** memvalidasi file lalu meminta konfirmasi sebelum mengganti semua data. Cadangan v1/v2 dimigrasikan otomatis ke format v3; file rusak atau tidak valid ditolak tanpa mengubah data.
- Pencarian, filter status/platform/format, filter *clash*, dan klik kartu Ringkasan Studio untuk menyaring cepat.
- Checklist produksi interaktif dengan progres otomatis; checklist kosong aman (`0/0 · 0%`, tanpa `NaN`).
- Detektor jadwal padat: 2+ konten aktif di tanggal yang sama ditandai `PADAT!`.
- Validasi: status `Ready`/`Published` wajib punya tanggal target.
- **Arsip bulanan:** pindahkan konten `Published` ke halaman **Arsip** (sesi per bulan, pencarian, filter platform/format, detail, *Kembalikan ke Studio*, hapus dengan konfirmasi). Konten `Published` bertanggal ≥ 30 hari lalu mendapat tag "Siap diarsipkan". Arsip tidak dihitung di Ringkasan Studio dan tidak ikut *clash*.
- **Skema data v3:** `localStorage` berversi dengan 6 data contoh, field tracker (`metricSnapshots`, `evaluation`, `revenue`, `revenueNote`), migrasi non-destruktif data v1/v2 → v3, fallback aman, dan pemulihan saat data rusak.
- **Kembali ke atas:** tombol statis sebelum footer + tombol melayang yang muncul saat scroll dan bersembunyi ketika footer terlihat.
- **v0.2:** pinggir zine dekoratif di layar sangat lebar (≥ 1700px), ikon *doodle* + stempel dinamis `AMAN`/`PADAT!` di Ringkasan Studio, serta kolofon dengan kredit **Mun Studio**.
- Responsif 320–2560px, aksesibel (skip link, label form, fokus dialog kembali ke pemicu, `Esc`, toggle `aria-pressed` yang bisa dioperasikan keyboard, `prefers-reduced-motion`).

## Menjalankan

Aplikasi memakai ES module tanpa *build step*. Buka lewat server statis lokal — **jangan klik ganda `index.html`** karena browser memblokir module dari `file://`.

```powershell
cd "D:\Project with AI\content-creator-manager"
npx serve .
```

Lalu buka alamat yang ditampilkan (misalnya `http://localhost:3000`). Server statis apa pun boleh, asalkan file `.js` dikirim dengan MIME `text/javascript`.

> Catatan Windows: di sebagian mesin `python -m http.server` mengirim `.js` sebagai `text/plain` sehingga module diblokir. Jika itu terjadi, gunakan `npx serve .`.

Semua data tersimpan di `localStorage` browser (key `content-creator-manager:state`; preferensi tampilan + Zine Hidup di `content-creator-manager:prefs` berisi `{ view, sfx, motion }`). Tidak ada server aplikasi, akun, aset audio eksternal, atau pengiriman data ke luar — suara Zine Hidup disintesis langsung di browser dan `AudioContext` baru dibuat saat suara pertama diputar setelah pengguna menyalakan SFX. Untuk backup atau pindah perangkat, unduh cadangan lewat **Laporan → Ekspor JSON**, lalu pulihkan lewat **Impor JSON**. File cadangan hanya berisi data konten (tanpa preferensi tampilan maupun Zine Hidup), sehingga impor tidak mengubah mode tampilan atau toggle SFX/Animasi yang sedang dipakai.

## Struktur

```text
.
├── SPEC.md          # spesifikasi & arah visual
├── REQ.md           # kebutuhan fungsional/non-fungsional & acceptance criteria
├── PROGRESS.md      # status fase SDD + catatan verifikasi
├── AGENTS.md        # panduan kerja agent
├── README.md
├── index.html       # kerangka UI: hero, ringkasan, toolbar, dialog, footer
├── styles.css       # seluruh styling Neo-Brutalism + Zine Studio
└── src/
    ├── validator.js       # validasi item, status, tanggal, snapshot metrik, evaluasi, monetisasi
    ├── content-engine.js  # progres, clash, filter, search, sort, ringkasan metrik & laporan
    ├── storage.js         # localStorage berversi (v3) + preferensi + migrasi + fallback + ekspor/impor + data contoh
    ├── zine-fx.js         # resep SFX sintetis + mesin Web Audio lazy (opsional, tanpa aset audio)
    └── app.js             # rendering & interaksi DOM (studio, arsip, laporan, tracker, Zine Hidup)
```

## Versi

- **`v0.1`** — baseline Fase 0–4: logika inti, penyimpanan lokal, UI zine studio, verifikasi edge case.
- **`v0.2`** — Fase 5: pinggir zine, Ringkasan Studio playful, kolofon + kredit developer.
- **`v0.3`** — Fase 6: Ruang Napas & Arsip — tampilan Fokus default, Papan ringkas, halaman Arsip dengan sesi bulanan, saran arsip 30 hari, tombol kembali ke atas, skema data v2 + migrasi.
- **`v0.4`** — Fase 7–8: Mode Tampilan Explorer (Fokus, Galeri, Tabel, Papan + mode Arsip) dan Tracker & Evaluasi (snapshot metrik manual, catatan evaluasi, monetisasi manual, Laporan, ekspor/impor JSON, skema data v3 + migrasi v1/v2 → v3).
- **`v0.5`** — Fase 9: Zine Hidup — SFX sintetis Web Audio & micro-interaction opt-in, kontrol toggle `aria-pressed` di dekat navigasi, preferensi `{ view, sfx, motion }` dengan default mati, penghormatan `prefers-reduced-motion`, fallback senyap tanpa Web Audio, dan penguatan penanganan event `close` dialog.

## Rencana

- Web3 dieksplorasi sebagai adaptor terpisah di luar jalur utama.

## Kredit

Dirancang & dibangun oleh **Mun Studio** · [github.com/Moonv3](https://github.com/Moonv3)
