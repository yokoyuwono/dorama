# Template animasi: Jam 2 Siang (es kopi susu dalam gelas plastik)

Video tegak 1080x1920, 15 detik, 30 fps. Siang gerah, balok es menghantam meja, lalu es, kopi, dan susu masuk ke gelas satu per satu. Tidak memakai model video AI.

```bash
PHOTO=/jalur/foto.jpg node animations/render.mjs es-kopi kopi-susu.json kopi.mp4
```

Ganti isi: salin `kopi-susu.json`, lalu ubah teks, nama menu, dan harga. `words` berisi 3 kata: es, minuman yang dituang, susu.

Voice over (opsional, Gemini 3.8 Flash TTS di fal.ai), ditambahkan ke video yang sudah jadi tanpa render ulang:

```bash
FAL_KEY=... node animations/suara.mjs es-kopi kopi-susu.json kopi.mp4 kopi-suara.mp4
```

Naskah, suara, dan gaya bicara ada di `voice` pada berkas JSON. `at` = detik mulai, `max` = batas panjang baris. Hasil rekaman disimpan di `.cache/suara`, jadi mencampur ulang tidak kena biaya. `SUARA_ULANG=2,5` merekam ulang baris 2 dan 5.

Gelas bening tidak bisa dipotong dari foto karena latarnya ikut tembus. Jadi gelas dan minuman digambar ulang dalam 3D dari ukuran yang dibaca di foto (`../gelas.mjs`, semua di CPU):

- lebar atas dan bawah gelas, dan tinggi isinya;
- warna minuman dari atas ke bawah;
- logo hitam di gelas beserta letaknya (dipisah dari warna minuman, diperbesar dengan Real-ESRGAN). Tulisan yang sangat kecil di foto tetap tidak terbaca.

Batas saat ini:

- Foto contoh tidak disimpan di repo, jadi `PHOTO` wajib diisi. Foto terbaik: satu gelas utuh dari depan, logo menghadap kamera.
- Logo harus lebih gelap dari minumannya.
- Warna akhir mengikuti foto, tetapi cairan yang dituang masih warna kopi. Matcha, thai tea, dan lainnya perlu pilihan warna tambahan.

Berkas: `scene.js` (adegan, kamera, waktu), `bahan.js` (es, minuman, plastik, awan susu), `huruf.js` (huruf 3D dan pecahannya), `fisika.js` (es jatuh ke gelas), `sound.mjs` (efek dan musik lo-fi buatan sendiri).
Lisensi: huruf Gasoek One (OFL), Real-ESRGAN (BSD-3, `../model/`), U²-Net (Apache-2.0, diunduh saat pertama dipakai).
