# Panduan Hand-Off & Uji Coba Fitur untuk Owner (Talta Crumbs)

Panduan ini dipakai untuk mengecek semua fitur **Talta Crumbs** satu per satu sebelum mulai dipakai jualan harian. Urutan di bawah mengikuti alur kerja nyata dari awal setup sampai laporan keuangan.

---

## Persiapan Sebelum Mulai

- Pastikan URL aplikasi produksi (Vercel) sudah bisa dibuka dari HP dan laptop.
- Siapkan:
  1. Akun email & kata sandi login owner.
  2. Foto QRIS statis toko (GoPay Merchant / ShopeePay / Dana / Bank).
  3. Contoh data 2 sampai 3 bahan baku dan 2 sampai 3 produk (misal Cookies, Saltbread, Choux).

---

## Checklist Tes 1 per 1

### 1. Login & Pengaturan Toko (`/login` dan `/pengaturan`)
- [ ] Buka URL aplikasi, login dengan akun owner.
- [ ] Buka menu **Pengaturan**.
- [ ] Cek **Nama Toko**, **Subtitle Struk**, **Catatan Bawah Struk**, dan **Pembulatan Saran Harga** (`Rp 500` atau `Rp 1.000`).
- [ ] Upload **Gambar QRIS Statis** toko.
  - **Hasil yang diharapkan:** muncul pesan *"Kode QRIS statis berhasil terbaca otomatis!"* dan muncul preview QRIS bertanda **QRIS Auto-Nominal Valid**.
- [ ] Masukkan nominal tes `1000` lalu coba scan QRIS preview menggunakan aplikasi m-banking / e-wallet (tidak perlu sampai bayar, cukup pastikan nominal **Rp 1.000** otomatis terisi).
- [ ] Klik **Simpan Pengaturan**.

---

### 2. Bahan Baku & Packing (`/bahan`)
- [ ] Buka menu **Bahan & Packing**.
- [ ] Tambahkan 2 sampai 3 bahan baku (contoh: Tepung, Butter, Cokelat) lengkap dengan harga beli, satuan beli (`kg`), satuan pakai (`gram`), dan konversi (`1000`).
- [ ] Coba ubah harga salah satu bahan -> pastikan harga baru tersimpan.
- [ ] Masuk ke tab **Packing**, cek 4 item packing bawaan (`Plastik OPP`, `Label Nama`, `Plastik Bawang`, `Plastik Kresek`) dan aturan pakainya. Sesuaikan harga pack jika berbeda dengan harga beli asli toko.

---

### 3. Resep, Kategori Produk & Live HPP (`/resep`)
- [ ] Buka menu **Resep**.
- [ ] Klik **Tambah Produk**, buat minimal 2 produk dengan kategori berbeda:
  - Contoh 1: Kategori **Saltbread**, nama `Original Saltbread`.
  - Contoh 2: Kategori **Cookies** atau **Choux**, nama `Classic Choco` / `Vanilla Choux`.
- [ ] Masukkan takaran bahan per 1 batch dan jumlah hasil per batch (`pcs`).
  - **Hasil yang diharapkan:** **Modal 1 Batch**, **HPP Adonan / pcs**, **Saran Harga**, dan badge kesehatan margin langsung terhitung otomatis.
- [ ] Coba upload foto produk (maks 2 MB), klik **Pakai Saran** atau isi harga jual sendiri, lalu klik **Simpan Resep**.
- [ ] Tes filter kategori di bagian atas halaman Resep (`Semua`, `Cookies`, `Saltbread`, `Choux`).

---

### 4. Open PO Segmental, Jadwal Ready & Link Pelanggan (`/po` dan `/open-po/...`)
- [ ] Buka menu **Pre-Order (PO)**.
- [ ] Di kotak **Link Form Open PO Pelanggan**:
  - Pastikan status **Open PO Dibuka**.
  - Klik salah satu kategori saja, misal **Saltbread**.
  - Isi **Jadwal Ready Open PO** (misal hari Minggu jam 10:00), lalu klik **Simpan Jadwal**.
  - **Hasil yang diharapkan:** muncul badge **`Ready: Minggu, ... WIB`** dan status **`Open PO Dibuka · Saltbread`**.
- [ ] Klik **Lihat Form** (atau **Salin Link PO** lalu buka di mode Incognito / HP lain tanpa login):
  - **Hasil yang diharapkan:**
    1. Di bagian atas tampil kategori aktif (`Saltbread`) dan badge jadwal ready (`Ready: Minggu, ... WIB`).
    2. **Hanya produk Saltbread** yang muncul. Produk Cookies/Choux tidak ikut tampil.
- [ ] Coba kirim 1 pesanan tes dari halaman Open PO tersebut (isi Nama, No. WA, Alamat opsional, pilih qty, klik **Kirim Pesanan PO**).
  - **Hasil yang diharapkan:**
    1. Muncul struk konfirmasi berisi **No. Pesanan (`PO-...`)** dan **Jadwal Ready**.
    2. Muncul kartu **Bayar via QRIS** dengan nominal otomatis + tombol **Simpan Gambar QRIS**.
    3. Muncul tombol **Lacak Progres Pesanan** dan **Salin Link Lacak**.
- [ ] Kembali ke halaman `/po` owner (refresh jika perlu):
  - Pastikan pesanan tes masuk di tab **Menunggu** dengan jadwal ready yang sama.
  - Klik **Tambah PO Baru** secara manual -> pastikan:
    1. Kolom **Jadwal Pengambilan** sudah otomatis terisi jadwal ready batch yang aktif.
    2. Daftar **Pilih Produk** hanya menampilkan kategori **Saltbread**.
  - Tes klik ikon **Edit** pada pesanan PO dan simpan perubahan.
  - Cek kotak **Total Pesanan per Varian** dan klik tombol **Bahan & Packing** untuk melihat total belanja bahan & packing dari seluruh PO aktif.

