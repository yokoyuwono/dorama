# Template animasi: Promo harga coret (gaya spanduk warung)

Video tegak 1080x1920, 15 detik, 30 fps, dengan musik koplo buatan sendiri. Tidak memakai model video AI.

```bash
node animations/promo-spanduk/render.mjs keripik.json promo.mp4
```

Ganti isi: salin `keripik.json`, lalu ubah foto, nama, harga, 3 manfaat, dan ajakan.

- `motif` / `toss`: `chip`, `cabai`, `daun`, `biji`, `gula`, `susu` (digambar di `art.js`).
- Foto: PNG tanpa latar paling aman. Latar terang polos dipotong otomatis.
- `WORKERS=1` untuk server dengan RAM kecil; standarnya sampai 4 proses paralel.
- `oldPrice` harus harga yang pernah benar-benar dipakai.

Berkas: `scene.js` (adegan 3D dan waktu), `art.js` (huruf dan gambar), `sound.mjs` (musik dan efek), `render.mjs` (ke MP4).
Butuh Playwright + Chromium dan ffmpeg. Huruf: Titan One (OFL, lihat `titan-one.LICENSE.txt`).
