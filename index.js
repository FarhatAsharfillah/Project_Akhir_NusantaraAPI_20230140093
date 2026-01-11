const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const app = express();
const port = 3000;

// Fungsi untuk mengacak huruf/angka buat API Key
function generateApiKey(length) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return 'idn_' + result; // Contoh hasil: idn_xY7z99...
}

app.use(cors());
app.use(express.json());
app.use(express.static('public'));
// --- AREA OTENTIKASI (LOGIN & REGISTER) ---
// Endpoint ini TIDAK dikasih middleware 'cekApiKey' karena ini buat publik

// 1. FITUR REGISTER
app.post('/auth/register', (req, res) => {
    const { username, password } = req.body; // Ambil data dari inputan user

    // Generate API Key baru otomatis
    const newApiKey = generateApiKey(20);

    // Masukkan ke Database
    const query = 'INSERT INTO users (username, password, api_key) VALUES (?, ?, ?)';
    
    db.query(query, [username, password, newApiKey], (err, results) => {
        if (err) {
            console.error('Error register:', err);
            // Biasanya error karena username sudah ada (Duplicate entry)
            if(err.code === 'ER_DUP_ENTRY') {
                res.status(400).json({ message: 'Username sudah dipakai orang lain!' });
            } else {
                res.status(500).json({ message: 'Gagal mendaftar.' });
            }
        } else {
            res.json({
                message: 'Pendaftaran berhasil!',
                data: {
                    username: username,
                    api_key: newApiKey // Kasih lihat kuncinya
                }
            });
        }
    });
});

// 2. FITUR LOGIN
app.post('/auth/login', (req, res) => {
    const { username, password } = req.body;

    // Cek apakah ada user dengan username & password tersebut?
    const query = 'SELECT * FROM users WHERE username = ? AND password = ?';

    db.query(query, [username, password], (err, results) => {
        if (err) {
            res.status(500).send('Error server login');
        } else {
            if (results.length > 0) {
                // Login Sukses
                const user = results[0];
                res.json({
                    message: 'Login berhasil!',
                    api_key: user.api_key,   // Kirim balik kuncinya biar disimpan user
                    hit_count: user.hit_count // Kasih tau udah berapa kali pakai
                });
            } else {
                // Login Gagal
                res.status(401).json({ message: 'Username atau Password salah!' });
            }
        }
    });
});

// 3. FITUR UPDATE PROFILE (Ganti Username/Password)
// Method PUT digunakan untuk update data
app.put('/auth/update', (req, res) => {
    // Kita butuh API Key lama untuk tahu siapa yang mau diupdate
    // Dan butuh data baru (username/password baru)
    const { api_key, new_username, new_password } = req.body;

    // Cek dulu, datanya lengkap gak?
    if (!api_key || !new_username || !new_password) {
        return res.status(400).json({ message: 'Data tidak lengkap!' });
    }

    // Query Update SQL
    const query = 'UPDATE users SET username = ?, password = ? WHERE api_key = ?';

    db.query(query, [new_username, new_password, api_key], (err, results) => {
        if (err) {
            console.error('Error update:', err);
            res.status(500).send('Gagal update data');
        } else {
            // Cek apakah ada baris yang berubah?
            if (results.affectedRows > 0) {
                res.json({ message: 'Profil berhasil diperbarui!' });
            } else {
                res.status(404).json({ message: 'API Key salah atau user tidak ditemukan.' });
            }
        }
    });
});

// 4. FITUR DELETE ACCOUNT (Hapus Akun)
// Method DELETE digunakan untuk menghapus data
app.delete('/auth/delete', (req, res) => {
    const { api_key } = req.body;

    const query = 'DELETE FROM users WHERE api_key = ?';

    db.query(query, [api_key], (err, results) => {
        if (err) {
            console.error('Error delete:', err);
            res.status(500).send('Gagal menghapus akun');
        } else {
            if (results.affectedRows > 0) {
                res.json({ message: 'Akun berhasil dihapus. Dadah!' });
            } else {
                res.status(404).json({ message: 'User tidak ditemukan.' });
            }
        }
    });
});

// --- MIDDLEWARE (SATPAM) ---
// Fungsi ini akan dijalankan SEBELUM masuk ke menu/endpoint manapun
const cekApiKey = (req, res, next) => {
    // 1. Cari kunci di header atau di parameter URL
    const apiKey = req.query.api_key; 

    // 2. Kalau gak bawa kunci, tolak!
    if (!apiKey) {
        return res.status(401).json({
            status: 'error',
            message: 'Mana kuncinya? Masukkan parameter ?api_key=...'
        });
    }

    // 3. Cek ke Database: Apakah kunci ini ada yang punya?
    const query = 'SELECT * FROM users WHERE api_key = ?';
    db.query(query, [apiKey], (err, results) => {
        if (err) {
            return res.status(500).send('Server Error saat cek key');
        }

        // Kalau kunci tidak ditemukan di database
        if (results.length === 0) {
            return res.status(403).json({
                status: 'error',
                message: 'API Key tidak valid! Silakan daftar dulu.'
            });
        }

        // 4. Kalau kunci benar, kita catat/update hit count (Opsi Tambahan buat Gaya)
        // "Oh, si user ini nembak lagi. Tambahin angkanya."
        const updateHit = 'UPDATE users SET hit_count = hit_count + 1 WHERE api_key = ?';
        db.query(updateHit, [apiKey]);

        // Lolos! Silakan lanjut ke endpoint berikutnya
        next(); 
    });
};

