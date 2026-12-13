<?php
require_once __DIR__ . '/../../config/database.php';

class Peminjaman {
    private PDO $db;
    public function __construct() { $this->db = (new Database())->connect(); }

    // Satu transaksi dapat berisi satu buku (sesuai contoh endpoint ini).
    public function create(int $idUser, int $idBuku): int {
        $this->db->beginTransaction();
        try {
            $cek = $this->db->prepare('SELECT STOK_BUKU FROM buku WHERE ID_BUKU = ? FOR UPDATE');
            $cek->execute([$idBuku]);
            $buku = $cek->fetch();

            if (!$buku || (int)$buku['STOK_BUKU'] < 1) {
                throw new RuntimeException('Buku tidak tersedia.');
            }

            $pinjam = $this->db->prepare(
                "INSERT INTO peminjaman (ID_USER, TANGGAL_PINJAM, STATUS_PEMINJAMAN)
                 VALUES (?, CURDATE(), 'aktif')"
            );
            $pinjam->execute([$idUser]);
            $idPeminjaman = (int)$this->db->lastInsertId();

            $detail = $this->db->prepare(
                "INSERT INTO detail_peminjaman
                 (ID_PEMINJAMAN, ID_BUKU, TANGGAL_JATUH_TEMPO, DETAIL_STATUS)
                 VALUES (?, ?, DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'dipinjam')"
            );
            $detail->execute([$idPeminjaman, $idBuku]);

            $updateStok = $this->db->prepare(
                'UPDATE buku SET STOK_BUKU = STOK_BUKU - 1 WHERE ID_BUKU = ?'
            );
            $updateStok->execute([$idBuku]);

            $this->db->commit();
            return $idPeminjaman;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function byUser(int $idUser): array {
        $sql = 'SELECT p.ID_PEMINJAMAN, p.TANGGAL_PINJAM, p.STATUS_PEMINJAMAN,
                       d.ID_DETAIL, d.TANGGAL_JATUH_TEMPO, d.DETAIL_STATUS,
                       b.JUDUL_BUKU
                FROM peminjaman p
                JOIN detail_peminjaman d ON d.ID_PEMINJAMAN = p.ID_PEMINJAMAN
                JOIN buku b ON b.ID_BUKU = d.ID_BUKU
                WHERE p.ID_USER = ?
                ORDER BY p.ID_PEMINJAMAN DESC';
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$idUser]);
        return $stmt->fetchAll();
    }
}
