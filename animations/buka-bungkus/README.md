# Template animasi: Buka Bungkusnya (ayam betutu dan hidangan berdaun)

Video tegak 1080x1920, 30 detik, 30 fps. Bungkusan daun di atas bara, masuk ke dalam bumbu, tali putus, daun membuka ke sawah, close-up lauk, pelengkap turun satu per satu, lalu harga. Tidak memakai model video AI.

```bash
PHOTO=/jalur/foto.jpg node animations/render.mjs buka-bungkus betutu.json betutu.mp4
```

Ganti isi: salin `betutu.json`, lalu ubah teks, nama menu, dan harga (`hook`, `seep`, `now`, `title`, `taste`, `full`, `feast`, `name`, `price`, `cta`).

## Garis tepi per foto

`parts` di berkas JSON dibuat tangan, dalam piksel foto asli. Foto baru butuh garis baru (sekitar satu jam kerja manual, belum otomatis):

| Kunci | Isi |
| --- | --- |
| `size` | lebar dan tinggi foto tempat garis dibuat |
| `tray` | garis luar tampah beserta isinya |
| `sides` | tiap mangkuk pelengkap: `label`, `outline`, `tag` (letak label), `under` (nomor mangkuk yang menindihnya) |
| `leaf` | daerah daun bersih, contoh untuk menambal bekas mangkuk |
| `blades` | lembaran daun yang disusun di bekas mangkuk, dipotong dari `texture` |
| `rim` | anyaman tampah yang terpotong tepi foto: garis yang digambar, garis yang disalin, setengah lebar |
| `macro` | tiga titik yang didekati kamera |

## Cara foto menjadi 3D

`../hidangan.mjs` berjalan di CPU: foto diperbesar 4x (Real-ESRGAN), kedalaman dibaca (Depth Anything V2 Small, diunduh sekali), tiap mangkuk dipisah, bekas tempatnya ditambal dengan daun dari foto itu sendiri (`../tambal.mjs`, PatchMatch), dan rumput sawah disambung di belakang. Ayam dan lauk tetap piksel foto asli.

## Batas saat ini

- Sisi makanan yang tidak terlihat di foto tidak ada, jadi kamera hanya boleh bergerak sedikit.
- Adegan bungkusan, bara, dan bumbu adalah ilustrasi. Pakai hanya kalau sesuai cara masak penjual.
- Foto contoh tidak disimpan di repo, jadi `PHOTO` wajib diisi.
- Bisa dipakai untuk pepes, nasi bakar, garang asem, atau nasi liwet dengan foto dan garis tepi masing-masing.

Berkas: `waktu.mjs` (jadwal gambar dan suara), `scene.js` (penggabung), `malam.js` (bungkusan dan bara), `rempah.js` (lorong bumbu), `foto.js` (hidangan, kamera, daun pembuka), `daun.js`, `asap.js` (uap), `post.js` (fokus lensa dan warna), `teks.js`, `sound.mjs` (musik bernuansa gamelan dan efek, disintesis sendiri).
Lisensi: huruf Shrikhand dan Gasoek One (OFL), Real-ESRGAN (BSD-3, `../model/`), Depth Anything V2 Small (Apache-2.0, diunduh saat pertama dipakai).
