const db = require('./databaseService');

/**
 * 获取所有医生列表
 */
async function getDoctors() {
    const rows = await db.execute('SELECT * FROM doctor');
    return { success: true, doctors: rows };
}

/**
 * 获取单个医生信息
 */
async function getDoctorById(doctorId) {
    const rows = await db.execute('SELECT * FROM doctor WHERE doctor_id = ?', [doctorId]);
    if (rows.length === 0) {
        return { success: false, message: '医生不存在' };
    }
    return { success: true, doctor: rows[0] };
}

/**
 * 更新医生信息
 */
async function updateDoctor(doctorId, doctorData) {
    const { doctor_name, sex, age, phone, specialized, money, work_year, department, introduction } = doctorData;
    await db.execute(
        `UPDATE doctor SET doctor_name=?, sex=?, age=?, phone=?, specialized=?, money=?, work_year=?, department=?, introduction=? WHERE doctor_id=?`,
        [doctor_name, sex, age, phone, specialized, money, work_year, department, introduction, doctorId]
    );
    return { success: true, message: '医生信息更新成功' };
}

/**
 * 获取医生今日预约
 */
async function getTodayAppointments(doctorId) {
    // 使用本地日期而非 UTC 日期，避免时区差异导致日期不匹配
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const today = `${year}-${month}-${day}`;
    const rows = await db.execute(
        `SELECT a.*, u.sname as patient_name, u.sex, u.age 
         FROM appointment a 
         LEFT JOIN user u ON a.user_id = u.user_id 
         WHERE a.doctor_id = ? AND DATE(a.appointment_time) = ? 
         ORDER BY a.appointment_time ASC`,
        [doctorId, today]
    );
    return { success: true, data: rows };
}

/**
 * 获取医生待处理预约
 */
async function getPendingAppointments(doctorId) {
    const rows = await db.execute(
        `SELECT a.*, u.sname as patient_name, u.sex, u.age 
         FROM appointment a 
         LEFT JOIN user u ON a.user_id = u.user_id 
         WHERE a.doctor_id = ? AND a.status = 'pending' 
         ORDER BY a.appointment_time ASC`,
        [doctorId]
    );
    return { success: true, data: rows };
}

/**
 * 更新预约状态（接受/拒绝）
 */
async function updateAppointmentStatus(appointmentId, status) {
    await db.execute(
        'UPDATE appointment SET status = ? WHERE id = ?',
        [status, appointmentId]
    );
    return { success: true, message: '预约状态已更新' };
}

/**
 * 获取医生所有预约
 */
async function getAllAppointments(doctorId) {
    const rows = await db.execute(
        `SELECT a.*, u.sname as patient_name, u.sex, u.age, u.phone as patient_phone
         FROM appointment a
         LEFT JOIN user u ON a.user_id = u.user_id
         WHERE a.doctor_id = ?
         ORDER BY a.appointment_time DESC`,
        [doctorId]
    );
    return { success: true, data: rows };
}

/**
 * 获取医生预约统计
 */
