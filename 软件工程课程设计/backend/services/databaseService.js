const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname, '..', '..');
const envFilePaths = [
    path.join(projectRoot, '.env'),
    path.join(projectRoot, 'config', '.env')
];

function loadEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    const envContent = fs.readFileSync(filePath, 'utf8');
    envContent.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const separatorIndex = trimmed.indexOf('=');
        if (separatorIndex === -1) return;
        const key = trimmed.slice(0, separatorIndex).trim();
        const value = trimmed.slice(separatorIndex + 1).trim();
        if (key && process.env[key] === undefined) {
            process.env[key] = value;
        }
    });
}

envFilePaths.forEach(loadEnvFile);

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'university_mental_health_system',
    charset: process.env.DB_CHARSET || 'utf8mb4',
    connectionLimit: 10,
    waitForConnections: true,
    queueLimit: 0,
    dateStrings: true
});

module.exports = {
    pool,
    /**
     * 执行SQL查询
     * @param {string} sql - SQL语句
     * @param {Array} params - 参数数组
     * @returns {Promise<Array>} 查询结果行
     */
    async execute(sql, params) {
        const [rows] = await pool.execute(sql, params);
        return rows;
    },
    /**
     * 获取数据库连接池
     */
    getPool() {
        return pool;
    }
};
