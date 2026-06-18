const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('./databaseService');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

/**
 * 用户登录
 */
async function login(username, password) {
    const rows = await db.execute(
        'SELECT * FROM login WHERE username = ? AND password = ?',
        [username, password]
    );
    if (rows.length === 0) {
        return { success: false, message: '用户名或密码错误' };
    }
    // 更新最后登录时间
    await db.execute(
        'UPDATE login SET last_login = NOW() WHERE user_id = ?',
        [rows[0].user_id]
    );
    const token = jwt.sign(
        { userId: rows[0].user_id, username: rows[0].username, userType: rows[0].user_type },
        JWT_SECRET,
        { expiresIn: '24h' }
    );
    const { password: _, ...user } = rows[0];
    return { success: true, message: '登录成功', user, token };
}

/**
 * 用户注册
 */
async function register({ username, password, email, user_type, phone }) {
    const existing = await db.execute(
        'SELECT * FROM login WHERE username = ? OR email = ?',
        [username, email]
    );
    if (existing.length > 0) {
        return {
            success: false,
            message: existing[0].username === username ? '用户名已存在' : '邮箱已被注册'
        };
    }
    const insertResult = await db.execute(
        'INSERT INTO login (username, password, email, user_type, phone) VALUES (?, ?, ?, ?, ?)',
        [username, password, email, user_type, phone]
    );
    // 同步向 user 表插入记录，确保外键约束完整性
    const newUserId = insertResult.insertId;
    await db.execute(
        'INSERT INTO user (user_id, sname, phone) VALUES (?, ?, ?)',
        [newUserId, username, phone]
    );
    return { success: true, message: '注册成功，请登录' };
}

/**
 * 重置密码
 */
async function resetPassword(email, newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.execute(
        'UPDATE login SET password = ? WHERE email = ?',
        [hashedPassword, email]
    );
    return { success: true, message: '密码重置成功' };
}

/**
 * 修改密码
 */
async function changePassword(userId, currentPassword, newPassword) {
    const rows = await db.execute('SELECT * FROM login WHERE user_id = ?', [userId]);
    if (rows.length === 0) {
        return { success: false, message: '用户不存在' };
    }
    const isPasswordValid = await bcrypt.compare(currentPassword, rows[0].password);
    if (!isPasswordValid && currentPassword !== rows[0].password) {
        return { success: false, message: '当前密码错误' };
    }
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.execute('UPDATE login SET password = ? WHERE user_id = ?', [hashedPassword, userId]);
    return { success: true, message: '密码修改成功' };
}

/**
 * 验证JWT Token中间件
 */
function verifyToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(403).json({ success: false, message: '未提供认证令牌' });
    }
    const token = authHeader.split(' ')[1];
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            console.error('[AuthService] Token verification failed:', err);
            return res.status(401).json({ success: false, message: '认证令牌无效或已过期' });
        }
        req.user = decoded;
        next();
    });
}


module.exports = {
    login,
    register,
    resetPassword,
    changePassword,
    verifyToken,
    JWT_SECRET
};