async function getAppointmentStats(doctorId) {
    const total = await db.execute('SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ?', [doctorId]);
    const today = await db.execute(
        "SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND DATE(appointment_time) = CURDATE()",
        [doctorId]
    );
    const pending = await db.execute(
        "SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND status = 'pending'",
        [doctorId]
    );
    const approved = await db.execute(
        "SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND status = 'approved'",
        [doctorId]
    );
    const completed = await db.execute(
        "SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND status = 'completed'",
        [doctorId]
    );
    const patientCount = await db.execute(
        'SELECT COUNT(DISTINCT user_id) as count FROM appointment WHERE doctor_id = ?',
        [doctorId]
    );
    // 咨询记录数（从 conversations + messages 表统计）
    const consultCount = await db.execute(
        'SELECT COUNT(DISTINCT patient_id) as count FROM conversations WHERE doctor_id = ?',
        [doctorId]
    );
    const totalMessages = await db.execute(
        `SELECT COUNT(*) as count FROM messages m
         JOIN conversations c ON m.conversation_id = c.conversation_id
         WHERE c.doctor_id = ?`,
        [doctorId]
    );
    // 患者发送的消息数
    const patientMessages = await db.execute(
        `SELECT COUNT(*) as count FROM messages m
         JOIN conversations c ON m.conversation_id = c.conversation_id
         WHERE c.doctor_id = ? AND m.sender_id = c.patient_id`,
        [doctorId]
    );
    // 医生回复的消息数
    const doctorMessages = await db.execute(
        `SELECT COUNT(*) as count FROM messages m
         JOIN conversations c ON m.conversation_id = c.conversation_id
         WHERE c.doctor_id = ? AND m.sender_id = c.doctor_id`,
        [doctorId]
    );
    // 评价统计（含评分分布）
    const reviewStats = await db.execute(
        `SELECT COUNT(*) as total_reviews,
                ROUND(AVG(rating), 1) as avg_rating,
                COUNT(CASE WHEN rating >= 4 THEN 1 END) as good_reviews,
                COUNT(CASE WHEN rating <= 2 THEN 1 END) as bad_reviews
         FROM appointment_review WHERE doctor_id = ?`,
        [doctorId]
    );
    // 评分分布（各星级数量）
    const ratingDistribution = await db.execute(
        `SELECT rating, COUNT(*) as count FROM appointment_review WHERE doctor_id = ? GROUP BY rating ORDER BY rating DESC`,
        [doctorId]
    );
    // 获取医生当前 grade
    const doctorInfo = await db.execute(
        'SELECT grade FROM doctor WHERE doctor_id = ?',
        [doctorId]
    );
    const currentGrade = doctorInfo[0]?.grade || 0;

    // 日预约趋势（近14天）
    const dailyAppointments = await db.execute(
        `SELECT DATE(appointment_time) as day, COUNT(*) as count
         FROM appointment WHERE doctor_id = ? AND appointment_time >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
         GROUP BY DATE(appointment_time) ORDER BY day ASC`,
        [doctorId]
    );
    // 月度评价趋势（近6个月）
    const monthlyReviews = await db.execute(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(*) as count, ROUND(AVG(rating), 1) as avg_rating
         FROM appointment_review WHERE doctor_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
         GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month ASC`,
        [doctorId]
    );

    // 构建评分分布对象（1-5星）
    const ratingDist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    ratingDistribution.forEach(r => { ratingDist[r.rating] = r.count; });

    return {
        success: true,
        data: {
            totalAppointments: total[0].count || 0,
            todayAppointments: today[0].count || 0,
            pendingAppointments: pending[0].count || 0,
            approvedAppointments: approved[0].count || 0,
            completedAppointments: completed[0].count || 0,
            patientCount: patientCount[0].count || 0,
            consultCount: consultCount[0].count || 0,
            totalMessages: totalMessages[0].count || 0,
            patientMessages: patientMessages[0].count || 0,
            doctorMessages: doctorMessages[0].count || 0,
            reviewStats: {
                totalReviews: reviewStats[0]?.total_reviews || 0,
                avgRating: reviewStats[0]?.avg_rating || 0,
                goodReviews: reviewStats[0]?.good_reviews || 0,
                badReviews: reviewStats[0]?.bad_reviews || 0,
                ratingDistribution: ratingDist
            },
            dailyAppointments: dailyAppointments,
            monthlyReviews: monthlyReviews,
            currentGrade: currentGrade
        }
    };

}

/**
 * 获取医生的患者列表
 */
async function getDoctorPatients(doctorId) {
    const rows = await db.execute(
        `SELECT DISTINCT u.user_id, u.sname as patient_name, u.sex, u.age, u.phone,
                (SELECT MAX(a.appointment_time) FROM appointment a WHERE a.user_id = u.user_id AND a.doctor_id = ?) as last_visit,
                (SELECT COUNT(*) FROM appointment a WHERE a.user_id = u.user_id AND a.doctor_id = ?) as visit_count
         FROM appointment a
         LEFT JOIN user u ON a.user_id = u.user_id
         WHERE a.doctor_id = ?
         ORDER BY last_visit DESC`,
        [doctorId, doctorId, doctorId]
    );
    return { success: true, data: rows };
}

/**
 * 获取医生的咨询记录（从 conversations + messages 表获取）
 * 包含每个患者的咨询数量统计（患者发送数、医生回复数）
 */
async function getDoctorConsultations(doctorId, page = 1, limit = 10) {
    const offset = Number((page - 1) * limit);
    const limitNum = Number(limit);
    
    // 先获取该医生的所有患者（去重）
    const patientRows = await db.execute(
        `SELECT c.patient_id, u.sname as patient_name, u.sex, u.age,
                COUNT(DISTINCT c.conversation_id) as conversation_count,
                (SELECT COUNT(*) FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = c.patient_id AND c2.doctor_id = ? AND m.sender_id = c.patient_id) as patient_msg_count,
                (SELECT COUNT(*) FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = c.patient_id AND c2.doctor_id = ? AND m.sender_id = ?) as doctor_msg_count,
                (SELECT MAX(m.sent_time) FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = c.patient_id AND c2.doctor_id = ?) as last_msg_time
         FROM conversations c
         LEFT JOIN user u ON c.patient_id = u.user_id
         WHERE c.doctor_id = ?
         GROUP BY c.patient_id, u.sname, u.sex, u.age
         ORDER BY last_msg_time DESC
         LIMIT ` + limitNum + ` OFFSET ` + offset,
        [Number(doctorId), Number(doctorId), Number(doctorId), Number(doctorId), Number(doctorId)]
    );
    
    // 总患者数
    const countResult = await db.execute(
        'SELECT COUNT(DISTINCT patient_id) as count FROM conversations WHERE doctor_id = ?',
        [doctorId]
    );
    const total = countResult[0].count || 0;
    
    // 格式化数据
    const data = patientRows.map(row => ({
        patient_id: row.patient_id,
        patient_name: row.patient_name || '未知患者',
        sex: row.sex,
        age: row.age,
        conversation_count: row.conversation_count || 0,
        patient_msg_count: row.patient_msg_count || 0,
        doctor_msg_count: row.doctor_msg_count || 0,
        total_msg_count: (row.patient_msg_count || 0) + (row.doctor_msg_count || 0),
        last_msg_time: row.last_msg_time
    }));
    
    return {
        success: true,
        data: data,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * 获取患者允许医生查看的情绪日记
 */
async function getPatientMoodDiaries(doctorId, patientId) {
    // 先验证该患者是否是该医生的患者（通过预约记录关联）
    const relation = await db.execute(
        'SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND user_id = ?',
        [doctorId, patientId]
    );
    if (!relation[0] || relation[0].count === 0) {
        return { success: false, message: '该患者不是您的患者' };
    }

    // 查询该患者最新的 allow_share 设置（取最近一篇日记的设置）
    const latestSetting = await db.execute(
        `SELECT allow_share FROM mood_diary 
         WHERE user_id = ? 
         ORDER BY diary_date DESC 
         LIMIT 1`,
        [patientId]
    );
    
    // 如果患者最近一篇日记设置了不允许查看，则所有日记都不可见
    const isShareAllowed = latestSetting.length > 0 && latestSetting[0].allow_share == 1;
    
    let rows = [];
    if (isShareAllowed) {
        // 查询该患者允许分享的情绪日记
        rows = await db.execute(
            `SELECT id, diary_date, mood_score, sleep_quality, emotion_tags, event_record, created_at, updated_at
             FROM mood_diary 
             WHERE user_id = ? AND allow_share = 1
             ORDER BY diary_date DESC`,
            [patientId]
        );
    }

    // 获取患者信息
    const patientInfo = await db.execute(
        'SELECT sname as patient_name, sex, age FROM user WHERE user_id = ?',
        [patientId]
    );

    return {
        success: true,
        data: {
            patient: patientInfo[0] || { patient_name: '未知', sex: '-', age: '-' },
            diaries: rows
        }
    };
}

/**
 * 搜索/筛选医生
 * @param {string} keyword - 搜索关键词（匹配姓名、科室、专长）
 * @param {string} department - 科室筛选
 * @param {string} sortBy - 排序方式 (price_asc, price_desc, rating_desc, experience_desc)
 */
async function searchDoctors(keyword, department, sortBy) {
    let sql = 'SELECT * FROM doctor WHERE 1=1';
    const params = [];
    
    if (keyword && keyword.trim()) {
        sql += ' AND (doctor_name LIKE ? OR department LIKE ? OR specialized LIKE ?)';
        const kw = `%${keyword.trim()}%`;
        params.push(kw, kw, kw);
    }
    
    if (department && department !== 'all') {
        sql += ' AND department = ?';
        params.push(department);
    }
    
    // 排序
    switch (sortBy) {
        case 'price_asc':
            sql += ' ORDER BY money ASC';
            break;
        case 'price_desc':
            sql += ' ORDER BY money DESC';
            break;
        case 'rating_desc':
            sql += ' ORDER BY grade DESC';
            break;
        case 'experience_desc':
            sql += ' ORDER BY work_year DESC';
            break;
        default:
            sql += ' ORDER BY grade DESC, work_year DESC';
    }
    
    const rows = await db.execute(sql, params);
    
    // 字段映射
    const mapped = (rows || []).map(d => ({
        id: d.doctor_id,
        name: d.doctor_name,
        doctor_name: d.doctor_name,
        doctor_id: d.doctor_id,
        sex: d.sex,
        age: d.age,
        phone: d.phone,
        department: d.department,
        specialized: d.specialized,
        specialty: d.specialized,
        price: d.money,
        money: d.money,
        score: d.grade,
        grade: d.grade,
        work_year: d.work_year,
        experience: d.work_year > 0 ? d.work_year + '年' : '未填写',
        title: d.department ? d.department + '专家' : '资深咨询师',
        introduction: d.introduction,
        education: d.education,
        expertise: d.expertise,
        achievements: d.achievements,
        appointmentCount: d.appointmentCount || 0
    }));
    
    return { success: true, data: mapped };
}

module.exports = {
    getDoctors,
    getDoctorById,
    updateDoctor,
    getTodayAppointments,
    getPendingAppointments,
    updateAppointmentStatus,
    getAllAppointments,
    getAppointmentStats,
    getDoctorPatients,
    getDoctorConsultations,
    getPatientMoodDiaries,
    searchDoctors
};
