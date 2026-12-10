# DEPLOYMENT: Talta Crumbs Web

Panduan setup lokal hingga deploy produksi **Talta Crumbs Web** menggunakan **Supabase Cloud** dan **Vercel**.

---

## 1. Prasyarat

- Node.js 20 LTS atau lebih baru
- Git
- Akun [Supabase](https://supabase.com) (Free tier sudah cukup untuk Fase 1)
- Akun [Vercel](https://vercel.com) (Hobby tier sudah cukup untuk Fase 1)

---

## 2. Setup Supabase Cloud

1. Buat project baru di Supabase (pilih region terdekat: **Singapore / `ap-southeast-1`**).
2. Buka **SQL Editor** di dashboard Supabase, lalu jalankan file migrasi berikut **secara berurutan**:
   - `supabase/migrations/0001_initial_schema.sql` (tabel, index, `is_my_store()`, RLS, bucket storage)
   - `supabase/migrations/0002_public_open_po.sql` (kolom alamat, toggle Open PO, RPC katalog & submit Open PO)
   - `supabase/migrations/0003_production_hardening.sql` (batas validasi Open PO, proteksi kontak pelanggan, zona waktu WIB, dan RPC atomik order/resep)
   - `supabase/migrations/0004_product_categories_and_segmental_po.sql` (kategori produk Cookies/Saltbread/Choux & filter Open PO segmental)
   - `supabase/migrations/0005_public_po_tracking.sql` (RPC lacak progres PO publik `/lacak` dan `/lacak/[invoiceCode]`)
   - `supabase/migrations/0006_public_po_qris.sql` (tampilkan QRIS auto-nominal pada PO publik yang belum bayar)
   - `supabase/migrations/0007_public_po_schedule.sql` (jadwal ready Open PO diatur sekali oleh owner dan otomatis tampil ke pelanggan)
   - `supabase/migrations/0008_catalog_and_category_packing.sql` (input HPP manual di Katalog Produk & aturan packing per kategori Cookies/Saltbread/Choux)
3. Buka **Storage**:
   - Buat bucket bernama `talta-assets` (Private atau Public sesuai konfigurasi URL di `src/lib/supabase/storage.ts`, dengan policy upload/delete berbasis `{store_id}/`).
4. Buka **Authentication -> Users**:
   - Klik **Add user -> Create new user** untuk membuat akun login owner Talta Crumbs (email + password).
   - Di **Authentication -> Providers -> Email**, matikan opsi **Allow new users to sign up** agar tidak ada pendaftaran publik.
5. Buka **Project Settings -> API**, lalu salin:
   - `Project URL`
   - `anon public` key

---

## 3. Setup Lingkungan Lokal

1. Salin file contoh env:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Isi `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
   ```
3. Install dependensi dan verifikasi sebelum jalan:
   ```powershell
   npm install
   npm test
   npx tsc --noEmit
   npm run dev
   ```
4. Buka `http://localhost:3000`, login memakai akun owner yang dibuat di Langkah 2. Sistem otomatis membuat profil toko `Talta Crumbs` beserta 4 item dan aturan packing bawaan.

---

## 4. Deploy ke Vercel

1. Push repository ke GitHub (pastikan `.env.local` tidak ikut ter-push).
2. Di dashboard Vercel, pilih **Add New -> Project** dan import repository **Talta Crumbs**.
3. Pada bagian **Environment Variables**, tambahkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Klik **Deploy**.
5. Setelah domain Vercel aktif (misal `https://talta-crumbs.vercel.app`), kembali ke **Supabase -> Authentication -> URL Configuration**:
   - Isi **Site URL** dengan URL produksi Vercel.
   - Tambahkan URL produksi ke **Redirect URLs**.
6. **(Disarankan sebelum link `/open-po/[storeId]` disebar publik luas):** aktifkan **Vercel Firewall / WAF Rate Limiting** pada path `/open-po/*` (mis. maks 10 request/menit per IP) atau tambahkan Cloudflare Turnstile sebagai lapisan anti-spam tambahan di atas honeypot dan validasi batas qty di database.

---

## 5. Verifikasi Pasca-Deploy & Install di HP

Lakukan cek cepat di HP kasir/owner setelah deploy selesai:
1. **Login:** buka URL produksi di Chrome (Android) atau Safari (iOS) lalu login.
2. **Setup QRIS Statis:** masuk ke menu **Pengaturan**, upload/tempel QRIS statis Talta Crumbs, lalu tes scan QR dengan nominal percobaan (misal `Rp 1.000`) menggunakan aplikasi m-banking/e-wallet untuk memastikan nominal otomatis terisi.
3. **Tes Transaksi & Struk PNG:** buat 1 pesanan percobaan, generate **Struk Belanja Talta Crumbs (PNG)**, pastikan gambar tersimpan tajam, lalu `VOID` transaksi percobaan tersebut agar laporan tetap bersih.
4. **Pasang ke Home Screen (Shortcut / PWA):**
   - Android Chrome: menu titik tiga -> **Tambahkan ke layar utama**.
   - iOS Safari: tombol Share -> **Add to Home Screen**.

---

## 6. Backup & Perubahan Skema

- Setiap perubahan struktur database wajib ditulis sebagai file migrasi baru bernomor urut di `supabase/migrations/` (misal `0002_add_xxx.sql`) dan dijalankan di Supabase sebelum deploy kode Next.js yang memakainya.
- Lakukan export CSV laporan bulanan secara rutin dari halaman **Laporan** sebagai arsip lokal owner.
