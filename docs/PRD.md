# PRD: Talta Crumbs Web (POS, Pre-Order & Kalkulator HPP)

**Status:** Revisi Final untuk Persetujuan
**Target Stack:** Next.js (App Router, React, TypeScript) + Supabase (PostgreSQL, Auth, Storage, Realtime)

---

## 1. Ringkasan & Visi Produk

**Talta Crumbs Web** adalah aplikasi kasir (POS), manajemen Pre-Order (PO), dan kalkulator HPP + packing berbasis web (PWA-ready) untuk usaha cookies skala kecil/rumahan. Aplikasi ini dirancang agar sangat mudah dipakai oleh pengguna non-teknis (termasuk anak/pemula): tampilan bersih, tombol besar, bahasa sehari-hari, tanpa istilah akuntansi yang rumit, serta dapat diakses lintas perangkat (HP kasir, tablet, dan laptop owner).

### Goals
- Menghitung HPP adonan per unit secara akurat dan otomatis setiap kali harga bahan baku atau takaran resep berubah.
- Menghitung biaya dan kebutuhan **packing secara otomatis berdasarkan jumlah pcs per pesanan** (Plastik OPP, Plastik Bawang, Plastik Kresek, dan Label Nama).
- Mempermudah pencatatan **Pre-Order (PO)** lengkap dengan **rekap total pesanan per varian**, rekap total bahan + packing yang perlu disiapkan, dan daftar pelanggan untuk repeat order cepat.
- Mempercepat transaksi kasir harian (Cash & QRIS Auto-Nominal tanpa MDR Payment Gateway) lengkap dengan **generate gambar struk PNG** dan pesan WhatsApp siap kirim.
- Menjaga keakuratan laporan historis menggunakan snapshot harga, HPP adonan, dan biaya packing di setiap transaksi.

### Non-Goals (Fase 1)
- Manajemen stok gudang otomatis (potong stok real-time).
- Akuntansi penuh (jurnal umum, buku besar, neraca).
- Integrasi Payment Gateway berbayar (Midtrans/Xendit/Duitku).
- Multi-cabang / SaaS billing (skema tetap disiapkan dengan `store_id` agar mudah dikembangkan nanti).

### Anti-Goals (Hal yang Harus Dihindari)
- Tampilan padat penuh istilah akuntansi yang membingungkan pemula.
- Tombol kasir/PO yang kecil atau sulit ditekan di layar HP.
- Laporan penjualan lama ikut berubah saat harga bahan atau packing di-update hari ini.
- Template pesan WhatsApp yang menggunakan sapaan "Kak" / "Kakak".

---

## 2. Keputusan Teknis & Pendekatan Pembayaran

### 2.1 Tech Stack Terkunci
- **Frontend & Full-Stack:** Next.js (App Router) + React + TypeScript
- **Styling & Komponen:** Tailwind CSS + shadcn/ui (transisi CSS ringan, tanpa library animasi berat di Fase 1)
- **Visualisasi Data:** Recharts
- **Generate Gambar Struk:** Client-side rendering (Canvas / `html-to-image`) untuk menghasilkan gambar PNG struk belanja siap simpan/bagikan
- **Database, Auth, Storage, Realtime:** Supabase
  - **PostgreSQL** dengan SQL Migrations + generated TypeScript types (`supabase gen types`) tanpa ORM tambahan agar arsitektur ringkas
  - **Supabase Auth** (login email/password untuk akun owner, siap dikembangkan ke role `owner` / `cashier`)
  - **Supabase Storage** (foto produk & cadangan gambar QRIS statis)
  - **Supabase Realtime** (siap dipakai untuk pembaruan status transaksi lintas perangkat)
  - **Row Level Security (RLS)** aktif di seluruh tabel sejak awal
- **Deployment:** Vercel (Next.js) + Supabase Cloud
- **PWA (Fase 2):** Serwist agar aplikasi bisa di-install ke Home Screen Android/iOS

### 2.2 Pendekatan Pembayaran QRIS (Tanpa Payment Gateway)
Tiga pendekatan telah dipertimbangkan:
1. **Opsi 1 (Dipilih): QRIS Statis + Auto-Nominal (EMVCo) + Konfirmasi 1-Tap.** Biaya Rp0 (tanpa PG, memanfaatkan QRIS usaha mikro MDR 0%), pembeli tidak perlu mengetik nominal manual, dan nol ketergantungan pada server pihak ketiga.
2. **Opsi 2 (Opsional Fase 2/3): Opsi 1 + Android Notification Relay.** Menambah automation di HP Android untuk auto-lunas, namun butuh HP selalu menyala dan rentan berubah jika format notifikasi e-wallet berubah.
3. **Opsi 3 (Fallback): Gambar QRIS Statis Polos.** Dipakai otomatis hanya jika string QRIS statis belum diekstrak.

