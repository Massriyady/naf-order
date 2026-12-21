# NAF Order — CV NAF TRINERGI GROUP

Aplikasi untuk membuat dokumen order dengan format yang sama seperti file Excel **PENAGIHAN CV NAF TRINERGI GROUP**:

1. **Quotation** (penawaran harga)
2. **Invoice**
3. **Delivery Order**
4. **Berita Acara Serah Terima (BAST)**
5. **Kuitansi** (terbilang otomatis)

Data pelanggan dan barang cukup diisi sekali, lalu kelima dokumen terisi otomatis.
Aplikasi dibuka lewat alamat web (GitHub Pages), **wajib login admin**, dan datanya tersimpan di server
**Firebase** sehingga bisa dibuka dari laptop mana pun. Aplikasi juga bisa dipasang seperti program desktop.

## Fitur

- Login admin (email + password). Hanya akun yang terdaftar sebagai admin yang bisa membuka data.
- Data tersinkron antar-laptop secara langsung: perubahan di satu laptop langsung terlihat di laptop lain.
- Satu order menghasilkan 5 dokumen yang saling terhubung, dengan pratinjau langsung.
- Cetak atau simpan PDF (satu dokumen, semua yang bernomor, atau kelimanya). Di atas pratinjau ada pilihan **Kertas** (A4 bawaan, F4/Folio, Letter, Legal) dan **Tampilan** (*Muat 1 halaman* bawaan: dokumen diperkecil otomatis supaya pas 1 lembar; atau *Ukuran asli 100%*). Pilihan disimpan di laptop masing-masing.
- Ekspor **Excel 5 sheet** dengan tata letak seperti file asli (rumus jumlah, subtotal, PPN, total tetap aktif).
- Impor file Excel PENAGIHAN lama menjadi order.
- Nomor dokumen otomatis (format bisa diatur), peringatan bila nomor dipakai dua kali.
- Daftar order dengan status (Penawaran, Ditagih, Dikirim, Diserahkan, Lunas, Batal), total piutang dan jatuh tempo.
- Rekap semua order ke Excel.
- Catatan harga modal dan laba (tidak ikut dicetak).
- Backup dan pulihkan data (file `.json`).

## Login dan data

| | |
|---|---|
| Login | Firebase Authentication, metode Email/Password |
| Data | Cloud Firestore, lokasi `asia-southeast2` (Jakarta) |
| Proyek Firebase | `naf-order` (paket gratis Spark) |
| Yang boleh membuka data | akun yang UID-nya ada di koleksi `admins` |

- Centang **Ingat saya di komputer ini** saat login di laptop sendiri: login tersimpan dan salinan data
  disimpan di laptop, sehingga data terakhir tetap bisa dibuka saat internet putus. Perubahan dikirim
  otomatis begitu online lagi.
- Di komputer umum atau milik orang lain, **jangan** centang *Ingat saya*. Login dan data hilang saat browser ditutup.
- Status sinkron tampil di kiri bawah: *Tersinkron dengan server*, *Menyinkronkan…*, atau *Offline*.
- Hindari mengedit **order yang sama** di dua laptop pada saat bersamaan: simpanan terakhir yang dipakai.

## Mengaktifkan login (sekali saja)

Login aktif setelah konfigurasi Firebase ditempel di file `firebase-config.txt`:

1. Buka Firebase Console → proyek **NAF Order** → **Project settings** (ikon roda gigi) → bagian **Your apps** →
   aplikasi web **NAF Order Web** → klik ikon **salin** pada kotak kode konfigurasi.
2. Di GitHub, buka file `firebase-config.txt` → ikon pensil (**Edit**) → klik di baris kosong paling bawah → **Ctrl+V**.
3. Klik **Commit changes…** → **Commit changes**. Setelah 1–2 menit, alamat aplikasi menampilkan halaman login.

Aplikasi hanya mengambil nilai konfigurasi dari file itu. Teks lain diabaikan, dan salah tempel tidak membuat aplikasi
rusak: paling-paling login belum aktif, dengan pesan di halaman utama.

## Pertama kali dipakai