---

### 5. Progres PO, Update Massal, Lacak Pelanggan & WhatsApp (`/po` dan `/lacak`)
- [ ] Pada pesanan tes di `/po` (status masih **Belum Bayar**), klik tombol **WA**.
  - **Hasil yang diharapkan:** draf pesan WhatsApp otomatis terbuka dengan rincian pesanan, jadwal ready lengkap dengan nama hari (`Minggu, ... WIB`), dan baris **`Bayar QRIS & Cek Progres: https://.../lacak/PO-...`**.
- [ ] Buka link `/lacak/PO-...` di browser tanpa login (Incognito / HP lain):
  - Pastikan tampil timeline 4 tahap (**Pesanan Masuk** aktif), status **Belum Bayar**, dan kartu **Bayar via QRIS**.
  - Tes klik **Simpan Gambar QRIS** -> pastikan file PNG tersimpan di galeri/download.
- [ ] Kembali ke `/po` owner, pada tab **Menunggu**, klik tombol **Buat Semua (N)** -> konfirmasi.
  - Reload halaman `/lacak/PO-...` -> pastikan tahap aktif berpindah ke **Sedang Dibuat**.
- [ ] Ulangi di tab **Dibuat** -> klik **Siapkan Semua (N)** -> reload `/lacak/PO-...` -> pastikan pindah ke **Siap Diambil / Diantar**.
- [ ] Tandai pesanan tes sebagai **Lunas** (klik **Cash** atau **QRIS**) di `/po` -> reload `/lacak/PO-...`:
  - **Hasil yang diharapkan:** status berubah menjadi **Lunas** dan kartu QRIS otomatis hilang.
- [ ] Tes klik tombol **Link Lacak** di `/po`, buka halaman `/lacak`, lalu ketik No. Pesanan secara manual -> pastikan langsung membuka halaman progres pesanan tersebut.

---

### 6. Kasir Langsung (POS) & Struk PNG (`/kasir`)
- [ ] Buka menu **Kasir**.
- [ ] Tes filter kategori di atas daftar produk, lalu tap beberapa produk untuk masuk ke keranjang.
- [ ] Cek rincian **Estimasi Packing** di panel keranjang (otomatis berubah sesuai jumlah pcs).
- [ ] Tes pembayaran **Tunai (Cash)**:
  - Coba isi uang tunai lebih kecil dari total belanja -> pastikan sistem menolak dengan pesan error.
  - Isi uang tunai pas atau lebih -> klik selesaikan -> pastikan modal **Struk Belanja** muncul dengan kembalian yang benar.
- [ ] Tes tombol **Simpan PNG** dan **Bagikan WA** pada struk belanja.
- [ ] Tes pembayaran **QRIS**: pastikan modal QRIS muncul dengan nominal otomatis terisi, lalu klik **Uang Sudah Masuk (Lunas)**.

---

### 7. Pelanggan & Biaya Operasional (`/pelanggan` dan `/biaya`)
- [ ] Buka menu **Pelanggan**: pastikan nama pelanggan dari transaksi Kasir dan PO otomatis tercatat di sini. Coba edit nomor HP / catatan pelanggan.
- [ ] Buka menu **Biaya**: tambahkan 1 biaya operasional bulan ini (misal: Gas / Listrik, centang *Biaya Berulang*).

---

### 8. Laporan Keuangan, Bersihkan Data Tes & Export CSV (`/`)
- [ ] Buka menu **Laporan**.
- [ ] Cek filter **Hari Ini**, **7 Hari**, **Bulan Ini**, dan **Semua**.
- [ ] Periksa angka **Total Omzet (Lunas)**, **Modal (HPP + Packing)**, **Laba Bersih**, grafik tren, dan daftar **Produk Terlaris**.
- [ ] Klik tombol **Export CSV** -> pastikan file `.csv` terunduh dan bisa dibuka di Excel / Google Sheets.
- [ ] **Bersihkan semua transaksi tes:** klik tombol **Void** pada setiap transaksi percobaan (isi alasan misal `"Tes sistem"`), dan hapus biaya operasional tes di `/biaya` agar laporan bersih 0 sebelum mulai jualan asli.

---

## Tips Pemakaian Harian di HP

1. **Pasang ke Layar Utama (seperti aplikasi):**
   - **Android (Chrome):** buka URL aplikasi -> klik menu titik tiga di kanan atas -> **Tambahkan ke layar utama**.
   - **iPhone (Safari):** buka URL aplikasi -> klik tombol **Share** -> **Add to Home Screen**.
2. **Alur cepat tiap buka batch Open PO baru:**
   - Masuk `/po` -> pilih kategori yang dibuka (mis. `Saltbread`) -> set **Jadwal Ready Open PO** -> klik **Simpan Jadwal** -> klik **Buka PO** -> klik **Salin Link PO** lalu bagikan ke Instagram / WhatsApp.
   - Saat selesai terima pesanan: klik **Tutup PO** agar pelanggan tidak bisa order lagi untuk batch tersebut.
   - Saat mulai produksi / sudah matang: cukup klik **Buat Semua** / **Siapkan Semua** di `/po`, lalu share link `/lacak` di Story IG / WA Status jika ingin pelanggan cek progres sendiri.
