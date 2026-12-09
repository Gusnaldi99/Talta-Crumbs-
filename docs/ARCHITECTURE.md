# ARCHITECTURE: Talta Crumbs Web

Dokumen ini menjelaskan arsitektur teknis **Talta Crumbs Web** berdasarkan [PRD.md](./PRD.md) dengan prinsip ringkas, mudah dirawat, dan tanpa lapisan abstraksi yang tidak perlu.

---

## 1. Gambaran Sistem

Aplikasi menggunakan **Next.js (App Router, React, TypeScript)** sebagai satu-satunya codebase web (UI + Server Actions) dan **Supabase** sebagai backend terkelola (PostgreSQL, Auth, Storage, Realtime).

```mermaid
flowchart LR
    User["Owner / Kasir (HP, Tablet, Laptop)"] --> NextApp["Next.js App Router (Vercel)"]
    NextApp --> Domain["Pure Domain Logic (HPP, Packing, QRIS EMVCo, WA, Struk)"]
    NextApp --> SupaAuth["Supabase Auth (Cookie SSR)"]
    NextApp --> SupaDB["Supabase PostgreSQL + RLS"]
    NextApp --> SupaStorage["Supabase Storage (Foto Produk & QRIS)"]
    SupaDB -.-> SupaRT["Supabase Realtime (Opsional Lintas Perangkat)"]
    SupaRT -.-> User
```

### Prinsip Utama
- **Tanpa ORM tambahan:** akses database langsung menggunakan `@supabase/ssr` + `@supabase/supabase-js` dengan tipe TypeScript hasil generate (`supabase gen types typescript`).
- **Single Source of Truth untuk perhitungan:** semua rumus uang, HPP, packing dinamis, dan QRIS EMVCo ditulis sebagai fungsi murni di `src/lib/domain/` agar dipakai bersama oleh preview UI (client) dan penyimpanan transaksi (server), serta mudah diuji dengan unit test.
- **Snapshot permanen:** setiap transaksi/PO menyimpan salinan nama produk, HPP adonan, harga jual, dan rincian packing pada saat transaksi dibuat.

---

## 2. Struktur Folder Project

```text
talta-crumbs/
├── docs/
│   ├── PRD.md
│   └── ARCHITECTURE.md
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql      # Tabel, index, trigger, RLS, bucket policy
├── src/
│   ├── middleware.ts                    # Refresh sesi Supabase & proteksi route
│   ├── app/
│   │   ├── layout.tsx                   # Root layout, font, toast
│   │   ├── globals.css
│   │   ├── (auth)/
│   │   │   └── login/page.tsx           # Login owner
│   │   └── (app)/
│   │       ├── layout.tsx               # App shell (bottom nav mobile + sidebar desktop)
│   │       ├── page.tsx                 # Dashboard & Laporan Keuangan
│   │       ├── kasir/page.tsx           # POS (Cash, QRIS Auto-Nominal, Struk PNG)
│   │       ├── po/page.tsx              # Pre-Order, Rekap Varian, Rekap Bahan & Packing
│   │       ├── resep/page.tsx           # Daftar Produk, Resep + Live HPP, Simulator Harga
│   │       ├── bahan/page.tsx           # Bahan Baku (+ inline edit) & Master Packing
│   │       ├── biaya/page.tsx           # Biaya Operasional (+ salin berulang)
│   │       ├── pelanggan/page.tsx       # Daftar Kontak Repeat Order
│   │       └── pengaturan/page.tsx      # Info Toko, Setup QRIS Statis, Aturan Packing, Footer Struk
│   ├── components/
│   │   ├── ui/                          # Komponen shadcn/ui
│   │   ├── layout/                      # BottomNav, Sidebar, PageHeader
│   │   ├── pos/                         # ProductGrid, CartSheet, QrisModal, ReceiptCard
│   │   └── po/                          # PoCard, VariantSummaryBar, NeedsModal
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts                # Browser client
│   │   │   ├── server.ts                # Server Component & Server Action client
│   │   │   └── database.types.ts        # Generated types dari Supabase
│   │   ├── domain/
│   │   │   ├── hpp.ts                   # Hitung HPP batch/unit, simulator harga & margin
│   │   │   ├── packaging.ts             # Hitung packing dinamis per pesanan & rekap PO
│   │   │   ├── qris.ts                  # Parser/generator EMVCo QRIS + CRC16
│   │   │   ├── preorder.ts              # Rekap total per varian, rekap bahan PO, template WA
│   │   │   └── receipt.ts               # Helper render Struk Belanja Talta Crumbs ke PNG
│   │   └── format.ts                    # Format Rupiah, tanggal lokal Indonesia
│   └── actions/                         # Next.js Server Actions per modul (validasi Zod)
│       ├── ingredients.ts
│       ├── packaging.ts
│       ├── products.ts
│       ├── customers.ts
│       ├── orders.ts                    # Buat POS/PO, bayar 1-tap, ubah status, void
│       ├── operational-costs.ts
│       └── store.ts
└── tests/
    └── domain/                          # Unit test Vitest untuk semua modul domain
        ├── hpp.test.ts
        ├── packaging.test.ts
        ├── qris.test.ts
        └── preorder.test.ts
```

