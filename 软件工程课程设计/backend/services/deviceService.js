const db = require('./databaseService');

/**
 * 获取用户的登录设备信息
 */
async function getUserDevices(userId) {
    const rows = await db.execute('SELECT * FROM login WHERE user_id = ?', [userId]);
    if (rows.length > 0) {
        const devices = [{
            deviceName: '当前设备（Web）',
            deviceType: 'desktop',
            ipAddress: 'req.ip',
            lastLogin: rows[0].last_login || '未知'
        }];
        return { success: true, devices };
    }
    return { success: false, message: '用户不存在' };
}

module.exports = {
    getUserDevices
};
