# Talta Crumbs Web (Fase 1) Implementation Plan

> **For agentic workers:** Gunakan `superpowers:executing-plans` atau `superpowers:subagent-driven-development` untuk mengeksekusi rencana ini secara bertahap. Gunakan checkbox (`- [ ]`) untuk melacak progres.

**Goal:** Membangun MVP web app **Talta Crumbs** (POS, Pre-Order, HPP, Packing Dinamis, QRIS Auto-Nominal EMVCo, Kontak Repeat Order, dan Generate Gambar Struk PNG) dengan Next.js App Router + Supabase.

**Architecture:** Aplikasi tunggal Next.js (App Router, React, TypeScript) dengan pure domain logic teruji di `src/lib/domain/`, mutasi melalui Server Actions tervalidasi Zod, dan backend terkelola Supabase (PostgreSQL + RLS, Auth cookie SSR, Storage).

**Tech Stack:** Next.js 15+, React 19, TypeScript, Tailwind CSS, shadcn/ui, Recharts, Zod, `@supabase/ssr`, `@supabase/supabase-js`, `html-to-image`, `qrcode.react`, `jsqr` (ekstrak payload QRIS dari gambar), Vitest.

**Specs:**
- [PRD.md](./PRD.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DESIGN.md](../DESIGN.md)
- [SECURITY.md](./SECURITY.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)

## Global Constraints
- Brand name: `Talta Crumbs` (subtitle struk: `Bakery`, footer default: `(◕‿◕✿) Thank you for buying <3`).
- Template WhatsApp Pre-Order **dilarang** mengandung kata `"Kak"` atau `"Kakak"`.
- Semua nominal uang dalam `bigint` (Rupiah bulat); takaran/konversi dalam `numeric(12,3)`.
- Semua tabel memakai `store_id` dan RLS aktif via `public.is_my_store(store_id)`.
- UI mengikuti `DESIGN.md`: Fixed Light Mode krem `#FCF9E8`, tinta `#1F1B18`, aksen Lilac `#E3B8FF`, border `2px solid`, min tap target `44px`, dan 3 state lengkap (Loading, Empty, Error).
- Pembayaran QRIS memakai **Opsi 1 (QRIS Statis + Auto-Nominal EMVCo CRC16 + Konfirmasi 1-Tap)** tanpa Payment Gateway.

## Review Focus (Edge Cases Wajib Teruji)
1. **Batas Qty Packing:** `qty = 1` (1 OPP + 1 Label, tanpa plastik luar), `qty = 2` dan `qty = 5` (N OPP + 1 Plastik Bawang + 1 Label), `qty = 6` (6 OPP + 1 Plastik Kresek + 1 Label), serta agregasi multi-PO (dihitung per pesanan, bukan digabung).
2. **QRIS EMVCo Corrupt / Kosong:** payload statis tidak valid atau kosong tidak boleh membuat kasir crash; harus jatuh ke fallback gambar statis atau pesan error jelas.
3. **Harga Bahan Berubah Setelah Transaksi:** mengubah harga bahan hari ini wajib mengubah HPP live di Resep, tetapi **tidak boleh** mengubah `total_hpp` maupun `unit_hpp_snapshot` transaksi lama.
4. **Repeat Order Pelanggan:** input nama pelanggan yang sama (beda kapitalisasi/spasi, misal `"Talitha"` vs `" talitha "`) tidak boleh membuat duplikat kontak.
5. **Void Transaksi:** transaksi berstatus `VOIDED` tidak dihitung dalam Omzet, HPP, Packing, maupun Laba di Dashboard, namun tetap muncul di riwayat transaksi dengan badge `Void`.

---

