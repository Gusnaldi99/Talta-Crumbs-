# DESIGN: Talta Crumbs Web

Dokumen arah visual dan sistem desain untuk **Talta Crumbs Web**. Disusun berdasarkan referensi gaya **Tactile Bakery Stationery (Soft Neo-Brutalism)** agar terasa hangat, ramah untuk pengguna non-teknis/remaja, mudah dibaca di layar HP saat jualan, dan punya karakter merek sendiri.

---

## 1. Identitas & Kepribadian Visual

- **Konsep:** *Tactile Bakery Stationery*. Seperti buku catatan kasir dan stiker toko cookies yang rapi: kanvas krem mentega hangat, kartu putih bersih dengan garis tepi tinta espresso tegas, dan bayangan geser padat (*hard offset shadow*) yang terasa mantap saat ditekan.
- **Nada Bahasa (Copywriting):** Akrab, jelas, bahasa sehari-hari, tanpa istilah akuntansi rumit, dan **tanpa sapaan "Kak" / "Kakak"**.
- **Tema (Fixed Light Mode):** Aplikasi menggunakan **Light Mode permanen (Warm Cream)** karena dipakai di dapur/meja jualan pada kondisi terang; kombinasi krem hangat + tinta gelap memberi keterbacaan tertinggi tanpa menyilaukan mata.

### Tiga Dial Liveliness
- **ENERGY: 2 (Balanced-Playful)** -> Ceria dan terasa seperti merek bakery buatan tangan, tetapi tetap teratur untuk transaksi uang harian.
- **RHYTHM: 2 (Consistent with Focal Breaks)** -> Grid produk dan daftar PO dibuat seragam agar cepat dipindai, diselingi blok ringkasan angka yang lebih tebal sebagai titik fokus.
- **MOTION: 1 (Tactile Press Only)** -> Tidak ada animasi dekoratif berlebihan; cukup efek tekan tombol (`translate(2px, 2px)` menutup bayangan geser) dan transisi halus yang otomatis berhenti saat `prefers-reduced-motion: reduce`.

---

## 2. Sistem Warna (Terverifikasi WCAG AA)

Palet dibatasi pada **netral krem-espresso + 1 aksen utama Lilac** serta **3 warna status fungsional** untuk angka keuangan & badge status.

### Netral & Permukaan
| Token | Hex | Peran | Alasan |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FCF9E8` | Latar belakang utama aplikasi | Krem mentega hangat khas bakery, lebih lembut dari putih polos. |
| `--bg-surface` | `#FFFFFF` | Kartu, modal, input aktif | Kontras tegas terhadap kanvas krem sehingga hierarki langsung terbaca. |
| `--bg-muted` | `#F5F1DF` | Input non-aktif, baris sekunder, chip netral | Memisahkan area isian tanpa menambah warna baru. |
| `--ink-primary` | `#1F1B18` | Teks utama, garis tepi (`border`), bayangan padat | Tinta espresso lebih hangat daripada hitam murni (`16.17:1` di atas krem, `17.10:1` di atas putih). |
| `--ink-muted` | `#57504A` | Subjudul, label kecil, timestamp | Tetap tajam dibaca di HP (`7.92:1` di atas putih, `7.49:1` di atas krem). |

### Aksen Merek & Status Fungsional
| Token | Hex | Teks di Atasnya | Rasio Kontras | Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| `--accent-lilac` | `#E3B8FF` | `#1F1B18` | `10.23:1` (PASS) | Tombol aksi utama (*Catat Penjualan*, *Tambah PO*, *Simpan*) & sorotan aktif. |
| `--accent-berry` | `#7E22CE` | `#FFFFFF` | `6.98:1` (PASS) | Fokus ring (`focus-visible`), link aktif, indikator tab terpilih. |
| `--status-mint` | `#5CE08B` | `#1F1B18` | `10.17:1` (PASS) | Blok metrik *Omzet / Laba*, tombol *Uang Sudah Masuk (Lunas)*, margin sehat. |
| `--status-coral` | `#FF8585` | `#1F1B18` | `7.28:1` (PASS) | Blok metrik *Pengeluaran / Biaya*, tombol batal/void, margin tipis. |
| `--status-peach` | `#FDBA74` | `#1F1B18` | `10.14:1` (PASS) | Blok *Selisih / Menunggu*, margin sedang, status *Baking*. |
| `--badge-green-bg` | `#DCFCE7` | `#166534` | `6.49:1` (PASS) | Badge lembut status *Lunas* / *Selesai*. |
| `--badge-red-bg` | `#FEE2E2` | `#991B1B` | `6.80:1` (PASS) | Badge lembut status *Belum Bayar* / *Void*. |
| `--badge-amber-bg` | `#FEF3C7` | `#92400E` | `6.37:1` (PASS) | Badge lembut status *Menunggu* / *Baking*. |