**Cara Kerja Opsi 1 di Talta Crumbs:**
- Di halaman **Pengaturan Toko**, owner cukup sekali upload gambar QRIS statis miliknya (aplikasi otomatis membaca string QRIS di browser) atau menempel string QRIS statis secara langsung.
- Saat checkout QRIS, utilitas EMVCo (pure TypeScript + unit test) mengubah tag `01` dari `11` (statis) menjadi `12` (dinamis), menyisipkan tag `54` berisi total Rupiah, lalu menghitung ulang checksum `6304` (CRC-16/CCITT-FALSE) dan menampilkan QR di layar.
- Pembeli scan QR -> nominal langsung terisi otomatis.
- Setelah notifikasi uang masuk terdengar di HP/soundbox owner, kasir menekan 1 tombol besar **"Uang Sudah Masuk (Lunas)"**.

---

## 3. Modul & Fitur Utama

### 3.1 Manajemen Bahan Baku & Packing
1. **Bahan Baku Adonan:**
   - CRUD bahan: nama, kategori, satuan beli (`kg`, `gram`, `butir`, `ml`, `liter`, `pcs`), harga beli terakhir, satuan pakai di resep, dan rasio konversi (misal beli 1 kg, pakai dalam gram -> konversi `1000`).
   - **Quick Price Update:** inline edit harga langsung di tabel.
   - **Soft Delete:** bahan non-aktif ditandai `is_active = false` agar resep lama tetap aman.
   - **Riwayat Perubahan Harga:** setiap perubahan harga otomatis tercatat di `ingredient_price_history`.
2. **Item Packing & Aturan Packing Otomatis:**
   - Master item packing (`packaging_items`): nama item, harga beli per pack, isi per pack (`units_per_pack`) -> sistem otomatis menghitung harga satuan per pcs/lembar.
   - Aturan packing otomatis (`packaging_rules`) berdasarkan jumlah total pcs cookies dalam 1 pesanan (dapat diedit di Pengaturan, dengan default bawaan Talta Crumbs):
     - **Plastik OPP:** `1 pcs` per `1 cookies` (berlaku untuk semua jumlah pesanan).
     - **Label Nama:** `1 lembar` per pesanan.
     - **Plastik Bawang:** `1 pcs` per pesanan jika total cookies **2 sampai 5 pcs**.
     - **Plastik Kresek:** `1 pcs` per pesanan jika total cookies **lebih dari 5 pcs (6 pcs ke atas)**.
   - Contoh kalkulasi otomatis:
     - Pesanan 1 pcs -> `1x Plastik OPP + 1x Label Nama`.
     - Pesanan 2-5 pcs -> `N x Plastik OPP + 1x Plastik Bawang + 1x Label Nama`.
     - Pesanan > 5 pcs -> `N x Plastik OPP + 1x Plastik Kresek + 1x Label Nama`.

### 3.2 Resep Produk & Live HPP Calculator
- CRUD produk cookies: foto produk (Supabase Storage), nama, daftar bahan adonan + takaran per batch, dan hasil 1 batch produksi (`yield_per_batch`).
- **Kalkulasi Real-time:** HPP adonan per unit (`Total Biaya Bahan Batch / Yield`) langsung ter-update otomatis tanpa reload.
- Menampilkan estimasi biaya packing per unit (minimal 1x Plastik OPP) secara terpisah agar owner melihat HPP adonan murni dan estimasi total modal per pcs.

### 3.3 Simulator Harga Jual & Target Margin
- Slider/input target margin (%) atau target untung nominal (Rp) per produk.
- Saran harga jual dengan pembulatan psikologis ke Rp500 atau Rp1.000 terdekat.
- Override harga manual tetap tersedia, dengan indikator warna margin (merah: tipis, kuning: cukup, hijau: sehat).

### 3.4 Daftar Pelanggan / Kontak (Repeat Order Cepat)
- Tabel `customers` menyimpan nama pelanggan dan nomor WhatsApp (opsional).
- Saat membuat Pre-Order atau transaksi kasir, input nama pelanggan dilengkapi **autocomplete / pilih cepat** dari pelanggan yang sudah pernah memesan (tanpa mengetik ulang).
- Pelanggan baru yang diketik saat membuat PO/transaksi otomatis tersimpan ke daftar kontak.