---

## 3. Desain Modul Domain Inti (`src/lib/domain/`)

### 3.1 Kalkulator HPP & Simulator Harga (`hpp.ts`)
- `calculateIngredientUnitCost(purchasePrice, conversionRate)`: menghitung biaya per satuan pakai (`numeric`), misalnya Rp18.000 / 1000 gram = Rp18/gram.
- `calculateBatchHpp(recipeItems, yieldPerBatch)`: menjumlahkan biaya semua bahan dalam 1 batch lalu membagi dengan `yieldPerBatch` (dibulatkan ke Rupiah terdekat untuk tampilan & snapshot).
- `suggestSellingPrice(unitHpp, target, roundingStep)`: mendukung target berdasarkan **margin (%)** atau **profit nominal (Rp)**, dibulatkan ke kelipatan `Rp500` atau `Rp1.000` terdekat.
- `evaluateMarginHealth(unitHpp, sellingPrice)`: mengembalikan status `LOW` (merah, < 20%), `MEDIUM` (kuning, 20%-34%), atau `HEALTHY` (hijau, >= 35%).

### 3.2 Mesin Aturan Packing Dinamis (`packaging.ts`)
Menghitung item packing dan total biayanya berdasarkan `totalCookiesQty` dalam 1 pesanan:
- `PER_PCS`: `qtyUsed * totalCookiesQty` (default: Plastik OPP = `1 * totalCookiesQty`).
- `PER_ORDER`: `qtyUsed` (default: Label Nama = `1` per pesanan).
- `QTY_RANGE`: berlaku jika `totalCookiesQty >= minQty` dan (`maxQty === null || totalCookiesQty <= maxQty`):
  - Default 1: Plastik Bawang (`minQty = 2`, `maxQty = 5`, `qtyUsed = 1`).
  - Default 2: Plastik Kresek (`minQty = 6`, `maxQty = null`, `qtyUsed = 1`).
- Output fungsi berupa:
  - `items`: daftar item packing terpakai (`name`, `qty`, `unitCost`, `subtotal`) untuk disimpan di `transactions.packaging_snapshot`.
  - `totalPackagingCost`: total Rupiah (`bigint`) untuk disimpan di `transactions.total_packaging_cost`.

