<?php
require_once __DIR__ . '/../../config/database.php';

class Pengembalian {
    private PDO $db;
    public function __construct() { $this->db = (new Database())->connect(); }

    public function ajukan(int $idUser, int $idDetail): int {
        $this->db->beginTransaction();
        try {
            $q = $this->db->prepare(
                "SELECT d.ID_DETAIL, d.DETAIL_STATUS
                 FROM detail_peminjaman d
                 JOIN peminjaman p ON p.ID_PEMINJAMAN = d.ID_PEMINJAMAN
                 WHERE d.ID_DETAIL = ? AND p.ID_USER = ? FOR UPDATE"
            );
            $q->execute([$idDetail, $idUser]);
            $detail = $q->fetch();
            if (!$detail) throw new RuntimeException('Data peminjaman tidak ditemukan.');
            if ($detail['DETAIL_STATUS'] === 'dikembalikan') {
            throw new RuntimeException('Buku sudah dikembalikan.');
            }

            if ($detail['DETAIL_STATUS'] !== 'dipinjam') {
            throw new RuntimeException('Peminjaman belum aktif atau sedang dalam proses pengembalian.');
            }

            $cek = $this->db->prepare('SELECT ID_PENGEMBALIAN, STATUS_PENGEMBALIAN FROM pengembalian WHERE ID_DETAIL = ?');
            $cek->execute([$idDetail]);
            $existing = $cek->fetch();
            if ($existing) throw new RuntimeException('Permintaan pengembalian untuk buku ini sudah pernah dibuat.');

            $insert = $this->db->prepare(
                "INSERT INTO pengembalian (ID_DETAIL, TANGGAL_KEMBALI, TANGGAL_AJUKAN, STATUS_PENGEMBALIAN)
                 VALUES (?, NULL, CURDATE(), 'Menunggu Konfirmasi')"
            );
            $insert->execute([$idDetail]);
            $id = (int)$this->db->lastInsertId();
            $this->db->prepare("UPDATE detail_peminjaman SET DETAIL_STATUS = 'Menunggu Konfirmasi' WHERE ID_DETAIL = ?")
                     ->execute([$idDetail]);
            $this->db->commit();
            return $id;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function daftarAnggota(int $idUser): array {
        $q = $this->db->prepare(
            "SELECT pg.ID_PENGEMBALIAN, pg.STATUS_PENGEMBALIAN, pg.TANGGAL_AJUKAN, pg.TANGGAL_KEMBALI,
                    d.ID_DETAIL, d.ID_PEMINJAMAN, d.TANGGAL_JATUH_TEMPO, d.DETAIL_STATUS, b.JUDUL_BUKU
             FROM pengembalian pg
             JOIN detail_peminjaman d ON d.ID_DETAIL = pg.ID_DETAIL
             JOIN peminjaman p ON p.ID_PEMINJAMAN = d.ID_PEMINJAMAN
             JOIN buku b ON b.ID_BUKU = d.ID_BUKU
             WHERE p.ID_USER = ? ORDER BY pg.ID_PENGEMBALIAN DESC"
        );
        $q->execute([$idUser]);
        return $q->fetchAll();
    }

    public function daftarMenunggu(): array {
        return $this->db->query(
            "SELECT pg.ID_PENGEMBALIAN, pg.TANGGAL_AJUKAN, pg.STATUS_PENGEMBALIAN,
                    d.ID_DETAIL, d.ID_PEMINJAMAN, d.TANGGAL_JATUH_TEMPO,
                    u.NAMA_USER, u.EMAIL_USER, b.JUDUL_BUKU
             FROM pengembalian pg
             JOIN detail_peminjaman d ON d.ID_DETAIL = pg.ID_DETAIL
             JOIN peminjaman p ON p.ID_PEMINJAMAN = d.ID_PEMINJAMAN
             JOIN user u ON u.ID_USER = p.ID_USER
             JOIN buku b ON b.ID_BUKU = d.ID_BUKU
             WHERE pg.STATUS_PENGEMBALIAN = 'Menunggu Konfirmasi'
             ORDER BY pg.TANGGAL_AJUKAN ASC, pg.ID_PENGEMBALIAN ASC"
        )->fetchAll();
    }

    public function konfirmasi(int $idPengembalian): void {
        $this->db->beginTransaction();
        try {
            $q = $this->db->prepare(
                "SELECT pg.ID_PENGEMBALIAN, pg.STATUS_PENGEMBALIAN, d.ID_DETAIL, d.ID_PEMINJAMAN,
                        d.ID_BUKU, d.DETAIL_STATUS
                 FROM pengembalian pg
                 JOIN detail_peminjaman d ON d.ID_DETAIL = pg.ID_DETAIL
                 WHERE pg.ID_PENGEMBALIAN = ? FOR UPDATE"
            );
            $q->execute([$idPengembalian]);
            $row = $q->fetch();
            if (!$row) throw new RuntimeException('Permintaan pengembalian tidak ditemukan.');
            if ($row['STATUS_PENGEMBALIAN'] !== 'Menunggu Konfirmasi') throw new RuntimeException('Permintaan ini sudah diproses.');

            $this->db->prepare("UPDATE pengembalian SET STATUS_PENGEMBALIAN = 'Dikembalikan', TANGGAL_KEMBALI = CURDATE() WHERE ID_PENGEMBALIAN = ?")
                     ->execute([$idPengembalian]);
            $this->db->prepare("UPDATE detail_peminjaman SET DETAIL_STATUS = 'Dikembalikan' WHERE ID_DETAIL = ?")
                     ->execute([$row['ID_DETAIL']]);
            $this->db->prepare('UPDATE buku SET STOK_BUKU = STOK_BUKU + 1 WHERE ID_BUKU = ?')
                     ->execute([$row['ID_BUKU']]);

            $cek = $this->db->prepare("SELECT COUNT(*) FROM detail_peminjaman WHERE ID_PEMINJAMAN = ? AND DETAIL_STATUS <> 'Dikembalikan'");
            $cek->execute([$row['ID_PEMINJAMAN']]);
            if ((int)$cek->fetchColumn() === 0) {
                $this->db->prepare("UPDATE peminjaman SET STATUS_PEMINJAMAN = 'Dikembalikan' WHERE ID_PEMINJAMAN = ?")
                         ->execute([$row['ID_PEMINJAMAN']]);
            }
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }
}