1. Buka alamat aplikasi, login dengan akun admin.
2. Buka **Pengaturan → Data & backup → Pulihkan dari backup**, pilih file `pengaturan-awal-naf.json`
   (diberikan terpisah, **tidak** ada di repository karena berisi nomor rekening dan nomor HP).
   Profil perusahaan dan data PIC langsung terisi untuk semua admin.
3. Jika perlu, impor file Excel PENAGIHAN lama lewat tombol **Impor Excel lama** di Daftar Order.

## Mengelola admin

Di aplikasi: **Pengaturan → Akun & admin**.

- **Tambah admin**: isi email dan password awal (minimal 8 karakter). Akun langsung dibuat dan menjadi admin.
  Berikan email dan password awal kepada orangnya, lalu minta ia menggantinya lewat **Ganti password**.
- Jika orangnya **sudah punya akun** tetapi melihat pesan *Belum punya akses*, minta ia mengirim
  **kode akses (UID)** yang tampil di layarnya, lalu tempel di bagian *Orangnya sudah punya akun login?*.
- **Cabut akses**: akun tidak bisa membuka data lagi. Akun loginnya tetap ada; hapus di
  Firebase Console → Authentication → Users bila perlu.
- **Lupa password**: klik *Lupa password?* di halaman login, link reset dikirim ke email.

Lewat Firebase Console (bila aplikasi tidak bisa dibuka sama sekali):

1. Authentication → Users → salin **User UID** akun yang ingin dijadikan admin.
2. Firestore Database → koleksi `admins` → **Add document**: *Document ID* = UID tersebut,
   field `role` (string) = `admin`.

## Keamanan

- Konfigurasi web Firebase (termasuk `apiKey`, di `firebase-config.txt`) **memang dipasang di aplikasi** dan boleh
  terlihat publik. Yang menjaga data adalah login dan **Aturan Firestore** di bawah ini.
- Saat menyimpan `firebase-config.txt`, GitHub bisa menampilkan peringatan *secret detected* (Google API Key), dan Google
  bisa mengirim email tentang API key yang terlihat publik. Untuk konfigurasi web Firebase hal ini wajar.
- Repository ini publik: kode, `kop.png`, dan logo bisa dilihat siapa pun. **Data order dan pengaturan tidak
  ada di repository**, hanya di Firestore dan hanya bisa dibaca admin.
- Pendaftaran akun baru di Firebase tidak bisa dimatikan pada paket gratis (perlu upgrade ke Identity Platform),
  tetapi akun yang tidak terdaftar di koleksi `admins` tidak bisa membaca atau mengubah data apa pun.

Aturan Firestore yang dipakai (Firestore Database → Rules):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() {
      return request.auth != null
        && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }
    match /admins/{uid} {
      allow read: if isAdmin() || (request.auth != null && request.auth.uid == uid);
      allow write: if isAdmin();
    }
    match /orders/{orderId} {
      allow read, write: if isAdmin();
    }
    match /app/{docId} {
      allow read, write: if isAdmin();
    }
  }
}
```

## Backup

Paket gratis Firebase **tidak membuat backup otomatis**. Unduh backup secara berkala lewat
**Pengaturan → Unduh backup (.json)** dan simpan di tempat aman (mis. Google Drive).
Aplikasi mengingatkan bila backup terakhir lebih dari 7 hari lalu.

Batas paket gratis (per hari: 50.000 baca, 20.000 tulis; penyimpanan 1 GB) jauh di atas kebutuhan pemakaian biasa.

## Memasang di GitHub Pages (tanpa terminal)

1. Masuk ke [github.com](https://github.com), klik **New repository**, beri nama `naf-order`, pilih **Public**, lalu **Create repository**.
2. Klik **uploading an existing file**, seret **semua file** aplikasi (semuanya berada di satu folder, tanpa subfolder),
   termasuk `.nojekyll`, lalu klik **Commit changes**.
3. Buka **Settings → Pages**: *Source* **Deploy from a branch**, *Branch* **main**, folder **/ (root)**, lalu **Save**.
4. Tunggu 1–2 menit. Alamat aplikasi tampil di halaman yang sama, misalnya `https://nama-akun.github.io/naf-order/`.
5. Tambahkan domain `nama-akun.github.io` di Firebase Console → Authentication → Settings → **Authorized domains**.
6. Tempel konfigurasi Firebase di `firebase-config.txt` (lihat **Mengaktifkan login**).

