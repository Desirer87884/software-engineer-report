const nodemailer = require('nodemailer');

const mailConfig = {
    service: 'QQ',
    auth: {
        user: '2827244034@qq.com',
        pass: 'aorsqmwgmwgtddha'
    }
};

const transporter = nodemailer.createTransport(mailConfig);

// 存储验证码 { email: { code, expiresAt } }
const verificationCodes = new Map();

/**
 * 生成6位验证码
 */
function generateVerificationCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * 定期清理过期验证码
 */
function cleanupExpiredCodes() {
    setInterval(() => {
        const now = Date.now();
        verificationCodes.forEach(({ expiresAt }, email) => {
            if (expiresAt < now) verificationCodes.delete(email);
        });
        console.log('[EmailService] Cleaned expired codes');
    }, 60 * 1000);
}

/**
 * 发送验证码邮件
 */
async function sendVerificationEmail(email, code) {
    try {
        const mailOptions = {
            from: mailConfig.auth.user,
            to: email,
            subject: '心理健康管理系统 - 密码重置验证码',
            html: '<div>您的验证码为：<b>' + code + '</b>，有效期10分钟，请勿泄露给他人。</div>'
        };
        await transporter.sendMail(mailOptions);
        return true;
    } catch (error) {
        console.error('[EmailService] Send failed:', error);
        return false;
    }
}

/**
 * 获取存储的验证码
 */
function getStoredCode(email) {
    return verificationCodes.get(email);
}

/**
 * 删除验证码
 */
function deleteCode(email) {
    verificationCodes.delete(email);
}

/**
 * 设置验证码
 */
function setCode(email, code, expiresAt) {
    verificationCodes.set(email, { code, expiresAt });
}

module.exports = {
    transporter,
    mailConfig,
    verificationCodes,
    generateVerificationCode,
    cleanupExpiredCodes,
    sendVerificationEmail,
    getStoredCode,
    deleteCode,
    setCode
};
