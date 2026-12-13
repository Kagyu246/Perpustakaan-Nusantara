
<?php
class Database {
    private string $host;
    private string $dbName;
    private string $username;
    private string $password;
    private string $port;

    public function __construct() {
        $this->host = getenv('MYSQLHOST') ?: 'localhost';
        $this->dbName = getenv('MYSQLDATABASE') ?: 'perpustakaan_nusantara';
        $this->username = getenv('MYSQLUSER') ?: 'root';
        $this->password = getenv('MYSQLPASSWORD') ?: '';
        $this->port = getenv('MYSQLPORT') ?: '3306';
    }

    public function connect(): PDO {
        $dsn = "mysql:host={$this->host};port={$this->port};dbname={$this->dbName};charset=utf8mb4";

        return new PDO($dsn, $this->username, $this->password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]);
    }
}
