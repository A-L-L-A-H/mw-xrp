# XRP — Panduan Operator

> Bagian dari panduan operator XRP. Halaman ini adalah pintu masuknya; setiap
> halaman lain berdiri sendiri dan bisa dibaca terpisah.

XRP adalah sistem ERP dan CRM untuk perusahaan yang bekerja dalam bahasa
Indonesia. Di dalamnya ada pencatatan keuangan, penjualan, pembelian,
persediaan, produksi, proyek, SDM dan pelanggan — semuanya dalam satu
server, dengan satu tempat masuk.

Antarmukanya berbahasa Indonesia sepenuhnya: menu, kolom, tombol dan
pengaturannya. Kalau Anda bisa berbahasa Indonesia, Anda bisa memakai
XRP tanpa diberi penjelasan lebih dulu.

## Untuk siapa

Panduan ini ditulis untuk orang yang memakai XRP setiap hari: yang mencatat
faktur, yang memeriksa stok, yang-follow up pelanggan, yang menyusun laporan
pada akhir bulan. Bukan untuk orang yang membangunnya.

Kalau Anda ingin tahu cara kerja di balik layar — cara server dijalankan,
apa itu design token, cara menambahkan modul baru — itu ada di dokumentasi
pengembang di folder `docs/` satu level di atas folder ini.

## Cara masuk

1. Buka alamat server di browser:

   ```
   http://163.61.134.104:8069
   ```

2. Anda akan sampai di halaman masuk di `/web/login`. Isi email dan kata
   sandi Anda, lalu tekan tombol masuk.
3. Setelah masuk, Anda langsung melihat dasbor.

Kalau halaman tidak terbuka, periksa dulu apakah jaringan Anda bisa
menyentuh port 8069. Halaman masuknya ada di:

```
http://163.61.134.104:8069/web/login
```

## Bahasa, tanggal, dan angka

Seluruh data Anda mengikuti pengaturan Indonesia. Ini berarti:

| Yang | Format |
|---|---|
| Bahasa antarmuka | Indonesia |
| Zona waktu | `Asia/Jakarta` (WIB) |
| Tanggal | hari dulu: `18/12/2026` |
| Pemisah desimal | koma (`,`) |
| Pemisah ribuan | titik (`.`) |
| Mata uang | Rupiah Indonesia (`Rp`) |

Nominal uang ditulis seperti `Rp 19.980.000,00`. Kalau Anda melihat format
yang berbeda, berarti angka itu dibaca oleh kolom yang bukan kolom uang.

## Warna dan tata letak

Warna merek XRP adalah hijau-teal tua `#0e7c66`, dan tulisan XRP memakai
huruf Rubik. Warna dan jarak antar-elemen ditetapkan sekali di satu tempat
lalu dibaca oleh semua layar. Itulah sebabnya layar yang tidak pernah Anda
sentuh tetap seragam dengan layar yang sering Anda pakai.

Baris tabel sengaja rapat — 32 piksel per baris, bukan 40. Di layar yang
besar, ini muat sekitar seperempat baris lebih banyak.

## Isi layar

| Bagian layar | Letaknya | Untuk apa |
|---|---|---|
| Bilah atas (navbar) | paling atas | Logo XRP, nama aplikasi yang sedang terbuka, jam, tombol mode gelap, tombol pasang aplikasi, menu pengguna |
| Menu aplikasi | kiri atas | Daftar aplikasi: Penjualan, Akuntansi, Stok, Proyek, Kontak, dan lainnya |
| Panel kontrol | di atas tabel | Nama layar, kotak pencarian di layar itu, filter, tombol aksi |
| Tabel | bagian tengah | Daftar baris. Baris yang dipilih diberi centang di kolom paling kiri |
| Bilah pesan (toast) | kanan bawah di komputer, bawah di ponsel | Konfirmasi singkat bahwa sesuatu terjadi, dan tombol untuk membatalkan bila bisa |

## Yang baru di atas aplikasi

Dışamping aplikasi ERP-nya, XRP punya lapisan antarmuka sendiri. Enam hal
ini yang paling sering dipakai:

| Fitur | Cara membukanya | Pelajari di |
|---|---|---|
| Palet perintah | `Ctrl` + `K` | [menggunakan-palette.md](menggunakan-palette.md) |
| Pintasan keyboard | tekan `?` | [pintasan-keyboard.md](pintasan-keyboard.md) |
| Mode gelap | tombol bulan-matahari di bilah atas | [mode-gelap.md](mode-gelap.md) |
| Aksi massal | centang beberapa baris di tabel | [menggunakan-bulk.md](menggunakan-bulk.md) |
| Pencarian global & buat cepat | `Ctrl` + `K`, lalu ketik | [mencari-dan-membuat.md](mencari-dan-membuat.md) |
| Aplikasi yang bisa dipasang | tombol unduh di bilah atas | [aplikasi-seluler.md](aplikasi-seluler.md) |

## Dua hal yang perlu diketahui sejak awal

### Perubahan Anda langsung terlihat

Ketika Anda mengubah sebuah kolom, nilai baru langsung muncul di layar
sebelum server sempat menjawab. Kalau server menolak perubahan itu, nilainya
dikembalikan ke keadaan semula dengan sendirinya. Jadi Anda melihat kerja
Anda sendiri seketika, bukan menunggu.

### Pesan di pojok kanan bawah bukan hiasan

Setiap kali sesuatu terjadi, muncul pesan singkat di pojok kanan bawah
(computer) atau di bawah (ponsel). Kalau aksinya bisa dibatalkan, pesan itu
juga menyediakan tombol **Undo** untuk membatalkannya. Arsip yang tidak
dibatalkan memang hilang.

## Peta dokumen lain

| Dokumen | Isinya |
|---|---|
| [menggunakan-palette.md](menggunakan-palette.md) | Palet perintah: cara membuka, apa yang dicari, cara memilih |
| [pintasan-keyboard.md](pintasan-keyboard.md) | Semua pintasan dan chord, dan cara melihat daftarnya di dalam aplikasi |
| [mode-gelap.md](mode-gelap.md) | Mode gelap: cara menyalakan, cara mematikan, kenapa mengikuti sistem operasi |
| [menggunakan-bulk.md](menggunakan-bulk.md) | Aksi massal: memilih baris, bilah melayang, menjalankan dan membatalkan aksi |
| [mencari-dan-membuat.md](mencari-dan-membuat.md) | Pencarian global dan buat cepat |
| [aplikasi-seluler.md](aplikasi-seluler.md) | Memasang XRP di ponsel atau tablet |

## Data di server ini

| | |
|---|---|
| Modul terpasang | 59 modul aplikasi, ditambah lapisan antarmuka XRP sendiri — sedikit di atas 60 |
| Akun | 115 |
| Faktur contoh | `INV/2026/00001` — Rp 19.980.000,00 |

Faktur contoh itu terdiri dari Rp 18.000.000,00 sebelum pajak dan Rp
1.980.000,00 pajak 11%.

## Kalau ada yang tidak beres

| Gejala | Yang bisa dicoba |
|---|---|
| Halaman masuk tidak terbuka | Periksa jaringan dan port 8069, lalu coba `/web/login` |
| Lupa kata sandi | Gunakan tautan **Reset Password** di halaman masuk |
| Palet perintah tidak terbuka | Anda mungkin sedang mengetik di dalam kolom — tekan `Esc` dulu, lalu coba lagi |
| Mode gelap tidak berubah | Muat ulang halaman; pilihan disimpan per pengguna |
| Aplikasi tidak bisa dipasang | Periksa apakah peramban Anda mendukung pemasangan aplikasi web |