### Task 1: Scaffolding Next.js, Tailwind, Vitest & Tema `DESIGN.md`

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Create: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/lib/format.ts`

**Interfaces:**
- Produces: token CSS di `globals.css`, font `Plus Jakarta Sans` + `IBM Plex Mono`, utilitas `formatRupiah(amount: number): string` dan `formatDateTimeId(iso: string): string`.

- [ ] **Step 1:** Inisialisasi project Next.js (App Router, TypeScript, Tailwind CSS) dan install dependensi inti (`@supabase/ssr`, `@supabase/supabase-js`, `zod`, `recharts`, `lucide-react`, `qrcode.react`, `html-to-image`, `jsqr`, `vitest`).
- [ ] **Step 2:** Konfigurasi token warna, border, offset shadow, dan focus ring sesuai `DESIGN.md` di `src/app/globals.css` serta font di `src/app/layout.tsx`.
- [ ] **Step 3:** Buat `.env.example` dan helper `src/lib/format.ts`.
- [ ] **Step 4:** Jalankan `npx tsc --noEmit` dan `npm run build` untuk memastikan kerangka dasar bersih.

---

### Task 2: Pure Domain Logic + Unit Tests (TDD)

**Files:**
- Create: `src/lib/domain/hpp.ts` & `tests/domain/hpp.test.ts`
- Create: `src/lib/domain/packaging.ts` & `tests/domain/packaging.test.ts`
- Create: `src/lib/domain/qris.ts` & `tests/domain/qris.test.ts`
- Create: `src/lib/domain/preorder.ts` & `tests/domain/preorder.test.ts`

**Interfaces:**
- Produces:
  - `calculateBatchHpp(items, yieldPerBatch)` & `suggestSellingPrice(unitHpp, target, roundingStep)`
  - `calculateOrderPackaging(totalCookiesQty, rules)` & `aggregateOrdersPackaging(orderQtys, rules)`
  - `generateDynamicQris(staticPayload, amountIdr)` & `verifyQrisCrc(payload)`
  - `summarizePoByVariant(orders)`, `summarizePoIngredients(orders, recipes)`, `buildPreOrderWhatsAppMessage(order, storeName)`

- [ ] **Step 1:** Tulis unit test untuk `hpp.ts` (unit cost, batch HPP, pembulatan 500/1000, status margin), jalankan `npm test` (pastikan gagal).
- [ ] **Step 2:** Implementasikan `src/lib/domain/hpp.ts` hingga seluruh test lulus.
- [ ] **Step 3:** Tulis unit test untuk `packaging.ts` (qty 1, 2, 5, 6, dan agregasi multi-PO), jalankan `npm test` (gagal), lalu implementasikan hingga lulus.
- [ ] **Step 4:** Tulis unit test untuk `qris.ts` (tag `01=12`, tag `54`, checksum CRC-16/CCITT-FALSE valid, handling payload invalid), lalu implementasikan hingga lulus.
- [ ] **Step 5:** Tulis unit test untuk `preorder.ts` (rekap per varian, rekap bahan PO, pesan WA **tanpa kata "Kak"/"Kakak"**), lalu implementasikan hingga lulus.

---

### Task 3: Skema Database Supabase, RLS, Auth & App Shell

**Files:**
- Create: `supabase/migrations/0001_initial_schema.sql`
- Create: `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/database.types.ts`
- Create: `src/middleware.ts`
- Create: `src/actions/store.ts` (termasuk `ensureStoreInitialized()`)
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(app)/layout.tsx`, `src/components/layout/AppShell.tsx`

**Interfaces:**
- Produces: sesi auth SSR, proteksi route, auto-bootstrap toko `Talta Crumbs` + 4 item & aturan packing default, navigasi responsif (bottom nav mobile + sidebar desktop).

- [ ] **Step 1:** Tulis migrasi SQL lengkap 11 tabel, index, fungsi `is_my_store()`, dan RLS policy di `supabase/migrations/0001_initial_schema.sql`.
- [ ] **Step 2:** Setup Supabase SSR client, `middleware.ts`, dan halaman `/login`.
- [ ] **Step 3:** Implementasikan `ensureStoreInitialized()` agar login pertama otomatis mengisi `stores`, 4 `packaging_items`, dan 4 `packaging_rules`.
- [ ] **Step 4:** Bangun `AppShell` responsif sesuai `DESIGN.md` (5 menu bottom nav mobile, sidebar desktop).
- [ ] **Step 5:** Verifikasi `npx tsc --noEmit` dan `npm run build`.

---

### Task 4: Modul Bahan Baku, Master Packing & Pengaturan Toko (QRIS)

**Files:**
- Create: `src/actions/ingredients.ts`, `src/actions/packaging.ts`
- Create: `src/app/(app)/bahan/page.tsx` (tab Bahan Baku + tab Packing)
- Create: `src/app/(app)/pengaturan/page.tsx`

**Interfaces:**
- Produces: CRUD bahan baku + inline quick price update + auto-log `ingredient_price_history`, CRUD item & aturan packing, serta setup QRIS statis (upload gambar + ekstrak otomatis dengan `jsqr` + tes preview QR).

- [ ] **Step 1:** Implementasikan Server Actions `ingredients.ts` (validasi Zod, soft delete, log riwayat harga) dan `packaging.ts`.
- [ ] **Step 2:** Bangun halaman `/bahan` dengan 2 tab (`Bahan Baku` & `Packing`), inline edit harga, dan state Loading/Empty/Error.
- [ ] **Step 3:** Bangun halaman `/pengaturan` untuk edit nama toko, subtitle, footer struk, pembulatan harga, dan upload/ekstrak QRIS statis + preview tes nominal.
- [ ] **Step 4:** Verifikasi `npx tsc --noEmit` dan `npm run build`.

---

### Task 5: Modul Resep Produk, Live HPP & Simulator Harga Jual

**Files:**
- Create: `src/actions/products.ts`
- Create: `src/app/(app)/resep/page.tsx`
- Create: `src/components/recipes/RecipeEditorModal.tsx`

**Interfaces:**
- Produces: CRUD produk cookies (upload foto ke `talta-assets`), editor komposisi bahan + yield per batch, live HPP memakai `hpp.ts`, dan simulator target margin / profit + pembulatan psikologis.

