# PROGRESS.md — Status Pengerjaan Bertahap (SDD)

## Aturan Sesi
- Kerjakan **1 fase** per sesi di OpenCode agar konteks tetap ringan dan hemat token.
- Lakukan `git commit` setiap kali 1 fase selesai diverifikasi.

## Checklist Fase
- [x] **Fase 0 — Spesifikasi SDD:** Penyusunan `SPEC.md`, `REQ.md`, `PROGRESS.md`, dan `AGENTS.md`.
- [x] **Fase 1 — Validator & Content Engine (`src/validator.js`, `src/content-engine.js`):** Validasi item konten & tanggal, hitung progres *checklist*, deteksi jadwal padat (*clash*), filter, pencarian, dan pengurutan.
- [x] **Fase 2 — Penyimpanan Lokal (`src/storage.js`):** Simpan/muat data konten di `localStorage` dengan *fallback* aman dan data contoh awal (5–6 ide konten).
- [x] **Fase 3 — UI *Neo-Brutalism* + *Zine Studio* (`index.html`, `styles.css`, `src/app.js`):** Header ringkasan studio, filter & pencarian, *pipeline board*/daftar kartu, form CRUD, serta *checklist* interaktif.
- [x] **Fase 4 — Uji Edge Case & Polish:** Uji *checklist* kosong, pindah status tanpa tanggal, jadwal bentrok di hari sama, `localStorage` korup, dan rapikan tampilan responsif.
- [x] **Fase 5 — Pinggir Zine, Ringkasan Playful & Kredit Mun Studio (v0.2):** Tambah kolase dekoratif di *gutter* layar lebar, ikon *doodle* + stempel dinamis pada Ringkasan Studio, kolofon dengan kredit **Mun Studio**, dokumentasi v0.2, dan verifikasi regresi.
- [x] **Fase 6 — Ruang Napas & Arsip (v0.3):** Tampilan **Fokus** default + **Papan** ringkas (maks. 6 kartu/kolom), halaman **Arsip** dengan sesi bulanan, saran arsip ≥ 30 hari, restore/hapus arsip, tombol kembali ke atas statis + melayang, skema data v2 + migrasi non-destruktif v1 → v2, dokumentasi v0.3, dan verifikasi.
- [x] **Fase 7 — Mode Tampilan Explorer (v0.4):** Empat mode Studio (**Fokus** default, **Galeri**, **Tabel**, **Papan**) + tiga mode Arsip (**Fokus**, **Galeri**, **Tabel**, dengan Papan jatuh ke Tabel), preferensi tampilan dipersist di key terpisah `content-creator-manager:prefs`, tabel responsif (kartu label–nilai di ≤ 640px), tanpa mengubah skema konten v2.
- [ ] **Fase 8 — Tracker & Evaluasi (v0.4):** Metrik manual views/likes/comments + snapshot, catatan evaluasi, monetisasi manual, laporan, ekspor/impor JSON, skema data v3 + migrasi non-destruktif v1/v2 → v3.

## Fase Aktif
- **Fase 8 — Tracker & Evaluasi (v0.4)** sedang dikerjakan; Fase 0–7 selesai dan tervalidasi.

## Rilis & Backup
- `v0.1` — baseline Fase 0–4 (commit `2153d43`), di-*tag* dan di-*push* ke GitHub (`Moonv3/content-creator-manager`) sebagai backup sebelum perubahan v0.2.
- `v0.2` — Fase 5 (pinggir zine, ringkasan playful, kredit Mun Studio), di-*tag* dan di-*push* setelah verifikasi.
- `v0.3` — Fase 6 (Fokus & Papan ringkas, Arsip bulanan, kembali ke atas, skema v2), di-*tag* dan di-*push* setelah verifikasi.
- `v0.4` — Fase 7–8 (Mode Tampilan Explorer + Tracker & Evaluasi, skema v3), disiapkan untuk di-*tag* dan di-*push* setelah seluruh fase terverifikasi.

## Catatan Verifikasi Fase 4
- Edge case lolos: *checklist* kosong `0/0 · 0%` tanpa `NaN`, status `ready`/`published` tanpa `targetDate` ditolak (form maupun tombol "Lanjut ke …"), *clash* hanya menghitung status aktif dengan tanggal valid, `localStorage` korup/versi salah/item invalid pulih ke data contoh dan memperbaiki storage.
- Alur UI lolos: CRUD lengkap, filter/pencarian/*clash*/sortir, tampilan Papan & Daftar, *checklist* interaktif, detail, konfirmasi hapus, toast, persistensi setelah muat ulang, serta *fallback* fokus saat kartu keluar dari filter.
- Responsif lolos di lebar 320, 360, 390, 600, 768, 1024, 1280, 1440, dan 1920 px tanpa *overflow* horizontal; tombol aksi dialog ditumpuk penuh di layar ≤ 380 px.
- Aksesibilitas & keyboard lolos: label form, nama tombol, `aria-*`, fokus awal dialog, `Esc`, klik *backdrop*, `Enter` untuk submit, `prefers-reduced-motion`, dan urutan heading.
- Verifikasi dilakukan dengan salinan tes sementara di folder temp (tidak ada file tes permanen di proyek).

