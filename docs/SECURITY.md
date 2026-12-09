# SECURITY: Talta Crumbs Web

Dokumen standar keamanan untuk **Talta Crumbs Web** (Next.js App Router + Supabase). Aturan di sini bersifat wajib dan tidak boleh dilewati saat implementasi.

---

## 1. Autentikasi & Batas Sesi

- **Cookie SSR (`@supabase/ssr`):** sesi login dikelola via HTTP-only cookie melalui `src/middleware.ts`. Semua route di bawah `src/app/(app)/` wajib menolak pengguna tanpa sesi valid dan mengarahkannya ke `/login`.
- **Single-Store Lockdown (Fase 1):** nonaktifkan *public sign-up* di pengaturan Supabase Auth setelah akun owner dibuat agar orang asing tidak bisa mendaftar akun sendiri.
- **Identitas dari Sesi Server:** setiap Server Action wajib memanggil `supabase.auth.getUser()` (bukan `getSession()` saja) dan mengambil `store_id` dari database berdasarkan `user.id`. Jangan pernah mempercayai `store_id` atau `owner_id` yang dikirim dari client/form.

---

## 2. Database & Row Level Security (RLS)

- **RLS Aktif di Semua Tabel:** seluruh 11 tabel (`stores`, `customers`, `ingredients`, `ingredient_price_history`, `packaging_items`, `packaging_rules`, `products`, `recipe_items`, `operational_costs`, `transactions`, `transaction_items`) wajib memiliki `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`.
- **Satu Fungsi Otorisasi Terpusat:** gunakan `public.is_my_store(target_store_id uuid)` yang memeriksa kepemilikan di `stores.owner_id = auth.uid()`. Tidak boleh ada tabel data tanpa policy `SELECT`, `INSERT`, `UPDATE`, `DELETE`.
- **Integritas Data Keuangan:**
  - Transaksi yang sudah `PAID` tidak boleh di-`DELETE` permanen; gunakan status `VOIDED` beserta `void_reason`.
  - Bahan baku, item packing, dan produk memakai soft delete (`is_active = false`) agar referensi resep dan histori transaksi tetap utuh.

---

## 3. Otoritas Server untuk Perhitungan Uang & Validasi Input

- **Validasi Zod di Setiap Trust Boundary:** semua input Server Action (`src/actions/*.ts`) wajib divalidasi dengan `zod` (angka harus >= 0, `yield_per_batch > 0`, `conversion_rate > 0`, `qty >= 1`).
- **Jangan Percaya Angka dari Browser:** saat membuat transaksi POS atau Pre-Order (`createOrder`), browser hanya mengirim daftar `{ productId, qty }`, metode bayar, dan data pelanggan. Server Action wajib:
  1. Membaca harga jual produk, resep + harga bahan, dan aturan packing langsung dari Supabase.
  2. Menghitung ulang `total_amount`, `total_hpp`, `total_packaging_cost`, dan `packaging_snapshot` menggunakan fungsi murni di `src/lib/domain/`.
  3. Menyimpan hasil hitungan server sebagai snapshot permanen.

---

## 4. Keamanan QRIS Statis (EMVCo) & Upload File

- **QRIS Payload Validation:** sebelum menyimpan `qris_static_payload` di Pengaturan Toko, validasi format EMVCo dasar (diawali `000201`, memiliki checksum `6304` valid, dan hanya karakter ASCII cetak). Hanya owner terautentikasi yang boleh mengubah QRIS toko.
- **Upload Foto Produk & Gambar QRIS (Supabase Storage):**
  - Bucket `talta-assets` hanya menerima tipe MIME gambar (`image/jpeg`, `image/png`, `image/webp`) dengan batas ukuran maksimal `2 MB`.
  - Path file wajib menggunakan prefiks `{store_id}/...` dan dilindungi Storage RLS policy sehingga user hanya bisa mengakses/menghapus file di foldernya sendiri.

---

## 5. Manajemen Rahasia (Secrets) & Lingkungan

- File `.env.local` wajib masuk `.gitignore` dan tidak pernah di-commit ke Git.
- Hanya dua variabel yang boleh memakai prefiks `NEXT_PUBLIC_`:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (aman di browser hanya karena RLS aktif di seluruh tabel)
- `SUPABASE_SERVICE_ROLE_KEY` **tidak boleh** memakai prefiks `NEXT_PUBLIC_` dan tidak digunakan di kode aplikasi harian (cukup memakai user-scoped Supabase client).

---

## 6. Checklist Keamanan Sebelum Deploy

- [ ] RLS aktif dan teruji di semua 11 tabel + bucket `talta-assets`.
- [ ] Public sign-up di Supabase Auth sudah dimatikan (untuk mode single-store).
- [ ] Semua Server Action memverifikasi `auth.getUser()` dan memvalidasi input dengan `zod`.
- [ ] Perhitungan total belanja, HPP snapshot, dan biaya packing dilakukan di server.
- [ ] Tidak ada API key/secret yang ter-commit di repository (`git status` & `.env.example` bersih).