### 3.5 Manajemen Pre-Order (PO)
- Tab status produksi: `Semua`, `Menunggu`, `Dibuat (Baking)`, `Siap / Selesai`, dan `Arsip`.
- Filter jadwal pengambilan: `Semua Jadwal`, `Hari Ini`, `Besok`, `Minggu Ini`, serta pencarian berdasarkan nama pemesan, No. PO, atau menu.
- **Ringkasan PO Aktif:**
  - Jumlah PO aktif & total nilai aktif.
  - **Total Pesanan per Varian:** menampilkan rekap jumlah pcs yang harus dibuat untuk setiap varian cookies dari daftar PO yang sedang aktif/difilter (contoh: `S'mores: 4 pcs`, `Redvelvet: 3 pcs`, `Classic Chocochip: 5 pcs`).
  - **Tombol Rekap Bahan & Packing (`Bahan`):** otomatis menjumlahkan seluruh kebutuhan bahan adonan (tepung, gula, mentega, dll.) **dan** kebutuhan packing (total Plastik OPP, Plastik Bawang, Plastik Kresek, dan Label Nama) dari semua PO aktif.
- Aksi cepat pada kartu PO: ubah status produksi (`Mulai Buat (Baking)` -> `Siap Diambil` -> `Selesai`), konfirmasi bayar (Cash / QRIS), kirim pesan WhatsApp PO, dan generate gambar struk.
- **Format Pesan WhatsApp Pre-Order (tanpa kata "Kak" / "Kakak"):**
  ```text
  Halo {nama_pelanggan}! 👋
  Terima kasih sudah memesan di TALTA CRUMBS 🍪✨

  Berikut rincian Pre-Order kamu:
  📋 No. Pesanan: {kode_po}
  📅 Jadwal Pengambilan: {jadwal_ambil}

  🍪 Menu Dipesan:
    • {qty}x {nama_menu} (Rp {subtotal})

  💰 Total Biaya: Rp {total}
  💳 Status: {status_bayar}

  Pesanan kamu sedang kami jadwalkan untuk diproduksi agar selalu fresh saat dinikmati. Terima kasih banyak! ❤️
  ```

### 3.6 Kasir (POS), QRIS Auto-Nominal & Generate Gambar Struk
- Grid produk bergambar dengan tombol besar (minimum tap target 44px), pilih pelanggan (opsional, autocomplete dari kontak), atur qty.
- **Cash:** tombol uang pas / pecahan cepat + kembalian otomatis.
- **QRIS:** QRIS Auto-Nominal (EMVCo) + tombol **"Uang Sudah Masuk (Lunas)"** dan **"Batalkan"**.
- **Snapshot Transaksi:** menyimpan `product_name_snapshot`, `unit_hpp_snapshot`, `unit_price_snapshot`, serta rincian & total **biaya packing snapshot** (`total_packaging_cost` + `packaging_snapshot_json`) agar laporan historis selalu akurat.
- **Void Transaksi:** transaksi lunas tidak dihapus permanen, melainkan diubah ke status `VOIDED` beserta alasannya.
- **Generate Gambar Struk Belanja (`Struk Belanja Talta Crumbs`):**
  - Menghasilkan gambar struk PNG bergaya struk bakery estetik (border putus-putus pink, header `TALTA CRUMBS / Bakery`, No. Order, tanggal & jam, nama pelanggan, rincian item `qty x @ harga`, Subtotal, TOTAL, Metode bayar, dan footer custom misal `(◕‿◕✿) Thank you for buying <3`).
  - Tersedia tombol **Simpan Gambar (PNG)** dan **Bagikan / Kirim ke WhatsApp** (serta salin teks struk WA).

### 3.7 Biaya Operasional
- Pencatatan biaya bulanan/periodik (listrik, gas, ongkir bahan, dll.) dengan kategori sederhana.
- Fitur salin biaya berulang bulanan (`is_recurring`).

### 3.8 Dashboard & Laporan Keuangan
- Ringkasan Real-time: Total Omzet, Total HPP Adonan, Total Biaya Packing, Laba Kotor (`Omzet - HPP Adonan - Biaya Packing`), Biaya Operasional, dan Laba Bersih dengan filter harian, mingguan, bulanan, atau custom.
- Grafik interaktif (Recharts): tren omzet vs laba, rasio metode bayar (Cash vs QRIS), serta ranking produk terlaris & penyumbang profit terbesar.
- Export laporan ke CSV (Fase 1) dan PDF (Fase 3).

### 3.9 Pengaturan Toko
- Nama toko (`Talta Crumbs`), subtitle struk (`Bakery`), footer struk (`(◕‿◕✿) Thank you for buying <3`), pilihan pembulatan harga (`Rp500` / `Rp1.000`), pengaturan aturan packing, serta upload/scan QRIS statis + tes preview QR.

