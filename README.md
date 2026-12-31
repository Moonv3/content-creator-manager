# Studio Konten — Content Creator Manager

Aplikasi manajemen produksi konten **100% lokal di browser** dengan gaya **Neo-Brutalism + Zine Studio**. Catat ide mentah, pecah jadi checklist, atur jadwal tayang, dan biarkan bentrok jadwal ketahuan lebih awal.

**Versi stabil terbaru: `v0.3`** · `v0.4` (Mode Tampilan Explorer + Tracker & Evaluasi) sedang dikerjakan. Rilis `v0.1`–`v0.3` tersedia di tag dan release GitHub.

## Fitur

- CRUD konten lengkap: judul, platform, format, status pipeline, tanggal target, *hook*, target audiens, dan catatan produksi.
- **Empat mode tampilan Studio (v0.4):** **Fokus** (default, kartu lebar dengan *checklist* inline; dua kolom di desktop), **Galeri** (grid kartu 2–3 kolom berisi blok warna status/platform, judul, hook, tanggal, progres, badge, aksi utama), **Tabel** (baris padat: Judul, Status, Tanggal, Progres, Aksi; di ≤ 640px menumpuk jadi kartu label–nilai), dan **Papan** ikhtisar. Pilihan mode diingat setelah reload lewat key terpisah `content-creator-manager:prefs`.
- **Papan ikhtisar:** pipeline 5 kolom (`Idea → Scripting → Production → Ready → Published`) dengan kartu ringkas, scroll horizontal di dalam kontainer, dan maksimal 6 kartu per kolom + tombol `+N lainnya`.
- **Mode di Arsip:** Fokus, Galeri, dan Tabel mengikuti preferensi yang sama dengan Studio; bila Studio sedang di Papan, Arsip merender Tabel tanpa menimpa preferensi.
- Pencarian, filter status/platform/format, filter *clash*, dan klik kartu Ringkasan Studio untuk menyaring cepat.
- Checklist produksi interaktif dengan progres otomatis; checklist kosong aman (`0/0 · 0%`, tanpa `NaN`).
- Detektor jadwal padat: 2+ konten aktif di tanggal yang sama ditandai `PADAT!`.
- Validasi: status `Ready`/`Published` wajib punya tanggal target.
- **Arsip bulanan:** pindahkan konten `Published` ke halaman **Arsip** (sesi per bulan, pencarian, filter platform/format, detail, *Kembalikan ke Studio*, hapus dengan konfirmasi). Konten `Published` bertanggal ≥ 30 hari lalu mendapat tag "Siap diarsipkan". Arsip tidak dihitung di Ringkasan Studio dan tidak ikut *clash*.
- **Skema data v2:** `localStorage` berversi dengan 6 data contoh, migrasi non-destruktif data v1 → v2, fallback aman, dan pemulihan saat data rusak.
- **Kembali ke atas:** tombol statis sebelum footer + tombol melayang yang muncul saat scroll dan bersembunyi ketika footer terlihat.
- **v0.2:** pinggir zine dekoratif di layar sangat lebar (≥ 1700px), ikon *doodle* + stempel dinamis `AMAN`/`PADAT!` di Ringkasan Studio, serta kolofon dengan kredit **Mun Studio**.
- Responsif 320–2560px, aksesibel (skip link, label form, fokus dialog kembali ke pemicu, `Esc`, `prefers-reduced-motion`).

## Menjalankan

Aplikasi memakai ES module tanpa *build step*. Buka lewat server statis lokal — **jangan klik ganda `index.html`** karena browser memblokir module dari `file://`.

```powershell
cd "D:\Project with AI\content-creator-manager"
npx serve .
```

Lalu buka alamat yang ditampilkan (misalnya `http://localhost:3000`). Server statis apa pun boleh, asalkan file `.js` dikirim dengan MIME `text/javascript`.

> Catatan Windows: di sebagian mesin `python -m http.server` mengirim `.js` sebagai `text/plain` sehingga module diblokir. Jika itu terjadi, gunakan `npx serve .`.

Semua data tersimpan di `localStorage` browser (key `content-creator-manager:state`; preferensi tampilan di `content-creator-manager:prefs`). Tidak ada server aplikasi, akun, atau pengiriman data ke luar.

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
    ├── validator.js       # validasi item, status, tanggal
    ├── content-engine.js  # progres, clash, filter, search, sort
    ├── storage.js         # localStorage berversi + fallback + data contoh
    └── app.js             # rendering & interaksi DOM
```

## Versi

- **`v0.1`** — baseline Fase 0–4: logika inti, penyimpanan lokal, UI zine studio, verifikasi edge case.
- **`v0.2`** — Fase 5: pinggir zine, Ringkasan Studio playful, kolofon + kredit developer.
- **`v0.3`** — Fase 6: Ruang Napas & Arsip — tampilan Fokus default, Papan ringkas, halaman Arsip dengan sesi bulanan, saran arsip 30 hari, tombol kembali ke atas, skema data v2 + migrasi.

## Rencana

- **`v0.4`** — Tracker & Evaluasi: tracker metrik manual (views/likes/comments) + snapshot, catatan evaluasi, monetisasi manual, laporan, ekspor/impor JSON.
- **`v0.5`** — Zine Hidup: SFX & micro-interaction opt-in.
- Web3 dieksplorasi sebagai adaptor terpisah di luar jalur utama.

## Kredit

Dirancang & dibangun oleh **Mun Studio** · [github.com/Moonv3](https://github.com/Moonv3)