> **Aturan Penggunaan Warna:** Jangan pernah mengandalkan warna saja untuk status; selalu pasangkan dengan teks jelas (misal `Belum Bayar`, `Lunas`, `Margin Tipis`).

---

## 3. Tipografi

- **Font Utama (UI & Heading):** `Plus Jakarta Sans` (Google Fonts). Dipilih karena bentuknya ramah, bulat-geometris, dan sangat terbaca untuk teks bahasa Indonesia di layar HP kecil.
- **Font Struk & Kode Order:** `IBM Plex Mono` atau `JetBrains Mono`. Dipakai **khusus** pada komponen *Struk Belanja Talta Crumbs* dan kode transaksi (`ORD-...`, `PO-...`), bukan untuk judul halaman.
- **Angka Rupiah:** selalu gunakan `font-variant-numeric: tabular-nums` agar nominal di tabel, keranjang, dan laporan sejajar rapi.

| Skala | Ukuran & Berat | Penggunaan |
| :--- | :--- | :--- |
| Page Title (`h1`) | `22px-24px`, `800` (ExtraBold) | Judul halaman (`Kasir`, `Pre-Order`, `Laporan`). |
| Section Title (`h2`) | `16px-18px`, `700` (Bold) | Judul blok kartu (*Bahan Baku per Batch*, *Ringkasan PO*). |
| Metric Value | `20px-26px`, `800`, `tabular-nums` | Angka utama pada kartu Omzet, Laba, Total Tagihan. |
| Body & Label | `14px-15px`, `500-600` | Nama produk, daftar bahan, deskripsi form. |
| Caption / Meta | `12px-13px`, `500` | No. PO, waktu transaksi, satuan gram/pcs. |

---

## 4. Garis Tepi, Radius & Kedalaman (Tactile System)

Berbeda dari kartu berbayangan buram standar, Talta Crumbs menggunakan **garis tegas + bayangan padat** sebagai pembeda hierarki:

- **Border:**
  - Kartu utama, tombol aksi, & blok metrik: `2px solid #1F1B18`.
  - Input form & pemisah baris halus: `1.5px solid #1F1B18` (atau `1px solid #D6CFC2` untuk garis pembatas di dalam kartu).
- **Hard Offset Shadow (khusus elemen yang bisa ditekan atau blok fokus utama):**
  - Tombol primer & kartu ringkasan utama: `box-shadow: 3px 3px 0px #1F1B18`.
  - Saat ditekan (`:active`): `transform: translate(2px, 2px); box-shadow: 1px 1px 0px #1F1B18`.
  - Kartu daftar biasa (item PO, baris bahan): datar tanpa bayangan besar agar layar tidak terasa penuh.
- **Border Radius (terstruktur, tidak semua pil):**
  - Kartu utama & modal/sheet: `18px`.
  - Tombol aksi & input form: `12px`.
  - Badge status & filter tab kecil: `9999px` (pil).

---

## 5. Tata Letak & Navigasi (Mobile-First)

- **Layar HP (`< 768px`):**
  - **Header atas ringkas:** judul halaman + 1 aksi utama kanan (misal tombol `+ Bahan` atau ikon Pengaturan).
  - **Bottom Navigation Bar tetap** (`border-top: 2px solid #1F1B18`, latar `#FFFFFF`) berisi 5 menu utama: `Kasir`, `PO`, `Resep`, `Laporan`, `Lainnya` (Bahan & Packing, Biaya, Pelanggan, Pengaturan).
  - **Area sentuh:** setiap tombol, stepper `+ / -`, dan item navigasi minimal `44px x 44px`.
  - Tidak boleh ada scroll horizontal tak sengaja (`overflow-x: hidden` pada shell, filter chip memakai scroll horizontal rapi jika melebihi lebar layar).
