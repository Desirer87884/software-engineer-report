const db = require('./databaseService');

/**
 * 获取用户信息（含扩展信息）
 */
async function getUserInfo(userId) {
    const rows = await db.execute(
        `SELECT l.user_id, l.username, l.email, l.user_type, l.phone, l.create_time, l.last_login, 
                u.sname, u.sex, u.age, u.identity, u.address, u.definition 
         FROM login l 
         LEFT JOIN user u ON l.user_id = u.user_id 
         WHERE l.user_id = ?`,
        [userId]
    );
    if (rows.length === 0) {
        return { success: false, message: '用户不存在' };
    }
    const user = {
        userId: rows[0].user_id,
        username: rows[0].username,
        email: rows[0].email,
        userType: rows[0].user_type,
        phone: rows[0].phone,
        createTime: rows[0].create_time,
        lastLogin: rows[0].last_login,
        sname: rows[0].sname,
        sex: rows[0].sex || 'male',
        age: rows[0].age,
        identity: rows[0].identity,
        address: rows[0].address,
        bio: rows[0].definition
    };
    return { success: true, user };
}

/**
 * 更新用户信息
 */
async function updateUser(userId, { newUsername, email, phone, sex, age, identity, address, bio }) {
    await db.execute(
        'UPDATE login SET username = ?, email = ?, phone = ? WHERE user_id = ?',
        [newUsername, email, phone, userId]
    );
    const userRows = await db.execute('SELECT * FROM user WHERE user_id = ?', [userId]);
    if (userRows.length > 0) {
        await db.execute(
            'UPDATE user SET sname = ?, sex = ?, age = ?, phone = ?, identity = ?, address = ?, definition = ? WHERE user_id = ?',
            [newUsername, sex, age, phone, identity, address, bio, userId]
        );
    } else {
        await db.execute(
            'INSERT INTO user (user_id, sname, sex, age, phone, identity, address, definition) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [userId, newUsername, sex, age, phone, identity, address, bio]
        );
    }
    return { success: true, message: '更新成功' };
}

/**
 * 删除用户账号
 */
async function deleteUser(userId, password) {
    const bcrypt = require('bcrypt');
    const rows = await db.execute('SELECT * FROM login WHERE user_id = ?', [userId]);
    if (rows.length === 0) {
        return { success: false, message: '用户不存在' };
    }
    const isPasswordValid = await bcrypt.compare(password, rows[0].password);
    if (!isPasswordValid && password !== rows[0].password) {
        return { success: false, message: '密码错误' };
    }
    await db.execute('DELETE FROM user WHERE user_id = ?', [userId]);
    await db.execute('DELETE FROM login WHERE user_id = ?', [userId]);
    return { success: true, message: '账号已删除' };
}

module.exports = {
    getUserInfo,
    updateUser,
    deleteUser
};
