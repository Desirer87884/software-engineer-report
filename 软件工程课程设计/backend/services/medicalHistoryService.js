/**
 * 病历管理服务
 * 负责病历的创建、查询、更新等操作
 */
const db = require('./databaseService');

/**
 * 获取用户的病历列表（用户端）
 */
async function getUserRecords(userId) {
    const rows = await db.execute(
        `SELECT m.*, d.doctor_name, d.department, d.specialized, a.appointment_time
         FROM medical_history m
         LEFT JOIN doctor d ON m.doctor_id = d.doctor_id
         LEFT JOIN appointment a ON m.appointment_id = a.id
         WHERE m.user_id = ?
         ORDER BY m.created_at DESC`,
        [userId]
    );
    
    return {
        success: true,
        data: rows.map(r => ({
            id: r.id,
            userId: r.user_id,
            doctorId: r.doctor_id,
            doctorName: r.doctor_name,
            department: r.department,
            specialized: r.specialized,
            appointmentId: r.appointment_id,
            appointmentTime: r.appointment_time,
            content: r.content,
            status: r.status,
            createdAt: r.created_at,
            updatedAt: r.updated_at
        }))
    };
}

/**
 * 获取单个病历详情
 */
async function getRecordById(recordId, userId) {
    const rows = await db.execute(
        `SELECT m.*, d.doctor_name, d.department, d.specialized, d.introduction as doctor_intro,
                a.appointment_time, u.sname as patient_name
         FROM medical_history m
         LEFT JOIN doctor d ON m.doctor_id = d.doctor_id
         LEFT JOIN appointment a ON m.appointment_id = a.id
         LEFT JOIN user u ON m.user_id = u.user_id
         WHERE m.id = ? AND (m.user_id = ? OR m.doctor_id = ?)`,
        [recordId, userId, userId]
    );
    
    if (rows.length === 0) {
        return { success: false, message: '病历不存在或无权访问' };
    }
    
    return { success: true, data: rows[0] };
}

/**
 * 医生端 - 获取患者的病历列表
 */
async function getPatientRecords(doctorId, patientId) {
    // 验证医患关系
    const relation = await db.execute(
        'SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND user_id = ?',
        [doctorId, patientId]
    );
    if (!relation[0] || relation[0].count === 0) {
        return { success: false, message: '该患者不是您的患者' };
    }
    
    const rows = await db.execute(
        `SELECT m.*, a.appointment_time, u.sname as patient_name, u.sex, u.age, d.doctor_name, d.department, d.specialized
         FROM medical_history m
         LEFT JOIN appointment a ON m.appointment_id = a.id
         LEFT JOIN user u ON m.user_id = u.user_id
         LEFT JOIN doctor d ON m.doctor_id = d.doctor_id
         WHERE m.user_id = ?
         ORDER BY m.created_at DESC`,
        [patientId]
    );
    
    return {
        success: true,
        data: rows.map(r => ({
            id: r.id,
            userId: r.user_id,
            patientName: r.patient_name,
            patientSex: r.sex,
            patientAge: r.age,
            doctorId: r.doctor_id,
            doctorName: r.doctor_name,
            doctorDepartment: r.department,
            doctorSpecialized: r.specialized,
            appointmentId: r.appointment_id,
            appointmentTime: r.appointment_time,
            content: r.content,
            status: r.status,
            createdAt: r.created_at,
            updatedAt: r.updated_at
        }))
    };

}

/**
 * 医生端 - 创建或更新病历
 */
async function createOrUpdateRecord(doctorId, patientId, appointmentId, content, status = 'draft') {
    // 验证医患关系
    const relation = await db.execute(
        'SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND user_id = ? AND id = ?',
        [doctorId, patientId, appointmentId]
    );
    if (!relation[0] || relation[0].count === 0) {
        return { success: false, message: '该预约不存在或不是您的患者' };
    }
    
    // 检查是否已存在病历
    const existing = await db.execute(
        'SELECT * FROM medical_history WHERE doctor_id = ? AND user_id = ? AND appointment_id = ?',
        [doctorId, patientId, appointmentId]
    );
    
    if (existing.length > 0) {
        // 更新已有病历
        await db.execute(
            'UPDATE medical_history SET content = ?, status = ?, updated_at = NOW() WHERE id = ?',
            [content, status, existing[0].id]
        );
        return { success: true, message: '病历已更新', data: { id: existing[0].id } };
    } else {
        // 创建新病历
        const result = await db.execute(
            'INSERT INTO medical_history (user_id, doctor_id, appointment_id, content, status) VALUES (?, ?, ?, ?, ?)',
            [patientId, doctorId, appointmentId, content, status]
        );
        return { success: true, message: '病历已创建', data: { id: result.insertId } };
    }
}

/**
 * 更新病历状态
 */
async function updateRecordStatus(recordId, doctorId, status) {
    const validStatuses = ['draft', 'submitted', 'reviewed'];
    if (!validStatuses.includes(status)) {
        return { success: false, message: '无效的病历状态' };
    }
    
    const result = await db.execute(
        'UPDATE medical_history SET status = ?, updated_at = NOW() WHERE id = ? AND doctor_id = ?',
        [status, recordId, doctorId]
    );
    
    if (result.affectedRows === 0) {
        return { success: false, message: '病历不存在或无权操作' };
    }
    
    return { success: true, message: '病历状态已更新' };
}

/**
 * 用户端 - 删除病历
 */
async function deleteRecord(recordId, userId) {
    // 验证病历属于该用户
    const rows = await db.execute(
        'SELECT * FROM medical_history WHERE id = ? AND user_id = ?',
        [recordId, userId]
    );
    
    if (rows.length === 0) {
        return { success: false, message: '病历不存在或无权删除' };
    }
    
    await db.execute(
        'DELETE FROM medical_history WHERE id = ? AND user_id = ?',
        [recordId, userId]
    );
    
    return { success: true, message: '病历已删除' };
}

module.exports = {
    getUserRecords,
    getRecordById,
    getPatientRecords,
    createOrUpdateRecord,
    updateRecordStatus,
    deleteRecord
};