---

## 4. Model Data Inti (Supabase PostgreSQL)

Konvensi tipe data:
- Nominal Rupiah: `bigint` (bulat, tanpa desimal).
- Takaran & rasio konversi: `numeric(12,3)`.
- Semua tabel memakai `id uuid primary key default gen_random_uuid()`, `store_id`, dan dilindungi **RLS** berdasarkan `auth.uid()`.

| Tabel | Kolom Utama |
| :--- | :--- |
| `stores` | `id`, `owner_id`, `name`, `subtitle`, `rounding_step` (`500` \| `1000`), `qris_mode` (`EMVCO_STATIC` \| `IMAGE_STATIC` \| `RELAY`), `qris_static_payload`, `qris_static_image_url`, `receipt_footer`, `created_at` |
| `customers` | `id`, `store_id`, `name`, `phone`, `notes`, `last_order_at`, `created_at` |
| `ingredients` | `id`, `store_id`, `name`, `category`, `purchase_unit`, `purchase_price`, `base_unit`, `conversion_rate`, `is_active`, `updated_at` |
| `ingredient_price_history` | `id`, `store_id`, `ingredient_id`, `old_price`, `new_price`, `changed_at` |
| `packaging_items` | `id`, `store_id`, `name`, `pack_price`, `units_per_pack`, `unit_cost` (generated/calculated), `is_active`, `updated_at` |
| `packaging_rules` | `id`, `store_id`, `packaging_item_id`, `rule_type` (`PER_PCS` \| `PER_ORDER` \| `QTY_RANGE`), `min_qty`, `max_qty` (nullable), `qty_used`, `is_active` |
| `products` | `id`, `store_id`, `name`, `image_url`, `yield_per_batch`, `target_margin_pct`, `selling_price`, `is_active`, `updated_at` |
| `recipe_items` | `id`, `store_id`, `product_id`, `ingredient_id`, `quantity_used` |
| `operational_costs` | `id`, `store_id`, `title`, `category`, `amount`, `period_month` (`date`), `is_recurring`, `created_at` |
| `transactions` | `id`, `store_id`, `customer_id` (nullable), `customer_name_snapshot`, `invoice_code`, `order_type` (`POS` \| `PREORDER`), `production_status` (`WAITING` \| `BAKING` \| `READY` \| `COMPLETED` \| `ARCHIVED`), `pickup_at` (nullable), `payment_method` (`CASH` \| `QRIS` \| `UNPAID`), `payment_status` (`UNPAID` \| `PENDING` \| `PAID` \| `CANCELLED` \| `VOIDED`), `total_amount`, `total_hpp`, `total_packaging_cost`, `packaging_snapshot` (`jsonb`), `cash_received`, `change_amount`, `void_reason`, `paid_at`, `created_at` |
| `transaction_items` | `id`, `store_id`, `transaction_id`, `product_id`, `product_name_snapshot`, `qty`, `unit_hpp_snapshot`, `unit_price_snapshot` |

---

## 5. Roadmap Pengembangan

### Fase 1: MVP Inti (Fokus Utama)
- Inisialisasi Next.js (App Router, TypeScript, Tailwind, shadcn/ui) + Supabase (Auth, SQL migrations, RLS, Storage).
- Pengaturan Toko + Setup QRIS Statis (ekstrak EMVCo + preview) + Aturan Packing.
- Manajemen Bahan Baku (+ riwayat harga) & Master Packing.
- Resep Produk + Live HPP + Simulator Harga Jual.
- Daftar Pelanggan (Kontak repeat order cepat).
- Manajemen Pre-Order (PO): tab status, filter jadwal, **total pesanan per varian**, rekap bahan + packing, pesan WA tanpa "Kak".
- Kasir (POS): Cash + QRIS Auto-Nominal (EMVCo) + 1-Tap Lunas + Void + **Generate Gambar Struk PNG (Struk Belanja Talta Crumbs)**.
- Biaya Operasional + Dashboard Laporan Keuangan (termasuk biaya packing) + Export CSV.

### Fase 2: PWA & Kenyamanan Harian
- Installable PWA (Serwist) untuk Android/iOS.
- Efek suara konfirmasi lunas di kasir.
- Opsi tambahan: Android Notification Relay (jika dibutuhkan) & antrean offline khusus Cash.

### Fase 3: Scale & Insight
- Grafik riwayat fluktuasi harga bahan baku.
- Simulasi promo/diskon paket cookies.
- Export laporan PDF/Excel & multi-role kasir (`owner` vs `cashier`).