### 3.3 Generator QRIS Auto-Nominal (`qris.ts`)
Mengubah string QRIS statis milik owner menjadi QRIS bernominal otomatis sesuai standar EMVCo QRIS Indonesia:
1. Validasi payload dasar (harus dimulai `000201` dan mengandung checksum `6304`).
2. Parse struktur TLV (Tag-Length-Value) tingkat atas.
3. Ubah Tag `01` (Point of Initiation Method) dari `11` (Statis) menjadi `12` (Dinamis).
4. Sisipkan atau ganti Tag `54` (Transaction Amount) dengan nominal bulat tanpa desimal (contoh `13000` -> `540513000`), diletakkan sebelum Tag `58`.
5. Hapus nilai CRC lama setelah `6304`, hitung ulang **CRC-16/CCITT-FALSE** (polinomial `0x1021`, init `0xFFFF`) dalam 4 karakter hex kapital.
6. Render string hasil ke QR SVG/Canvas di modal kasir. Jika `qris_static_payload` kosong, modal otomatis jatuh ke fallback gambar `qris_static_image_url`.

### 3.4 Pre-Order, Rekap Varian & Template WhatsApp (`preorder.ts`)
- `summarizePoByVariant(orders)`: menggabungkan semua item dari PO aktif menjadi daftar `{ productName, totalQty }` terurut dari qty terbanyak.
- `summarizePoNeeds(orders, recipes, packagingRules)`:
  - Menghitung total bahan adonan yang dibutuhkan berdasarkan proporsi `totalQty / yieldPerBatch` per produk.
  - Menghitung total item packing dengan menjumlahkan hasil `calculateOrderPackaging(orderTotalQty)` dari masing-masing pesanan PO (karena aturan plastik bawang/kresek & label nama dihitung per pesanan, bukan digabung jadi 1 pesanan raksasa).
- `buildPreOrderWhatsAppMessage(order, storeName)`: membangun teks WA rapi menggunakan nama `TALTA CRUMBS` dan sapaan langsung `Halo {nama}!` serta `kamu` (tanpa kata "Kak" / "Kakak").

### 3.5 Generator Gambar Struk (`receipt.ts`)
- Komponen `ReceiptCard` dirender dengan desain khusus **Struk Belanja Talta Crumbs** (border putus-putus pink, font monospace, header `TALTA CRUMBS / Bakery`, No. Order, tanggal & jam, nama pelanggan, daftar item, Subtotal, TOTAL, Metode bayar, dan footer custom).
- Saat tombol **Simpan Gambar** atau **Bagikan** ditekan, `html-to-image` (`toBlob` / `toPng` dengan `pixelRatio: 2`) mengubah komponen tersebut menjadi file PNG tajam langsung di browser.
- Di HP yang mendukung `navigator.share({ files })`, tombol **Bagikan** langsung membuka sheet share OS (termasuk WhatsApp). Jika browser tidak mendukung file share, otomatis fallback ke download PNG + tombol buka `wa.me`.

---

## 4. Arsitektur Database & Keamanan (Supabase)

### 4.1 Diagram Relasi Data (ERD)

```mermaid
erDiagram
    stores ||--o{ customers : has
    stores ||--o{ ingredients : has
    stores ||--o{ packaging_items : has
    stores ||--o{ packaging_rules : has
    stores ||--o{ products : has
    stores ||--o{ operational_costs : has
    stores ||--o{ transactions : has
    ingredients ||--o{ ingredient_price_history : logs
    ingredients ||--o{ recipe_items : used_in
    products ||--o{ recipe_items : contains
    packaging_items ||--o{ packaging_rules : governed_by
    customers ||--o{ transactions : places
    transactions ||--o{ transaction_items : includes
    products ||--o{ transaction_items : referenced_by
```

### 4.2 Keamanan & Row Level Security (RLS)
- **RLS wajib aktif (`ENABLE ROW LEVEL SECURITY`)** di semua 11 tabel.
- Fungsi helper SQL `public.is_my_store(target_store_id uuid)` mengecek apakah `target_store_id` dimiliki oleh `auth.uid()` di tabel `stores`.
- Seluruh policy `SELECT`, `INSERT`, `UPDATE`, `DELETE` pada tabel data menggunakan `public.is_my_store(store_id)`.
- Saat Fase 3 menambahkan multi-kasir, cukup menambah tabel `store_members` dan memperbarui 1 fungsi `is_my_store()` tanpa mengubah semua policy tabel.
- **Supabase Storage (`talta-assets`):** bucket untuk foto produk & gambar QRIS statis. Path file memakai prefiks `{store_id}/products/{filename}` dan `{store_id}/qris/{filename}` dengan policy upload/delete hanya untuk pemilik `store_id`.