- **Layar Tablet & Laptop (`>= 768px`):**
  - Sidebar kiri tetap (`240px`) + area konten utama dengan `max-width: 1120px`.
  - Halaman **Kasir** otomatis menjadi 2 kolom (kiri: grid produk, kanan: keranjang & tombol bayar).

---

## 6. Spesifikasi Komponen Kunci

### 6.1 Kartu Ringkasan Keuangan & PO
- Mengadopsi gaya blok padat 3 kolom seperti referensi (`Omzet` mint, `HPP + Packing` coral, `Laba Bersih` peach) dengan garis `2px solid #1F1B18` dan angka tebal `tabular-nums`.
- Di halaman **Pre-Order**, tepat di bawah kartu ringkasan aktif, tampilkan **Bar Rekap per Varian** (chip kompak berisi `Nama Varian: X pcs`) dan tombol cepat `Bahan & Packing` untuk membuka daftar belanja/persiapan produksi.

### 6.2 Modal Pembayaran QRIS Auto-Nominal
- Latar putih bersih dengan border `2px solid #1F1B18` dan tombol tutup jelas (`Escape` juga menutup modal).
- Menampilkan nominal tagihan ukuran besar (`28px`, bold), kode QR berjarak aman (*quiet zone* putih minimal `16px` agar selalu mudah di-scan), info singkat `"Nominal terisi otomatis saat di-scan"`, dan 1 tombol besar hijau mint (`#5CE08B`, tinggi minimal `52px`): **"Uang Sudah Masuk (Lunas)"**.

### 6.3 Desain *Struk Belanja Talta Crumbs* (Export PNG)
Komponen khusus untuk di-render menjadi gambar PNG siap kirim ke WhatsApp:
- **Ukuran kanvas:** lebar tetap `380px` (dirender `2x` pixel ratio = `760px` tajam di HP).
- **Bingkai:** latar `#FFFFFF`, `border: 2.5px dashed #F4A6C1` (pink putus-putus), `border-radius: 20px`, padding `24px`.
- **Tipografi:** `IBM Plex Mono` / `JetBrains Mono` warna `#1F1B18`.
- **Struktur atas ke bawah:**
  1. Header tengah: `✦ TALTA CRUMBS ✦` (bold, `20px`) + subtitle `Bakery` (`13px`, `#57504A`).
  2. Garis pemisah putus-putus pink (`#F4A6C1`).
  3. Baris meta: kiri `ORD-...` / `PO-...`, kanan tanggal & jam (`21 Sep 2026, 20.30`).
  4. Baris pelanggan: `Pelanggan: {nama}` (jika diisi).
  5. Garis pemisah putus-putus pink.
  6. Daftar item: nama cookies (bold) + subtotal kanan; baris bawahnya `{qty}x @ Rp {harga_satuan}` warna `#57504A`.
  7. Garis pemisah putus-putus pink.
  8. `Subtotal`, `TOTAL` (bold besar), dan `Metode` (`CASH` / `QRIS` / `BELUM BAYAR`).
  9. Footer tengah: `(◕‿◕✿) Thank you for buying <3` (dapat diubah di Pengaturan Toko).

### 6.4 Tiga State Wajib di Setiap Halaman Data
- **Loading:** skeleton blok bernuansa krem lembut (`#EFEAD6`) sesuai bentuk kartu, bukan layar kosong.
- **Empty:** ilustrasi teks/ikon sederhana + 1 kalimat ramah + 1 tombol aksi langsung (misal `"Belum ada bahan baku. Tambah bahan pertamamu."`).
- **Error:** kotak coral lembut (`#FEE2E2`) dengan pesan bahasa manusia dan tombol **"Coba Lagi"**.

---

## 7. Aksesibilitas & Interaksi
- Semua elemen interaktif memakai `<button>` atau `<a href>` asli (bukan `<div>` yang bisa diklik), dengan `cursor: pointer` dan `cursor: not-allowed` saat non-aktif.
- Focus indicator keyboard wajib terlihat jelas: `outline: 2px solid #7E22CE; outline-offset: 2px`.
- Setiap input form memiliki `<label>` terlihat jelas (tidak mengandalkan placeholder saja).