Selama `firebase-config.txt` belum berisi konfigurasi Firebase, aplikasi berjalan **tanpa login** dan data hanya
tersimpan di browser (mode lokal). Halaman utama menampilkan peringatan bila ini terjadi di alamat web.

## Memasang sebagai aplikasi desktop

1. Buka alamat aplikasi di **Google Chrome** atau **Microsoft Edge**.
2. Klik ikon **Instal** di ujung kanan kolom alamat, atau buka menu aplikasi: **Pengaturan → Instal di komputer ini**.
   - Chrome: menu ⋮ → *Cast, save, and share* → *Install page as app*.
   - Edge: menu … → *Apps* → *Install this site as an app*.
3. NAF Order muncul di Start Menu dan desktop, dan terbuka di jendela sendiri.

## Perbedaan dengan file Excel lama

| Bagian | Excel lama | Aplikasi |
|---|---|---|
| PPN | dihitung dari subtotal sebelum diskon | dihitung dari subtotal **setelah** diskon (hasil sama bila diskon 0%) |
| Label | COSTUMER, VALID UNTILL, Costumer Signature | CUSTOMER, VALID UNTIL, Customer Signature |
| Terbilang | "milyar" | "miliar" (sesuai KBBI) |
| Tanggal | rumus `TODAY()`, berubah setiap file dibuka | tanggal tetap, tersimpan per dokumen |

## Penomoran dokumen

Atur di **Pengaturan → Penomoran dokumen**. Kode yang bisa dipakai:

| Kode | Arti | Contoh |
|---|---|---|
| `{NO:4}` | nomor urut 4 digit | 0020 |
| `{NO}` | nomor urut tanpa nol di depan | 19 |
| `{BLN}` | bulan angka romawi | VI |
| `{BLN2}` | bulan 2 digit | 06 |
| `{THN}` / `{THN2}` | tahun 4 / 2 digit | 2026 / 26 |

Nomor berikutnya = nomor terbesar yang sudah dipakai + 1 (minimal sama dengan nomor awal).
Nomor awal bawaan melanjutkan file Excel: Quote **0020**, Invoice **007**, DO **006**, BAST **006**, Kuitansi **19**.
Sesuaikan bila sudah ada nomor yang lebih baru.

## Ekspor Excel

Fitur Excel memakai pustaka [ExcelJS](https://github.com/exceljs/exceljs) yang diunduh dari internet saat pertama kali dipakai.
Setelah itu pustaka tersimpan di komputer.

## Memperbarui aplikasi

1. Unggah file yang berubah ke repository (menimpa file lama).
2. Naikkan angka `VERSION` di `sw.js` dan `APP_VERSION` di `config.js` agar cache lama dibersihkan.
3. **Jangan menimpa `firebase-config.txt`**: versi di file ZIP belum berisi konfigurasi Firebase.

Saat online, aplikasi selalu memuat versi terbaru dari GitHub Pages.

## Struktur file

```
index.html             halaman aplikasi
manifest.webmanifest   data aplikasi desktop (nama, ikon)
sw.js                  cache file aplikasi (offline)
app.css                tampilan aplikasi
doc.css                tampilan dokumen dan cetak (A4/F4/Letter/Legal)
config.js              nilai bawaan (proyek Firebase, penomoran, teks)
firebase-config.txt    konfigurasi Firebase yang ditempel dari Firebase Console (berisi apiKey)
util.js                perhitungan, format angka/tanggal, terbilang
store.js               penyimpanan lokal (mode tanpa login) dan backup
cloud.js               login admin dan data di Firebase
docs.js                isi kelima dokumen
excel.js               ekspor/impor Excel
app.js                 logika aplikasi
kop.png                kop surat bawaan
logo-mark.png, favicon.png, icon-*.png   logo dan ikon
.nojekyll              agar GitHub Pages menyajikan file apa adanya
```
