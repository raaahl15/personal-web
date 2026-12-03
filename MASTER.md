# MASTER — Personal Web "Life OS"

> **File induk project.** Semua konsep, sistem, keputusan, catatan pengerjaan
> (history), dan saran ke depan dicatat di sini. Kalau ada yang berubah, file ini
> yang di-update lebih dulu.

| | |
|---|---|
| Pemilik | Rahul Ghulam |
| Repo | https://github.com/raaahl15/personal-web |
| Google Drive | https://drive.google.com/drive/folders/13VVrjm4MkPGJBJFvxNU29PSw40nHE-U0 |
| Situs (Vercel) | https://raaahl15.vercel.app (auto-deploy dari `main`; alamat lama `personal-web-coral-pi.vercel.app` & `raaahl15-personal-web.vercel.app` sudah mati — `DEPLOYMENT_NOT_FOUND`, dicek 2026-12-01) |
| Supabase | Project `xhoonuobulugboohqxqc` (region Sydney `ap-southeast-2`, paket Free) — URL `https://xhoonuobulugboohqxqc.supabase.co` |
| Status saat ini | **Fase 5a — Money (selesai & teruji):** rekening IDR/USD, kategori Kebutuhan/Keinginan/Tabungan, transaksi + catat cepat, transfer, cocokkan saldo, kurs, komposisi vs target 50/30/20 (konsep v2 K-42 dari spreadsheet planner). Fase 4 Jurnal aktif (SQL 0001–0005 sudah jalan). Situs: raaahl15.vercel.app. **Fase 5b (selesai & teruji):** rencana bulanan per sumber/pos/rekening, salin bulan lalu + sisa, laporan tahunan, aman dibelanjakan /hari, transaksi berulang (SQL 0001–0006 sudah jalan). **Fase 5c (selesai & teruji):** kekayaan bersih, aset non-kas, piutang/utang, dana titipan terpisah, target tabungan/pemasukan, snapshot bulanan (SQL 0001–0007 sudah jalan). **Fase 5d — Invest (kode selesai, Sesi 16):** aset spot/margin, trade + jurnal trading, posisi harga rata-rata, P/L, saldo broker ikut trade, nilai masuk Kekayaan — menunggu Rahul menjalankan `0008_invest.sql` lalu uji. Berikutnya: Fase 6 Dashboard Today |
| Terakhir diperbarui | 2026-12-03 |

## Daftar Isi

**Bagian A — Konsep & Sistem**
1. Ide Besar · 2. Peta Menu · 3. Arsitektur · 4. Database · 5. Struktur Folder ·
6. Desain Visual · 7. Roadmap · 8. Keamanan · 9. Keputusan Terbuka ·
10. Penyimpanan (GitHub & Drive)

**Bagian B — Catatan Berjalan**
11. Log Keputusan · 12. Log Pengerjaan (History) · 13. Saran & Ide ke Depan ·
14. Cara Memperbarui File Ini

---

# BAGIAN A — KONSEP & SISTEM

---

## 1. Ide Besar

Personal web ini punya **dua wajah** dalam satu aplikasi:

| Wajah | Siapa yang lihat | Isi | Sifat |
|---|---|---|---|
| **Public Site** | Semua orang (recruiter, teman, dosen) | Welcome page, About, Portfolio, Kontak | Statis, cepat, SEO-friendly |
| **Life OS (Private)** | Hanya kamu (wajib login) | Dashboard harian, Journal, Tasks & Projects, Money, dll | Dinamis, data tersimpan di database |

Analogi: Public Site = **etalase toko**, Life OS = **ruang kerja di belakang toko**.
Keduanya satu domain, satu codebase, satu desain (biru langit + glassmorphism,
lihat Bagian 6 dan K-09).

Prinsip yang dipegang:

1. **Modular** — tiap fitur (journal, money, tasks) adalah *modul* berdiri sendiri.
   Mau nambah fitur baru (habit tracker, reading list) tinggal nambah modul, nggak
   bongkar yang lama.
2. **Data milik sendiri** — semua data di database kamu, bisa di-export kapan saja.
3. **Public ← Private** — project yang ada di Life OS bisa ditandai `public`, otomatis
   muncul di halaman Portfolio. Jadi portfolio nggak perlu di-update manual.
4. **Mobile-first** — dipakai sehari-hari, jadi harus enak dibuka di HP (bisa jadi PWA).

---

## 2. Peta Menu (Sitemap)

Situs publik dua bahasa (K-17): Inggris tanpa prefix (`/about`), Indonesia dengan
prefix `/id` (`/id/about`). Life OS (`/app/*`) hanya bahasa Indonesia.

```
/                       → Welcome page (hero "Welcome to my website")
/about                  → Profil, skill, pengalaman, organisasi
/portfolio              → Daftar project publik (diambil dari modul Projects)
/portfolio/[slug]       → Detail project (deskripsi, gambar, tech stack, link)
/contact                → Form kontak / link sosmed
/login                  → Login (hanya kamu)

/app                    → [PRIVATE] Dashboard "Today"
/app/journal            → Journaling harian ala Notion (proxy → /app/journal/<hari ini WIB>)
/app/journal/[date]     → Halaman jurnal per tanggal (editor + kalender + tulisan terbaru)
/app/journal/cari?q=    → Pencarian jurnal (judul, isi, #tag)
/app/tasks              → Tugas & to-do (kuliah, organisasi, KKN)
/app/projects           → Kumpulan project + file/link + progres
/app/projects/[id]      → Detail project (task, catatan, lampiran)
/app/money              → Money management (transaksi, budget, laporan)
/app/money/invest       → Portofolio trading/investasi + jurnal trading (?aset=<id>&semua=1)
/app/settings           → Profil, kategori, export data
```

### Penjelasan tiap modul

**🏠 Welcome Page (`/`)**
Kesan pertama. Hero animasi kosmik + kalimat sambutan + 2 tombol: *Lihat Portfolio*
dan *Tentang Saya*. Di bawahnya preview 3 project unggulan (otomatis dari data
project yang ditandai `featured`).

**💼 Portfolio (`/portfolio`)**
Grid kartu project dengan filter kategori (IoT, Web, Organisasi, Riset). Datanya
bukan di-hardcode, tapi dari tabel `projects` yang `is_public = true`.

**📅 Dashboard Today (`/app`)** — pusat kontrol harian
- Sapaan + tanggal + quote/mood hari ini
- Task yang jatuh tempo hari ini & minggu ini
- Ringkasan keuangan bulan ini (pemasukan, pengeluaran, sisa budget)
- Tombol cepat: *Tulis jurnal hari ini*, *Catat pengeluaran*, *Tambah task*

**📓 Journal (`/app/journal`)** — ala Notion
- Satu halaman per hari (otomatis dibuat saat dibuka)
- Editor berbasis *block* (heading, checklist, quote, gambar, kode) → pakai **BlockNote**
- Mood (1–5) & tag per entri
- Tampilan kalender untuk lompat ke tanggal tertentu, plus pencarian teks

**✅ Tasks (`/app/tasks`)**
- Tampilan *List* dan *Kanban* (To Do → In Progress → Done)
- Field: judul, deadline, prioritas, konteks, project terkait
- **Konteks dibuat sendiri** (K-15): bisa tambah, ganti nama, ganti warna/ikon, hapus
  di Settings. Isian awal: Kuliah, BEM, Asprak, GMRT, KKN. Konteks yang dihapus tidak
  menghapus task-nya; task jadi "tanpa konteks".
- Bisa dihubungkan ke project

**🗂️ Projects (`/app/projects`)** — "kumpulan tugas/project yang bisa diakses"
- Setiap project punya: deskripsi, status, progres (dihitung dari task), lampiran
  (file PDF/gambar di storage), link (GitHub, Drive, Figma)
- Switch `is_public` → tampil di Portfolio
- Switch `featured` → tampil di Welcome page

**💰 Money (`/app/money`) — konsep v2 (K-42, dikonfirmasi 2026-12-01)**

Dasar: metode spreadsheet planner Rahul ("Mastersheet Planner Rahul", template Money Management V3
@andreqve — template berbayar berlisensi; yang diambil **metodenya**, bukan tata letak/teks). Alur
sheet: *Setup → Budgeting (rencana per bulan) → Summary (alokasi per rekening) → Spending (catatan) →
Report (rencana vs realisasi) → Assets (kekayaan)*. Angka & nama pribadi **tidak** ditulis di sini
(repo publik).

Yang dipertahankan dari sheet:
- Pemasukan per **sumber** (gaji, freelance, tutor, part-time, lain-lain) → total pemasukan bulan ini.
- Alokasi bulanan ke **3 kelompok: Kebutuhan / Keinginan / Tabungan** (pola 50/30/20) + persentase
  tiap pos terhadap pemasukan; **sisa belum dialokasikan** & **% teralokasi**.
- Tiap pos alokasi ditempatkan di **rekening tertentu** (sistem "amplop per rekening").
- **Tanggal gajian** + hitung mundur ke gajian berikutnya.
- Laporan per bulan: alokasi vs realisasi per kategori + % pemakaian, tren pengeluaran 12 bulan.
- **Kekayaan total** dengan **target + progres**, dipisah **likuid / non-likuid**, per kelas
  (deposito, trading, crypto, forex, saham, reksa dana, obligasi, emas), nilai dalam IDR + USD.
- **Target sampingan** (mis. side hustle): target, sisa hari, kebutuhan per hari.

Yang disempurnakan (kelemahan di sheet):
1. **Realisasi = transaksi asli**, bukan salinan alokasi. Di sheet, Spending berisi "Alokasi … sebulan"
   sehingga realisasi selalu sama dengan rencana. Di Life OS: catat cepat dari HP (≤3 ketukan:
   jumlah → kategori → simpan; akun & tanggal default), plus **transaksi berulang** (gym, langganan).
2. **Rencana vs aktual dipisah** untuk pemasukan juga (pemasukan rencana per sumber vs yang benar-benar
   masuk).
3. **Saldo rekening dihitung otomatis** dari transaksi (sheet tidak melacak saldo → rekening di Setup &
   Summary bisa tidak cocok). Ada fitur **cocokkan saldo** (isi saldo asli di aplikasi bank → selisih
   jadi transaksi penyesuaian) dan centang "sudah dicek" per transaksi.
4. **Tabungan nyata**: alokasi tabungan = transfer ke rekening/pos tabungan; progres tabungan dari saldo
   asli, bukan akumulasi rencana.
5. **Kategori terkunci ke kelompoknya** (Kebutuhan/Keinginan/Tabungan) + peringatan: aman < 80%,
   hampir 80–100%, lewat > 100%. Di sheet ada salah kategori (mis. belanja kebutuhan masuk Keinginan)
   & pos yang lewat budget tanpa tanda.
6. **Sisa tidak hilang**: sisa alokasi bulan lalu bisa dibawa (rollover) ke pos yang sama atau ke
   tabungan. **"Salin rencana bulan lalu"** agar tidak mengetik ulang 12 kolom.
7. **"Aman dibelanjakan per hari"** = sisa budget Kebutuhan+Keinginan ÷ hari sampai gajian.
8. **Kekayaan bersih yang jujur**: aset − utang. **Piutang & utang** punya daftar sendiri (siapa,
   jumlah, jatuh tempo, lunas). **Dana titipan** (mis. kas organisasi/BEM yang dipegang) dicatat di
   rekening bertanda *titipan* → tampil, tapi **tidak dihitung** sebagai kekayaan pribadi.
9. **Riwayat kekayaan**: snapshot otomatis tiap akhir bulan → grafik pertumbuhan (sheet hanya punya
   "last update").
10. **Tidak terikat satu tahun**: periode berjalan terus (sheet punya 12 kolom per tahun).
11. Nilai saham/crypto/forex dari modul **Invest** (posisi × harga), aset lain (emas, reksa dana,
    obligasi, BPJS) dinilai manual dengan tanggal penilaian.

Halaman:
- `/app/money` **Ringkasan**: hitung mundur gajian, pemasukan vs terpakai bulan ini, aman/hari,
  bar per kelompok (Kebutuhan/Keinginan/Tabungan), pos yang hampir/lewat budget, tombol + transaksi.
- `/app/money/transaksi` daftar + filter (bulan, akun, kategori, belum dicek) + catat cepat.
- `/app/money/rencana` rencana bulanan: pemasukan per sumber, alokasi per pos (+ rekening), sisa,
  komposisi 50/30/20 vs target, salin bulan lalu.
- `/app/money/laporan` alokasi vs realisasi, tren 12 bulan, savings rate, pemasukan per sumber.
- `/app/money/kekayaan` kekayaan bersih, target & progres, likuid/non-likuid, per kelas, piutang/utang,
  dana titipan, grafik riwayat.
- `/app/money/target` target tabungan & target pemasukan sampingan (sisa hari, per hari).
- Pengaturan Money: rekening, sumber pemasukan, kategori & kelompok, tanggal gajian, rasio target.
- **Dua mata uang: IDR dan USD** (K-16) tetap: tiap akun punya mata uang; transfer IDR ↔ USD
  mencatat jumlah keluar & masuk (kurs tersirat); total ditampilkan dalam IDR (`exchange_rates`,
  manual dulu).

**📈 Invest (`/app/money/invest`)** — trading & investasi (K-16, K-43; Fase 5d)
- Aset dengan kelas: saham, crypto, forex, lainnya; mata uang harga IDR/USD (= mata uang rekening
  broker); **mode** *spot* (beli pakai uang penuh: saham, crypto) atau *margin/CFD* (forex, futures:
  hanya untung/rugi yang masuk saldo, bisa short); **ukuran kontrak** (saham BEI 1 lot = 100 lembar,
  forex 1 lot = 100.000).
- Catat trade (= satu eksekusi): beli/jual (Buy/Long – Sell/Short untuk margin), jumlah, harga, fee,
  tanggal, rekening broker, **jurnal trading** (alasan masuk/keluar, pelajaran).
- Posisi per rekening+aset dihitung dengan **metode harga rata-rata**: tambah searah = rata-rata baru,
  berlawanan = menutup (P/L terealisasi per trade), melewati nol = berbalik arah. Spot tidak boleh
  dijual melebihi yang dimiliki.
- **Saldo rekening broker ikut trade** (view `account_balances`): spot beli −nilai−fee / jual +nilai−fee;
  margin +P/L−fee. Setoran ke broker tetap lewat Transfer di Money.
- Halaman: nilai posisi terbuka, P/L berjalan, P/L terealisasi tahun ini (bersih fee), win rate, posisi
  terbuka (jumlah, rata-rata, harga terkini, nilai, P/L %), jurnal trading (filter per aset), posisi
  ditutup, kelola aset.
- **Kekayaan** menambahkan nilai posisi terbuka per kelas ("Saham (Invest)", …) sebagai likuid; posisi
  margin dihitung P/L berjalannya saja (kas sudah di saldo broker).
