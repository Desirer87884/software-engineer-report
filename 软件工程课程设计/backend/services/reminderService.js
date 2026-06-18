/**
 * 预约提醒服务
 * 负责创建和管理预约提醒，支持定时检查临近预约并推送通知
 */
const db = require('./databaseService');
const { sendAppointmentReminder } = require('./socketService');

/**
 * 确保提醒表存在
 */
async function ensureReminderTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS appointment_reminders (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            appointment_id INT NOT NULL,
            doctor_id INT NOT NULL,
            type VARCHAR(50) NOT NULL DEFAULT 'upcoming' COMMENT '提醒类型: upcoming-即将开始, status-状态变更',
            title VARCHAR(200) NOT NULL,
            message TEXT,
            remind_time DATETIME NOT NULL,
            is_read TINYINT(1) DEFAULT 0,
            is_sent TINYINT(1) DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_user_read (user_id, is_read),
            INDEX idx_remind_time (remind_time),
            CONSTRAINT fk_reminder_user FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE,
            CONSTRAINT fk_reminder_appointment FOREIGN KEY (appointment_id) REFERENCES appointment(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='预约提醒表'
    `);
}

/**
 * 创建预约提醒
 */
async function createReminder(userId, appointmentId, doctorId, appointmentTime, doctorName) {
    await ensureReminderTable();
    
    const reminders = [];
    
    // 1. 预约前30分钟提醒
    const remindTime30 = new Date(appointmentTime);
    remindTime30.setMinutes(remindTime30.getMinutes() - 30);
    if (remindTime30 > new Date()) {
        reminders.push({
            userId, appointmentId, doctorId,
            type: 'upcoming',
            title: '预约即将开始',
            message: `您与 ${doctorName} 的预约将在30分钟后开始（${formatDateTime(appointmentTime)}），请做好准备`,
            remindTime: remindTime30
        });
    }
    
    // 2. 预约前1天提醒
    const remindTime1d = new Date(appointmentTime);
    remindTime1d.setDate(remindTime1d.getDate() - 1);
    if (remindTime1d > new Date()) {
        reminders.push({
            userId, appointmentId, doctorId,
            type: 'upcoming',
            title: '明天有预约',
            message: `您明天 ${formatTime(appointmentTime)} 与 ${doctorName} 有预约，请记得按时参加`,
            remindTime: remindTime1d
        });
    }
    
    // 批量插入提醒
    for (const r of reminders) {
        await db.execute(
            `INSERT INTO appointment_reminders (user_id, appointment_id, doctor_id, type, title, message, remind_time)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [r.userId, r.appointmentId, r.doctorId, r.type, r.title, r.message, r.remindTime]
        );
    }
    
    return { success: true, count: reminders.length };
}

/**
 * 获取用户的提醒列表
 */
async function getUserReminders(userId) {
    await ensureReminderTable();
    
    const rows = await db.execute(
        `SELECT r.*, d.doctor_name, a.appointment_time
         FROM appointment_reminders r
         LEFT JOIN doctor d ON r.doctor_id = d.doctor_id
         LEFT JOIN appointment a ON r.appointment_id = a.id
         WHERE r.user_id = ?
         ORDER BY r.remind_time DESC
         LIMIT 50`,
        [userId]
    );
    
    const unreadCount = await db.execute(
        'SELECT COUNT(*) as count FROM appointment_reminders WHERE user_id = ? AND is_read = 0',
        [userId]
    );
    
    return {
        success: true,
        data: rows.map(r => ({
            id: r.id,
            userId: r.user_id,
            appointmentId: r.appointment_id,
            doctorId: r.doctor_id,
            doctorName: r.doctor_name,
            appointmentTime: r.appointment_time,
            type: r.type,
            title: r.title,
            message: r.message,
            remindTime: r.remind_time,
            isRead: r.is_read === 1,
            isSent: r.is_sent === 1,
            createdAt: r.created_at
        })),
        unreadCount: unreadCount[0]?.count || 0
    };
}