- [ ] **Step 1:** Implementasikan Server Actions `products.ts` (upload foto, simpan produk + `recipe_items`, soft delete).
- [ ] **Step 2:** Bangun halaman `/resep` dan form editor resep + Live HPP + Simulator Harga Jual (indikator warna + label teks).
- [ ] **Step 3:** Verifikasi perubahan harga bahan di `/bahan` langsung tercermin pada HPP di `/resep`.

---

### Task 6: Modul Kontak Pelanggan, Kasir (POS), QRIS Auto-Nominal & Struk PNG

**Files:**
- Create: `src/actions/customers.ts`, `src/actions/orders.ts`
- Create: `src/lib/domain/receipt.ts`
- Create: `src/components/pos/ReceiptCard.tsx`, `src/components/pos/QrisModal.tsx`
- Create: `src/app/(app)/pelanggan/page.tsx`, `src/app/(app)/kasir/page.tsx`

**Interfaces:**
- Produces: autocomplete & daftar pelanggan repeat order, checkout POS (Cash + QRIS EMVCo 1-tap lunas), penyimpanan snapshot harga/HPP/packing di server, void transaksi, serta generator gambar PNG **Struk Belanja Talta Crumbs**.

- [ ] **Step 1:** Implementasikan `customers.ts` (normalisasi nama anti-duplikat) dan `orders.ts` (`createOrder`, `markOrderPaid`, `voidOrder`) dengan hitung ulang total + snapshot di server.
- [ ] **Step 2:** Bangun halaman `/pelanggan` (daftar kontak + riwayat repeat order).
- [ ] **Step 3:** Bangun `QrisModal` (QRIS Auto-Nominal via `qris.ts` + tombol besar 1-tap `"Uang Sudah Masuk (Lunas)"` + fallback gambar statis) dan `ReceiptCard` + `receipt.ts` (export PNG 2x sesuai `DESIGN.md` + tombol bagikan/WA).
- [ ] **Step 4:** Bangun halaman `/kasir` (grid produk tombol besar min 44px, keranjang, autocomplete pelanggan, Cash kembalian cepat, QRIS, dan modal struk PNG).

---

### Task 7: Modul Pre-Order (PO), Rekap Varian & Rekap Bahan + Packing

**Files:**
- Create: `src/app/(app)/po/page.tsx`
- Create: `src/components/po/PoCreateModal.tsx`, `src/components/po/PoNeedsModal.tsx`

**Interfaces:**
- Produces: halaman Pre-Order lengkap (tab status produksi, filter jadwal, search, kartu PO, **bar total pesanan per varian**, modal rekap kebutuhan **bahan adonan + packing**, tombol kirim WA tanpa `"Kak"`, dan generate struk PNG).

- [ ] **Step 1:** Tambahkan action update `production_status` (`WAITING -> BAKING -> READY -> COMPLETED -> ARCHIVED`) di `src/actions/orders.ts`.
- [ ] **Step 2:** Bangun halaman `/po` dengan ringkasan PO aktif, **bar rekap total per varian**, filter jadwal (`Semua`, `Hari Ini`, `Besok`, `Minggu Ini`), dan kartu PO.
- [ ] **Step 3:** Bangun `PoNeedsModal` (tombol `Bahan`) yang menampilkan daftar total bahan adonan + rincian total item packing (OPP, Bawang, Kresek, Label Nama).
- [ ] **Step 4:** Hubungkan tombol kirim WhatsApp (`buildPreOrderWhatsAppMessage`), bayar 1-tap, dan generate gambar struk PNG.

---

### Task 8: Biaya Operasional, Dashboard Laporan Keuangan & Verifikasi Akhir

**Files:**
- Create: `src/actions/operational-costs.ts`
- Create: `src/app/(app)/biaya/page.tsx`
- Create: `src/app/(app)/page.tsx` (Dashboard & Laporan)

**Interfaces:**
- Produces: pencatatan biaya operasional + salin berulang bulanan, dashboard ringkasan keuangan (Omzet, HPP Adonan, Biaya Packing, Laba Kotor, Biaya Operasional, Laba Bersih), grafik Recharts, produk terlaris/profit tertinggi, dan export CSV.

- [ ] **Step 1:** Implementasikan `operational-costs.ts` dan halaman `/biaya` (termasuk tombol salin biaya berulang bulan lalu).
- [ ] **Step 2:** Bangun halaman `/` (Dashboard & Laporan) dengan filter tanggal (Harian, Mingguan, Bulanan, Custom), 3 blok metrik padat ala `DESIGN.md`, grafik tren & rasio metode bayar (Recharts), ranking produk, dan tombol Export CSV.
- [ ] **Step 3:** Jalankan verifikasi menyeluruh: `npm test`, `npx tsc --noEmit`, `npm run build`, dan cek visual/interaksi di browser desktop + mobile (375px) sesuai Delivery Gate `antislop`.
