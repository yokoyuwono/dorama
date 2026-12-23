# Template animasi: LAHAP (majalah makanan yang hidup)

Video tegak 1080x1920, 15 detik, 30 fps. Sampul majalah berayun masuk dan makanannya terangkat dari kertas sambil mengepul, halaman dibalik ke tiga close-up dengan satu kata per ketukan, lalu halaman daftar isi dengan garis penunjuk, dan halaman pesan berisi harga. Tidak memakai model video AI.

```bash
PHOTO=/jalur/foto.jpg node animations/render.mjs majalah betutu.json lahap.mp4
```

## Otomatis per foto

`../edisi.mjs` berjalan di CPU (belasan sampai puluhan detik per foto): foto diperbesar (Real-ESRGAN), makanan dipotong dari latarnya (U²-Net, sapuan penuh ditambah petak agar pelengkap kecil ikut terambil), kedalaman dibaca (Depth Anything V2 Small), dan tiga bagian untuk close-up dipilih sendiri. Tidak ada garis yang dibuat tangan.

Wadahnya ikut: makanan tanpa wadah terlihat tercecer. U²-Net membuang tampah dan daun, jadi bidang alas (rumput, meja) dihitung dari peta kedalaman, dan semua yang berdiri di atasnya serta menyambung dengan makanan diambil. Kalau hasilnya menjalar ke sepanjang tepi foto (permukaan meja), yang dipakai potongan makanannya saja.

## Yang diisi penjual

Salin salah satu berkas JSON.

| Kunci | Isi |
| --- | --- |
| `theme` | warna: `cabai`, `daun`, `kopi`, atau `laut` |
| `masthead`, `strap`, `edition` | nama majalah dan baris kecil di atasnya |
| `name` | nama menu, dipecah per baris bila tidak muat satu baris |
| `hook` | dua baris di sampul |
| `taste` | tiga kata rasa |
| `contents`, `foot` | judul dan catatan kaki daftar isi |
| `callouts` | opsional: `label` dan `at` ([x, y] sebagai pecahan 0–1 dari foto). Tanpa ini halaman menampilkan daftar kata rasa |
| `price`, `cta`, `shop` | harga, tombol, nama toko (opsional) |
| `steam` | `false` untuk minuman dingin dan makanan kering |

## Batas saat ini

- Selalu lihat hasil potongannya: baru diuji pada empat foto (ayam betutu, soto, es kopi, keripik pisang). Wadah datar di meja bisa tidak terambil, dan tangan atau benda yang menempel bisa ikut.
- Foto seluruh wadah dengan sedikit ruang di sekelilingnya. Wadah yang terpotong bingkai foto akan bertepi lurus di video.
- Titik `callouts` masih ditentukan manual per foto.
- Close-up adalah pembesaran foto asli: foto kecil atau buram akan tetap lembut.
- Foto contoh tidak disimpan di repo, jadi `PHOTO` wajib diisi.

Berkas: `waktu.mjs` (jadwal gambar dan suara), `halaman.js` (empat halaman), `scene.js` (balik halaman, makanan 3D, uap), `sound.mjs` (musik dan efek, disintesis sendiri).
Lisensi: huruf Abril Fatface, Instrument Serif, dan Inter (OFL), Real-ESRGAN (BSD-3, `../model/`), Depth Anything V2 Small dan U²-Net (Apache-2.0, diunduh saat pertama dipakai).