/**
 * 标记提醒为已读
 */
async function markReminderRead(reminderId, userId) {
    await ensureReminderTable();
    await db.execute(
        'UPDATE appointment_reminders SET is_read = 1 WHERE id = ? AND user_id = ?',
        [reminderId, userId]
    );
    return { success: true, message: '已标记为已读' };
}

/**
 * 标记所有提醒为已读
 */
async function markAllRemindersRead(userId) {
    await ensureReminderTable();
    await db.execute(
        'UPDATE appointment_reminders SET is_read = 1 WHERE user_id = ? AND is_read = 0',
        [userId]
    );
    return { success: true, message: '已全部标记为已读' };
}

/**
 * 删除提醒
 */
async function deleteReminder(reminderId, userId) {
    await ensureReminderTable();
    await db.execute(
        'DELETE FROM appointment_reminders WHERE id = ? AND user_id = ?',
        [reminderId, userId]
    );
    return { success: true, message: '提醒已删除' };
}

/**
 * 定时检查并发送提醒（由定时任务调用）
 */
async function checkAndSendReminders() {
    await ensureReminderTable();
    
    const now = new Date();
    // 查找所有未发送且提醒时间已到的提醒
    const rows = await db.execute(
        `SELECT r.*, d.doctor_name, a.appointment_time, u.user_id as uid
         FROM appointment_reminders r
         LEFT JOIN doctor d ON r.doctor_id = d.doctor_id
         LEFT JOIN appointment a ON r.appointment_id = a.id
         LEFT JOIN user u ON r.user_id = u.user_id
         WHERE r.is_sent = 0 AND r.remind_time <= ?
         LIMIT 20`,
        [now]
    );
    
    for (const r of rows) {
        try {
            // 通过 WebSocket 推送提醒
            sendAppointmentReminder(r.user_id, {
                id: r.id,
                type: r.type,
                title: r.title,
                message: r.message,
                appointmentId: r.appointment_id,
                doctorName: r.doctor_name,
                appointmentTime: r.appointment_time,
                remindTime: r.remind_time
            });
            
            // 标记为已发送
            await db.execute(
                'UPDATE appointment_reminders SET is_sent = 1 WHERE id = ?',
                [r.id]
            );
            
            console.log(`[Reminder] 已推送提醒 #${r.id} 给用户 ${r.user_id}: ${r.title}`);
        } catch (error) {
            console.error(`[Reminder] 推送提醒 #${r.id} 失败:`, error.message);
        }
    }
    
    return { success: true, sent: rows.length };
}

/**
 * 创建预约状态变更提醒
 */
async function createStatusChangeReminder(userId, appointmentId, doctorId, status, doctorName, appointmentTime) {
    await ensureReminderTable();
    
    const statusMessages = {
        'approved': `您的预约已通过审核`,
        'rejected': `您的预约已被拒绝`,
        'completed': `您的预约已完成`,
        'cancelled': `您的预约已取消`
    };
    
    const title = statusMessages[status] || '预约状态已更新';
    const message = `${title}（${doctorName}，${formatDateTime(appointmentTime)}）`;
    
    await db.execute(
        `INSERT INTO appointment_reminders (user_id, appointment_id, doctor_id, type, title, message, remind_time, is_sent)
         VALUES (?, ?, ?, 'status', ?, ?, NOW(), 1)`,
        [userId, appointmentId, doctorId, title, message]
    );
    
    return { success: true };
}

/**
 * 格式化日期时间
 */
function formatDateTime(dateStr) {
    const d = new Date(dateStr);
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${month}月${day}日 ${hours}:${minutes}`;
}

/**
 * 格式化时间
 */
function formatTime(dateStr) {
    const d = new Date(dateStr);
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

module.exports = {
    createReminder,
    getUserReminders,
    markReminderRead,
    markAllRemindersRead,
    deleteReminder,
    checkAndSendReminders,
    createStatusChangeReminder
};
