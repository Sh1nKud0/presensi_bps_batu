# Alur peserta web

Navigasi peserta mengikuti referensi Android: Beranda, Presensi, Riwayat, Profil. Desktop memakai sidebar; browser HP memakai navigasi bawah. Halaman Pengajuan, riwayat keputusan, dan bukti tetap dapat dibuka melalui Profil. Profil admin tetap terpisah.

## Presensi

Tombol Beranda hanya membuka halaman Presensi. Saat halaman dibuka, browser meminta lokasi dan menampilkan peta Leaflet 1.9.4 dengan OpenStreetMap, radius kantor, titik perangkat, serta akurasi sebenarnya. Tombol Kirim aktif setelah lokasi segar memenuhi radius dan akurasi pada domain.js serta backend mengizinkan tindakan. Pembukaan peta, pembacaan GPS, dan tombol Perbarui tidak mengirim catatan presensi. POST dilakukan saat pengguna menekan Kirim, dengan pembacaan GPS baru; backend tetap memvalidasi.

Lokasi dibatalkan saat pindah halaman. Penolakan izin membersihkan pembacaan sebelumnya. Peta dibersihkan saat keluar halaman; pembaruan status tidak membuat ulang peta. Lokasi diperbarui selama halaman aktif agar tidak kedaluwarsa. Tidak ada koordinat yang diganti atau akurasi yang direkayasa.

## Profil dan kalender

Profil menampilkan statistik API /me/statistics: Hadir adalah jumlah hari yang memiliki jam masuk, Izin/Sakit adalah jumlah pengajuan disetujui (bukan jumlah hari). Edit profil dan kata sandi memakai endpoint serta validasi yang sudah ada. Mode gelap disimpan lokal pada browser, tanpa mengubah pengaturan Android.

Riwayat bulanan menggunakan data presensi, izin disetujui, dan hari libur PostgreSQL yang sama. Status kosong tidak otomatis menjadi alpha. Detail tanggal tersedia melalui dialog.

## Validasi

Tes domain dan GPS: node --test tests/presensi-attendance-state.test.mjs tests/presensi-attendance-calendar.test.mjs tests/presensi-location.test.mjs

Uji browser dengan fixture terisolasi: node tests/browser/presensi-flow.cjs. Memerlukan playwright/playwright-core; jika ada di lokasi lain, set PRESENSI_PLAYWRIGHT_MODULE ke modul tersebut. Fixture tidak terhubung ke database atau API produksi. Peta dasar memakai gambar fixture, sedangkan marker dan radius menggunakan Leaflet asli.

## Formulir pengajuan

Akses Izin/sakit dan Pengajuan saya tersedia di bagian atas Profil. Formulir memakai dua kolom pada desktop dan satu kolom pada HP, dengan footer kirim yang tetap dapat dijangkau. Daftar pengajuan memakai empat catatan per halaman; detail, alasan penolakan, dan bukti dibuka melalui dialog. Endpoint, validasi, dan otorisasi tetap sama.

Uji fixture layout: node tests/browser/request-visibility.cjs (PRESENSI_PLAYWRIGHT_MODULE opsional). Memeriksa viewport desktop 1366x768, formulir HP 390x844, pagination, unggahan bukti, dan tombol keputusan admin.

### Skala layar dan navigasi (3 November 2026)
- Acuan dibandingkan langsung dengan Android `origin/main` (69eb9aa), terutama AppText, GlassBottomNavigation, AttendanceMapCard, Riwayat, dan Profil.
- `responsive.css` dimuat setelah stylesheet lama dan hanya mengubah dashboard peserta. Browser HP memakai tinggi viewport dinamis: isi dapat bergulir pada ruangnya sendiri, sedangkan navigasi mendapat ruang terpisah sehingga tidak menutup tombol atau bagian terakhir halaman. Perpindahan halaman mengembalikan posisi isi ke atas.
- Judul HP 20 px, tanggal kalender 13 px, label navigasi 12 px dan ikon 23 px mengikuti ukuran logis Android. Tinggi kalender menyesuaikan ruang tersedia; pada layar sangat pendek dan halaman panjang seperti profil, isi tetap dapat digulir dengan semua tindakan dapat dijangkau.
- Kalender desktop menampilkan enam baris tanggal, legenda, empat ringkasan, dan tautan catatan dalam viewport laptop 1280x720 dan 1366x768. Peta serta tombol kirim terlihat pada layar HP mulai 320x720. Pengajuan tetap dapat dibuka dari Presensi dan Profil.
- Pemeriksaan geometri browser: `tests/browser/viewport-precision.cjs`; memakai API dan lokasi simulasi, tidak membuat presensi pada database bersama.


