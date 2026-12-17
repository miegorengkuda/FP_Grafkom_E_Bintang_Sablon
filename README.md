# Bintang Sablon

| NRP | Nama |
|---|---|
| 5025241112 | Dafa Kumara Sahasika |
| 5025241139 | Mohammed Lazuardi Yasfin |
| 5025241152 | Bintang Ilham Pabeta |
| 5025241162 | Felix Aldorino |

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
- Desain dari upload gambar dan Generate AI demo.
- Pengaturan posisi, ukuran, dan rotasi desain.
- Pilihan sablon DTF, plastisol, rubber, timbul/puff, dan glow in the dark.
- Keranjang, edit desain, duplikasi item, serta checkout demo.
- Tampilan desktop dan ponsel.

## Fitur AI Logo

Aplikasi dapat membuat logo dari prompt melalui layanan AI. Model
yang dipakai adalah FLUX.2 [klein] 4B (`@cf/black-forest-labs/flux-2-klein-4b`)
di Cloudflare Workers AI. Layanan berjalan pada Cloudflare Worker terpisah di
`frontend/api/`, sehingga tidak ada kunci API atau binding Cloudflare yang
pernah masuk ke bundel browser.

```text
Browser (Vite) ──POST /api/ai/logo──> Cloudflare Worker
                                             ├─ Workers AI : FLUX.2 klein 4B
                                             └─ Images     : segment foreground, PNG alpha
```

| Bagian | Lokasi | Keterangan |
|---|---|---|
| Kontrak | `frontend/src/ai/types.ts` | Tipe dan konstanta bersama browser dan Worker |
| Klien | `frontend/src/ai/client.ts` | `fetch` dengan waktu tunggu 30 detik dan `AbortController` |
| Hook | `frontend/src/ai/useLogoGenerator.ts` | State `idle`, `loading`, `ready`, dan `error` |
| Cadangan | `frontend/src/ai/demo.ts` | Logo SVG deterministik tanpa jaringan |
| Worker | `frontend/api/src/index.ts` | Rute, CORS, dan pemasangan binding |
| Pipeline | `frontend/api/src/core/handler.ts` | Validasi, rate limit, waktu tunggu, pencadangan |

Panel AI logo tersedia di tab Desain pada studio. Panel memakai hook
`useLogoGenerator`, dan otomatis memakai logo demo lokal bila Worker tidak
tersedia atau kunci API belum dipasang.

### Menjalankan Worker

Worker memakai binding Workers AI dan Cloudflare Images. Keduanya tidak
berfungsi pada simulator lokal, sehingga mode remote wajib digunakan.

```powershell
npm.cmd --prefix frontend install
npm.cmd --prefix frontend exec wrangler login
npm.cmd --prefix frontend run worker:dev
```

Endpoint tersedia pada `http://127.0.0.1:8787/api/ai/logo`.

> Mode remote memakai kuota akun Cloudflare. Hindari pengujian berulang saat
> pengembangan.

### Konfigurasi

| Variabel | Letak | Default | Keterangan |
|---|---|---|---|
| `AI_PROVIDER` | `frontend/wrangler.toml` | `cloudflare` | Adapter yang dipakai Worker |
| `AI_MODEL` | `frontend/wrangler.toml` | `@cf/black-forest-labs/flux-2-klein-4b` | Model yang dipanggil |
| `ALLOWED_ORIGINS` | `frontend/wrangler.toml` | `http://localhost:5173,http://127.0.0.1:5173` | Origin browser yang boleh memanggil endpoint, dipisahkan koma |
| `VITE_AI_ENDPOINT` | `frontend/.env` | `/api/ai/logo` | Alamat endpoint yang dipanggil browser |

Menambahkan origin Cloudflare Pages produksi pada `frontend/wrangler.toml`:

```toml
[vars]
ALLOWED_ORIGINS = "https://bintang-sablon.pages.dev,http://localhost:5173,http://127.0.0.1:5173"
```

Lalu deploy ulang Worker:

```powershell
npm.cmd --prefix frontend run worker:deploy
```

### Batasan dan biaya

