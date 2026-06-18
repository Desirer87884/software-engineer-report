const db = require('./databaseService');

/**
 * 获取用户的咨询记录（分页）
 */
async function getConsultRecords(userId, page = 1, limit = 7) {
    const offset = (page - 1) * limit;

    const countRows = await db.execute(
        'SELECT COUNT(*) as total FROM counseling_records WHERE user_id = ?',
        [userId]
    );
    const total = countRows[0].total;

    // 使用 query 方法（非 execute）来处理 LIMIT/OFFSET 参数
    const pool = db.getPool();
    const [rows] = await pool.query(
        `SELECT cr.*, d.doctor_name 
         FROM counseling_records cr 
         LEFT JOIN doctor d ON cr.doctor_id = d.doctor_id 
         WHERE cr.user_id = ? 
         ORDER BY cr.question_time DESC 
         LIMIT ? OFFSET ?`,
        [userId, Number(limit), Number(offset)]
    );

    return { success: true, records: rows, total };
}

/**
 * 获取用户的咨询统计信息
 */
async function getConsultStats(userId) {
    const countRows = await db.execute(
        'SELECT COUNT(*) as totalCount FROM counseling_records WHERE user_id = ?',
        [userId]
    );
    const totalCount = countRows[0].totalCount;

    const latestRows = await db.execute(
        `SELECT cr.*, d.doctor_name 
         FROM counseling_records cr 
         LEFT JOIN doctor d ON cr.doctor_id = d.doctor_id 
         WHERE cr.user_id = ? 
         ORDER BY cr.question_time DESC 
         LIMIT 1`,
        [userId]
    );

    let latestConsult = null;
    if (latestRows.length > 0) {
        const now = new Date();
        const consultDate = new Date(latestRows[0].question_time);
        const diffTime = Math.abs(now - consultDate);
        const daysAgo = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        latestConsult = {
            doctorName: latestRows[0].doctor_name || '未知',
            daysAgo: daysAgo
        };
    }

    return { success: true, totalCount, latestConsult };
}

module.exports = {
    getConsultRecords,
    getConsultStats
};