### Penyamaan visual dengan tangkapan layar Android
- Tema Android menetapkan fontFamily Inter, namun pubspec pada main tidak mendaftarkan berkas Inter. Karena fallback Android dapat berbeda menurut perangkat, kemiripan piksel antar-renderer tidak dijamin. Web kini menyertakan Inter variable secara lokal agar tidak bergantung pada font bawaan perangkat atau permintaan font pihak ketiga saat digunakan.
- Aset asli: https://github.com/rsms/inter (docs/font-files/InterVariable.woff2). Lisensi OFL disertakan sebagai public/presensi-assets/fonts/Inter-LICENSE.txt.
- Header HP hanya tampil di Beranda, dengan logo, judul lengkap, dan lonceng. Halaman lainnya diawali judulnya sendiri. Akun/keluar dan perbarui data tetap tersedia di Profil.
- Ikon masuk/pulang/jam dan sidik jari mengikuti makna ikon Android. Kontrol peta disatukan dalam satu panel (zoom, kantor, perangkat); peta memuat radius dan posisi perangkat saat mendapat lokasi pertama.
- Informasi GPS tambahan dan catatan jam berada dalam disclosure yang dapat dibuka. Status pemblokiran tetap terlihat di bawah tombol kirim. Pengajuan tetap tersedia di Presensi dan Profil.


### Tema bersama admin dan peserta
- Seluruh role menggunakan font Inter lokal, kartu, kontrol, dan warna aktif yang konsisten. Warna bar asli admin dipertahankan: gradient #098b75 ke #229d9e, termasuk navigasi aktif dan tombol utama peserta.
- Role admin memiliki class admin-dashboard untuk penyesuaian susunan tanpa mengubah kewenangan atau endpoint. Di HP, enam menu admin tersusun tiga kolom dan dua baris pada ruang navigasi terpisah. Lonceng dan menu akun admin tetap terlihat pada seluruh tab.
- Mode gelap dapat diubah melalui Profil untuk masing-masing role. Warna semantik status kehadiran, izin, keterlambatan, dan penolakan tetap mengikuti statusnya.
- Pemeriksaan tambahan: tests/browser/admin-theme.cjs mencakup enam halaman admin pada lima ukuran layar serta kesamaan warna bar antarrole.

### Rekap presensi dengan satu pemilih tabel
- Satu dropdown Lembar kerja di atas tabel memilih Ringkasan seluruh peserta atau detail harian per peserta. Tab, panah lembar, dan status lembar di bawah tabel dihapus untuk menghindari navigasi ganda.
- Pergantian tabel memakai data yang sudah dimuat tanpa API tambahan. Pilihan peserta dipertahankan pada pembaruan periode yang sama; pergantian bulan langsung kembali ke Ringkasan periode baru. Respons periode lama tidak menggantikan data terbaru.
- Header dan kolom pertama tetap terlihat saat isi tabel digulir. Unduh Excel mengekspor rekap bulanan lengkap dari API yang sama. Dropdown memakai kontrol keyboard bawaan browser dan terhubung ke area tabel melalui aria-controls.
- Pengujian tests/browser/report-workbook.cjs mencakup 40 peserta, ekspor periode, pilihan peserta setelah data berubah urutan, pergantian bulan, dan layout HP/desktop.


### Kembali ke Beranda setelah presensi
- Sesudah POST presensi masuk atau pulang berhasil, tab aktif langsung menjadi Beranda. Data hari ini dimuat ulang dari API agar jam masuk/pulang terbaru terlihat.
- Pesan berhasil tetap ditampilkan. Peta dan pencarian GPS dibersihkan melalui siklus perpindahan halaman yang sama. Jika validasi GPS atau penyimpanan gagal, pengguna tetap di Presensi dan melihat pesan kesalahan.
- Pengujian browser mencakup masuk dari desktop, pulang dari HP, jam terbaru di Beranda, navigasi aktif, pelepasan peta, dan kegagalan simpan tanpa perpindahan halaman.


### Pengajuan melalui Profil
- Tiga pintasan Izin/Sakit, Presensi Susulan, dan Pengajuan Saya di halaman Presensi dihapus. Halaman Presensi berfokus pada peta, lokasi, dan tombol masuk/pulang.
- Formulir izin/sakit dan susulan serta daftar pengajuan tetap tersedia pada Profil. Endpoint, data pengajuan, dan kewenangan persetujuan tidak diubah. Paket deploy berikutnya memuat revisi ini bersama alur kembali ke Beranda setelah presensi sukses.


### Penyederhanaan elemen dashboard (4 November 2026)
- Kotak pengingat belum presensi beserta dua tombol di Beranda dihapus. Tombol pintasan Izin/sakit dan Pengajuan saya pada judul Profil juga dihapus. Menu AKTIVITAS di Profil tetap menyediakan formulir serta daftar pengajuan.
- Tombol Perbarui di bar status atas dihapus dan teks status hanya menampilkan waktu pembaruan, tanpa keterangan sinkronisasi Android. Pembaruan GPS pada peta, pembaruan otomatis data, dan menu Perbarui data di Profil tetap tersedia.
- Jika pemuatan data gagal, tombol Coba lagi ditampilkan pada pesan kesalahan agar pengguna tetap dapat memulihkan halaman.