### 4.3 Bootstrap Data Awal Toko
Saat akun owner login pertama kali dan belum memiliki baris di `stores`, fungsi `ensureStoreInitialized()` (Server Action / DB function) otomatis membuat:
1. 1 baris `stores` dengan nama default `Talta Crumbs`, subtitle `Bakery`, rounding `500`, footer `(◕‿◕✿) Thank you for buying <3`.
2. 4 item packing default di `packaging_items`: `Plastik OPP`, `Plastik Bawang`, `Plastik Kresek`, `Label Nama` (harga awal `0`, siap diisi owner).
3. 4 aturan default di `packaging_rules`:
   - `Plastik OPP` (`PER_PCS`, qty `1`)
   - `Label Nama` (`PER_ORDER`, qty `1`)
   - `Plastik Bawang` (`QTY_RANGE`, min `2`, max `5`, qty `1`)
   - `Plastik Kresek` (`QTY_RANGE`, min `6`, max `null`, qty `1`)

---

## 5. Alur Data & Mutasi

1. **Baca data (Read):** Server Components mengambil data awal lewat `createServerClient()` (cookie session). Filter laporan & PO bisa menggunakan URL search params (`?range=month`, `?status=WAITING`) agar ringan dan bisa di-bookmark.
2. **Tulis data (Write):** Semua mutasi melewati Next.js Server Actions (`src/actions/*.ts`) dengan urutan tetap:
   - Validasi input memakai `zod`.
   - Verifikasi user terautentikasi & ambil `store_id` dari sesi server (tidak pernah mempercayai `store_id` dari client).
   - Hitung angka kritikal (total harga, snapshot HPP, snapshot packing) di sisi server menggunakan fungsi `src/lib/domain/`.
   - Simpan ke Supabase lalu jalankan `revalidatePath()`.
3. **Pelanggan Repeat Order:** saat `createOrder` dipanggil dengan nama pelanggan yang belum ada di `customers`, server otomatis melakukan upsert/insert ke tabel `customers` agar langsung muncul di autocomplete pada pesanan berikutnya.

---

## 6. Strategi UI, Responsivitas & Kualitas

- **Mobile-First:** navigasi bawah tetap (`Kasir`, `PO`, `Resep`, `Laporan`, `Menu`) untuk layar HP; sidebar kiri untuk tablet/laptop.
- **Aksesibilitas & Ketahanan UI:**
  - Minimum tap target `44px x 44px` di tombol kasir, tombol qty, dan kartu PO.
  - Setiap halaman data memiliki 3 state lengkap: **Empty state**, **Loading state (skeleton)**, dan **Error state** dengan tombol coba lagi.
  - Kontras warna minimal WCAG AA (terutama pada badge status `Belum Bayar`, `Menunggu`, `Lunas`, dan tombol utama).

---

## 7. Strategi Pengujian & Verifikasi

- **Unit Test (Vitest):** wajib lulus untuk seluruh logika domain kritikal:
  - Kalkulasi HPP batch/unit & pembulatan simulator harga.
  - Kalkulasi packing dinamis untuk kasus batas `qty = 1`, `qty = 2`, `qty = 5`, `qty = 6`, dan agregasi beberapa PO sekaligus.
  - Generator QRIS EMVCo + verifikasi checksum CRC-16/CCITT-FALSE.
  - Generator teks WhatsApp PO (memastikan tidak ada kata "Kak"/"Kakak" dan format nominal benar).
- **Verifikasi Build:** `npm test`, `npx tsc --noEmit`, dan `npm run build` harus bersih sebelum fitur dinyatakan selesai.