| Batasan | Nilai |
|---|---|
| Ukuran logo | 512 x 512 piksel |
| Panjang prompt | 500 karakter |
| Waktu tunggu Worker | 20 detik |
| Waktu tunggu browser | 30 detik |
| Rate limit | 10 permintaan per menit per IP, jawaban `429` |
| Biaya FLUX.2 klein 4B | sekitar US$0,00035 per logo pada 512 x 512 |
| Kuota harian Workers AI | 10.000 neuron per hari, sekitar 318 logo |
| Transformasi Images | 5.000 transformasi unik per bulan gratis, lalu US$0,50 per 1.000 |

Workers AI menyediakan 10.000 neuron gratis per hari. Pada ukuran 512 x 512,
satu logo memakai sekitar 31 neuron, sehingga jatah harian cukup untuk sekitar
318 logo.

### Pencadangan otomatis

Bila Worker tidak dapat dihubungi, binding AI belum dikonfigurasi, jawaban
terlalu lambat, atau permintaan melebihi rate limit, browser memakai logo demo
lokal. State `demo` menandakan hal ini dan `error` menyimpan penyebabnya:
`invalid_request`, `forbidden_origin`, `method_not_allowed`, `not_found`,
`rate_limited`, `provider_error`, `not_configured`, `timeout`, `network_error`,
atau `invalid_response`.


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

## Deployment

Frontend dipublikasikan ke Cloudflare Pages melalui integrasi Git, sedangkan endpoint Generate AI berjalan pada Cloudflare Worker terpisah. Worker memakai binding Workers AI dan Cloudflare Images.

### Konfigurasi Cloudflare Pages

| Pengaturan | Nilai |
|---|---|
| Project name | `bintang-sablon` |
| Production branch | `master` |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js version | `22` |
| Environment variable | `VITE_AI_ENDPOINT=https://bintang-logo-api.<subdomain>.workers.dev/api/ai/logo` |

Buat Pages project di Cloudflare Dashboard, hubungkan ke repository GitHub, lalu isi konfigurasi di atas dan tambahkan environment variable `VITE_AI_ENDPOINT` untuk Production dan Preview.

### Deploy Worker

Jalankan dari folder utama proyek:

```powershell
npm.cmd --prefix frontend exec wrangler login
npm.cmd --prefix frontend run worker:deploy
```

`ALLOWED_ORIGINS` pada `frontend/wrangler.toml` sudah mengizinkan `https://bintang-sablon.pages.dev` serta origin lokal. Sesuaikan nilainya bila Cloudflare memberikan domain dengan suffix tambahan atau menggunakan domain custom. Origin preview juga perlu ditambahkan agar AI tersedia pada preview.

### Deploy frontend

Merge PR `develop` ke `master` agar Cloudflare Pages otomatis melakukan build dan deployment production. Tidak diperlukan GitHub Actions atau secret GitHub untuk Pages.

Alternatif deploy manual setelah `VITE_AI_ENDPOINT` tersedia di shell:

```powershell
$env:VITE_AI_ENDPOINT = "https://bintang-logo-api.<subdomain>.workers.dev/api/ai/logo"
npm.cmd --prefix frontend run pages:deploy
```

Script tersebut selalu menargetkan project `bintang-sablon` dan branch `master`. Aplikasi menggunakan hash routing (`#studio`, `#keranjang`, dan seterusnya), sehingga tidak memerlukan `_redirects`, serta harus disajikan dari root domain karena asset 3D menggunakan path absolut `/models/` dan `/textures/`.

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
| Upload | Pilih PNG, JPG, atau WebP dari perangkat, maksimal 8 MB |
| AI demo | Tulis prompt, pilih gaya, lalu tekan **Generate contoh lokal** |

Setelah desain terpasang, gunakan slider untuk mengatur posisi horizontal, posisi vertikal, skala, dan rotasi.

Berkas unggahan dan hasil AI demo tersimpan pada daftar **Aset tersimpan** di panel Unggah sampai Anda menghapusnya sendiri, sehingga desain yang dihapus dari sablon tidak membuat berkasnya hilang. Berkas itu bisa diklik untuk dipasang ulang. Menghapus berkas dari daftar tersebut juga melepas desain yang sedang memakainya.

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