// 1. Konfigurasi Koneksi ke Database
// Sesuaikan nama database dengan yang kamu buat tadi di phpMyAdmin
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',      // Default user XAMPP biasanya 'root'
    password: '',      // Default password XAMPP biasanya kosong
    database: 'db_wilayah_indonesia' // GANTI INI sesuai nama DB kamu
});

// 2. Cek apakah koneksi berhasil?
db.connect((err) => {
    if (err) {
        console.error('Gawat! Gagal konek ke database:', err);
    } else {
        console.log('Terhubung ke database MySQL.');
    }
});

// 3. Rute Halaman Utama (Cuma buat ngecek server nyala)
app.get('/', (req, res) => {
    res.send('Halo! Server API Wilayah Indonesia sudah jalan.');
});

// MENU 1: Ambil Semua Data Provinsi
app.get('/api/provinces', cekApiKey, (req, res) => {
    // Logika: Ambil yang panjang kodenya cuma 2 digit (misal: '11', '32')
    const query = 'SELECT * FROM wilayah WHERE CHAR_LENGTH(kode) = 2 ORDER BY nama ASC'; 

    db.query(query, (err, results) => {
        if (err) {
            console.error('Error ambil data:', err);
            res.status(500).send('Ups, ada masalah di server.'); 
        } else {
            res.json({
                message: 'Berhasil mengambil data provinsi',
                total_data: results.length,
                data: results
            });
        }
    });
});

// MENU 2: Ambil Kabupaten berdasarkan ID Provinsi
app.get('/api/regencies/:province_id', cekApiKey, (req, res) => {
    // 1. Tangkap dulu ID-nya
    const provId = req.params.province_id; 
    
    // 2. Definisi Wildcard (INI HARUS DI ATAS console.log)
    const wildcard = provId + '.%'; 

    // 3. Debugging (Baru bisa jalan kalau wildcard sudah didefinisikan di atas)
    console.log("Mencari Provinsi ID:", provId);
    console.log("Pattern Wildcard:", wildcard);

    // 4. QUERY YANG DIPERBAIKI (OPSI PALING AMAN)
    // Logika: Cari yang depannya '11.' DAN TIDAK mengandung titik kedua (%.%.%)
    // Kalau ada 2 titik (contoh 11.01.01) berarti itu kecamatan, jadi kita buang.
    const query = 'SELECT * FROM wilayah WHERE kode LIKE ? AND kode NOT LIKE "%.%.%" ORDER BY nama ASC';

    db.query(query, [wildcard], (err, results) => {
        if (err) {
            console.error('Error sql:', err); 
            res.status(500).send('Server error');
        } else {
            // Kita print juga hasilnya di terminal biar kelihatan dapet berapa data
            console.log(`Ditemukan ${results.length} data.`);
            
            if (results.length === 0) {
                res.status(404).json({ message: 'Data tidak ditemukan.' });
            } else {
                res.json({
                    message: `Berhasil ambil data kabupaten untuk provinsi kode ${provId}`,
                    total_data: results.length,
                    data: results
                });
            }
        }
    });
});

// MENU 3: Ambil Kecamatan berdasarkan ID Kabupaten
// Contoh call: /api/districts/11.01
app.get('/api/districts/:regency_id', cekApiKey, (req, res) => {
    const regencyId = req.params.regency_id; 
    const wildcard = regencyId + '.%'; 

    // Logika: Cari yang depannya '11.01.' 
    // DAN TIDAK mengandung 3 titik (biar Desa tidak ikut)
    const query = 'SELECT * FROM wilayah WHERE kode LIKE ? AND kode NOT LIKE "%.%.%.%" ORDER BY nama ASC';

    db.query(query, [wildcard], (err, results) => {
        if (err) {
            console.error('Error sql:', err); 
            res.status(500).send('Server error');
        } else {
            if (results.length === 0) {
                res.status(404).json({ message: 'Data tidak ditemukan.' });
            } else {
                res.json({
                    message: `Berhasil ambil data kecamatan untuk kabupaten kode ${regencyId}`,
                    total_data: results.length,
                    data: results
                });
            }
        }
    });
});

// MENU 4: Ambil Desa/Kelurahan berdasarkan ID Kecamatan
// Contoh call: /api/villages/11.01.01
app.get('/api/villages/:district_id', cekApiKey, (req, res) => {
    const districtId = req.params.district_id; 
    const wildcard = districtId + '.%'; 

    // Logika: Cari yang depannya '11.01.01.'
    // Karena Desa adalah level terakhir, kita tidak perlu filter "NOT LIKE" lagi.
    const query = 'SELECT * FROM wilayah WHERE kode LIKE ? ORDER BY nama ASC';

    db.query(query, [wildcard], (err, results) => {
        if (err) {
            console.error('Error sql:', err); 
            res.status(500).send('Server error');
        } else {
            if (results.length === 0) {
                res.status(404).json({ message: 'Data tidak ditemukan.' });
            } else {
                res.json({
                    message: `Berhasil ambil data desa untuk kecamatan kode ${districtId}`,
                    total_data: results.length,
                    data: results
                });
            }
        }
    });
});

// 4. Nyalakan Server
app.listen(port, () => {
    console.log(`Server sedang berjalan di http://localhost:${port}`);
});