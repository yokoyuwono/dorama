# Template animasi: Promo harga coret (gaya spanduk warung)

Video tegak 1080x1920, 15 detik, 30 fps, dengan musik koplo buatan sendiri. Tidak memakai model video AI.

```bash
node animations/render.mjs promo-spanduk keripik.json promo.mp4
```

Ganti isi: salin `keripik.json`, lalu ubah foto, nama, harga, 3 manfaat, dan ajakan.

- `motif` / `toss`: `chip`, `cabai`, `daun`, `biji`, `gula`, `susu`, `pisang` (digambar di `art.js`).
- `product`: gambar yang sudah bersih (PNG tanpa latar, atau latar terang polos).
- `photo`: foto HP penjual apa adanya. Latarnya dihapus otomatis (`../potong.mjs`, model U²-Net di CPU, diunduh sekali ±176 MB), lalu diberi garis stiker. Bila bagian bawahnya terpotong, besek ditambahkan. Foto `pisang.json` tidak ikut disimpan di repo; pakai `PHOTO=/jalur/foto.jpg` untuk menggantinya.
- `WORKERS=1` untuk server dengan RAM kecil; standarnya sampai 4 proses paralel.
- `oldPrice` harus harga yang pernah benar-benar dipakai.

Berkas: `scene.js` (adegan 3D dan waktu), `art.js` (huruf dan gambar), `sound.mjs` (musik dan efek), `../render.mjs` (ke MP4).
Butuh Playwright + Chromium dan ffmpeg. Huruf: Titan One (OFL, lihat `titan-one.LICENSE.txt`).
