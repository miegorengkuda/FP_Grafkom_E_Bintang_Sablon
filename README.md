# Bintang Sablon

| NRP | Nama |
|---|---|
| 5025241112 | Dafa Kumara Sahasika |
| 5025241139 | Mohammed Lazuardi Yasfin |
| 5025241152 | Bintang Ilham Pabeta |
| 5025241162 | Felix Aldorino |

## Status Rewrite v2

Aplikasi sedang ditulis ulang penuh di branch `develop`. Branch `master` masih
memuat aplikasi v1 yang lengkap dengan viewer 3D, keranjang, dan checkout demo.

Pada branch rewrite, `npm --prefix frontend run dev` membuka shell placeholder v2
yang menampilkan kontrak katalog yang sudah dibekukan: model pakaian, tabel
ukuran, bahan kain, bahan sablon, area sablon, warna kain, manifest model per
ukuran, dan versi skema penyimpanan. Fitur 3D, keranjang, dan checkout dibangun
bertahap pada milestone berikutnya. Dokumentasi lengkap untuk v2 ditulis pada
rilis akhir.

Pemeriksaan branch rewrite:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run test:unit
npm.cmd --prefix frontend run assets:validate
```

## Tentang Aplikasi

Bintang Sablon adalah aplikasi visualisasi pakaian dan desain sablon berbasis 3D. Pengguna dapat melihat pakaian dari berbagai sudut, mengganti ukuran, warna dan bahan kain, memasang desain, memilih metode sablon, lalu mencoba alur pemesanan melalui keranjang dan checkout demo.

Seluruh konfigurasi berjalan di browser. Keranjang dan konfigurasi yang sedang dikerjakan disimpan pada browser yang digunakan.

## Fitur Utama

- Model 3D kaos, jersey, polo, crewneck, hoodie, dan coach jacket.
- Pilihan ukuran S, M, L, XL, dan XXL.
- Enam pilihan warna pakaian.
- Tujuh pilihan bahan kain.
- Tampilan depan, belakang, scene pagi, dan scene malam.
- Kontrol putar dan zoom model 3D.
- Area sablon pada bagian depan, belakang, lengan kiri, dan lengan kanan.
- Desain dari galeri contoh, upload gambar, dan Generate AI demo.
- Pengaturan posisi, ukuran, dan rotasi desain.
- Pilihan sablon DTF, plastisol, rubber, timbul/puff, dan glow in the dark.
- Keranjang, edit desain, duplikasi item, serta checkout demo.
- Tampilan desktop dan ponsel.

## Persyaratan

- Node.js `^20.19.0` atau `>=22.12.0`.
- npm.
- Google Chrome atau Microsoft Edge dengan dukungan WebGL 2.

## Cara Menjalankan

Jalankan semua perintah dari folder utama proyek.

### 1. Pasang dependensi

```powershell
npm.cmd install --prefix frontend
```

Langkah ini cukup dilakukan pada penggunaan pertama atau setelah dependensi berubah.

### 2. Jalankan aplikasi

```powershell
npm.cmd --prefix frontend run dev
```

Vite akan menampilkan alamat aplikasi pada terminal. Alamat default biasanya:

```text
http://127.0.0.1:5173/
```

Buka alamat tersebut menggunakan Chrome atau Edge. Jika port 5173 sedang digunakan, ikuti alamat lain yang ditampilkan pada terminal.

> Aplikasi perlu dijalankan melalui Vite. Membuka `frontend/index.html` secara langsung tidak dapat memuat modul JavaScript dan model GLB dengan benar.

## Cara Menggunakan

### Memilih pakaian

1. Buka tab **Pakaian**.
2. Pilih model pakaian.
3. Pilih ukuran S sampai XXL.
4. Pilih warna dan bahan kain.
5. Seret model untuk melihatnya dari sudut lain.

Ukuran lebar dada, panjang badan, dan panjang lengan yang tersedia akan ditampilkan di bawah pilihan ukuran.

### Menambahkan desain sablon

1. Buka tab **Desain sablon**.
2. Pilih area depan, belakang, lengan kiri, atau lengan kanan.
3. Pilih salah satu sumber desain.

| Sumber desain | Cara menggunakan |
|---|---|
| Contoh | Pilih gambar yang tersedia pada galeri |
| Upload | Pilih PNG, JPG, atau WebP dari perangkat, maksimal 8 MB |
| AI demo | Tulis prompt, pilih gaya, lalu tekan **Generate contoh lokal** |

Setelah desain terpasang, gunakan slider untuk mengatur posisi horizontal, posisi vertikal, skala, dan rotasi.

### Memilih bahan sablon

| Metode | Tampilan visual |
|---|---|
| DTF | Tipis dengan warna tajam |
| Plastisol | Lebih mengilap |
| Rubber | Matte dan sedikit timbul |
| Timbul / Puff | Memiliki efek ketebalan lebih jelas |
| Glow in the Dark | Menyala ketika scene malam aktif |

Untuk mencoba efek glow, pilih **Glow in the Dark**, lalu tekan tombol **Malam** di atas viewer.

### Memesan melalui checkout demo

1. Tentukan jumlah produk.
2. Tekan **Tambah ke keranjang**.
3. Gunakan tombol **Edit**, **Duplikasi**, atau **Hapus** bila diperlukan.
4. Tekan **Checkout demo**.
5. Isi nama, email, alamat, kurir, dan pembayaran simulasi.
6. Tekan **Buat pesanan demo**.

Nomor pesanan simulasi akan tampil setelah formulir selesai diproses.

## Kontrol Viewer 3D

| Interaksi | Fungsi |
|---|---|
| Seret mouse atau satu jari | Memutar pakaian |
| Scroll mouse atau gerakan cubit | Memperbesar atau memperkecil tampilan |
| Tombol Depan/Belakang | Memindahkan kamera ke sisi pakaian yang dipilih |
| Tombol Pagi/Malam | Mengganti kondisi pencahayaan |

## Catatan Penggunaan

- Ukuran S–XXL saat ini ditampilkan melalui perubahan skala visual berdasarkan size chart.
- Generate AI merupakan simulasi lokal yang menghasilkan contoh desain berdasarkan prompt.
- Harga produk, ongkir, metode pembayaran, dan nomor pesanan digunakan untuk simulasi tampilan.
- Data keranjang tersimpan pada browser. Data tetap tersedia setelah halaman dimuat ulang.
- Gambar upload diperkecil sebelum disimpan agar penggunaan penyimpanan browser tetap ringan.

## Mengosongkan Data Aplikasi

Untuk menghapus konfigurasi dan keranjang, buka DevTools browser, pilih tab Console, lalu jalankan:

```js
localStorage.clear();
location.reload();
```

## Troubleshooting

### Halaman tidak tampil

Pastikan aplikasi dijalankan dengan:

```powershell
npm.cmd --prefix frontend run dev
```

Gunakan alamat localhost yang ditampilkan pada terminal.

### Model 3D tidak muncul

- Muat ulang halaman.
- Pastikan hardware acceleration browser aktif.
- Pastikan browser mendukung WebGL 2.
- Periksa apakah file model tersedia di `frontend/public/models`.

### Upload gambar gagal

Gunakan file PNG, JPG, atau WebP dengan ukuran maksimal 8 MB. PNG transparan memberikan hasil terbaik untuk logo dan ilustrasi sablon.

### Keranjang gagal disimpan

Hapus data situs browser atau gunakan gambar upload yang lebih kecil. Kapasitas penyimpanan browser dapat berbeda pada setiap perangkat.

### Tampilan terasa lambat

Tutup tab browser lain yang memakai grafis 3D, aktifkan hardware acceleration, lalu muat ulang aplikasi.