- Harga terkini diisi manual ("Perbarui harga"); tanpa harga → nilai = modal. Integrasi API harga nanti.

**⚙️ Settings**
Kelola kategori, akun, profil publik, dan **export semua data ke JSON/CSV**.

### Fitur lanjutan (nanti, setelah inti stabil)
Habit tracker · Reading/Watch list · Goals tahunan · Global search (⌘K) ·
Reminder via email/Telegram · Integrasi Google Calendar.

---

## 3. Arsitektur Sistem

```
┌─────────────────────────────────────────────────────────┐
│                     Browser / HP (PWA)                  │
└───────────────┬─────────────────────────────────────────┘
                │ HTTPS
┌───────────────▼─────────────────────────────────────────┐
│             Next.js App  (di-host di Vercel)            │
│  ┌──────────────────┐        ┌────────────────────────┐ │
│  │ Public pages     │        │ Private /app/*         │ │
│  │ (SSG, cepat)     │        │ (dicek login via       │ │
│  │                  │        │  middleware)           │ │
│  └──────────────────┘        └────────────────────────┘ │
│            Server Actions / Route Handlers              │
└───────────────┬─────────────────────────────────────────┘
                │
┌───────────────▼─────────────────────────────────────────┐
│                       Supabase                          │
│  Auth (login)  │  Postgres (data)  │  Storage (file)    │
│          Row Level Security: data hanya milik user      │
└─────────────────────────────────────────────────────────┘
```

### Tech stack yang direkomendasikan

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Framework | **Next.js 16.4 (App Router, Turbopack, Cache Components) + TypeScript** | Satu project untuk public (SEO) & private app; routing sudah rapi per folder |
| Styling | **Tailwind CSS** | Sudah dipakai di `index.html`, tinggal pindahkan token warna |
| Komponen UI | **shadcn/ui** (CLI v4, style `base-nova` / Base UI) + **lucide-react** | Komponen siap pakai (dialog, tabel, form), ikon sama dengan yang sekarang |
| Database + Auth + File | **Supabase** | Gratis untuk skala personal, Postgres asli, login & storage sudah tersedia |
| Editor jurnal | **BlockNote** | Editor block ala Notion, tinggal pasang |
| Grafik keuangan | **Recharts** | Ringan, gampang dipakai di React |
| Validasi form | **Zod** + **React Hook Form** | Data yang masuk ke DB selalu valid |
| Hosting | **Vercel** | Gratis, auto-deploy tiap `git push` ke `main` |

> Kenapa tidak tetap satu file `index.html`? File itu sekarang sudah 66 KB dan
> semua halaman ditumpuk jadi satu (`page-home`, `page-portfolio`, `page-dashboard`,
> dst. ditukar pakai `display:none`). Untuk fitur yang butuh **menyimpan data**
> (jurnal, uang, task) dan **login**, kita butuh backend + database — satu file
> HTML statis tidak bisa menyimpan data dengan aman.

---

## 4. Desain Database

Semua tabel punya `user_id` dan dilindungi **Row Level Security (RLS)**:
`user_id = auth.uid()` → data cuma bisa dibaca/ditulis pemiliknya.

```
profiles            (id, full_name, headline, bio, avatar_url, socials jsonb)

-- ✅ Fase 3: dibuat oleh supabase/migrations/0001_projects_tasks.sql
projects            (id, user_id, slug UNIQUE per user,
                     title, summary, highlights, result   ← jsonb {en, id} (K-17; highlights = array per bahasa)
                     category text, status[idea|active|done|archived],
                     cover_style[pulse|video|dashboard], cover_url,
                     tech_stack text[], links jsonb [{label,url}],
                     is_public bool, featured bool, start_date, end_date,
                     created_at, updated_at)
                     -- RLS: pemilik semua akses; anon/semua boleh SELECT bila is_public

project_files       (id, user_id, project_id, name, storage_path, mime_type, size, created_at)
                     -- file di Storage bucket privat "project-files", path <user_id>/<project_id>/…

contexts            (id, user_id, name, color, position, created_at)   ← dibuat sendiri (K-15)

tasks               (id, user_id, project_id?, context_id?, title, description,
                     status[todo|doing|done], priority[low|med|high],
                     due_date, completed_at, position, created_at, updated_at)
                     -- project_id & context_id ON DELETE SET NULL

-- ✅ Fase 4: dibuat oleh supabase/migrations/0003_journal.sql
journal_entries     (id, user_id, entry_date UNIQUE per user, title,
                     content jsonb  ← format block BlockNote,
                     content_text text ← judul + isi + #tag (pencarian & cuplikan),
                     mood smallint 1–5?, tags text[], created_at, updated_at)
                     -- RLS: pemilik saja. Entri yang dikosongkan dihapus (kalender hanya hari bertulisan)

-- Money v2 (K-42)
money_settings      (user_id pk, payday_day smallint, period[calendar|payday],
                     target_needs/wants/savings smallint ← % (default 50/30/20))

accounts            (id, user_id, name, type[cash|bank|ewallet|broker|deposit],
                     currency[IDR|USD], initial_balance numeric,
                     liquid bool, is_custodial bool ← dana titipan, tidak masuk kekayaan,
                     archived bool, sort)

categories          (id, user_id, name, kind[income|expense|savings],
                     group[needs|wants|savings]?, ← income = sumber pemasukan
                     default_account_id?, icon, color, archived bool)

transactions        (id, user_id, account_id, category_id?,
                     type[income|expense|transfer|adjustment], amount numeric,
                     to_account_id?, to_amount numeric?,  ← jumlah masuk bila beda mata uang
                     note, occurred_on date, checked bool, recurring_id?, created_at)

recurring           (id, user_id, template jsonb, every[month|week], next_on date, active bool)

budget_lines        (id, user_id, period date ← awal periode, category_id,
                     amount numeric (IDR), account_id?, rollover numeric default 0)
                     -- pemasukan rencana = budget_lines dengan kategori income

valuations          (id, user_id, name, class[gold|mutual_fund|bond|pension|other],
                     liquid bool, value numeric, currency, valued_on date)  ← aset non-kas manual

debts               (id, user_id, direction[receivable|payable], person, amount numeric,
                     currency, due_on?, settled_on?, note)

goals               (id, user_id, name, kind[savings|income], target numeric, deadline date?,
                     account_id? | category_id?)  ← progres dari saldo akun / pemasukan kategori

net_worth_snapshots (id, user_id, taken_on date, total_idr, liquid_idr, nonliquid_idr,
                     breakdown jsonb)  ← otomatis akhir bulan

exchange_rates      (id, rate_date, base='USD', quote='IDR', rate numeric)

-- Invest (K-16, K-43) — dibuat oleh supabase/migrations/0008_invest.sql
invest_assets       (id, user_id, symbol, name?, class[stock|crypto|forex|other],
                     currency[IDR|USD], mode[spot|margin], multiplier numeric ← ukuran kontrak,
                     last_price numeric?, price_updated_at?, archived)  UNIQUE (user, symbol, currency)

trades              (id, user_id, account_id → accounts RESTRICT, asset_id → invest_assets RESTRICT,
                     side[buy|sell], quantity, price, fee, traded_on date,
                     realized_pnl ← dihitung ulang aplikasi (harga rata-rata), note ← jurnal, created_at)
                     -- account_balances (diganti di 0008) ikut menjumlah arus kas trade
```

Relasi penting:
- `projects 1—N tasks` → progres project = task `done` / total task
- `projects 1—N project_files` → lampiran disimpan di Supabase Storage
- `accounts 1—N transactions`, `categories 1—N transactions`
- Saldo akun **dihitung** (`initial_balance + Σ transaksi`), tidak disimpan, supaya tidak pernah selisih
- Saldo selalu dalam mata uang akun; konversi ke IDR hanya saat ditampilkan (pakai `exchange_rates`)
- `contexts 1—N tasks`, `assets 1—N trades`, `accounts 1—N trades`

---

## 5. Struktur Folder

```
personal-web/
├─ app/
│  ├─ [lang]/                     ← situs publik en | id (i18n bawaan Next.js, K-18)
│  │  ├─ layout.tsx               ← root layout publik (font, tema, metadata)
│  │  ├─ dictionaries.ts          ← loader teks UI per bahasa
│  │  ├─ dictionaries/en.json, id.json
│  │  ├─ page.tsx                 ← Welcome
│  │  ├─ about/page.tsx
│  │  ├─ portfolio/page.tsx
│  │  ├─ portfolio/[slug]/page.tsx
│  │  └─ contact/page.tsx
│  └─ (private)/                  ← root layout ke-2: area privat (bahasa ID, noindex)
│     ├─ layout.tsx
│     ├─ login/                   ← page + login-card (panel geser) + actions (signIn)
│     └─ app/                     ← Life OS (/app/*), dijaga proxy.ts + lib/auth.ts
│        ├─ layout.tsx            ← sidebar (desktop) + bottom nav (HP)
│        ├─ actions.ts            ← signOut
│        ├─ page.tsx              ← Dashboard "Hari ini"
│        ├─ tasks/ projects/      ← Fase 3
│        ├─ journal/[date] journal/cari journal/actions.ts   ← Fase 4
│        ├─ money/ money/invest/  ← Fase 5a–5d (Ringkasan … Kekayaan, Target, Invest)
│        └─ settings/
├─ components/
│  ├─ ui/                         ← shadcn (button, card, dialog…)
│  ├─ site/                       ← komponen situs publik (navbar, menu mobile, footer, kartu folder,
│  │                                 reveal, counter, tab pengalaman, filter, form kontak)
│  ├─ layout/                     ← (Fase 2) Sidebar Life OS
│  └─ theme-toggle.tsx            ← toggle dark/light, animasi lingkaran membesar (View Transitions)
├─ features/                      ← logika per modul (query, action, schema)
│  ├─ journal/
│  ├─ tasks/
│  ├─ projects/
│  └─ money/
├─ content/profile.ts             ← profil, pendidikan, pengalaman, prestasi, skill (dari CV, {en,id})
├─ lib/i18n.ts                    ← daftar locale, tipe Localized, localePath()
├─ lib/supabase/                  ← client & server helper
├─ supabase/migrations/           ← SQL skema database (versi terkontrol)
├─ proxy.ts                       ← routing bahasa; nanti juga proteksi /app/* (Next 16: middleware → proxy)
├─ MASTER.md                      ← dokumen ini
└─ legacy/index.html              ← versi lama, jadi referensi desain
```

Aturannya: **satu fitur = satu folder di `features/`**. Kalau nanti nambah
habit tracker → `features/habits/` + `app/app/habits/`. Selesai.

---

## 6. Desain Visual

> Disusun 2026-11-10 dari 3 gambar + 6 video referensi di Drive
> `02 - Design References` (K-09, K-10, K-11). Detail visual final (hex warna
> fungsional, ukuran) dikunci saat desain di FigCraft.

### Arah desain
**Bersih, lapang, glassmorphism, biru langit monokrom, sudut sangat bulat, dark/light
mode sebagai fitur utama.** Menggantikan tema kosmik ungu-magenta dari `index.html`
lama. Nuansa "langit malam" tetap terasa lewat ujung gelap palet (dark mode).

### Referensi yang dipakai
| File (Drive `02 - Design References`) | Yang diambil |
|---|---|
| `_umum/design layout inspiration.jpg` (Orizon Design, "New Way Of Living") | Tata letak, kartu kaca, sidebar & navbar pil |
| `_umum/Sky Blue Premium Palette.jpg` | Palet warna 16 tingkat |
| `_umum/Perfect Font Pairing Formula!💠.jpg` | Aturan pasangan font → dipilih Outfit + Inter |

### Layout & komponen
- **Bingkai utama** bersudut sangat bulat (radius ±32px) berisi visual/foto
  *full-bleed* sebagai latar.
- **Judul raksasa** tipis, semi-transparan, menumpuk di atas visual.
- **Kartu kaca (glassmorphism)** mengambang: putih/gelap transparan + `backdrop-blur`,
  sudut bulat, bayangan halus.
- **Sidebar ikon vertikal berbentuk pil** (kiri): navigasi + avatar + notifikasi;
  **toggle dark/light** di bagian bawah.
- **Navbar atas berbentuk pil**: tombol di kiri–kanan, filter/menu di tengah.
- Detail: tombol panah bulat ↗, angka statistik besar (mis. "10K+"), tumpukan avatar,
  ikon aksi bulat (like/save/share).

Penerapan per wajah:
- **Public Site / Welcome:** hero di dalam bingkai + judul besar + kartu kaca
  berisi project unggulan & statistik singkat.
- **Life OS:** sidebar pil = navigasi app; kartu kaca = widget dashboard (task hari ini,
  ringkasan uang, jurnal). Animasi lebih minimal karena dipakai harian.

### Palet warna — Sky Blue (monokrom)
| Nama | Hex | | Nama | Hex |
|---|---|---|---|---|
| Cloud | `#F0F7FF` | | Cerulean | `#1E7DFF` |
| Arctic Sky | `#E1F0FF` | | Deep Sky | `#1662CC` |
| Mist Blue | `#CDE4FF` | | Azure | `#0F4FA3` |
| Light Sky | `#B6D8FF` | | Twilight Blue | `#0A3B7A` |
| Clear Sky | `#97C9FF` | | Evening Sky | `#062956` |
| Day Sky | `#78BAFF` | | Night Blue | `#041A35` |
| Bright Sky | `#5CAEFF` | | Midnight | `#021024` |
| Pure Sky | `#3D9BFF` | | Ink Sky | `#010A16` |

> Hex dibaca dari teks gambar; urutan nama Mist Blue/Light Sky dan
> Twilight/Evening/Night Blue perlu dicek ulang di gambar aslinya.

Pemakaian — sudah diterapkan sebagai token di `app/globals.css` (skala `sky-50…950`
+ token semantik shadcn untuk light/dark):

| Peran | Light mode | Dark mode |
|---|---|---|
| Latar halaman | Cloud `#F0F7FF` | Ink Sky `#010A16` |
| Permukaan / kartu | Arctic Sky `#E1F0FF` (kaca putih) | Midnight `#021024` (kaca gelap) |
| Garis / border | Mist Blue `#CDE4FF` | Evening Sky `#062956` |
| Aksen utama (tombol, link) | Deep Sky `#1662CC` (K-19) | Pure Sky `#3D9BFF` |
| Ring fokus / grafik | Cerulean `#1E7DFF` | Pure Sky `#3D9BFF` |
| Teks utama | Midnight `#021024` | Cloud `#F0F7FF` |
| Teks sekunder | Azure `#0F4FA3` | Clear Sky `#97C9FF` |

Warna fungsional di luar palet (dipakai secukupnya): **oranye hangat** (seperti
cahaya lampu di referensi layout) untuk pengeluaran/peringatan/notifikasi, dan
hijau lembut untuk pemasukan/sukses — nilai hex ditentukan saat desain di FigCraft.

