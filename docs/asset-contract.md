# Kontrak Aset 3D

> Catatan historis A0: path dan bentuk manifest di bawah sudah digantikan kontrak
> TypeScript M0 di frontend/src/data/models.ts. Hasil M1 memakai
> /models/<product-id>_<size>.glb. Panduan aktif: scripts/README.md.

Dokumen ini adalah hasil tahap A0. Kontrak dipakai oleh pipeline aset dan loader
Three.js sebelum 30 GLB ukuran final dibuat pada tahap A1.

## ID dan pemetaan generator

| ID frontend | ID generator |
|---|---|
| `tshirt` | `tshirt` |
| `jersey` | `jersey` |
| `polo` | `polo` |
| `crew-neck` | `crew_neck` |
| `hoodie` | `hoodie` |
| `coach-jacket` | `coach_jacket` |

ID frontend tidak boleh diganti karena sudah dipakai oleh katalog, state, model
existing, dan keranjang.

## Path model final

```text
/models/<product-id>/<size>.glb
```

`<size>` hanya boleh bernilai `S`, `M`, `L`, `XL`, atau `XXL`. Contoh:

```text
/models/hoodie/L.glb
/models/crew-neck/XXL.glb
```

File existing `/models/<product-id>.glb` tetap dipakai sampai loader ukuran final
selesai. Tahap A0 tidak memindahkan atau menghapus file tersebut.

## Koordinat dan ukuran

- Unit GLB: meter.
- `+X`: sisi kiri pemakai.
- `+Y`: atas.
- `+Z`: depan pakaian.
- Origin ekspor: pusat bounding box badan, tidak termasuk tinggi hood.
- Anchor perubahan panjang: garis leher.
- Lebar dada, panjang badan, dan panjang lengan pada size chart memakai cm.
- Transform ukuran diterapkan sebelum model dikonversi dari cm ke meter.
- Runtime tidak memakai skala group untuk membedakan ukuran S–XXL.

## Zona cetak

| Zona UI | Target mesh | Produk |
|---|---|---|
| Depan | `body_front`, atau `body_front_L`/`body_front_R` | Semua produk |
| Belakang | `body_back` | Semua produk |
| Lengan kiri | `sleeve_L` | Semua produk |
| Lengan kanan | `sleeve_R` | Semua produk |
| Hood | `hood` | Hoodie saja |

Nama kiri dan kanan mengikuti sisi pemakai, bukan sisi orang yang melihat model.
Hood adalah zona cetak khusus hoodie. UV rim hood dijatuhkan ke sudut dengan
luas UV nol sehingga tidak memengaruhi panel atau menangkap artwork. Detail
seperti collar, pocket, drawstring, placket, dan buttons tetap bukan zona cetak
kecuali kontrak direvisi bersama.

## Manifest

Kontrak machine-readable berada di `frontend/public/models/manifest.json`.
Selama A0 nilainya `status: "contract-only"`; loader ukuran final belum boleh
menganggap file di dalamnya tersedia. Tahap A1 mengubah status menjadi `ready`
setelah semua 30 file lolos validasi.

Setiap entri ukuran memuat path target dan ukuran produksi dalam cm. Validator A1
harus membandingkan bounding box badan dengan nilai tersebut, dengan toleransi
maksimal 1 cm.

## Handoff

- Orang A menggunakan `generatorId`, ukuran, dan path untuk pipeline A1.
- Orang B mempertahankan `productId` pada katalog, state, cart, dan harga.
- Orang C membaca `path` dan `printZones` untuk loader serta decal.
- Perubahan ID, sumbu, anchor, atau nama zona harus disetujui A, B, dan C.

