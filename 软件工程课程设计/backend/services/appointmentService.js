const db = require('./databaseService');

/**
 * 创建预约
 */
async function createAppointment(userId, doctorId, appointmentTime) {
    const result = await db.execute(
        'INSERT INTO appointment (user_id, doctor_id, appointment_time, status) VALUES (?, ?, ?, ?)',
        [userId, doctorId, appointmentTime, 'pending']
    );
    return { 
        success: true, 
        message: '预约创建成功',
        data: {
            appointmentId: result.insertId
        }
    };
}

/**
 * 获取用户的预约列表
 */
async function getUserAppointments(userId) {
    const rows = await db.execute(
        `SELECT a.*, d.doctor_name, d.department, d.specialized 
         FROM appointment a 
         LEFT JOIN doctor d ON a.doctor_id = d.doctor_id 
         WHERE a.user_id = ? 
         ORDER BY a.appointment_time DESC`,
        [userId]
    );
    return { success: true, appointments: rows };
}

/**
 * 获取单个预约详情
 */
async function getAppointmentById(appointmentId) {
    const rows = await db.execute(
        `SELECT a.*, d.doctor_name, d.department, d.specialized, d.introduction,
                u.sname as patient_name, u.sex, u.age, u.phone, u.address
         FROM appointment a 
         LEFT JOIN doctor d ON a.doctor_id = d.doctor_id 
         LEFT JOIN user u ON a.user_id = u.user_id 
         WHERE a.id = ?`,
        [appointmentId]
    );
    if (rows.length === 0) {
        return { success: false, message: '预约不存在' };
    }
    return { success: true, appointment: rows[0] };
}

/**
 * 取消预约
 */
async function cancelAppointment(appointmentId, userId) {
    await db.execute(
        'UPDATE appointment SET status = ? WHERE id = ? AND user_id = ?',
        ['cancelled', appointmentId, userId]
    );
    return { success: true, message: '预约已取消' };
}

module.exports = {
    createAppointment,
    getUserAppointments,
    getAppointmentById,
    cancelAppointment
};
