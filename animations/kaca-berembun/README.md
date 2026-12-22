# Template animasi: Kaca Berembun (makanan berkuah)

Video tegak 1080x1920, 15 detik, 30 fps. Kaca berembun diusap, lalu kamera masuk ke warung malam. Tidak memakai model video AI.

```bash
PHOTO=/jalur/foto.jpg node animations/render.mjs kaca-berembun soto.json soto.mp4
```

Ganti isi: salin `soto.json`, lalu ubah teks, harga, nama warung, dan 3 isian.

- `items[].at`: letak isian di foto, `[x, y]` dari 0 sampai 1 (kiri atas = 0,0). Sebut hanya isian yang memang terlihat di foto.
- Foto contoh tidak disimpan di repo, jadi `PHOTO` wajib diisi.
- Foto terbaik: satu mangkuk utuh, dipotret miring dari depan, bibir mangkuk terlihat semua.

Cara foto menjadi 3D (`../foto3d.mjs`, semua di CPU):

1. Latar dihapus (U²-Net), kedalaman diperkirakan (Depth Anything V2 Small).
2. Badan mangkuk bundar dicocokkan dengan garis tepi di foto, lalu ditempeli foto aslinya.
3. Resolusi dinaikkan dengan Real-ESRGAN. Isi makanan tidak digambar ulang, tetapi tekstur halusnya dipertajam oleh AI.

Berkas: `scene.js` (adegan, kamera, waktu), `glass.js` (embun, tetes, tangan), `sound.mjs` (hujan, efek, musik keroncong buatan sendiri).
Lisensi: huruf Shrikhand dan Gochi Hand (OFL), Real-ESRGAN (BSD-3, `../model/`), Depth Anything V2 Small dan U²-Net (Apache-2.0, diunduh saat pertama dipakai).
