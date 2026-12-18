# Uji model video (fal.ai)

Membandingkan model video untuk iklan KilatAds secara buta: render matriks varian, upscale ke 1080x1920, nilai di HP, lalu rangkum.

1. Isi `FAL_KEY` di `.env.local` dan top-up saldo fal ±$30.
2. `docker compose run --rm modeltest check`: cocokkan endpoint & parameter dengan skema fal (gratis).
3. `docker compose run --rm modeltest plan`: daftar render dan perkiraan biaya (gratis).
4. `docker compose run --rm modeltest run --only C --products serum`: uji coba kecil (±$2).
5. `docker compose run --rm modeltest run`: render semuanya. Bisa diulang; klip yang sukses tidak dibayar dua kali. Berhenti sendiri di batas `budgetUsd`.
6. `docker compose run --rm --service-ports modeltest review`: buka `http://<IP-PC>:4321` di HP (WiFi yang sama). Tiap penilai menekan **Simpan**.
7. `docker compose run --rm modeltest report`: tabel skor per varian di `model-test-output/uji-1/laporan.md`.

Varian, prompt dan produk diatur di `config.json`. Kunci kode klip → model ada di `model-test-output/<run>/key.json` (jangan dibuka sebelum menilai).
Tanpa Docker: `npm run model-test -- <perintah>`.