### Tipografi
- **Judul:** **Outfit** (sans geometris; bobot tipis–sedang untuk judul raksasa, tebal
  untuk angka statistik).
- **Isi & UI:** **Inter**.
- Kombinasi sans + sans sesuai aturan referensi font pairing (hindari serif+serif,
  script+script). Keduanya tersedia di Google Fonts / `next/font`.

### Animasi
Dianalisis 2026-11-10 dari 6 video di Drive `02 - Design References` (frame diambil
otomatis dari video; easing/kecepatan masih perkiraan).

**Benang merah:** hampir semua referensi memakai alur **gelap → terang** saat
scroll. Dark/light mode dijadikan "alur cerita" welcome page, bukan sekadar setting.

| Video | Sumber | Yang diambil |
|---|---|---|
| `welcome/suka untuk welcome page animasinya` | @heroinspo (web bank "Clarity is the real luxury") | Pembuka gelap + garis cahaya biru-ungu "warp"; latar berubah gelap → putih → biru langit saat scroll; angka statistik menghitung naik; judul sans + aksen *serif miring* |
| `welcome/efect geser websitenya kebawah` | @fraxbit | Hero gelap teks besar → bagian terang; parallax gambar vs konten; kartu muncul sambil bergeser naik |
| `welcome/suka animasinya` | @samanastudio ("Montfort Trading") | Scroll sinematik "kamera menembus adegan" (gunung → awan → bumi → hutan); judul huruf renggang terbelah saat zoom. Berat → opsional, hanya untuk hero |
| `login/suka untuk animasi login page` | @esther252005 | Panel overlay geser kiri-kanan (Sign In ↔ Create Account) + teks crossfade. Ambil animasinya, warna diganti Sky Blue; panel kedua diisi konten lain (hanya 1 akun) |
| `portfolio/suka untuk animasi di portfolio` | portfolio Eka Wahyu Maulidan | **Kartu folder yang terbuka saat hover (kertas menyembul)** untuk Projects/Certificates/Awards; navbar pil dengan indikator aktif bergeser; latar garis kontur topografi; timeline Education/Experience; teks raksasa "PORTOFOLIO" membesar sebagai transisi; tab + carousel kartu. (Efek hover foto → topeng: opsional) |
| `_umum/suka bagian transisi dari dark mode ke light mode` | @chard0xx | **Ganti tema dengan lingkaran membesar dari tombol toggle** (View Transitions API + `clip-path: circle()`); nama raksasa outline berjalan (marquee) di belakang foto; judul efek mengetik; carousel coverflow 3D; penutup tipografi tebal "LET'S WORK TOGETHER" + kartu kontak |

**Penerapan per halaman:**

| Halaman | Animasi |
|---|---|
| Welcome | Pembuka gelap + cahaya warp → scroll gelap → terang (biru langit); counter angka; parallax ringan; (opsional) hero sinematik menembus adegan |
| About | Nama raksasa outline berjalan di belakang foto; timeline pendidikan/pengalaman |
| Portfolio | Kartu folder terbuka saat hover; carousel coverflow; judul efek mengetik; teks raksasa sebagai transisi antar bagian |
| Contact | Penutup tipografi tebal + kartu kontak |
| Login | Panel geser + crossfade |
| Global | Toggle dark/light dengan lingkaran membesar; navbar pil dengan indikator aktif bergeser |
| Life OS | Minimal: transisi tema + kartu fade-in; tanpa efek berat |

**Acuan kualitas:** setiap halaman dicek dengan Pre-Delivery Checklist skill
UI/UX Pro Max (kontras 4.5:1 di light & dark, fokus keyboard terlihat, target sentuh
≥44px, ikon SVG bukan emoji, responsif 375/768/1024/1440px, `prefers-reduced-motion`).

**Catatan teknis (untuk Fase 1):** animasi scroll & transisi pakai **Motion**
(Framer Motion) atau GSAP ScrollTrigger; ganti tema pakai View Transitions API;
hormati `prefers-reduced-motion` (animasi berat dimatikan).

**Tambahan tipografi dari referensi:** aksen *serif miring* untuk 1–2 kata di judul
→ **dipakai: Instrument Serif Italic** (K-24), hanya untuk 1–2 kata aksen (mis. "*website.*").

### Desain UI/UX v1.0 (FigCraft) — 2026-11-10