## Catatan Verifikasi Fase 5 (v0.2)
- Pinggir zine: 12 elemen dekoratif tampil di 1920x1080 (9 versi ringkas di 1700x768, 8 di 1700x640 tanpa ribbon, 12 di 1880x860); tersembunyi total di lebar ≤ 1536px; `aria-hidden`, `pointer-events: none`, tanpa fokus, tidak menimpa konten, dan tanpa *overflow* horizontal.
- Ringkasan playful: 6 ikon *doodle* SVG, nomor samar `01–06`, tekstur halftone, dan satuan jenaka; stempel dinamis terbukti berubah `PADAT!` → `AMAN` → `PADAT!` saat tanggal bentrok diubah lalu dikembalikan; klik filter dan `aria-pressed` tetap berfungsi.
- Footer: kolofon + kredit "Dirancang & dibangun oleh MUN STUDIO" tampil di desktop dan mobile, badge berada di dalam viewport, tautan GitHub aman (`target="_blank"` + `rel="noopener noreferrer"`).
- Matriks responsif 13 ukuran (320–2560px) lolos: tanpa *overflow*, ringkasan tidak terpotong, dialog form & detail muat, footer *fit*.
- Regresi fungsional lolos: CRUD, *checklist* kosong `0/0 · 0%`, status `ready` tanpa tanggal ditolak, filter/pencarian/*clash*, persistensi setelah reload, `localStorage` korup pulih, `prefers-reduced-motion`, keyboard `Esc` + klik *backdrop*.
- Total 111/111 cek browser (Chrome headless CDP) lolos; tidak ada error console/*uncaught*. Verifikasi memakai salinan tes sementara di folder temp.

## Catatan Verifikasi Fase 6 (v0.3)
- **Fungsional inti (135/135 cek):** default Fokus, Papan ringkas, batas 6 kartu + `+N lainnya`, arsip hanya untuk `published`, item arsip keluar dari Studio/Ringkasan/*clash*, restore ke `published`, hapus arsip dengan konfirmasi, sesi bulanan Desember/Agustus/Juli 2026, pencarian + filter arsip, saran "Siap diarsipkan" (≥ 30 hari), migrasi v1 → v2 non-destruktif (`archivedAt: null`, toast info), dan pemulihan aman untuk payload rusak/versi asing/item invalid/`archivedAt` invalid atau melekat pada non-`published`.
- **UI & responsif (585/585 cek):** matriks 26 lebar (320–2560px) untuk Fokus, Papan, dan Arsip tanpa *overflow* halaman; ringkasan 1/2/3/6 kolom sesuai breakpoint; kolom Papan ≥ 274px, gap 18px, `min-width: 1442px`, scroll horizontal internal + petunjuk geser; kartu Fokus 2 kolom di ≥ 900px dan menumpuk di bawahnya; target sentuh tab & tombol kembali ke atas ≥ 44px; footer + kredit **MUN STUDIO** terlihat dan berada di dalam viewport di semua lebar; tombol melayang tersembunyi di puncak dan saat footer terlihat; pinggir zine tetap tidak menutupi konten.
- **Aksesibilitas:** kontras teks elemen baru (tab, tag arsip/saran, kartu arsip, tombol) lolos ambang; satu `h1`; `lang="id"`; skip link ke `#main-content`; dialog detail arsip modal + `Esc` menutup dan mengembalikan fokus ke tombol pemicu; `prefers-reduced-motion` mematikan scroll halus dan transisi.
- **Fallback:** `localStorage` diblokir tetap menjalankan 6 data contoh di memori dengan toast peringatan; aksi arsip tetap bekerja di memori dengan toast gagal simpan.
- **Regresi & kualitas:** seluruh teks lama v0.1–v0.2 dipertahankan; nol `NaN` dan nol karakter rusak (`U+FFFD`); nol error console/*uncaught*; screenshot Fokus/Papan/Arsip/detail/konfirmasi/footer diperiksa di desktop (1440–2560px) dan mobile (320–768px).

## Catatan Verifikasi Fase 7 (v0.4)
- **Fungsional mode (59/59 cek browser):** default Fokus; Studio berpindah ke Galeri (grid 2 kolom, 3 kolom ≥ 1280px), Tabel (5 kolom: Judul konten, Status, Tanggal, Progres, Aksi), dan Papan; preferensi tersimpan di `content-creator-manager:prefs` dan bertahan setelah reload; skema konten tetap v2 (tidak ada field baru).
- **Kesinambungan Studio ↔ Arsip:** mode yang sama dipakai di Arsip (Fokus, Galeri, Tabel); saat Studio di Papan, Arsip merender Tabel dengan tombol Tabel `aria-pressed="true"` tanpa menimpa preferensi; memilih mode di Arsip langsung tercermin di Studio; tabel arsip memuat kolom Judul konten, Diarsipkan, Terbit, Progres, Aksi (Detail, Kembalikan ke Studio, Hapus) dan item arsip tetap dikelompokkan per sesi bulanan.
- **Aksi padat:** Galeri dan Tabel menampilkan Detail + aksi utama (Lanjut ke tahap berikutnya / Arsipkan) tanpa Edit/Hapus inline (lewat dialog Detail); kartu Fokus tidak berubah.
- **Responsif & aksesibilitas:** tanpa *overflow* horizontal di 320, 375, 1024, 1440px; tabel menumpuk menjadi kartu label–nilai (header disembunyikan secara visual) di ≤ 640px; tombol mode dan aksi tabel ≥ 44px di mobile; tombol mode memakai `aria-pressed` dan label grup yang jelas.
- **Ketahanan preferensi:** JSON rusak, `null`, array, dan nilai tak dikenal kembali ke Fokus; nilai lama `list` → Fokus dan `board` → Papan; preferensi rusak tidak menyentuh data konten.
- **Regresi:** Papan tetap membatasi 6 kartu per kolom + `+N lainnya`; checklist kosong tetap `0/0 · 0%`; nol `NaN`; nol error console/*uncaught*; screenshot Galeri/Tabel/Papan/Arsip diperiksa di desktop dan mobile.