File: `2026-11-10_personal-web-ui-v1.0.figcraft` (lokal: `D:\rahul\personal-web-design\`,
plus `export/` berisi 5 PDF per halaman, 4 PNG, `tokens-v1.0.css`). Sudah diunggah ke
Drive: [`06 - Design Files/2026-11-10_ui-v1.0`](https://drive.google.com/drive/folders/1Vmj6PjP2S_D6aJ8h5G8BHhxzK1ZbxPbF)
— review dari iPad lewat PDF di folder itu.

| Halaman FigCraft | Isi |
|---|---|
| 00 · Cover & Design System | Cover, Foundations (palet 16, token Light/Dark, tipografi, radius/efek), Components, Motion & Interaction spec |
| 01 · Public Site — Desktop (1440) | Welcome, About, Portfolio, Project Detail (GROMICS), Contact, Login |
| 02 · Public Site — Mobile (375) | Welcome, Menu terbuka, Portfolio |
| 03 · Life OS — Desktop (1440×1024) | Today (Light + Dark), Journal, Tasks (Kanban), Money, Invest, Projects, Settings |
| 04 · Life OS — Mobile (375) | Today (Light + Dark), bottom sheet catat pengeluaran |

**Token tema (variabel FigCraft, koleksi `Theme`, mode Light / Dark)** — dipakai di semua
komponen; ganti mode = ganti tema (dark mode di desain cukup duplikat frame + set mode).

| Token | Light | Dark | Pakai untuk |
|---|---|---|---|
| bg | `#F0F7FF` | `#010A16` | latar halaman |
| surface | `#FFFFFF` | `#021024` | kartu solid, editor, form |
| glass / glass-stroke | `#FFFFFF` 70% / `#FFFFFF` 90% | `#062956` 55% / `#3D9BFF` 18% | kartu kaca + blur 24 |
| muted | `#E1F0FF` | `#041A35` | chip, track progress, input |
| border | `#CDE4FF` | `#062956` | garis |
| text / text-2 / text-3 | `#021024` / `#0F4FA3` / `#4A6890` | `#F0F7FF` / `#97C9FF` / `#78BAFF` | teks utama / sekunder / meta (semua ≥4.5:1) |
| primary / on-primary | `#1662CC` / `#FFFFFF` | `#3D9BFF` / `#010A16` | tombol, link, nav aktif |
| primary-soft | `#CDE4FF` | `#0A3B7A` | chip/latar aktif |
| ring | `#1E7DFF` | `#3D9BFF` | fokus (2px + halo 4px) |
| success / success-soft | `#15803D` / `#DCFCE7` | `#4ADE80` / `#052E16` | pemasukan, selesai (K-22) |
| warm / warm-soft | `#C2410C` / `#FFEDD5` | `#FB923C` / `#431407` | pengeluaran, peringatan, prioritas tinggi (K-22) |
| chart-1/2/3 | `#1662CC` `#5CAEFF` `#0A3B7A` | `#3D9BFF` `#97C9FF` `#CDE4FF` | grafik |

**Skala & bentuk:** Display Outfit ExtraLight 104–136 · H1 Outfit Light 64 · H2 Outfit
Regular 40 · H3 Outfit Medium 24 · angka Outfit SemiBold (tabular) · body Inter 16–18 /
150–160% · label Inter SemiBold 12 +14% huruf kapital. Radius 12 (input), 20 (kartu kecil),
28–32 (kartu/bingkai), pill (tombol, nav). Kaca: blur 24 + border 1px + bayangan
`0 12 32 #062956/10%`. Target sentuh ≥44px.

**Komponen (main component di halaman 00):** Button/Primary, Button/Glass, Button/Small,
Button/Outline, IconButton, ThemeToggle, LangSwitch, Navbar/Public, Navbar/Mobile,
Sidebar/LifeOS, BottomNav/LifeOS (5 item), FilterTabs, Field, StatCard, TaskRow,
TransactionRow. Ikon = vektor gaya lucide (stroke 1.75–2).

**Catatan pola halaman:**
- Welcome: hero gelap (mode Dark) → section transisi gradien gelap→terang + 4 statistik →
  project unggulan (kartu folder, kertas menyembul) → cuplikan About (nama raksasa marquee)
  → penutup "LET'S WORK TOGETHER" → footer.
- Life OS: sidebar pil ikon + tooltip (aria-label wajib); widget kaca di atas latar dengan
  blob blur; Money menampilkan saldo per akun dalam mata uangnya + total IDR dengan kurs
  manual; transfer IDR→USD menampilkan dua jumlah + kurs tersirat (K-16).
- Kontras dicek: teks putih **tidak** boleh di atas Pure Sky/Bright Sky (≈2.9:1) — gradien
  berisi teks dimulai dari Azure/Deep Sky (K-23).

**Di kode (`app/globals.css`, Sesi 8):** token sudah disamakan. Pemetaan nama: `surface` →
`--card`, `text-2` → `--muted-foreground`, `text-3` → `--subtle`, `muted` → `--muted`, plus
`--primary-soft`, `--glass`, `--glass-stroke`, `--backdrop`, `--success(-soft)`, `--warm(-soft)`;
kelas utilitas `glass` = kartu kaca. Font aksen: kelas `font-accent`.

---

## 7. Roadmap Pengerjaan

Kerjakan bertahap, tiap fase menghasilkan sesuatu yang bisa langsung dipakai.

| Fase | Target | Hasil |
|---|---|---|
| **0. Persiapan & Fondasi** | Kumpulkan referensi desain → isi Bagian 6, kunci isi tiap halaman; lalu setup Next.js + Tailwind + shadcn dari awal, simpan `index.html` lama ke `legacy/` | Desain final + project baru jalan di Vercel |
| **1. Public Site** | Welcome, About, Portfolio (data sementara dari file JSON), Contact | Website publik live ✅ |
| **2. Auth & Shell** | Supabase, login, middleware `/app`, sidebar Life OS | Ruang private bisa diakses ✅ (login teruji di produksi 2026-11-10) |
| **3. Projects & Tasks** | CRUD project + task + lampiran, Kanban; Portfolio mulai ambil data dari DB | Kumpulan tugas/project jalan (kode + SQL 0001 ✅ 2026-11-10; uji di perangkat menunggu Rahul) |
| **4. Journal** | Editor BlockNote, satu entri per hari, mood, kalender, search | Journaling harian jalan (kode ✅ 2026-11-11, SQL 0003 ✅ dicek 2026-12-01; uji perangkat menunggu Rahul) |
| **5. Money** (konsep v2, K-42) | **5a** rekening, kategori berkelompok, transaksi + catat cepat, transfer IDR/USD · **5b** rencana bulanan (pemasukan per sumber, alokasi per pos & rekening, 50/30/20), ringkasan, laporan · **5c** kekayaan bersih, target, piutang/utang, dana titipan, snapshot · **5d** Invest (aset, trade, P/L) | Money management + jurnal trading jalan (5a–5c ✅ kode + SQL + uji 2026-12-01; 5d kode ✅ 2026-12-03, SQL 0008 & uji menunggu) |
| **6. Dashboard Today** | Gabungkan ringkasan semua modul di `/app` | Satu layar untuk hari ini |
| **7. Polish** | PWA (install di HP), export data, dark/light, fitur lanjutan | Siap dipakai harian |

Saran: **jangan loncat fase**. Fase 1 saja sudah cukup untuk punya website
yang bisa dikirim ke orang. Fase berikutnya menambah alat bantu harian.

---

## 8. Keamanan & Data

- Hanya **satu akun** (kamu). Matikan sign-up publik di Supabase.
- Semua tabel pakai **RLS**; kunci `service_role` tidak pernah dikirim ke browser.
- Environment variable (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) disimpan di Vercel, **tidak di-commit**.
- Halaman `/app/*` diberi `noindex` agar tidak masuk Google.
- Backup: fitur export JSON di Settings + backup otomatis bawaan Supabase.

---

## 9. Keputusan yang Perlu Kamu Tentukan

Semua sudah dijawab 2026-11-10 → K-14 s.d. K-17.

1. ~~Nama domain~~ → pakai `*.vercel.app` dulu; nama domain sendiri dipikirkan nanti (K-14).
2. ~~Konteks task~~ → dibuat sendiri, bisa tambah/ganti/hapus (K-15).
3. ~~Mata uang~~ → IDR + USD, plus sub-modul Invest untuk forex/saham/crypto (K-16).
4. ~~Bahasa situs publik~~ → dua bahasa, Inggris + Indonesia (K-17).

Masih terbuka:
- Nama domain sendiri (sebelum situs dibagikan luas).
- ~~Bahasa default situs publik~~ → **Inggris**, dikonfirmasi Rahul 2026-11-10 (K-17).

---

## 10. Penyimpanan: GitHub & Google Drive

| Disimpan di | Isi |
|---|---|
| **GitHub** (repo) | Kode, `MASTER.md` ini, aset final yang dipakai web |
| **Google Drive** | Referensi desain, file mentah/besar, bahan portfolio, backup data |

Struktur folder Drive **Personal Web**:

```
Personal Web/
├─ README.md               ← link ke repo + aturan penyimpanan
├─ 01 - Docs               ← export PDF dokumen (baca offline)
├─ 02 - Design References  ← referensi desain dari luar
│  ├─ _umum/               ← referensi lintas halaman (layout, palet, font, toggle tema)
│  ├─ welcome/ portfolio/ login/ dashboard/ journal/ money/   ← referensi per halaman
│  └─ links.txt            ← link + "kenapa suka" + nama screenshot
├─ 03 - Assets             ← foto profil, logo, font, ilustrasi (mentah)
├─ 04 - Portfolio Content  ← bahan per project (foto, laporan, video demo)
├─ 05 - Backups            ← export data Life OS (JSON/CSV) + README lama
└─ 06 - Design Files       ← file desain FigCraft (.figcraft) + export PNG
```

Aturan:
1. `MASTER.md` hanya diedit di GitHub → satu sumber kebenaran, tidak ada dua versi.
2. Nama file di Drive: `YYYY-MM-DD_nama-singkat.ext` (contoh `2026-11-09_ref-hero-dark.png`).
3. Aset yang sudah final → dioptimasi lalu masuk ke repo (`public/`).

### Format referensi desain
- **Foto/screenshot** (PNG/JPG/WebP) → paling ideal, bisa langsung dianalisis AI.
- **Video** → unggah **file videonya** ke Drive (bukan link TikTok); Claude bisa
  mengambil frame dan menganalisisnya (K-12). Nama file = apa yang disukai
  (contoh `suka animasi login page.mp4`). Link TikTok saja tidak bisa dibuka.
- Catat di `links.txt` per referensi: link + "kenapa suka" + nama file screenshot.

### Alat desain: FigCraft (ArtCraft)
Desain dibuat lewat prompt ke Claude Code, yang menggambar langsung di FigCraft.

| | |
|---|---|
| Aplikasi | FigCraft (ArtCraft) — `C:\Program Files\ArtCraft\FigCraft\` |
| Koneksi | MCP server `figcraft` (user-scope di `~/.claude.json`): `figcraft-cli.exe mcp --attach 47821 --timeout 120` |
| Cara buka | **Wajib** lewat shortcut Desktop **"FigCraft (Claude)"** (= `figcraft.exe --control 47821`) |
| Tool utama | `create_node`, `set_properties`, `batch`, `run_command`, `inspect_document`, `screenshot`, `export`, `save_file` |

Alur kerja desain:
1. Buka FigCraft via shortcut → buka session Claude Code.
2. Beri prompt (misal: *"welcome page desktop 1440px, background gelap, hero besar"*).
3. Claude menggambar → ambil `screenshot` untuk cek → revisi lewat prompt.
4. File desain (`.figcraft`) + export PNG disimpan ke Drive `06 - Design Files/`;
   keputusan desain final dicatat di Bagian 6.

Catatan teknis FigCraft (ditemukan Sesi 7):
- Font **Outfit** dan **Instrument Serif** belum terpasang di laptop, dan Inter bawaan sistem
  tidak punya style Medium. Di setiap sesi, Claude memuat file font resmi Google Fonts lewat
  `text.loadFont` (hanya untuk sesi itu). Supaya permanen: pasang Outfit, Inter (variable),
  dan Instrument Serif di Windows, atau aktifkan *Download fonts* di menu Text ▸ Missing fonts.
- `page.select` di dalam `batch` tidak andal → pindah halaman dengan `run_command` terpisah.
- Hindari child `sizing: fill` di dalam parent `hug` (tinggi jadi 0).

---

# BAGIAN B — CATATAN BERJALAN

---

## 11. Log Keputusan

Keputusan penting yang sudah disepakati. Jangan diubah tanpa menambah baris baru
yang menjelaskan alasannya.

| # | Tanggal | Keputusan | Alasan |
|---|---|---|---|
| K-01 | 2026-11-09 | Web dibagi dua: **Public Site** + **Life OS (private)** dalam satu aplikasi | Satu codebase, portfolio bisa otomatis dari data project |
| K-02 | 2026-11-09 | Stack: Next.js + TypeScript + Tailwind + shadcn/ui + Supabase, hosting Vercel | Butuh login & database; gratis untuk skala personal |
| K-03 | 2026-11-09 | Pengerjaan **mulai dari awal**; `index.html` lama hanya jadi referensi | Versi lama satu file 66 KB, tidak bisa menyimpan data |
| K-04 | 2026-11-09 | GitHub untuk kode & dokumen, Google Drive untuk bahan mentah & file besar | Pemisahan jelas, tidak ada duplikasi dokumen |
| K-05 | 2026-11-09 | Semua konsep, history, dan saran dicatat di **satu file `MASTER.md`** | Satu tempat acuan; mudah dilacak |
| K-06 | 2026-11-09 | Desain visual menunggu referensi dari Rahul (tema kosmik lama belum tentu dipakai) | Desain ingin dimulai ulang berdasarkan referensi baru |
| K-07 | 2026-11-10 | Alat desain: **FigCraft (ArtCraft)** yang dikendalikan Claude via MCP | Desain bisa dibuat & direvisi lewat prompt; tidak perlu Figma |
| K-08 | 2026-11-10 | Referensi desain utama berupa screenshot + catatan; video/TikTok hanya pelengkap | AI tidak bisa menonton video atau membuka link TikTok |
| K-09 | 2026-11-10 | Arah visual baru: **biru langit monokrom + glassmorphism + sudut bulat + dark/light mode**; tema kosmik ungu-magenta lama ditinggalkan | Sesuai referensi layout & palet "Sky Blue Premium" dari Rahul; lebih tenang untuk dipakai harian |
| K-10 | 2026-11-10 | Font: **Outfit** (judul) + **Inter** (isi), menggantikan Montserrat | Dipilih Rahul (opsi A); cocok dengan judul sans geometris di referensi layout |
| K-11 | 2026-11-10 | Konsep animasi: alur **gelap → terang** saat scroll, toggle tema lingkaran membesar, kartu folder di portfolio; Life OS animasi minimal | Hasil analisis 6 video referensi Rahul |
| K-12 | 2026-11-10 | Video referensi dianalisis langsung oleh Claude (ambil frame otomatis); screenshot manual tidak wajib lagi (merevisi K-08) | Frame bisa diekstrak dari file video di Drive; link TikTok tetap tidak bisa dibuka |
| K-13 | 2026-11-10 | Skill **UI/UX Pro Max** dipasang sebagai skill acuan project (`.claude/skills/ui-ux-pro-max/`); dipakai untuk aturan UX, aksesibilitas, animasi, pedoman stack & checklist — **tidak** untuk mengganti gaya/palet/font yang sudah diputuskan | Permintaan Rahul; uji `--design-system` otomatis menyarankan Brutalism + Caveat yang bertentangan dengan K-09/K-10, jadi keputusan MASTER.md diutamakan |
| K-14 | 2026-11-10 | Domain: pakai `*.vercel.app` dulu; domain sendiri diputuskan nanti | Gratis, cukup selama pengembangan |
| K-15 | 2026-11-10 | Konteks task **dibuat sendiri** (tabel `contexts`, bisa tambah/ganti/hapus); isian awal Kuliah, BEM, Asprak, GMRT, KKN | Kegiatan berubah tiap semester |
| K-16 | 2026-11-10 | Money mendukung **IDR + USD** (mata uang per akun, kurs harian untuk total dalam IDR) + sub-modul **Invest** (forex, saham, crypto, instrumen lain) | Rahul aktif trading di berbagai instrumen; akun broker sering dalam USD |
| K-17 | 2026-11-10 | Situs publik **dua bahasa** (Inggris default, Indonesia di `/id`) pakai next-intl; Life OS hanya Indonesia | Portfolio bisa dibaca recruiter luar & lokal; Life OS cuma dipakai sendiri |
| K-18 | 2026-11-10 | i18n memakai **cara bawaan Next.js 16** (`app/[lang]`, `proxy.ts` rewrite/redirect, kamus JSON) — bukan next-intl (merevisi K-17 bagian library) | Didukung resmi di Next 16.4 + Cache Components; tanpa dependensi tambahan; kebutuhan hanya 2 bahasa |
| K-19 | 2026-11-10 | Warna tombol utama light mode = **Deep Sky `#1662CC`**, bukan Cerulean | Teks putih di Cerulean hanya 3.9:1 (gagal WCAG AA 4.5:1); Deep Sky 5.8:1 |
| K-20 | 2026-11-10 | Konten publik awal diambil dari **CV Rahul** (versi sebelum Nov 2026) → `content/profile.ts`; nomor HP tidak ditampilkan | Bahan paling lengkap yang ada; privasi |
| K-21 | 2026-11-10 | **Desain UI/UX v1.0** di FigCraft menjadi acuan implementasi Fase 1–7; tema dibangun dengan **variabel FigCraft** (koleksi `Palette` + `Theme` mode Light/Dark), bukan warna mentah | Satu sumber token untuk light/dark; mudah diekspor ke CSS (`tokens-v1.0.css`) |
| K-22 | 2026-11-10 | Warna fungsional dikunci: success `#15803D`/`#4ADE80`, warm `#C2410C`/`#FB923C` (+ versi soft), teks meta `text-3` `#4A6890`/`#78BAFF`; permukaan kartu light = putih | Melengkapi Bagian 6 yang menunggu hex fungsional; semua lolos 4.5:1 |
| K-23 | 2026-11-10 | Teks putih hanya di atas Deep Sky/Azure atau lebih gelap; gradien yang berisi teks dimulai dari `#0F4FA3`/`#1662CC` | Putih di atas Pure Sky ≈2.9:1 (gagal WCAG AA), ditemukan saat cek kontras |
| K-24 | 2026-11-10 | Aksen **Instrument Serif Italic** dipakai untuk 1–2 kata di judul besar | Sesuai referensi video welcome; menutup opsi yang terbuka di Bagian 6 |
| K-25 | 2026-11-10 | Navigasi Life OS: desktop = sidebar pil ikon + tooltip; mobile = bottom nav 5 item (Today, Journal, Tasks, Money, More); situs publik mobile = top bar + menu layar penuh | Aturan skill: bottom nav ≤5, target sentuh ≥44px, label aksesibel |
| K-26 | 2026-11-10 | Animasi Fase 1 pakai **CSS + IntersectionObserver + View Transitions** (tanpa GSAP/Motion dulu); semua delay & transisi nol saat `prefers-reduced-motion` | Cukup untuk reveal, counter, warp, marquee, toggle lingkaran; tanpa dependensi & bundle tambahan. GSAP ScrollTrigger dipertimbangkan bila butuh scroll scrub |
| K-27 | 2026-11-10 | Form kontak Fase 1 = validasi di klien lalu membuka aplikasi email (`mailto:`) | Belum ada backend/layanan email; pengiriman langsung menyusul |
| K-28 | 2026-11-10 | Hero Welcome & bingkainya selalu gelap memakai kelas `.dark` lokal (token tema ikut gelap di dalamnya), di mode terang maupun gelap | Alur gelap → terang (K-11) tetap utuh tanpa menggandakan komponen |
| K-29 | 2026-11-10 | Ganti bahasa tetap memuat ulang dokumen (konsekuensi `[lang]` sebagai root layout, K-18), dihaluskan dengan View Transitions antar-dokumen + pemulihan scroll + prerender saat hover — bukan memindah i18n ke client | Struktur i18n bawaan Next tetap sederhana & SEO-friendly; di Safari/Chrome terbaru hasilnya crossfade tanpa kedip |
| K-30 | 2026-11-10 | Auth: Supabase via `@supabase/ssr` (cookie). Rute `/app/*` dijaga di `proxy.ts` (refresh sesi + `getClaims()` yang memverifikasi JWT); semua pembacaan user lewat satu DAL `lib/auth.ts` di dalam `<Suspense>`; Server Action memverifikasi ulang. Env: `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (fallback `…_ANON_KEY`) | Pola resmi Next 16 + Cache Components (shell statis, bagian sesi streaming); `getClaims()` lebih aman daripada `getSession()` |
| K-31 | 2026-11-10 | Area privat = route group `app/(private)` sebagai root layout kedua (ID, `noindex`); login hanya email + password untuk satu akun (sign-up dimatikan di Supabase); magic link / reset password menyusul | Pisah total dari i18n publik; cukup untuk pemakaian pribadi |
| K-32 | 2026-11-10 | Skema Fase 3 dikelola sebagai file SQL di `supabase/migrations/` dan dijalankan Rahul di SQL Editor (idempoten); teks publik project = jsonb `{en, id}`, form Life OS mengisi keduanya (EN kosong → pakai ID) | Tanpa kunci rahasia di repo/Claude; satu sumber skema yang bisa dijalankan ulang |
| K-33 | 2026-11-10 | Portfolio publik membaca project `is_public` dari database lewat fungsi `'use cache'` (`cacheTag('public-projects')`, `cacheLife('hours')`); setiap Server Action project memanggil `updateTag` → situs langsung segar. Gagal/kosong → data cadangan `content/profile.ts` | Prinsip "Public ← Private" (Bagian 1) tanpa mengorbankan kecepatan halaman statis |
| K-34 | 2026-11-10 | Lampiran diunggah langsung dari browser ke bucket privat `project-files` (path diawali id user, dijaga RLS Storage), metadata dicatat lewat Server Action; unduhan memakai signed URL 1 jam. Kanban: drag & drop + pilihan "Pindah ke" (alternatif drag, WCAG 2.5.7) | Hindari batas ukuran body Server Action; file pribadi tidak pernah publik |
| K-35 | 2026-11-11 | Halaman detail Portfolio menampilkan **tautan** (`links`) dan **alat** (`tech_stack`) dari database; hanya URL http(s) yang ditampilkan. Folder Drive hanya ditautkan bila sudah "siapa saja yang punya link" — folder Drive DME Capstone tetap terbatas untuk tim (risiko R-13 di repo capstone), jadi DME hanya ditautkan ke GitHub | Permintaan Rahul: project bisa dilihat di GitHub/Drive tanpa membuka data tim |
| K-36 | 2026-11-11 | Gaya cover baru `plant` (sketsa P&ID) dan `cells` (citra sel) — dipakai DME Capstone & Skripsi sampai ada foto asli | Cover lama tidak mewakili project rekayasa proses & riset |
| K-37 | 2026-11-11 | Editor jurnal: **BlockNote 0.56.0 varian shadcn** (Base UI + token tema kita, versi dipin exact; 0.57.0 dilewati karena rilis < 2 minggu), dimuat `dynamic(..., { ssr: false })`; locale EN dengan placeholder Indonesia (belum ada locale `id`) | Sesuai K-02; varian shadcn memakai Base UI yang sama dengan komponen kita, tanpa Mantine |
| K-38 | 2026-11-11 | Jurnal **simpan otomatis**: jeda 0,9 dtk, klien selalu mengirim keadaan lengkap → Server Action `upsert` (user_id, entry_date); entri dikosongkan → dihapus; `content_text` (judul + isi + #tag) untuk pencarian `ilike`; `/app/journal` diarahkan `proxy.ts` ke tanggal hari ini (WIB) | Entri "otomatis ada" saat ditulis tanpa baris kosong di DB; pencarian cukup untuk skala pribadi tanpa indeks full-text |
| K-39 | 2026-11-11 | Unggah gambar ke jurnal **ditunda** (gambar lewat URL saja) | Bucket privat butuh signed URL yang kedaluwarsa → URL di isi blok akan putus; perlu resolver path → URL dulu |
| K-40 | 2026-11-12 | Project **PMSF** (Pembelajaran Mesin untuk Sistem Fisis — klasifikasi kondisi katup hidrolik) masuk Portfolio dengan tautan ke **sumber dataset UCI**, bukan folder Drive kelompok | Folder `Proyek_PMSF_Kelompok` terbuka "siapa saja yang punya link" sebagai **Editor** → menautkannya di situs publik = orang asing bisa mengubah/menghapus isi; tidak ada repo GitHub |
| K-41 | 2026-11-12 | **Foto profil asli** dipakai di About (potret, `preload`), kartu About di Welcome, avatar navbar & menu HP, dan avatar akun Life OS; file di `public/images/` dipotong & dikompres dari asli 4000×6000 (potret 1200×1440 ±180 KB, avatar 256×256 ±12 KB), disajikan `next/image` (srcset + blur). Logo "RG" sidebar Life OS tetap sebagai ikon aplikasi | Menggantikan placeholder Fase 1; file asli 4000×6000 terlalu berat untuk web (aturan skill: ukuran sesuai tampilan) |
| K-42 | 2026-12-01 | **Konsep Money v2** mengikuti metode spreadsheet planner Rahul (pemasukan per sumber → alokasi Kebutuhan/Keinginan/Tabungan per rekening → realisasi → laporan → kekayaan) dengan penyempurnaan: realisasi dari transaksi asli, saldo dihitung + cocokkan saldo, rollover, aman/hari, piutang/utang, dana titipan di luar kekayaan, snapshot bulanan; dikerjakan bertahap 5a–5d. **Dikonfirmasi Rahul 2026-12-01:** periode = bulan kalender (hitung mundur gajian tetap tampil), mulai bersih dari Desember 2026 (tanpa import sheet; kategori/sumber/rekening awal dari Setup sheet), target 50/30/20 (bisa diubah) | Sheet sudah jadi kebiasaan Rahul; kelemahannya (realisasi = salinan rencana, saldo tak terlacak, dana organisasi tercampur) diperbaiki di aplikasi |
| K-43 | 2026-12-03 | **Invest (Fase 5d):** trade dicatat per eksekusi (fill) beli/jual, bukan "trade bulat" buka–tutup; posisi & P/L terealisasi dengan **metode harga rata-rata** per rekening+aset (`realized_pnl` dihitung ulang server tiap perubahan); aset punya **mode** spot/margin & ukuran kontrak; mata uang aset = mata uang rekening broker; **saldo broker ikut arus kas trade** lewat view `account_balances`; nilai posisi terbuka masuk Kekayaan (likuid); harga manual; spot tidak boleh minus; angka desimal gaya Indonesia (koma), titik ribuan hanya untuk IDR | Satu model untuk investasi bertahap (DCA saham/crypto) dan trading forex long/short; tanpa saldo broker yang ikut trade, kekayaan dobel-hitung (kas + saham) |

---

## 12. Log Pengerjaan (History)

### 2026-12-03 — Sesi 16: Fase 5d — Invest
- Rahul: "lanjutkan pengerjaan terakhir" → langkah berikutnya di Bagian 13 = Fase 5d Invest. Model
  diputuskan Claude (K-43), dicatat untuk dikonfirmasi.
- Catatan commit `2d9db1e` (Sesi 15, belum tercatat): `SnapshotRecorder` mengabaikan kegagalan jaringan
  (`recordSnapshot().catch(() => {})`) — dicoba lagi saat Kekayaan dibuka berikutnya.
- `supabase/migrations/0008_invest.sql`: `invest_assets`, `trades` (FK RESTRICT ke rekening & aset), RLS
  pemilik + policy trade memeriksa rekening & aset milik user, view `account_balances` diganti agar
  menjumlah arus kas trade (spot ∓nilai−fee, margin P/L−fee).
- `lib/lifeos/invest.ts`: tipe, `replayTrades` (harga rata-rata, tutup sebagian, berbalik arah, deteksi
  jual melebihi posisi spot), `computePositions`, `investHoldings`, `tradeCash`, `parseDecimal`,
  `formatPrice/Qty`. DAL `getInvestAssets`, `getTrades`, `getInvestHoldings` (kosong sebelum 0008 →
  Kekayaan tetap jalan). `computeNetWorth` menerima nilai Invest; Kekayaan & `recordSnapshot` memakainya.
- `app/(private)/app/money/invest-actions.ts`: aset (tambah/ubah — mata uang/mode/kontrak terkunci bila
  sudah ada trade; harga terkini; arsip; hapus hanya tanpa trade), trade simpan/hapus → putar ulang
  pasangan rekening+aset (lama & baru bila dipindah), tolak bila spot jadi minus, tulis `realized_pnl`
  semua trade yang berubah; tanggal tidak boleh masa depan; rekening harus semata uang dengan aset.
  `deleteAccount` kini juga menolak rekening yang punya trade.
- Halaman `/app/money/invest` (menggantikan placeholder): kartu nilai posisi terbuka, P/L berjalan, P/L
  terealisasi tahun ini (bersih fee), win rate; posisi terbuka (Long/Short/Dimiliki, jumlah, rata-rata,
  harga terkini/“belum diisi”, nilai, P/L & %, Perbarui harga) + chip per kelas; jurnal trading (30
  terbaru, filter per aset, “Tampilkan semua”, ketuk untuk ubah/hapus); posisi ditutup (P/L bersih);
  kelola aset. Komponen `components/lifeos/invest.tsx` (form trade di lembar: aset, arah, rekening
  semata uang [broker dulu], jumlah, harga, fee, tanggal, jurnal; “Catat lagi?” setelah simpan).
- Kekayaan: teks aset non-kas mengingatkan saham/crypto/forex di Invest sudah dihitung otomatis.
  Today: banner "Fase 5 · Money & Invest", kartu Money = Fase 5.
- Uji logika (skrip Node di scratchpad): rata-rata 2 lot@1.000 + 2 lot@1.200 = 1.100, jual 3 lot@1.300 →
  P/L 60.000 ✓; jual melebihi posisi spot terdeteksi ✓; short EURUSD 1 lot 1,1000 → 1,0950 = +500 ✓;
  berbalik arah ✓; urutan input acak ✓; arus kas beli spot ✓; nilai & P/L berjalan posisi ✓; parser
  angka ("0,5", "1.000.000", "1.085" USD, "1.234,56") ✓.
- Lint, `tsc`, build lolos. Belum diuji di aplikasi dengan login (SQL 0008 belum dijalankan; sebelum itu
  Invest menampilkan "Database belum disiapkan → 0008_invest.sql", halaman Money lain normal).

Urutan terbaru di atas. Setiap sesi kerja menambah satu entri.

### 2026-12-01 — Sesi 15: Rapikan MASTER.md
- Rahul: "rapikan dulu MASTER.md yang tidak sinkron".
- Bagian 13: item SQL dipecah — 0002 & 0004 dicentang (terdeteksi jalan di Sesi 14), 0003 tetap
  terbuka; item project unggulan dicentang (DME & Skripsi sudah unggulan); "foto profil" dihapus dari
  Fase 1 sisa dan catatan penundaan (sudah selesai Sesi 14).
- Roadmap (Bagian 7): status Fase 2 ✅ dan Fase 3 (kode + SQL 0001 ✅, uji perangkat menunggu).
- Log Keputusan: baris K-31 dipindah ke urutan yang benar (setelah K-30).
- Header: status menyebut 0001/0002/0004 jalan, 0003 belum terkonfirmasi.
- Cek tabel `journal_entries` via REST awalnya gagal: domain project tidak ada di DNS (juga lewat
  8.8.8.8 & 1.1.1.1) → **project Supabase ter-pause** (paket Free, ±7 hari tanpa aktivitas). Rahul
  me-restore dari dashboard (via iPad).
- Setelah restore, dicek via REST anon: `journal_entries` & `tasks` 200 (kosong, tertutup RLS; tabel
  fiktif → 404 sebagai pembanding) → **SQL 0003 sudah jalan**. 6 project publik terbaca; unggulan:
  Life OS, Video Profil, DME, Skripsi CD4, PMSF (GROMICS tidak).
- Cek situs live: alamat lama di header → `DEPLOYMENT_NOT_FOUND`; Rahul memberi domain baru
  **https://raaahl15.vercel.app**. Di sana semua halaman publik EN & ID + 6 detail project 200, `lang`
  benar, 404 untuk halaman tak dikenal, `/app/*` → 307 ke `/login?next=…`, login `noindex`. Screenshot
  Edge headless (login, Welcome desktop & 820px, Portfolio "Showing 6 of 6", detail PMSF) tampil baik
  dengan foto profil — versi terbaru `main` sudah ter-deploy. Isi Life OS setelah login belum dicek
  (Claude tidak memegang password; diuji Rahul).
- **Perbaikan Welcome:** di lebar tablet (sm–lg, mis. iPad 820px) kartu "100+" ikut melar setinggi
  kartu project (flex-row `align-items: stretch`) → bawahnya kosong. `app/[lang]/page.tsx`:
  `lg:self-end` → `sm:self-end`, kartu kini setinggi isinya & sejajar bawah kartu project. Skill
  UI/UX Pro Max (`--stack html-tailwind`) hanya memberi pedoman umum flex. Lint & build lolos;
  screenshot lokal 500px (HP: tetap lebar penuh di bawah kartu), 820px, 1280px (tak berubah).
- Atas izin Rahul, branch kerja di-merge (fast-forward) ke `main` → Vercel deploy otomatis; dicek di
  https://raaahl15.vercel.app (820px): kartu "100+" sudah rapi.
- **Cek Life OS dengan login asli** (atas izin Rahul; password tidak disimpan, Rahul akan menggantinya).
  Playwright-core + Edge headless dari scratchpad, **hanya baca**: semua request POST/PATCH/DELETE
  setelah login diblokir (tercatat 0 percobaan). Login berhasil; Today, Tasks, Projects (+ detail
  PMSF), Jurnal hari ini, cari jurnal, Money, Invest, Pengaturan → semua 200 di 1280px & 820px, tanpa
  error console/halaman, tanpa scroll horizontal. Data: 6 project (3 Aktif, 3 Selesai; PMSF kini
  Publik + Unggulan), 0 task, belum ada entri jurnal, 5 konteks (Kuliah, BEM, Asprak, GMRT, KKN).
- Temuan tampilan iPad (820px): kalender Jurnal turun ke bawah editor dan memakai lebar penuh →
  sel tanggal ±90px & lingkaran "hari ini" terlalu besar; chip konteks di Tasks terpotong di kanan
  (bisa digeser, tapi tanpa petunjuk visual).
- **Perbaikan iPad:** Jurnal (`app/(private)/app/journal/[date]/page.tsx`) — sidebar di md–lg jadi
  grid 2 kolom (pencarian selebar penuh, kalender & "Tulisan terbaru" berdampingan; lg tetap kolom
  samping) → sel kalender 40px (sebelumnya ±90px). Tasks (`tasks/page.tsx`) — chip konteks md+
  membungkus (semua terlihat); HP tetap geser dengan pudar di kanan (`mask-image`, `pr-8` agar chip
  terakhir bebas pudar, `pt-1` agar ring fokus tidak terpotong). Lint & build lolos; dicek lokal
  dengan login (hanya baca, tulis diblokir) di 390/820/1280px: tanpa scroll horizontal & error.
- Atas izin Rahul, di-merge ke `main`.
- **Konsep Money v2:** Rahul meminta Fase 5 mengikuti spreadsheet "Mastersheet Planner Rahul" (Google
  Sheets, dibaca lewat konektor: READ ME, Setup, Budgeting, Summary, Spending, Report, Assets,
  Assets+). Dianalisis → Bagian 2 (Money) & Bagian 4 (skema) ditulis ulang, Roadmap Fase 5 dipecah
  5a–5d, keputusan K-42 (draf). Catatan: template itu berlisensi (dilarang dibagikan/dijual ulang) →
  hanya metodenya yang dipakai; repo publik → tidak ada angka/nama pribadi dari sheet di dokumen ini.
- Rahul mengonfirmasi K-42: bulan kalender, mulai bersih, target 50/30/20.
- **Fase 5a — kode:** `supabase/migrations/0005_money.sql` (money_settings, accounts [liquid,
  is_custodial, archived], categories [kind income/expense/savings + grp needs/wants], transactions
  [income/expense/transfer/adjustment, to_amount untuk beda mata uang, checked], exchange_rates per
  user, view `account_balances` security_invoker, RLS pemilik + policy transaksi memeriksa rekening &
  kategori milik user; data awal: pengaturan, rekening "Tunai", 18 kategori dari Setup sheet — nama
  bank tidak ditulis karena repo publik). `lib/lifeos/money.ts` (tipe, `formatMoney`, `parseAmount`
  IDR/USD, `nextPayday`, `toIdr`), `lib/data/money.ts` (DAL), `app/(private)/app/money/actions.ts`
  (transaksi, cocokkan saldo → transaksi penyesuaian, rekening [hapus hanya bila tanpa transaksi,
  selain itu arsip], kategori, pengaturan, kurs harian). Halaman: `/app/money` Ringkasan (total
  saldo milikmu vs titipan, likuid, pemasukan/pengeluaran bulan ini, hitung mundur gajian, komposisi
  Kebutuhan/Keinginan/Tabungan vs target dengan garis target, rekening, transaksi terbaru),
  `/app/money/transaksi` (bulan ←/→, filter rekening/kategori/belum dicek, total, daftar per tanggal,
  centang dicek optimistis, ubah/hapus di lembar), `/app/money/pengaturan` (gajian & target harus
  total 100%, kurs USD, rekening + cocokkan saldo, kategori per jenis/kelompok + arsip); tab Money
  (`components/lifeos/money-nav.tsx`) juga di Invest. Form transaksi: jenis (pengeluaran/pemasukan/
  transfer), nominal besar dengan pemisah ribuan otomatis, chip kategori per kelompok, transfer beda
  mata uang meminta jumlah masuk, form tetap terbuka setelah simpan ("Catat lagi?").
- Next 16: Ringkasan memakai `await connection()` sebelum `todayWib()` (build gagal karena `new Date()`
  saat prerender). Lint, `tsc`, build lolos (42 halaman). Dicek lokal dengan login (hanya baca):
  sebelum SQL dijalankan, halaman Money menampilkan "Database belum disiapkan → 0005_money.sql".
- Rahul menjalankan `0005_money.sql`; dicek via REST anon: 5 tabel + view `account_balances` → 200
  kosong (RLS menutup). Atas izin Rahul, **uji ujung-ke-ujung** di akun asli dengan rekening sementara
  "UJI Claude" (lalu dihapus): buat rekening saldo awal 100.000 (input tampil "100.000") → pengeluaran
  25.000 + pemasukan 50.000 + transfer 10.000 ke Tunai = **115.000 ✓** → ubah pengeluaran ke 30.000 =
  **110.000 ✓** → cocokkan saldo ke 120.000 = **120.000 ✓** (penyesuaian +10.000 otomatis tercentang)
  → centang dicek ✓ → 820/390px tanpa scroll horizontal ✓ → semua transaksi & rekening uji dihapus,
  Tunai kembali Rp0 ✓. Tanpa error console.
- Bug ditemukan & diperbaiki: `key` baris rekening/kategori memuat saldo/nama → setelah cocokkan saldo
  baris di-mount ulang dan lembar tertutup sebelum pesan "Saldo sudah cocok" tampil. Kini `key = id`.
- Banner Today: "Fase 5a · Money" + tautan ke Money; kartu modul Money/Invest = Fase 5a/5d.
- **Fase 5b — kode:** `supabase/migrations/0006_budget.sql` (`budget_lines` per bulan kalender:
  kategori + nominal IDR + rekening tujuan, unik per bulan/kategori; `recurring` jadwal bulanan; RLS +
  policy cek kepemilikan kategori/rekening). `app/(private)/app/money/budget-actions.ts`: simpan
  seluruh rencana (nominal 0 = dihapus), **salin rencana bulan lalu** (hanya bila bulan ini kosong;
  opsi tambahkan sisa pos pengeluaran = rollover dihitung saat salin, bukan kolom terpisah), buat/catat/
  lewati/hapus transaksi berulang (dicatat pada tanggal jatuh tempo lalu maju sebulan; tidak otomatis).
  Halaman `/app/money/rencana` (bulan ←/→; kartu Pemasukan rencana/Tabungan/Kebutuhan/Keinginan; tiap
  pos: nominal + rekening + bar realisasi aman/hampir/lewat dengan ikon & teks; panel: pemasukan,
  teralokasi, belum dialokasikan / kelebihan alokasi, komposisi vs target, **isi tiap rekening**),
  `/app/money/laporan` (tahun ←/→; total & savings rate; grafik batang berkelompok pemasukan vs
  pengeluaran per bulan dengan legenda, tooltip hover/fokus, garis bantu redup, label pembaca layar per
  kolom, "Lihat sebagai tabel" berisi rencana vs realisasi + savings rate; pemasukan per sumber &
  pengeluaran per kategori). Ringkasan: **aman dibelanjakan /hari** (sisa rencana Kebutuhan+Keinginan ÷
  hari tersisa bulan ini), **Perlu diperhatikan** (pos hampir/lewat), **Jatuh tempo** (Catat/Lewati);
  data 5b opsional → Ringkasan tetap jalan sebelum 0006. Pengaturan: Transaksi berulang. Tab Money +
  Rencana, Laporan.
- Grafik (skill dataviz): palet diuji `validate_palette.js` — #1e7dff/#ea580c lolos light; dark
  #fb923c & #f97316 gagal lightness band → #3d9bff/#ea580c lolos. Token `--chart-income/--chart-expense`
  di `globals.css`. Tabungan tidak dijadikan seri ke-3 (tampil di tooltip & tabel).
- Lint & build lolos (44 halaman). Sebelum 0006: Ringkasan & Pengaturan normal, Rencana/Laporan
  menampilkan "Database belum disiapkan → 0006_budget.sql".
- **Insiden encoding:** commit `6ace945` membaca `MASTER.md` dengan `Get-Content -Raw` (PowerShell 5.1 →
  ANSI/Windows-1252) lalu menulis UTF-8 → 595 potongan teks rusak (mis. "·" jadi "Â·"), ikut ter-push ke
  `main`. Diperbaiki per potongan (balik 1252→UTF-8 hanya bila hasilnya UTF-8 valid; teks yang sudah
  benar dibiarkan), diverifikasi: selisih dengan `231b0ec` = hanya perubahan Sesi 15 yang disengaja;
  pindai 96 file teks repo → bersih. Pelajaran: di PowerShell 5.1 selalu `-Encoding UTF8` /
  `[IO.File]::ReadAllText` (lihat saran Bagian 13).
- Rahul menjalankan `0006_budget.sql` (REST anon: `budget_lines`, `recurring` → 200 kosong). **Uji
  ujung-ke-ujung 5b** atas izin Rahul (rekening sementara "UJI Claude", bulan 2030-01/02 agar rencana
  asli tak tersentuh; semua dihapus): rencana Jan (Gaji 2 jt, Tabungan Umum 400 rb, Makan 900 rb,
  Self Reward 300 rb) → panel teralokasi 1,6 jt · 80%, sisa 400 rb, isi rekening ✓; tersimpan & terbaca
  ulang ✓; pengeluaran Makan 950 rb → "106% · Lewat budget" ✓; salin ke Feb + sisa → Makan 900 rb,
  Self Reward 600 rb ✓; laporan 2030 + tooltip ✓; jadwal "UJI gym" tgl hari ini → muncul di Jatuh
  tempo → Catat → saldo −1,25 jt, jadwal maju ke 1 Jan 2027 ✓; 820/390px tanpa scroll horizontal ✓;
  pembersihan: rekening, jadwal, rencana 2030 kosong lagi ✓. Tanpa error.
- Bug & perbaikan dari uji: (1) `key` BudgetEditor memuat "kosong?" → setelah simpan pertama editor
  di-mount ulang dan pesan hilang → `key = bulan`, tabel disinkronkan dari data server dengan pola
  "adjust state when props change"; (2) "Transaksi terbaru" ikut menampilkan transaksi bertanggal masa
  depan → dibatasi ≤ hari ini; (3) HP: tombol simpan jauh di bawah → bilah lengket (sisa belum
  dialokasikan + Simpan + status "Tersimpan ✓") di atas bottom nav, `xl:hidden` (diuji 390px).
- Atas permintaan Rahul, di-merge ke `main`.
- **Fase 5c — kode:** `supabase/migrations/0007_wealth.sql` (`money_settings.wealth_target`;
  `valuations` aset non-kas dinilai manual [emas, reksa dana, obligasi/SBN, saham, crypto, BPJS/pensiun,
  properti, lainnya; likuid?; IDR/USD; tanggal penilaian]; `debts` piutang/utang [jatuh tempo, lunas];
  `goals` [tabungan → progres = saldo rekening; pemasukan → progres = pemasukan kategori sejak tanggal
  mulai s.d. tenggat]; `net_worth_snapshots` per bulan; RLS pemilik). `computeNetWorth()` di
  `lib/lifeos/money.ts` = rekening milik sendiri + aset + piutang − utang; rekening titipan dipisah &
  tidak dihitung; piutang = non-likuid. `app/(private)/app/money/wealth-actions.ts` (aset tambah/
  perbarui nilai/arsip/hapus, piutang-utang catat/lunas/batal/hapus, target tambah/arsip/hapus, target
  kekayaan, `recordSnapshot` menghitung ulang di server lalu upsert bulan berjalan — dipanggil sekali
  dari client saat Kekayaan dibuka, tanpa refresh). Halaman `/app/money/kekayaan` (kekayaan bersih +
  ≈USD, progres target, likuid/non-likuid/utang/titipan, riwayat 12 bulan [satu seri → tanpa legenda,
  tooltip, label pembaca layar, tabel], komposisi per kelas, form target, aset non-kas, piutang &
  utang, dana titipan) dan `/app/money/target` (kartu progres, sisa hari, butuh /hari, arsip). Tab Money
  + Kekayaan, Target; Ringkasan: tautan "Lihat kekayaan bersih". `getMoneySettings` kini `select("*")`
  supaya tidak gagal sebelum kolom `wealth_target` ada.
- Lint & build lolos (46 halaman). Sebelum 0007: Ringkasan, Rencana, Pengaturan normal; Kekayaan/Target
  menampilkan "Database belum disiapkan → 0007_wealth.sql".
- Rahul menjalankan `0007_wealth.sql` (REST anon: 4 tabel + `money_settings.wealth_target` → 200
  kosong). **Uji ujung-ke-ujung 5c** atas izin Rahul (data "UJI …", semuanya dihapus; kekayaan awal
  dicatat sebagai pembanding): rekening 1 jt → +1 jt ✓; emas 2 jt → +3 jt ✓; piutang 500 rb + utang 300 rb
  (lewat tempo, bertanda) → +3,2 jt ✓; utang lunas → +3,5 jt ✓; emas diperbarui 2,5 jt → +4 jt ✓; target
  kekayaan sementara → "50% dari target · kurang …" ✓; target tabungan (rekening uji) 70% ✓; target
  pemasukan Freelance 1 jt s.d. +10 hari dengan pemasukan 400 rb → 40%, "10 hari lagi · butuh
  Rp54.546/hari" ✓; 820/390px tanpa scroll horizontal ✓; pembersihan: kekayaan kembali = awal, target
  kekayaan dipulihkan (kosong), snapshot bulan ini dihitung ulang setelah bersih ✓. Tanpa error.
- Perbaikan dari uji: kartu Utang menampilkan "-Rp0" saat nol → 0; baris piutang/utang di HP berdesakan
  (nama terpotong, tanggal 3 baris) → nama + jumlah di atas, tombol di bawah (`sm:` tetap satu baris).
- Atas permintaan Rahul, di-merge ke `main`.

### 2026-11-12 — Sesi 14: Foto profil asli
- Rahul mengirim foto (studio, kemeja biru tua Fakultas Teknik, latar abu-abu; 4000×6000).
- Skill UI/UX Pro Max: alt teks deskriptif, ukuran gambar sesuai tampilan, lazy di bawah layar.
- Dipotong dengan Pillow → `public/images/rahul-portrait.jpg` (5:6, 1200×1440) dan
  `rahul-avatar.jpg` (wajah, 256×256). Komponen baru `components/site/profile-photo.tsx`
  (`ProfilePortrait` dengan alt EN/ID, `ProfileAvatar`); Next 16: `preload` menggantikan `priority`.
- Dipasang di About (bingkai oval, `preload`), Welcome (kartu About), navbar + menu HP (menggantikan
  monogram "RG"), avatar akun di sidebar Life OS.
- Verifikasi: lint & build lolos (40 halaman — halaman DME, Skripsi, PMSF kini dari database, tanda
  SQL 0002 & 0004 sudah dijalankan; DME & Skripsi sudah ditandai unggulan oleh Rahul). Screenshot:
  About desktop & 500px, Welcome mode gelap.

### 2026-11-12 — Sesi 13: Project PMSF ke Portfolio
- Rahul: "yang psmf itu pmsf". Ditemukan di Drive: folder `Proyek_PMSF_Kelompok` (mata kuliah
  Pembelajaran Mesin untuk Sistem Fisis, Kelompok 5) — sumber isi: `PMSF_Tracker` (History,
  Work_Orders, Experiment_Log EXP-001 s.d. EXP-011). Tidak ada repo GitHub.
- Isi project (EN + ID): Rahul sebagai Project Lead tim 5 orang; dataset UCI *Condition Monitoring of
  Hydraulic Systems*; fitur fisis + 68 fitur statistik; split per blok 50 siklus
  (StratifiedGroupKFold) vs acak (RF 0,982 → 0,804); 7 model, GridSearchCV, permutation importance;
  hasil uji 450 siklus: LogReg + fitur fisis F1-macro 1,000, HGB fitur statistik 0,878. Nama anggota
  lain tidak dicantumkan.
- **Temuan keamanan:** folder Drive PMSF terbuka untuk siapa saja dengan link sebagai **Editor**
  (rencana di tracker: tutup akses link setelah anggota dapat akses Editor). Tidak ditautkan di situs
  (K-40); disarankan diubah ke Viewer/Dibatasi.
- `supabase/migrations/0004_pmsf_project.sql` (publik, belum unggulan, kategori "Machine Learning",
  cover `pulse`) + data cadangan `content/profile.ts`. Tautan publik: halaman dataset UCI (dicek 200).

### 2026-11-11 — Sesi 12: 3 project baru ke Portfolio + Fase 4 Journal
- Rahul: "masukkan 3 project baruku (DME Capstone, Skripsi, PSMF), jadikan public, bisa lihat di
  GitHub/GDrive, lalu lanjutkan fase selanjutnya".
- Bahan dicari di GitHub (`raaahl15`) & Drive:
  - **DME Capstone** → repo publik `dashboardcapstone` (README, Bimbingan 6, laporan PSTF 1). Folder
    Drive `CAPSTONE_DME_AREA1` hanya dibagikan ke 4 anggota tim → tidak ditautkan (K-35).
  - **Skripsi** → repo publik `Project-Skripsi` (README, `docs/STATUS.md`, `requirements.txt`) +
    folder Drive `Project-Skripsi` (sudah "siapa saja yang punya link").
  - **PSMF** → **tidak ditemukan** di Drive, GitHub, maupun disk lokal → menunggu bahan dari Rahul.
- Isi project ditulis dua bahasa, hanya klaim yang ada sumbernya; nama anggota tim & dosen tidak
  dicantumkan; angka desain yang masih draf/PLACEHOLDER tidak dikutip.
- `supabase/migrations/0002_more_projects.sql`: constraint `cover_style` + `plant`/`cells`, insert 2
  project (publik, belum unggulan, `on conflict do nothing`), lengkapi tech stack + GitHub Life OS bila
  masih kosong. Data cadangan `content/profile.ts` ikut diperbarui.
- Portfolio: tipe `Project` + `techStack`/`links`; `getPublicProjects` membaca `tech_stack,links`
  (disaring http/https); detail project punya kartu **Berkas project** (GitHub/Drive, tab baru, label
  pembaca layar) + **Alat**; ikon GitHub di `icons.tsx`; 2 cover SVG baru; opsi cover di form Life OS.
- **Fase 4 — Journal:** `0003_journal.sql` (tabel + RLS + trigger + indeks tag); paket
  `@blocknote/core|react|shadcn@0.56.0`; `@source` BlockNote di `globals.css` + gaya editor menyatu
  dengan kartu kaca; DAL (`getJournalEntry`, `getJournalRange`, `getRecentJournal`, `searchJournal`);
  Server Action `saveJournalEntry` (zod, batas 900 KB); `/app/journal/[date]` (editor, pindah hari,
  tombol Hari ini, kalender bulan `?m=` dengan emoji mood, tulisan terbaru) dan `/app/journal/cari`
  (hasil + sorotan kata); `JournalEditor` (judul, mood 1–5 `aria-pressed`, tag chip, status simpan
  `aria-live`, coba lagi, simpan saat tab disembunyikan, peringatan saat menutup tab);
  `useTheme()` dari `theme-toggle`; `DbNotReady` menyebut file migration yang benar; kartu "Hari ini"
  menautkan ke jurnal.
- Verifikasi: lint & build lolos (34 halaman). Screenshot Edge headless (dev server dengan Supabase
  sengaja tak terjangkau → data cadangan; halaman uji editor sementara, sudah dihapus): detail DME &
  CD4, grid portfolio, editor jurnal desktop terang/gelap. Diperbaiki dari screenshot: latar editor
  BlockNote, chip tag di mode gelap, cover gelap menyatu dengan latar di dark mode. Catatan: Edge
  headless memaksa lebar minimum ±500px, jadi uji 390px tampak terpotong — di 500px layout pas.
- Belum diuji dengan database asli: SQL 0002 & 0003 belum dijalankan (Claude tidak punya akses).

### 2026-11-10 — Sesi 11: Fase 3 — Projects & Tasks
- Rahul mengirim Publishable key → `.env.local` (tidak di-commit). Cek: sign-up publik sudah
  mati (`disable_signup = true`); tabel belum ada.
- `supabase/migrations/0001_projects_tasks.sql`: tabel `contexts`, `projects`, `tasks`,
  `project_files` + RLS (pemilik saja; project publik boleh dibaca anon) + trigger
  `updated_at` + bucket privat `project-files` (50 MB) dengan policy per folder user + data
  awal (5 konteks K-15, 3 project dari Portfolio Fase 1).
- Paket baru: `zod` 4.6 (validasi Server Action, sesuai K-02).
- Data layer: `lib/data/lifeos.ts` (DAL ber-RLS, deteksi "tabel belum ada"),
  `lib/data/public-projects.ts` (K-33), `lib/supabase/public.ts` & `client.ts`.
- Server Actions: tasks (buat/ubah/status/hapus), projects (buat → langsung ke detail, ubah
  teks EN/ID + highlight + link + tech stack + tanggal + slug unik, flag Publik/Unggulan,
  hapus + bersihkan lampiran, catat/hapus lampiran), konteks (buat/ubah/hapus).
- UI: `/app/tasks` (filter konteks & tampilan di URL, tambah cepat, List berkelompok
  Terlambat/Hari ini/Mendatang/Tanpa tenggat/Selesai dengan centang optimistis, Kanban drag &
  drop + "Pindah ke", editor dialog), `/app/projects` (filter status, kartu progres),
  `/app/projects/[id]` (task project, form detail, switch situs, lampiran, hapus),
  Pengaturan → Konteks (nama + warna, hapus dua langkah).
- Portfolio, Welcome, dan detail publik kini membaca `getPublicProjects()`.
- Build: sidebar/bottom nav dibungkus `<Suspense>` (pathname rute dinamis tidak diketahui saat
  prerender). Lint, typecheck, build lolos (33 halaman).
- Belum diuji dengan data asli: menunggu Rahul menjalankan SQL (Claude tidak punya akses login).

### 2026-11-10 — Sesi 10: Fase 2 — Auth & Shell Life OS
- Rahul: "lanjut fase 2". Dibaca panduan Next 16 *Authentication with Cache Components*.
- Paket: `@supabase/supabase-js` 2.119, `@supabase/ssr` 0.12.7.
- `lib/supabase/` (env, client server, refresh sesi untuk proxy), `lib/auth.ts` (DAL
  `getCurrentUser`, nama dari metadata `full_name`, fallback "Rahul"), `proxy.ts`
  (`/app/*` tanpa sesi → `/login?next=…`; `/login` saat sudah login → `/app`).
- Font & script tema dipindah ke `lib/fonts.ts` (dipakai 2 root layout).
- `app/(private)/`: root layout (ID, noindex); **login** sesuai desain (form + panel biru yang
  bergeser ke kiri untuk mode pengunjung + tautan ke situs publik; versi HP; tampil
  pemberitahuan bila env Supabase belum diisi; `next` hanya boleh ke `/app…`, pesan error
  umum); **shell Life OS**: sidebar pil (tooltip + aria-label, toggle tema vertikal, avatar),
  bottom nav HP (4 modul + "Lainnya" berupa lembar bawah), halaman "Hari ini" (sapaan +
  tanggal WIB, kartu modul + fasenya), placeholder Jurnal/Tasks/Projects/Money/Invest,
  Pengaturan (akun, tema, keluar).
- Footer publik: tautan "Login" (sesuai desain v1.0). `.env.example` ditambahkan.
- Verifikasi: lint & build lolos (`/app/*` = shell statis + bagian sesi dinamis); uji CDP:
  `/app/tasks` → `/login?next=%2Fapp%2Ftasks`, login desktop/HP/mode pengunjung, dan (dengan
  bypass lokal sementara yang tidak di-commit) shell desktop terang/gelap, HP, lembar "Lainnya".
- Ditemukan & diperbaiki: karakter "—/…/→" rusak di `login-card.tsx` akibat `Set-Content`
  PowerShell (encoding ANSI) → selalu tulis file lewat tool editor / UTF-8 tanpa BOM.
- Rahul membuat project Supabase (Free, region Sydney), user tunggal + metadata `full_name`
  (via SQL Editor), mengisi env di Vercel (Type: Config) lalu redeploy.
- Sempat muncul "Supabase belum dikonfigurasi" di iPad karena dibuka lewat alamat lain;
  setelah dirapikan, **login berfungsi di HP, iPad, dan komputer** → Fase 2 selesai.
- Catatan: firewall Vercel (Security Checkpoint) memblokir pengecekan otomatis Claude ke situs
  produksi setelah polling berulang; verifikasi produksi dilakukan Rahul di perangkat asli.

### 2026-11-10 — Sesi 9: Revisi Fase 1 dari Rahul (kehalusan & menu HP)
- Masukan Rahul setelah cek di iPad: animasi kurang mulus, menu HP kurang, ganti bahasa
  kurang mulus, toggle tema kurang mulus. Semua diperbaiki lalu di-merge ke `main`.
- **Animasi:** `Reveal` tidak lagi menyembunyikan konten yang sudah terlihat saat load
  (sebelumnya berkedip menunggu JS); hanya konten di bawah layar yang muncul saat scroll
  (status di atribut DOM, tanpa render ulang). Transisi masuk tiap halaman lewat
  `app/[lang]/template.tsx`. Blur kaca diturunkan (12px HP, 20px desktop) agar ringan di iPad.
  Counter tidak lompat ke 0 bila sudah terlihat, dan mulai sedikit sebelum terlihat.
- **Ganti bahasa:** penyebab patah = `[lang]` adalah root layout → ganti bahasa memuat ulang
  dokumen. Solusi: `<a>` biasa (tanpa fetch RSC sia-sia), crossfade antar-dokumen
  (`@view-transition`), header tetap diam (`view-transition-name`), posisi scroll dipulihkan
  (sessionStorage + script akhir `<body>`, sadar prerender), prerender halaman bahasa lain saat
  hover (Speculation Rules, Chrome/Edge), thumb EN|ID bergeser.
- **Toggle tema:** thumb bergeser (spring), transisi CSS dimatikan selama lingkaran agar tidak
  dobel (`html.theme-vt`), header ikut lingkaran, durasi 600ms; fallback crossfade warna
  (`html.theme-fade`) untuk browser tanpa View Transitions.
- **Navbar:** indikator aktif kini bergeser antar-link; navbar otomatis bergaya gelap di atas
  hero (`data-dark-section`, `header-tone.tsx`, gaya awal dari CSS `body:has()` → tanpa kedip).
- **Menu HP:** desain ulang — pil atas berkaca, baris bernomor + lingkaran panah (aktif biru),
  kartu pengaturan Bahasa/Tema, CTA, Email/LinkedIn; animasi buka/tutup (`@starting-style`)
  + stagger; scroll halaman terkunci saat menu terbuka; safe-area bawah.
- Verifikasi: lint & build lolos; uji lewat Edge + DevTools Protocol (viewport HP asli 390px,
  klik menu, klik toggle tema, klik EN→ID dari posisi scroll 1200px → tetap di posisi itu).

### 2026-11-10 — Sesi 8: Fase 1 — situs publik sesuai desain v1.0
- Rahul menyetujui desain v1.0 ("sudah bagus") → mulai Fase 1.
- `globals.css`: token disamakan dengan v1.0 (kartu putih, `subtle`/text-3, `primary-soft`, `glass`,
  `success`, `warm` + soft, chart), utilitas `glass`, animasi `rise`/`warp`/`blink`/`marquee`,
  reveal saat scroll, aturan View Transitions; reduced motion menolkan durasi & delay.
- Font: tambah **Instrument Serif Italic** (`font-accent`) lewat `next/font`.
- Komponen baru di `components/site/`: navbar pil kaca (`site-header`, `nav-links` dengan
  indikator aktif + switch EN|ID yang mempertahankan halaman), menu mobile layar penuh
  (`<dialog>`), footer, `pill-link`, `folder-card`, `project-cover`, `reveal`, `count-up`,
  `experience-tabs` (pola tab WAI-ARIA), `project-filter`, `contact-form` + tombol salin, ikon LinkedIn.
- `theme-toggle`: pil sun|moon, ganti tema dengan **lingkaran membesar** (View Transitions),
  sinkron antar-toggle lewat `useSyncExternalStore` (kelas `.dark` di `<html>`).
- Halaman: Welcome (hero gelap, statistik dark→light, project unggulan, cuplikan About,
  penutup), About, Portfolio (folder + filter), `/portfolio/[slug]` (generateStaticParams,
  tanpa `dynamicParams` karena Cache Components), Contact. Semua EN + ID, data dari
  `content/profile.ts` (ditambah project "Life OS", `stats`, highlight per project dari CV).
- Kamus `en.json`/`id.json` diperluas untuk semua teks UI.
- Verifikasi: lint & build lolos (24 halaman prerender); screenshot headless Edge 1440 & 375,
  light & dark → sesuai desain. Perbaikan dari screenshot: judul hero terlalu besar, kartu hero
  meregang, delay animasi tetap jalan saat reduced motion, garis warp menimpa teks di mobile,
  intro About dobel, angka folder organisasi.
- Ditunda (lihat Bagian 13): foto asli, carousel Moments, 404 bergaya, OG image, kirim form langsung.

### 2026-11-10 — Sesi 7: Desain UI/UX v1.0 di FigCraft
- Koneksi MCP `figcraft` **berhasil** (attach 127.0.0.1:47821).
- Skill UI/UX Pro Max dipakai untuk aturan glassmorphism, pola landing portfolio, chart
  (line/bar, label nilai, jangan andalkan warna saja), preset GSAP; gaya/palet/font tetap
  mengikuti K-09/K-10.
- Dibuat file `2026-11-10_personal-web-ui-v1.0.figcraft` (5 halaman, 27 frame):
  - **00** Cover, Foundations (palet 16 sebagai variabel, token Theme Light/Dark, tipografi,
    radius/efek), Components (16 main component), Motion & Interaction spec.
  - **01** Welcome, About, Portfolio, Project Detail GROMICS, Contact, Login (desktop 1440).
  - **02** Welcome, Menu terbuka, Portfolio (mobile 375).
  - **03** Today Light + Dark, Journal (editor blok + menu `/`), Tasks Kanban (konteks
    sendiri, state drag), Money (akun IDR/USD, transfer berkurs, budget), Invest (ekuitas,
    posisi terbuka, jurnal trading), Projects (switch Publik/Unggulan), Settings (konteks,
    export JSON/CSV).
  - **04** Today mobile Light + Dark, bottom sheet catat pengeluaran.
- Konten memakai data CV (`content/profile.ts`); data Life OS = contoh (dummy).
- Perbaikan selama review screenshot: kontras teks putih di gradien (K-23), layout kolaps
  (fill di dalam hug), teks outline variable font yang menampilkan kontur → diganti teks
  "ghost" berisi, font Outfit/Instrument Serif/Inter Medium dimuat manual.
- Export: 5 PDF per halaman, 4 PNG (cover, welcome, Today light/dark), `tokens-v1.0.css`
  di `D:\rahul\personal-web-design\export\`.
- Unggah ke Drive: percobaan pertama ditolak izin; setelah Rahul meminta, 11 file (5 PDF,
  `.figcraft`, 4 PNG, `tokens-v1.0.css`) diunggah ke `06 - Design Files/2026-11-10_ui-v1.0`
  untuk direview dari iPad. (Catatan teknis: upload by-reference hanya jalan untuk file di
  dalam folder kerja repo → disalin sementara ke `.upload-tmp/` lalu dihapus.)
- Keputusan baru K-21 s.d. K-25; Bagian 6 dilengkapi spesifikasi v1.0.
- Branch kerja di-merge (fast-forward) ke `main` dan di-push.
- Deploy Vercel aktif: https://raaahl15-personal-web.vercel.app — dicek `/` (200, `lang=en`)
  dan `/id` (200, `lang=id`). Isi masih halaman sementara; tampilan v1.0 dibangun di Fase 1.

### 2026-11-10 — Sesi 6: Rapikan Drive referensi
- Dicek ulang root Drive: `03 - Assets` dan `README.md` **ternyata ada**; catatan
  Sesi 5 bahwa keduanya tidak ditemukan keliru (hasil pencarian waktu itu terpotong).
- Dibuat subfolder baru `_umum/` (referensi lintas halaman) dan `login/` di
  `02 - Design References`; 9 referensi dipindah: `_umum/` (3 gambar + video toggle
  tema), `welcome/` (3 video), `portfolio/` (1 video), `login/` (1 video).
  Path di Bagian 6 dan struktur di Bagian 10 diperbarui.
- MCP `figcraft` masih gagal terhubung ("Connection closed").
- Rahul menjawab 4 keputusan terbuka → K-14 (vercel.app), K-15 (konteks task bebas),
  K-16 (IDR + USD + modul Invest), K-17 (dua bahasa). Diperbarui: sitemap & modul
  (Bagian 2), skema database (Bagian 4: `contexts`, `currency`, `to_amount`,
  `exchange_rates`, `assets`, `trades`, konten project jsonb `{en,id}`), struktur
  folder (`[locale]`, `messages/`), Roadmap Fase 5, Bagian 9.
- Rahul mengonfirmasi bahasa default situs publik = Inggris, dan setuju menyiapkan
  teks dua bahasa (Claude bantu draf terjemahan).
- **Konten dari CV** (K-20): seluruh isi CV (ringkasan, pendidikan, 7 pengalaman
  organisasi, 3 mentoring, 1 asisten praktikum, 3 prestasi, skill) disusun dua bahasa
  di `content/profile.ts`; 2 kandidat project portfolio: GROMICS (IoT) & video profil SMA.
- **Setup project Next.js** (awal Fase 0 teknis): Next.js 16.4.6 + React 19.3 +
  Tailwind 4.3 + shadcn CLI v4 (`base-nova`) + lucide. `index.html` lama dipindah ke
  `legacy/`. Token warna Sky Blue (light/dark), font Outfit + Inter (`next/font`),
  toggle tema tanpa kedip (inline script), `prefers-reduced-motion`, routing dua bahasa
  (K-18), halaman sementara berisi nama + ringkasan + kontak. Build & lint lolos;
  tes routing: `/`→en, `/id`→id, `/en/*`→308 ke tanpa prefix, locale asing→404.
- Semua commit di-merge (fast-forward) ke `main` dan di-push; sebelumnya `origin/main`
  masih berisi commit lama (upload `portfolio.html`). Deploy Vercel menunggu Rahul login.
- Ditemukan: Next 16 mengganti `middleware.ts` menjadi `proxy.ts`; AGENTS.md bawaan
  meminta membaca dokumentasi di `node_modules/next/dist/docs/` sebelum menulis kode.

### 2026-11-10 — Sesi 5: Analisis referensi & arah desain visual
- Dicek progres GitHub + Drive. Ditemukan: referensi (3 gambar, 6 video) diunggah
  langsung ke `02 - Design References` (subfolder per halaman masih kosong);
  folder `03 - Assets` dan `README.md` root Drive tidak ditemukan.
- Dianalisis 3 gambar referensi (layout, palet Sky Blue, font pairing) → Bagian 6
  disusun ulang: layout, komponen, palet + pemakaian light/dark, tipografi.
- Keputusan K-09 (arah visual biru langit + glassmorphism) dan K-10 (Outfit + Inter).
- 6 video referensi dianalisis langsung (unduh dari Drive → ambil frame dengan
  OpenCV) → bagian Animasi di Bagian 6 diisi; keputusan K-11 dan K-12.
- Dipasang skill **UI/UX Pro Max** (v2.15.0) di `.claude/skills/ui-ux-pro-max/`;
  aturan pemakaian ditulis di `CLAUDE.md`; keputusan K-13.
- MCP `figcraft` gagal terhubung di sesi ini (aplikasi belum dibuka via shortcut).

### 2026-11-10 — Sesi 4: Format referensi & koneksi FigCraft
- Ditetapkan format referensi desain: foto/screenshot utama; video & TikTok
  dilengkapi screenshot + catatan + link sumber asli (lihat Bagian 10).
- FigCraft (ArtCraft, desktop) dihubungkan ke Claude Code lewat MCP mode *attach*
  port 47821; dibuat shortcut Desktop "FigCraft (Claude)". Tes `tools/list`
  berhasil (19 tool). Backup config: `~/.claude.json.bak-figcraft`.
- Repo di-clone ke laptop: `D:\rahul\personal-web`.
- Google Drive: dibuat subfolder `welcome/ portfolio/ dashboard/ journal/ money/`
  + template `links.txt` di `02 - Design References`; folder baru `06 - Design Files`;
  `README.md` Drive diperbarui (versi lama dipindah ke `05 - Backups`).

### 2026-11-09 — Sesi 3: File master
- `docs/KONSEP.md` dipindah & dikembangkan menjadi `MASTER.md` di root repo.
- Ditambah Bagian B: Log Keputusan, Log Pengerjaan, Saran & Ide, cara update.
- Ditambah `CLAUDE.md` berisi aturan agar setiap sesi kerja selalu mencatat ke file ini.

### 2026-11-09 — Sesi 2: Google Drive & rencana dokumentasi
- Dibuat folder Google Drive **Personal Web** + 5 subfolder + `README.md`.
- Dibuat `README.md` di repo yang menautkan ke folder Drive.
- Diputuskan: pengerjaan dimulai dari awal, Rahul mengumpulkan referensi desain dulu.

### 2026-11-09 — Sesi 1: Konsep & sistem
- Analisis repo lama: satu file `index.html` (Tailwind CDN, tema kosmik, halaman
  home/portfolio/projects/profile/dashboard ditukar dengan `display:none`, tanpa
  penyimpanan data).
- Disusun konsep Public Site + Life OS, sitemap, arsitektur, skema database,
  struktur folder, token desain, roadmap 8 fase, catatan keamanan.

### 2026-05-10 — Versi awal (sebelum dokumen ini)
- Upload `portfolio.html`, lalu di-rename menjadi `index.html`.

---

## 13. Saran & Ide ke Depan

### Langkah berikutnya (prioritas)
- [x] Hubungkan alat desain (FigCraft) ke Claude Code — 2026-11-10
- [x] Buka session Claude Code baru → izinkan server `figcraft` → tes koneksi — 2026-11-10
- [x] Sesi desain pertama di FigCraft → **desain UI/UX v1.0 lengkap** (27 frame) — 2026-11-10
- [x] **Rahul:** review desain v1.0 → "sudah bagus", lanjut Fase 1 — 2026-11-10
- [x] Unggah desain v1.0 ke Drive `06 - Design Files/2026-11-10_ui-v1.0/` — 2026-11-10
- [ ] **Rahul (opsional):** pasang font Outfit, Inter (variable) & Instrument Serif di Windows
      agar FigCraft tidak perlu memuat font tiap sesi.
- [x] Fase 1 (bagian besar): token v1.0 di `globals.css`, komponen situs, halaman Welcome, About,
      Portfolio, detail project, Contact (EN + ID) — 2026-11-10, Sesi 8
- [x] Fase 2 (kode): login, proteksi `/app/*`, shell Life OS — 2026-11-10, Sesi 10
- [x] **Rahul — setup Supabase** (selesai 2026-11-10; langkah disimpan sebagai acuan):
      1. supabase.com → New project (region Singapore), simpan password database di tempat aman.
      2. Authentication → Sign In / Providers → Email: aktif; **matikan "Allow new users to sign up"**.
      3. Authentication → Users → Add user → email + password milikmu (centang auto-confirm),
         lalu edit user metadata: `{"full_name": "Rahul Ghulam Hidayatulloh"}`.
      4. Project Settings → API Keys: salin **Project URL** dan **Publishable key** (bukan secret).
      5. Vercel → personal-web → Settings → Environment Variables: isi
         `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` → Redeploy.
      6. Kirim URL + publishable key ke Claude (aman, kunci publik) untuk `.env.local` & uji login.
- [x] Uji login di produksi — berhasil di HP, iPad, dan komputer (2026-11-10)
- [ ] Fase 2 opsional: reset password / magic link.
- [x] **Rahul:** kirim Publishable key Supabase → `.env.local` — 2026-11-10
- [x] Fase 3 (kode): Tasks, Projects, lampiran, Konteks, Portfolio dari database — Sesi 11
- [x] **Rahul:** jalankan `supabase/migrations/0001_projects_tasks.sql` — 2026-11-10. Dicek Claude
      via REST anon: 3 project publik terbaca; contexts/tasks/project_files tertutup (RLS OK).
- [x] **Rahul:** jalankan `0002_more_projects.sql` & `0004_pmsf_project.sql` — terdeteksi sudah jalan
      2026-11-12 (Sesi 14: build membaca DME, Skripsi, PMSF dari database; DME & Skripsi unggulan).
- [x] **Rahul:** jalankan `0003_journal.sql` — terkonfirmasi 2026-12-01 (Sesi 15): tabel
      `journal_entries` ada (REST anon 200, isi tertutup RLS).
- [ ] **Jaga Supabase tetap aktif:** paket Free di-pause otomatis setelah ±7 hari tanpa aktivitas
      (terjadi Nov–Des 2026, di-restore Rahul 2026-12-01). Pakai Life OS minimal seminggu sekali, atau
      pertimbangkan ping otomatis mingguan / upgrade paket.
- [x] Bahan project PMSF ditemukan (folder `Proyek_PMSF_Kelompok`) → masuk Portfolio — Sesi 13
- [ ] **Rahul:** ubah akses link folder Drive `Proyek_PMSF_Kelompok` dari **Editor** ke Viewer atau
      Dibatasi (anggota tetap lewat email). Bila jadi Viewer, folder bisa ditautkan di Portfolio.
- [x] **Rahul:** pilih project unggulan di Welcome — per 2026-12-01 unggulan: Life OS, Video Profil,
      DME Capstone, Skripsi CD4, PMSF; GROMICS tidak unggulan (ubah lewat switch "Unggulan" di Life OS).
- [ ] **Rahul:** uji Jurnal di HP/iPad/komputer: tulis, mood, tag, pindah hari, kalender, cari.
- [ ] **Rahul:** ganti password akun Life OS (dibagikan ke Claude di chat Sesi 15 untuk pengecekan).
- [x] Rapikan Life OS di iPad: kalender Jurnal & chip konteks Tasks — 2026-12-01, Sesi 15
- [ ] Fase 4 lanjutan: unggah gambar ke jurnal (K-39), template entri harian, terjemahan menu `/`
      BlockNote ke Indonesia, ekspor jurnal ke Markdown.
- [x] **Rahul:** konfirmasi konsep Money v2 (K-42) → bulan kalender, mulai bersih, 50/30/20 — 2026-12-01
- [x] Fase 5a (kode) — Money: rekening, kategori berkelompok, transaksi + catat cepat, transfer IDR/USD,
      cocokkan saldo, kurs — 2026-12-01, Sesi 15
- [x] **Rahul:** jalankan `supabase/migrations/0005_money.sql` — 2026-12-01 (terkonfirmasi REST)
- [ ] **Rahul:** tambah rekening bank/e-wallet + saldo awal di Money → Pengaturan; isi kurs USD bila
      punya rekening USD; atur tanggal gajian.
- [x] Fase 5b (kode) — rencana bulanan, salin bulan lalu + sisa, laporan, aman/hari, transaksi
      berulang — 2026-12-01, Sesi 15
- [x] **Rahul:** jalankan `supabase/migrations/0006_budget.sql` — 2026-12-01 (terkonfirmasi REST)
- [ ] **Rahul:** isi rencana Desember di Money → Rencana (pemasukan per sumber + alokasi per pos &
      rekening); tambahkan jadwal berulang (gym, langganan) di Pengaturan Money.
- [x] Fase 5c (kode) — kekayaan bersih, aset non-kas, piutang/utang, target, snapshot — 2026-12-01, Sesi 15
- [x] **Rahul:** jalankan `supabase/migrations/0007_wealth.sql` — 2026-12-01 (terkonfirmasi REST)
- [ ] **Rahul:** isi Money → Kekayaan: aset non-kas (emas, reksa dana, BPJS, …), piutang/utang, target
      kekayaan; tandai rekening organisasi sebagai "Dana titipan"; buat target di Money → Target.
- [x] Fase 5d (kode) — Invest: aset, trade beli/jual/long/short, posisi & rata-rata harga, P/L, jurnal
      trading; nilai posisi masuk Kekayaan — 2026-12-03, Sesi 16
- [ ] **Rahul:** jalankan `supabase/migrations/0008_invest.sql` di SQL Editor, lalu kabari Claude
      untuk uji ujung-ke-ujung 5d (rekening & aset "UJI", dihapus setelahnya).
- [ ] **Rahul:** konfirmasi model Invest K-43 (trade per eksekusi + harga rata-rata, mode spot/margin).
- [ ] **Rahul:** isi Invest: rekening jenis Broker (IDR/USD) + saldo via Transfer, tambah aset, catat
      posisi yang sedang dipegang (satu trade beli dengan harga rata-rata dari broker), isi harga terkini.
- [ ] Invest lanjutan (opsional): harga otomatis dari API (crypto/saham/forex), grafik ekuitas, statistik
      per setup/tag di jurnal trading, impor riwayat dari CSV broker.
- Catatan teknis: di Windows PowerShell 5.1 jangan pakai `Get-Content`/`Set-Content` tanpa
  `-Encoding UTF8` untuk file repo (default ANSI merusak karakter non-ASCII; insiden Sesi 15).
- [ ] **Rahul:** uji di perangkat: tambah/centang/edit task, Kanban, buat project + lampiran,
      switch Publik/Unggulan, ubah konteks.
- [ ] Fase 3 lanjutan (opsional): urutan manual task (drag di dalam kolom), subtask, pencarian.
- [ ] Fase 1 sisa: cek di iPad/HP asli; cover project asli (menggantikan placeholder gradien;
      foto profil sudah terpasang, Sesi 14); carousel "Moments" saat foto kegiatan ada;
      halaman 404 bergaya; gambar OG untuk share link; kirim form kontak langsung (server action +
      layanan email, mis. Resend) menggantikan `mailto:`.
- [ ] Desain v1.1 (setelah review): halaman About/Contact mobile, Login mobile, Journal & Money
      mobile, state kosong/loading/error, foto asli & cover project.
- [x] **Rahul:** kumpulkan referensi desain di Drive `02 - Design References` — 2026-11-10 (3 gambar, 6 video)
- [x] Susun ulang Bagian 6 (Desain Visual) berdasarkan referensi gambar — 2026-11-10
- [x] Analisis 6 video referensi → bagian Animasi di Bagian 6 — 2026-11-10
- [x] Rapikan Drive: pindahkan referensi ke subfolder per halaman; cek `03 - Assets` & `README.md` root — 2026-11-10
- [ ] Perbarui template `links.txt` di Drive: aturan "video wajib disertai screenshot" sudah tidak berlaku (K-12).
- [x] **Rahul:** jawab Keputusan Terbuka di Bagian 9 (domain, konteks task, mata uang, bahasa) — 2026-11-10
- [x] **Rahul:** konfirmasi bahasa default situs publik → Inggris — 2026-11-10
- [x] Siapkan teks halaman publik dalam **dua bahasa** (EN + ID) dari CV — 2026-11-10 (`content/profile.ts`)
- [ ] **Rahul:** cek data CV yang mungkin sudah berubah per Nov 2026: status kelulusan
      UGM (CV: lulus Jun 2026), jabatan "Present" (Teknisiade, Kepala Biro BEM, Manajer
      Eksternal GMRT), apakah `ralogystudio.wuaze.com` masih dipakai, pengalaman baru
      (KKN, dll).
- [ ] **Rahul:** bahan project portfolio di Drive `04 - Portfolio Content` (foto, peran,
      tech stack, link) — minimal GROMICS; tambah project lain bila ada.
- [x] **Rahul:** foto profil untuk situs — dikirim & dipasang 2026-11-12 (Sesi 14). Opsional: simpan
      file asli ke Drive `03 - Assets`.
- [x] Mulai Fase 0: setup project Next.js baru, pindahkan `index.html` ke `legacy/` — 2026-11-10
- [x] Merge branch kerja ke `main` + push ke GitHub — 2026-11-10
- [x] **Rahul:** hubungkan repo ke **Vercel** → https://raaahl15-personal-web.vercel.app — 2026-11-10
- Catatan: cek data CV dan bahan project (2 poin di atas) bisa dikerjakan sekarang (desain v1.0
  selesai di Sesi 7; foto profil sudah selesai di Sesi 14); cover project akan menggantikan
  placeholder gradien di desain.
- [ ] Kunci isi teks tiap halaman publik (About, daftar project yang ditampilkan).

### Saran
- Mulai dari **situs publik dulu** (Fase 1) supaya cepat punya sesuatu yang bisa dibagikan.
- Siapkan konten portfolio sejak sekarang di Drive `04 - Portfolio Content`
  (satu subfolder per project: foto, ringkasan 2–3 kalimat, peran kamu, tech stack, link).
- Dari dashboard lama, konteks yang sudah terlihat: BEM KM FT UGM, Asprak Fisika
  Dasar, GMRT, KKN Saba Mortara → kandidat awal kategori task & project.
- Kalau `MASTER.md` sudah terlalu panjang (>1000 baris), pecah bagian fitur ke
  `docs/features/*.md`, tapi tetap ditautkan dari sini.

### Bank ide (belum dijadwalkan)
- Habit tracker, reading/watch list, goals tahunan
- Global search (⌘K) lintas journal, task, project
- Reminder via email/Telegram, integrasi Google Calendar
- Sinkron otomatis dokumen ke Google Drive via GitHub Action
- Mode PWA agar bisa di-install di HP

---

## 14. Cara Memperbarui File Ini

Setiap kali ada pengerjaan:

1. **Log Pengerjaan (12):** tambah entri baru paling atas —
   `### YYYY-MM-DD — Sesi N: judul` + poin apa yang dikerjakan.
2. **Log Keputusan (11):** kalau ada keputusan baru / perubahan, tambah baris `K-xx`.
3. **Saran & Ide (13):** centang yang selesai, tambah langkah berikutnya.
4. **Bagian A:** kalau konsep/sistem berubah, edit bagian terkait.
5. **Header:** perbarui *Status saat ini* dan *Terakhir diperbarui*.
