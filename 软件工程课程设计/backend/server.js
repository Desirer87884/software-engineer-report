const express = require('express');
const path = require('path');
const http = require('http');
const bodyParser = require('body-parser');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const authService = require('./services/authService');
const userService = require('./services/userService');
const doctorService = require('./services/doctorService');
const appointmentService = require('./services/appointmentService');
const questionService = require('./services/questionService');
const consultService = require('./services/consultService');
const chatService = require('./services/chatService');
const deviceService = require('./services/deviceService');
const emailService = require('./services/emailService');
const moodDiaryService = require('./services/moodDiaryService');
const reminderService = require('./services/reminderService');
const medicalHistoryService = require('./services/medicalHistoryService');
const { localizeResponseMiddleware } = require('./services/localizationService');
const { initSocketIO, sendNewMessageNotification, sendAppointmentNotification } = require('./services/socketService');

const app = express();
const router = express.Router();

const projectRoot = path.join(__dirname, '..');
const frontendRoot = path.join(projectRoot, 'frontend');

// ========== 配置 ==========
const port = parseInt(process.env.PORT || '3000', 10);

// ========== 页面路由别名 ==========
const pageAliases = {
    '/main.html': 'pages/home/main.html',
    '/login.html': 'pages/auth/login.html',
    '/questions.html': 'pages/questions/questions.html',
    '/respond.html': 'pages/questions/respond.html',
    '/consult.html': 'pages/consult/consult.html',
    '/consult2.html': 'pages/consult/consult2.html',
    '/appointment.html': 'pages/appointment/appointment.html',
    '/appointment2.html': 'pages/appointment/appointment2.html',
    '/doctor.html': 'pages/doctor/doctor.html',
    '/personalinformation.html': 'pages/personal/personalinformation.html',
    '/personalsetting.html': 'pages/personal/personalsetting.html',
    '/personconsultrecord.html': 'pages/personal/personconsultrecord.html',
    '/mood-diary.html': 'pages/mood/mood-diary.html',
    '/medical-records.html': 'pages/home/medical-records.html',
    '/login': 'pages/auth/login.html',
    '/doctor': 'pages/doctor/doctor.html'

};

const scriptAliases = {
    '/doctor.js': 'scripts/doctor/doctor.js',
    '/personalinformation.js': 'scripts/personal/personalinformation.js',
    '/personconsultrecord.js': 'scripts/personal/personconsultrecord.js',
};

function registerStaticAliases(aliases) {
    Object.entries(aliases).forEach(([routePath, relativeFilePath]) => {
        app.get(routePath, (req, res) => {
            res.sendFile(path.join(frontendRoot, relativeFilePath));
        });
    });
}

// ========== 中间件 ==========
app.use(bodyParser.json());
app.use(cors());
app.use(localizeResponseMiddleware);
app.use(express.static(frontendRoot));
registerStaticAliases(pageAliases);
registerStaticAliases(scriptAliases);

// Chrome DevTools 协议端点
app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
    res.status(200).json({});
});

// 根路由重定向
app.get('/', (req, res) => {
    res.redirect('/login.html');
});

// ========== 限流中间件（验证码） ==========
const limiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 5,
    message: { success: false, message: '请求过于频繁，请稍后再试' }
});

// ========== 认证相关 ==========
router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ success: false, message: '请输入用户名和密码' });
    }
    try {
        const result = await authService.login(username, password);
        if (!result.success) {
            return res.status(401).json(result);
        }
        console.log('Login success, token:', result.token);
        res.json(result);
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ success: false, message: '服务器错误，请稍后重试' });
    }
});

router.post('/register', async (req, res) => {
    console.log('Register request:', req.body);
    const { username, password, email, user_type, phone } = req.body;
    const isEmpty = (v) => v === undefined || v.trim() === '';
    if (isEmpty(username) || isEmpty(password) || isEmpty(email) || isEmpty(user_type) || isEmpty(phone)) {
        return res.status(400).json({ success: false, message: '请填写所有必填字段' });
    }
    try {
        const result = await authService.register({ username, password, email, user_type, phone });
        if (!result.success) {
            return res.status(409).json(result);
        }
        res.json(result);
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ success: false, message: '服务器错误，请稍后重试' });
    }
});

// 发送验证码
router.post('/send-verification-code', limiter, async (req, res) => {
    const { email } = req.body;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ success: false, message: '邮箱格式无效' });
    }
    try {
        const db = require('./services/databaseService');
        const [rows] = await db.getPool().execute('SELECT * FROM login WHERE email = ?', [email]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: '该邮箱尚未注册' });
        }
        const existingCode = emailService.getStoredCode(email);
        if (existingCode && existingCode.expiresAt > Date.now()) {
            const remainingTime = Math.ceil((existingCode.expiresAt - Date.now()) / 1000);
            return res.status(429).json({ success: false, message: '验证码已发送，请 ' + remainingTime + ' 秒后重试' });
        }
        const code = emailService.generateVerificationCode();
        const expiresAt = Date.now() + 10 * 60 * 1000;
        emailService.setCode(email, code, expiresAt);
        const sent = await emailService.sendVerificationEmail(email, code);
        if (!sent) throw new Error('Email send failed');
        res.json({ success: true, message: '验证码已发送至您的邮箱' });
    } catch (error) {
        console.error('Send code error:', error);
        res.status(500).json({ success: false, message: '发送验证码失败' });
    }
});

// 重置密码
router.post('/reset-password', async (req, res) => {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword) {
        return res.status(400).json({ success: false, message: '缺少必要参数' });
    }
    try {
        const storedCode = emailService.getStoredCode(email);
        if (!storedCode) return res.status(400).json({ success: false, message: '请先获取验证码' });
        if (storedCode.code !== code) return res.status(400).json({ success: false, message: '验证码错误' });
        if (storedCode.expiresAt < Date.now()) {
            emailService.deleteCode(email);
            return res.status(400).json({ success: false, message: '验证码已过期，请重新获取' });
        }
        const result = await authService.resetPassword(email, newPassword);
        emailService.deleteCode(email);
        res.json(result);
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ success: false, message: '服务器错误，请稍后重试' });
    }
});

// ========== 用户相关 ==========
router.get('/user-info', authService.verifyToken, async (req, res) => {
    try {
        const result = await userService.getUserInfo(req.user.userId);
        if (!result.success) return res.status(404).json(result);
        res.json(result);
    } catch (error) {
        console.error('Get user info error:', error);
        res.status(500).json({ success: false, message: '获取用户信息失败' });
    }
});

router.post('/update-user', authService.verifyToken, async (req, res) => {
    try {
        const result = await userService.updateUser(req.user.userId, req.body);
        res.json(result);
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ success: false, message: '更新用户信息失败' });
    }
});

router.post('/change-password', authService.verifyToken, async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    try {
        const result = await authService.changePassword(req.user.userId, currentPassword, newPassword);
        if (!result.success) return res.status(400).json(result);
        res.json(result);
    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({ success: false, message: '修改密码失败' });
    }
});

router.delete('/users/:id', authService.verifyToken, async (req, res) => {
    const { password } = req.body;
    try {
        const result = await userService.deleteUser(req.params.id, password);
        if (!result.success) return res.status(400).json(result);
        res.json(result);
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ success: false, message: '删除账号失败' });
    }
});

// ========== 医生相关 ==========
router.get('/doctors', async (req, res) => {
    try {
        const result = await doctorService.getDoctors();
        // 将 db 字段映射为前端期望的字段名
        const mapped = (result.doctors || []).map(d => ({
            id: d.doctor_id,
            name: d.doctor_name,
            doctor_name: d.doctor_name,
            doctor_id: d.doctor_id,
            sex: d.sex,
            age: d.age,
            phone: d.phone,
            department: d.department,
            specialized: d.specialized,
            specialty: d.specialized,   // 前端期望的字段
            price: d.money,
            money: d.money,
            score: d.grade,
            grade: d.grade,
            work_year: d.work_year,
            experience: d.work_year > 0 ? d.work_year + '年' : '未填写',  // 前端期望
            title: d.department ? d.department + '专家' : '资深咨询师',    // 前端期望
            introduction: d.introduction,
            education: d.education,
            expertise: d.expertise,
            achievements: d.achievements,
            appointmentCount: d.appointmentCount || 0
        }));
        res.json({ success: true, data: mapped, doctors: mapped });
    } catch (error) {
        console.error('Get doctors error:', error);
        res.status(500).json({ success: false, message: '获取医生列表失败' });
    }
});

// 医生端 - 获取当前医生信息
router.get('/doctors/current', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.getDoctorById(req.user.userId);
        if (!result.success) return res.status(404).json(result);
        const d = result.doctor;
        res.json({
            success: true,
            data: {
                userId: req.user.userId,
                user_id: req.user.userId,
                username: req.user.username,
                userType: req.user.userType,
                doctor_id: d.doctor_id,
                doctor_name: d.doctor_name,
                name: d.doctor_name,
                sex: d.sex,
                age: d.age,
                phone: d.phone,
                department: d.department,
                specialized: d.specialized,
                money: d.money,
                work_year: d.work_year,
                grade: d.grade,
                introduction: d.introduction,
                education: d.education,
                expertise: d.expertise,
                achievements: d.achievements
            }
        });
    } catch (error) {
        console.error('Get current doctor error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 更新医生信息
router.put('/doctors/:id', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.updateDoctor(req.params.id, req.body);
        if (!result.success) return res.status(400).json(result);
        res.json(result);
    } catch (error) {
        console.error('Update doctor error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 获取今日预约
router.get('/doctors/appointments/today', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.getTodayAppointments(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get today appointments error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 获取待处理预约
router.get('/doctors/appointments/pending', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.getPendingAppointments(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get pending appointments error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 更新预约状态
router.patch('/doctors/appointments/:id/status', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.updateAppointmentStatus(req.params.id, req.body.status);
        res.json(result);
    } catch (error) {
        console.error('Update appointment status error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 获取所有预约
router.get('/doctors/appointments/all', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.getAllAppointments(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get all appointments error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 获取预约统计
router.get('/doctors/stats', authService.verifyToken, async (req, res) => {
    try {
        const result = await doctorService.getAppointmentStats(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get doctor stats error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 医生端 - 根据用户评价更新医生评分
router.post('/doctors/update-grade', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const doctorId = req.user.userId;
        // 计算该医生的平均评分
        const reviewRows = await db.execute(
            `SELECT ROUND(AVG(rating), 1) as avg_rating FROM appointment_review WHERE doctor_id = ?`,
            [doctorId]
        );
        const avgRating = reviewRows[0]?.avg_rating || 0;
        // 更新医生 grade
        await db.execute(
            'UPDATE doctor SET grade = ? WHERE doctor_id = ?',
            [avgRating, doctorId]
        );
        res.json({ success: true, message: '评分已更新', grade: avgRating });
    } catch (error) {
        console.error('Update doctor grade error:', error);
        res.status(500).json({ success: false, message: '更新评分失败' });
    }
});


// 医生端 - 获取患者列表
router.get('/doctors/patients', authService.verifyToken, async (req, res) => {
    console.log('[Patients] Route called, userId:', req.user.userId);
    try {
        const result = await doctorService.getDoctorPatients(req.user.userId);
        console.log('[Patients] Result:', JSON.stringify(result));
        res.json(result);
    } catch (error) {
        console.error('[Patients] Error:', error.message);
        console.error('[Patients] Stack:', error.stack);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生端 - 获取咨询记录
router.get('/doctors/consultations', authService.verifyToken, async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        console.log('[Consultations] Route called, userId:', req.user.userId, 'page:', page, 'limit:', limit);
        const result = await doctorService.getDoctorConsultations(req.user.userId, page, limit);
        console.log('[Consultations] Result count:', result.data ? result.data.length : 0);
        res.json(result);
    } catch (error) {
        console.error('[Consultations] Error:', error.message);
        console.error('[Consultations] Stack:', error.stack);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生端 - 获取患者的咨询会话列表
router.get('/doctors/patient-conversations', authService.verifyToken, async (req, res) => {
    try {
        console.log('[PatientConversations] Route called, doctorId:', req.user.userId);
        const result = await chatService.getDoctorConversations(req.user.userId);
        console.log('[PatientConversations] Result count:', result.conversations ? result.conversations.length : 0);
        res.json(result);
    } catch (error) {
        console.error('[PatientConversations] Error:', error.message);
        console.error('[PatientConversations] Stack:', error.stack);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生端 - 获取单个会话的详细消息
router.get('/doctors/conversations/:id', authService.verifyToken, async (req, res) => {
    try {
        const result = await chatService.getConversation(req.params.id);
        if (!result.success) return res.status(404).json(result);
        res.json(result);
    } catch (error) {
        console.error('[DoctorConversation] Error:', error.message);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生端 - 回复患者消息
router.post('/doctors/conversations/:id/reply', authService.verifyToken, async (req, res) => {
    try {
        const { content } = req.body;
        if (!content || !content.trim()) {
            return res.status(400).json({ success: false, message: '回复内容不能为空' });
        }
        const result = await chatService.sendMessage(req.params.id, req.user.userId, content);
        res.json(result);
    } catch (error) {
        console.error('[DoctorReply] Error:', error.message);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生端 - 获取患者合并会话（合并同一患者的所有会话消息）
router.get('/doctors/patient/:patientId/merged-conversation', authService.verifyToken, async (req, res) => {
    try {
        const doctorId = req.user.userId;
        const patientId = parseInt(req.params.patientId);
        console.log('[MergedConversation] Route called, patientId:', patientId, 'doctorId:', doctorId);
        const result = await chatService.getPatientMergedConversation(patientId, doctorId);
        if (!result.success) return res.status(404).json(result);
        res.json(result);
    } catch (error) {
        console.error('[MergedConversation] Error:', error.message);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生端 - 获取患者的情绪日记（仅允许分享的）
router.get('/doctors/patients/:patientId/mood-diaries', authService.verifyToken, async (req, res) => {
    try {
        const doctorId = req.user.userId;
        const patientId = parseInt(req.params.patientId);
        console.log('[PatientMoodDiaries] Route called, doctorId:', doctorId, 'patientId:', patientId);
        const result = await doctorService.getPatientMoodDiaries(doctorId, patientId);
        if (!result.success) return res.status(400).json(result);
        res.json(result);
    } catch (error) {
        console.error('[PatientMoodDiaries] Error:', error.message);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 医生搜索/筛选（必须在通用 :id 路由之前）
router.get('/doctors/search', async (req, res) => {
    try {
        const { keyword, department, sortBy } = req.query;
        const result = await doctorService.searchDoctors(keyword, department, sortBy);
        res.json(result);
    } catch (error) {
        console.error('Search doctors error:', error);
        res.status(500).json({ success: false, message: '搜索医生失败' });
    }
});

// 医生端 - 通用：获取单个医生详情（必须在所有具体路由之后）
router.get('/doctors/:id', async (req, res) => {
    try {
        const result = await doctorService.getDoctorById(req.params.id);
        if (!result.success) return res.status(404).json(result);
        const d = result.doctor;
        res.json({
            success: true,
            data: {
                id: d.doctor_id,
                name: d.doctor_name,
                doctor_name: d.doctor_name,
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
                achievements: d.achievements
            }
        });
    } catch (error) {
        console.error('Get doctor error:', error);
        res.status(500).json({ success: false, message: '获取医生信息失败' });
    }
});

// ========== 医生端问题列表（含当前医生回复状态和分页） ==========
router.get('/doctor-questions', authService.verifyToken, async (req, res) => {
    try {
        const { type, page, sortBy } = req.query;
        const doctorId = req.user.userId;
        const pageNum = parseInt(page) || 1;
        const pageSize = 10;
        const offset = (pageNum - 1) * pageSize;

        // 查询总数
        let countSql = 'SELECT COUNT(*) as total FROM question q';
        let countParams = [];
        if (type) {
            countSql += ' WHERE q.question_type = ?';
            countParams.push(type);
        }
        const countRows = await require('./services/databaseService').execute(countSql, countParams);
        const total = countRows[0]?.total || 0;
        const totalPages = Math.ceil(total / pageSize);

        // 查询问题列表，包含当前医生是否回复过
        // 使用子查询方式，避免 LIMIT/OFFSET 参数问题
        let sql = `SELECT q.*, u.sname as user_name,
                   (SELECT COUNT(*) FROM question_review qr WHERE qr.question_id = q.question_id) as reply_count,
                   (SELECT COUNT(*) FROM question_review qr WHERE qr.question_id = q.question_id AND qr.doctor_id = ${doctorId}) as doctor_replied
                   FROM question q 
                   LEFT JOIN user u ON q.user_id = u.user_id`;

        if (type) {
            sql += ` WHERE q.question_type = '${type.replace(/'/g, "''")}'`;
        }

        sql += ` ORDER BY q.question_time DESC LIMIT ${pageSize} OFFSET ${offset}`;

        const rows = await require('./services/databaseService').execute(sql);

        const mapped = (rows || []).map(q => ({
            id: q.question_id,
            question_id: q.question_id,
            title: q.simple_description,
            simple_description: q.simple_description,
            content: q.succinct_elucidation,
            succinct_elucidation: q.succinct_elucidation,
            type: q.question_type,
            question_type: q.question_type,
            time: q.question_time,
            question_time: q.question_time,
            like: q.question_like || 0,
            question_like: q.question_like,
            likeCount: q.question_like || 0,
            userId: q.user_id,
            user_id: q.user_id,
            userName: q.user_name || '用户' + q.user_id,
            user_name: q.user_name,
            replyCount: q.reply_count || 0,
            hasReply: (q.doctor_replied || 0) > 0  // 当前医生是否已回复
        }));

        res.json({
            success: true,
            data: mapped,
            questions: mapped,
            pagination: { currentPage: pageNum, totalPages, total }
        });
    } catch (error) {
        console.error('Get doctor questions error:', error);
        res.status(500).json({ success: false, message: '获取问题列表失败' });
    }
});

// ========== 问答相关 ==========
router.get('/questions', async (req, res) => {
    try {
        const { type, page, sortBy } = req.query;
        const result = await questionService.getQuestions({ type, page, sortBy });
        // 将 db 字段映射为前端期望的格式
        const mapped = (result.questions || []).map(q => ({
            id: q.question_id,
            question_id: q.question_id,
            title: q.simple_description,        // 前端期望
            simple_description: q.simple_description,
            content: q.succinct_elucidation,    // 前端期望
            succinct_elucidation: q.succinct_elucidation,
            type: q.question_type,              // 前端期望
            question_type: q.question_type,
            time: q.question_time,              // 前端期望
            question_time: q.question_time,
            like: q.question_like || 0,         // 前端期望
            question_like: q.question_like,
            likeCount: q.question_like || 0,
            userId: q.user_id,
            user_id: q.user_id,
            userName: q.user_name || '用户' + q.user_id,
            user_name: q.user_name,
            replyCount: q.reply_count || 0   // 从数据库查询真实回复数
        }));
        res.json({
            success: true,
            data: mapped,
            questions: mapped,
            pagination: result.pagination || { currentPage: 1, totalPages: 1 }
        });
    } catch (error) {
        console.error('Get questions error:', error);
        res.status(500).json({ success: false, message: '获取问题列表失败' });
    }
});

router.post('/questions', authService.verifyToken, async (req, res) => {
    try {
        // 将前端字段名映射为后端期望的字段名
        const mappedBody = {
            question_type: req.body.type || req.body.question_type,
            simple_description: req.body.title || req.body.simple_description,
            succinct_elucidation: req.body.content || req.body.succinct_elucidation
        };
        const result = await questionService.createQuestion(req.user.userId, mappedBody);
        res.json(result);
    } catch (error) {
        console.error('Create question error:', error);
        res.status(500).json({ success: false, message: '创建问题失败' });
    }
});

router.get('/questions/:id/reviews', async (req, res) => {
    try {
        const result = await questionService.getQuestionReviews(req.params.id);
        res.json(result);
    } catch (error) {
        console.error('Get reviews error:', error);
        res.status(500).json({ success: false, message: '获取回复列表失败' });
    }
});

router.post('/questions/:id/reviews', authService.verifyToken, async (req, res) => {
    try {
        const result = await questionService.createReview(req.user.userId, req.params.id, req.body.review);
        res.json(result);
    } catch (error) {
        console.error('Create review error:', error);
        res.status(500).json({ success: false, message: '创建回复失败' });
    }
});

// 点赞问题
router.post('/questions/:id/like', authService.verifyToken, async (req, res) => {
    try {
        const result = await questionService.likeQuestion(req.params.id, req.user.userId);
        if (!result.success) return res.status(404).json(result);
        res.json(result);
    } catch (error) {
        console.error('Like question error:', error);
        res.status(500).json({ success: false, message: '操作失败，请稍后再试' });
    }
});

// 收藏/取消收藏问题
router.post('/questions/:id/bookmark', authService.verifyToken, async (req, res) => {
    try {
        const result = await questionService.bookmarkQuestion(req.params.id, req.user.userId);
        if (!result.success) return res.status(404).json(result);
        res.json(result);
    } catch (error) {
        console.error('Bookmark question error:', error);
        res.status(500).json({ success: false, message: '操作失败，请稍后再试' });
    }
});

// 检查用户是否已收藏某问题
router.get('/questions/:id/bookmark/status', authService.verifyToken, async (req, res) => {
    try {
        const result = await questionService.checkBookmark(req.params.id, req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Check bookmark error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 获取用户收藏的问题列表
router.get('/user/bookmarks', authService.verifyToken, async (req, res) => {
    try {
        const result = await questionService.getUserBookmarks(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get user bookmarks error:', error);
        res.status(500).json({ success: false, message: '获取收藏列表失败' });
    }
});

// ========== 预约相关 ==========
router.post('/appointments', authService.verifyToken, async (req, res) => {
    const { doctorId, appointmentDate, appointmentTime } = req.body;
    
    // 合并日期和时间，生成完整的 datetime 字符串
    let fullDateTime = appointmentTime;
    if (appointmentDate && appointmentTime) {
        // 确保时间格式为 HH:mm:ss
        let timeStr = appointmentTime;
        if (timeStr.split(':').length === 2) {
            timeStr += ':00';
        } else if (!timeStr.includes(':')) {
            timeStr += ':00:00';
        }
        fullDateTime = `${appointmentDate} ${timeStr}`;
    }
    
    try {
        const result = await appointmentService.createAppointment(req.user.userId, doctorId, fullDateTime);
        res.json(result);
    } catch (error) {
        console.error('Create appointment error:', error);
        res.status(500).json({ success: false, message: '创建预约失败' });
    }
});

router.get('/appointments/user/:userId', authService.verifyToken, async (req, res) => {
    try {
        const result = await appointmentService.getUserAppointments(req.params.userId);
        res.json(result);
    } catch (error) {
        console.error('Get appointments error:', error);
        res.status(500).json({ success: false, message: '获取预约列表失败' });
    }
});

// ========== 预约管理页面专用路由 ==========
// 获取预约状态计数
router.get('/appointments/status/count', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const [pendingRows] = await db.getPool().execute(
            "SELECT COUNT(*) as count FROM appointment WHERE user_id = ? AND status = 'pending'",
            [req.user.userId]
        );
        const [approvedRows] = await db.getPool().execute(
            "SELECT COUNT(*) as count FROM appointment WHERE user_id = ? AND status = 'approved'",
            [req.user.userId]
        );
        const [rejectedRows] = await db.getPool().execute(
            "SELECT COUNT(*) as count FROM appointment WHERE user_id = ? AND status = 'rejected'",
            [req.user.userId]
        );
        res.json({
            success: true,
            counts: {
                pending: pendingRows[0].count || 0,
                approved: approvedRows[0].count || 0,
                rejected: rejectedRows[0].count || 0
            }
        });
    } catch (error) {
        console.error('Get appointment counts error:', error);
        res.status(500).json({ success: false, message: '获取预约统计失败' });
    }
});

// 获取今日待处理预约（用户端）
router.get('/appointments/today/pending', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        // 使用本地日期避免时区问题
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;
        const rows = await db.execute(
            `SELECT a.*, d.doctor_name, d.specialized as specialty
             FROM appointment a 
             LEFT JOIN doctor d ON a.doctor_id = d.doctor_id 
             WHERE a.user_id = ? AND DATE(a.appointment_time) = ? AND a.status = 'pending'
             ORDER BY a.appointment_time ASC`,
            [req.user.userId, today]
        );
        res.json({ success: true, appointments: rows });
    } catch (error) {
        console.error('Get today pending appointments error:', error);
        res.status(500).json({ success: false, message: '获取今日待处理预约失败' });
    }
});

// 获取今日预约（用户端所有状态）
router.get('/appointments/today', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        // 使用本地日期避免时区问题
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;
        const rows = await db.execute(
            `SELECT a.*, d.doctor_name, d.specialized as specialty
             FROM appointment a 
             LEFT JOIN doctor d ON a.doctor_id = d.doctor_id 
             WHERE a.user_id = ? AND DATE(a.appointment_time) = ?
             ORDER BY a.appointment_time ASC`,
            [req.user.userId, today]
        );
        res.json({ success: true, appointments: rows });
    } catch (error) {
        console.error('Get today appointments error:', error);
        res.status(500).json({ success: false, message: '获取今日预约失败' });
    }
});

// 获取历史预约记录
router.get('/appointments/history', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const { search, status, startDate, endDate, page, pageSize } = req.query;
        let sql = `SELECT a.*, d.doctor_name, d.specialized as specialty
                   FROM appointment a 
                   LEFT JOIN doctor d ON a.doctor_id = d.doctor_id 
                   WHERE a.user_id = ?`;
        let params = [req.user.userId];

        if (status) {
            sql += " AND a.status = ?";
            params.push(status);
        }
        if (search) {
            sql += " AND (d.doctor_name LIKE ? OR d.specialized LIKE ? OR a.status LIKE ?)";
            params.push('%' + search + '%', '%' + search + '%', '%' + search + '%');
        }
        if (startDate) {
            sql += " AND DATE(a.appointment_time) >= ?";
            params.push(startDate);
        }
        if (endDate) {
            sql += " AND DATE(a.appointment_time) <= ?";
            params.push(endDate);
        }
        sql += " ORDER BY a.appointment_time DESC";

        // 支持分页
        const currentPage = parseInt(page) || 1;
        const limit = parseInt(pageSize) || 20;
        const offset = (currentPage - 1) * limit;

        // 先查询总数
        const countSql = sql.replace(
            /SELECT a\.\*, d\.doctor_name, d\.specialized as specialty/g,
            'SELECT COUNT(*) as total'
        );
        const countRows = await db.execute(countSql, params);
        const total = countRows[0]?.total || 0;

        // 再查询分页数据
        sql += ` LIMIT ${limit} OFFSET ${offset}`;
        const rows = await db.execute(sql, params);

        res.json({
            success: true,
            appointments: rows,
            total: total,
            page: currentPage,
            pageSize: limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error('Get history appointments error:', error);
        res.status(500).json({ success: false, message: '获取历史预约失败' });
    }
});


// 取消预约
router.post('/appointments/:id/cancel', authService.verifyToken, async (req, res) => {
    try {
        const result = await appointmentService.cancelAppointment(req.params.id, req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Cancel appointment error:', error);
        res.status(500).json({ success: false, message: '取消预约失败' });
    }
});

// ========== 预约评价相关 ==========
// 获取可评价的预约列表（已完成但未评价的预约）
router.get('/appointments/reviewable', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            `SELECT a.*, d.doctor_name, d.specialized as specialty
             FROM appointment a 
             LEFT JOIN doctor d ON a.doctor_id = d.doctor_id 
             WHERE a.user_id = ? AND a.status = 'completed'
             AND a.id NOT IN (SELECT appointment_id FROM appointment_review WHERE appointment_id IS NOT NULL)
             ORDER BY a.appointment_time DESC`,
            [req.user.userId]
        );
        res.json({ success: true, appointments: rows });
    } catch (error) {
        console.error('Get reviewable appointments error:', error);
        res.status(500).json({ success: false, message: '获取可评价预约失败' });
    }
});

// 提交预约评价
router.post('/appointments/:id/review', authService.verifyToken, async (req, res) => {

    try {
        const { rating, comment } = req.body;
        if (!rating || rating < 1 || rating > 5) {
            return res.status(400).json({ success: false, message: '评分必须在1-5之间' });
        }
        const db = require('./services/databaseService');
        
        // 先检查预约是否存在且属于该用户
        const [apptRows] = await db.getPool().execute(
            'SELECT * FROM appointment WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.userId]
        );
        if (apptRows.length === 0) {
            return res.status(404).json({ success: false, message: '预约不存在' });
        }
        const appointment = apptRows[0];
        
        // 检查预约状态是否为 completed
        if (appointment.status !== 'completed') {
            return res.status(400).json({ success: false, message: '只能对已完成的预约进行评价' });
        }
        
        // 检查是否已经评价过
        const [existingRows] = await db.getPool().execute(
            'SELECT * FROM appointment_review WHERE appointment_id = ?',
            [req.params.id]
        );
        if (existingRows.length > 0) {
            return res.status(400).json({ success: false, message: '该预约已经评价过' });
        }
        
        // 插入评价
        await db.execute(
            'INSERT INTO appointment_review (appointment_id, user_id, doctor_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
            [req.params.id, req.user.userId, appointment.doctor_id, rating, comment || '']
        );

        // 自动更新该医生的评分（根据所有评价计算平均分）
        try {
            const reviewRows = await db.execute(
                `SELECT ROUND(AVG(rating), 1) as avg_rating FROM appointment_review WHERE doctor_id = ?`,
                [appointment.doctor_id]
            );
            const avgRating = reviewRows[0]?.avg_rating || 0;
            await db.execute(
                'UPDATE doctor SET grade = ? WHERE doctor_id = ?',
                [avgRating, appointment.doctor_id]
            );
        } catch (gradeError) {
            console.error('自动更新医生评分失败:', gradeError);
        }

        res.json({ success: true, message: '评价提交成功' });
    } catch (error) {
        console.error('Submit review error:', error);
        res.status(500).json({ success: false, message: '提交评价失败' });
    }
});

// 获取预约的评价
router.get('/appointments/:id/review', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            'SELECT * FROM appointment_review WHERE appointment_id = ?',
            [req.params.id]
        );
        if (rows.length === 0) {
            return res.json({ success: true, hasReview: false });
        }
        res.json({ success: true, hasReview: true, review: rows[0] });
    } catch (error) {
        console.error('Get review error:', error);
        res.status(500).json({ success: false, message: '获取评价失败' });
    }
});

// 获取用户的评价统计
router.get('/reviews/stats', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            `SELECT COUNT(*) as total_reviews, 
                    ROUND(AVG(rating), 1) as avg_rating,
                    COUNT(CASE WHEN rating >= 4 THEN 1 END) as good_reviews,
                    COUNT(CASE WHEN rating <= 2 THEN 1 END) as bad_reviews
             FROM appointment_review WHERE user_id = ?`,
            [req.user.userId]
        );
        const stats = rows[0] || { total_reviews: 0, avg_rating: 0, good_reviews: 0, bad_reviews: 0 };
        res.json({ success: true, stats });
    } catch (error) {
        console.error('Get review stats error:', error);
        res.status(500).json({ success: false, message: '获取评价统计失败' });
    }
});

// 获取用户的评价历史
router.get('/reviews/history', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            `SELECT r.*, d.doctor_name, d.specialized as specialty, a.appointment_time
             FROM appointment_review r
             LEFT JOIN doctor d ON r.doctor_id = d.doctor_id
             LEFT JOIN appointment a ON r.appointment_id = a.id
             WHERE r.user_id = ?
             ORDER BY r.created_at DESC`,
            [req.user.userId]
        );
        res.json({ success: true, reviews: rows });
    } catch (error) {
        console.error('Get review history error:', error);
        res.status(500).json({ success: false, message: '获取评价历史失败' });
    }
});

// ========== 最近咨询医生相关 ==========

router.get('/recent-consultations', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        // 从 conversations + messages 表查询用户最近咨询过的医生
        // 通过会话表找到用户的所有会话，再关联消息表获取最后消息时间
        const rows = await db.execute(
            `SELECT d.doctor_id, d.doctor_name, d.department, d.specialized, d.grade, d.money, d.work_year,
                    MAX(m.sent_time) as last_consult_time
             FROM conversations c
             JOIN doctor d ON c.doctor_id = d.doctor_id
             LEFT JOIN messages m ON c.conversation_id = m.conversation_id
             WHERE c.patient_id = ?
             GROUP BY d.doctor_id, d.doctor_name, d.department, d.specialized, d.grade, d.money, d.work_year
             ORDER BY last_consult_time DESC
             LIMIT 5`,
            [req.user.userId]
        );
        const data = rows.map(d => ({
            id: d.doctor_id,
            doctor_id: d.doctor_id,
            name: d.doctor_name,
            doctor_name: d.doctor_name,
            department: d.department,
            specialized: d.specialized,
            specialty: d.specialized,
            score: d.grade,
            grade: d.grade,
            price: d.money,
            money: d.money,
            experience: d.work_year > 0 ? d.work_year + '年' : '未填写',
            lastConsultTime: d.last_consult_time
        }));
        res.json({ success: true, data });
    } catch (error) {
        console.error('Get recent consultations error:', error);
        res.json({ success: true, data: [] });
    }
});

// ========== 通知提醒相关 ==========
// 获取用户已忽略的通知类型
async function getDismissedNotifications(userId) {
    const db = require('./services/databaseService');
    try {
        const rows = await db.execute(
            'SELECT dismissed_types FROM dismissed_notifications WHERE user_id = ?',
            [userId]
        );
        if (rows.length > 0 && rows[0].dismissed_types) {
            return JSON.parse(rows[0].dismissed_types);
        }
    } catch (e) {
        // 表可能不存在
    }
    return [];
}

// 获取用户的通知提醒（未读消息数、待处理预约数等）
router.get('/notifications', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const userId = req.user.userId;
        const userType = req.user.userType;
        
        // 获取已忽略的通知类型
        const dismissedTypes = await getDismissedNotifications(userId);
        
        let result = {
            success: true,
            data: {
                unreadMessages: 0,
                pendingAppointments: 0,
                todayAppointments: 0,
                notifications: []
            }
        };
        
        if (userType === 'doctor') {
            // 医生端：未读消息数（所有患者会话的未读消息总和）
            const msgRows = await db.execute(
                `SELECT COUNT(*) as count FROM messages m
                 JOIN conversations c ON m.conversation_id = c.conversation_id
                 WHERE c.doctor_id = ? AND m.sender_id != ?`,
                [userId, userId]
            );
            result.data.unreadMessages = msgRows[0]?.count || 0;
            
            // 医生端：待处理预约数
            const apptRows = await db.execute(
                "SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND status = 'pending'",
                [userId]
            );
            result.data.pendingAppointments = apptRows[0]?.count || 0;
            
            // 医生端：今日预约数（使用本地日期避免时区问题）
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const today = `${year}-${month}-${day}`;
            const todayRows = await db.execute(
                "SELECT COUNT(*) as count FROM appointment WHERE doctor_id = ? AND DATE(appointment_time) = ?",
                [userId, today]
            );
            result.data.todayAppointments = todayRows[0]?.count || 0;
            
            // 构建通知列表（排除已忽略的类型）
            if (result.data.pendingAppointments > 0 && !dismissedTypes.includes('pending_appointment')) {
                result.data.notifications.push({
                    type: 'pending_appointment',
                    message: `您有 ${result.data.pendingAppointments} 个待处理的预约`,
                    time: new Date().toISOString(),
                    link: '/doctor?view=pending'
                });
            }
            if (result.data.unreadMessages > 0 && !dismissedTypes.includes('unread_message')) {
                result.data.notifications.push({
                    type: 'unread_message',
                    message: `您有 ${result.data.unreadMessages} 条未读的患者消息`,
                    time: new Date().toISOString(),
                    link: '/doctor?view=patientChat'
                });
            }
        } else {
            // 用户端：未读消息数（医生回复的消息）
            const msgRows = await db.execute(
                `SELECT COUNT(*) as count FROM messages m
                 JOIN conversations c ON m.conversation_id = c.conversation_id
                 WHERE c.patient_id = ? AND m.sender_id != ?`,
                [userId, userId]
            );
            result.data.unreadMessages = msgRows[0]?.count || 0;
            
            // 用户端：待处理预约数
            const apptRows = await db.execute(
                "SELECT COUNT(*) as count FROM appointment WHERE user_id = ? AND status = 'pending'",
                [userId]
            );
            result.data.pendingAppointments = apptRows[0]?.count || 0;
            
            // 用户端：已通过的预约数
            const approvedRows = await db.execute(
                "SELECT COUNT(*) as count FROM appointment WHERE user_id = ? AND status = 'approved'",
                [userId]
            );
            result.data.approvedAppointments = approvedRows[0]?.count || 0;
            
            // 构建通知列表（排除已忽略的类型）
            if (result.data.pendingAppointments > 0 && !dismissedTypes.includes('pending_appointment')) {
                result.data.notifications.push({
                    type: 'pending_appointment',
                    message: `您有 ${result.data.pendingAppointments} 个预约待医生确认`,
                    time: new Date().toISOString(),
                    link: '/appointment.html'
                });
            }
            if (result.data.approvedAppointments > 0 && !dismissedTypes.includes('approved_appointment')) {
                result.data.notifications.push({
                    type: 'approved_appointment',
                    message: `您有 ${result.data.approvedAppointments} 个预约已通过`,
                    time: new Date().toISOString(),
                    link: '/appointment.html'
                });
            }
            if (result.data.unreadMessages > 0 && !dismissedTypes.includes('unread_message')) {
                result.data.notifications.push({
                    type: 'unread_message',
                    message: `您有 ${result.data.unreadMessages} 条未读的医生回复`,
                    time: new Date().toISOString(),
                    link: '/consult.html'
                });
            }
        }
        
        res.json(result);
    } catch (error) {
        console.error('[Notifications] Error:', error.message);
        res.status(500).json({ success: false, message: '获取通知失败: ' + error.message });
    }
});

// 删除/忽略某类通知
router.delete('/notifications/:type', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const userId = req.user.userId;
        const type = req.params.type;
        
        // 获取当前已忽略的类型
        let dismissedTypes = await getDismissedNotifications(userId);
        
        // 如果该类型尚未被忽略，则添加
        if (!dismissedTypes.includes(type)) {
            dismissedTypes.push(type);
        }
        
        // 确保 dismissed_notifications 表存在
        try {
            await db.execute(
                `CREATE TABLE IF NOT EXISTS dismissed_notifications (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    user_id INT NOT NULL UNIQUE,
                    dismissed_types TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )`
            );
        } catch (e) {
            // 表已存在
        }
        
        // 插入或更新
        await db.execute(
            `INSERT INTO dismissed_notifications (user_id, dismissed_types) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE dismissed_types = ?`,
            [userId, JSON.stringify(dismissedTypes), JSON.stringify(dismissedTypes)]
        );
        
        res.json({ success: true, message: '通知已忽略' });
    } catch (error) {
        console.error('[DismissNotification] Error:', error.message);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// ========== 咨询记录相关（从 counseling_records 表） ==========
router.get('/consult-records', authService.verifyToken, async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 7;
    try {
        const result = await consultService.getConsultRecords(req.user.userId, page, limit);
        res.json(result);
    } catch (error) {
        console.error('Get records error:', error);
        res.status(500).json({ success: false, message: '获取咨询记录失败' });
    }
});

router.get('/consult-stats', authService.verifyToken, async (req, res) => {
    try {
        const result = await consultService.getConsultStats(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get stats error:', error);
        res.status(500).json({ success: false, message: '获取统计数据失败' });
    }
});

// ========== 用户端咨询记录（从 messages 表统计，类似医生端） ==========
router.get('/user/consultations', authService.verifyToken, async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        console.log('[UserConsultations] Route called, userId:', req.user.userId, 'page:', page, 'limit:', limit);
        const result = await chatService.getUserConsultations(req.user.userId, page, limit);
        console.log('[UserConsultations] Result count:', result.data ? result.data.length : 0);
        res.json(result);
    } catch (error) {
        console.error('[UserConsultations] Error:', error.message);
        console.error('[UserConsultations] Stack:', error.stack);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 用户端咨询统计（从 messages 表统计）
router.get('/user/consult-stats', authService.verifyToken, async (req, res) => {
    try {
        console.log('[UserConsultStats] Route called, userId:', req.user.userId);
        const result = await chatService.getUserConsultStats(req.user.userId);
        console.log('[UserConsultStats] Result:', JSON.stringify(result));
        res.json(result);
    } catch (error) {
        console.error('[UserConsultStats] Error:', error.message);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// ========== 聊天相关 ==========
router.get('/conversations', authService.verifyToken, async (req, res) => {
    try {
        const result = await chatService.getConversations(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get conversations error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 获取单个会话详情（含消息列表）
router.get('/conversations/:id', authService.verifyToken, async (req, res) => {
    try {
        const result = await chatService.getConversation(req.params.id);
        if (!result.success) return res.status(404).json(result);
        res.json(result);
    } catch (error) {
        console.error('Get conversation error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 创建新会话
router.post('/conversations/new', authService.verifyToken, async (req, res) => {
    try {
        const doctorId = parseInt(req.body.doctorId, 10);
        if (!doctorId || isNaN(doctorId)) {
            return res.status(400).json({ success: false, message: '请提供有效的医生ID' });
        }
        console.log('[CreateConversation] userId:', req.user.userId, 'doctorId:', doctorId);
        const result = await chatService.createConversation(req.user.userId, doctorId);
        console.log('[CreateConversation] result:', JSON.stringify(result));
        if (!result.success) {
            return res.status(400).json(result);
        }
        res.json(result);
    } catch (error) {
        console.error('[CreateConversation] Error:', error.message);
        console.error('[CreateConversation] Stack:', error.stack);
        res.status(500).json({ success: false, message: '操作失败: ' + error.message });
    }
});

// 检查会话状态
router.get('/conversations/:id/status', authService.verifyToken, async (req, res) => {
    try {
        const exists = await chatService.checkConversationExists(req.params.id);
        res.json({ success: true, initialized: exists });
    } catch (error) {
        console.error('Check conversation status error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 发送消息（通用接口）
router.post('/messages/send', authService.verifyToken, async (req, res) => {
    try {
        const { conversationId, content, senderType } = req.body;
        if (!conversationId || !content) {
            return res.status(400).json({ success: false, message: '缺少必要参数' });
        }
        const result = await chatService.sendMessage(conversationId, req.user.userId, content);
        res.json(result);
    } catch (error) {
        console.error('Send message error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

router.get('/conversations/:id/messages', authService.verifyToken, async (req, res) => {
    try {
        const result = await chatService.getMessages(req.params.id);
        res.json(result);
    } catch (error) {
        console.error('Get messages error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

router.post('/conversations/:id/messages', authService.verifyToken, async (req, res) => {
    try {
        const result = await chatService.sendMessage(req.params.id, req.user.userId, req.body.content);
        res.json(result);
    } catch (error) {
        console.error('Send message error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});


// ========== 设备相关 ==========
router.get('/devices', authService.verifyToken, async (req, res) => {
    try {
        const result = await deviceService.getUserDevices(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get devices error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// ========== 首页概览相关 ==========
// 仪表盘统计数据（前端 main.html 调用）
router.get('/dashboard/stats', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');

        const questionRows = await db.execute('SELECT COUNT(*) as count FROM question');
        const doctorRows = await db.execute('SELECT COUNT(*) as count FROM doctor');
        const appointmentRows = await db.execute(
            'SELECT COUNT(*) as count FROM appointment WHERE user_id = ?',
            [req.user.userId]
        );
        const consultRows = await db.execute(
            'SELECT COUNT(*) as count FROM counseling_records WHERE user_id = ?',
            [req.user.userId]
        );

        res.json({
            success: true,
            data: {
                totals: {
                    questions: questionRows[0].count || 0,
                    doctors: doctorRows[0].count || 0,
                    appointments: appointmentRows[0].count || 0,
                    records: consultRows[0].count || 0
                }
            }
        });
    } catch (error) {
        console.error('Get dashboard stats error:', error);
        res.status(500).json({ success: false, message: '获取统计数据失败' });
    }
});

// 基础统计数据（兼容旧接口）
router.get('/basic-stats', authService.verifyToken, async (req, res) => {
    try {
        const db = require('./services/databaseService');

        const questionRows = await db.execute('SELECT COUNT(*) as count FROM question');
        const doctorRows = await db.execute('SELECT COUNT(*) as count FROM doctor');
        const appointmentRows = await db.execute(
            'SELECT COUNT(*) as count FROM appointment WHERE user_id = ?',
            [req.user.userId]
        );
        const consultRows = await db.execute(
            'SELECT COUNT(*) as count FROM counseling_records WHERE user_id = ?',
            [req.user.userId]
        );

        res.json({
            success: true,
            questionCount: questionRows[0].count || 0,
            doctorCount: doctorRows[0].count || 0,
            appointmentCount: appointmentRows[0].count || 0,
            consultationCount: consultRows[0].count || 0
        });
    } catch (error) {
        console.error('Get basic stats error:', error);
        res.status(500).json({ success: false, message: '获取统计数据失败' });
    }
});

// 热门问题
router.get('/hot-questions', async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            `SELECT q.simple_description as title, q.question_type as type, q.question_like as likeCount,
                    u.sname as userName, q.*
             FROM question q 
             LEFT JOIN user u ON q.user_id = u.user_id 
             ORDER BY q.question_time DESC 
             LIMIT 6`
        );
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error('Get hot questions error:', error);
        res.status(500).json({ success: false, message: '获取热门问题失败' });
    }
});

// 推荐咨询师
router.get('/recommended-consultants', async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            `SELECT d.*, 
                    COALESCE((SELECT COUNT(*) FROM appointment WHERE doctor_id = d.doctor_id), 0) as appointmentCount
             FROM doctor d 
             ORDER BY d.grade DESC 
             LIMIT 5`
        );
        // 将 grade 映射为 score 以便前端统一使用
        const data = rows.map(d => ({ ...d, score: d.grade }));
        res.json({ success: true, data });
    } catch (error) {
        console.error('Get recommended consultants error:', error);
        res.status(500).json({ success: false, message: '获取推荐咨询师失败' });
    }
});

// ========== 情绪日记相关 ==========
// 保存/更新情绪日记
router.post('/mood-diary', authService.verifyToken, async (req, res) => {
    try {
        const { diaryDate, moodScore, sleepQuality, emotionTags, eventRecord, allowShare } = req.body;
        if (!diaryDate || !moodScore) {
            return res.status(400).json({ success: false, message: '缺少必要参数' });
        }
        const result = await moodDiaryService.saveDiary(req.user.userId, {
            diaryDate, moodScore, sleepQuality, emotionTags, eventRecord, allowShare
        });
        res.json(result);
    } catch (error) {
        console.error('Save mood diary error:', error);
        res.status(500).json({ success: false, message: '保存日记失败' });
    }
});

// 获取日期范围内的日记列表
router.get('/mood-diary', authService.verifyToken, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        if (!startDate || !endDate) {
            return res.status(400).json({ success: false, message: '请提供日期范围' });
        }
        const result = await moodDiaryService.getDiariesByDateRange(req.user.userId, startDate, endDate);
        res.json(result);
    } catch (error) {
        console.error('Get mood diaries error:', error);
        res.status(500).json({ success: false, message: '获取日记列表失败' });
    }
});

// 获取今日日记（用于恢复表单状态）
router.get('/mood-diary/today', authService.verifyToken, async (req, res) => {
    try {
        const today = new Date();
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        const todayStr = `${y}-${m}-${d}`;
        const result = await moodDiaryService.getDiaryByDate(req.user.userId, todayStr);
        res.json(result);
    } catch (error) {
        console.error('Get today mood diary error:', error);
        res.status(500).json({ success: false, message: '获取今日日记失败' });
    }
});

// 获取情绪统计数据
router.get('/mood-stats', authService.verifyToken, async (req, res) => {
    try {
        const days = parseInt(req.query.days) || 30;
        const result = await moodDiaryService.getMoodStats(req.user.userId, days);
        res.json(result);
    } catch (error) {
        console.error('Get mood stats error:', error);
        res.status(500).json({ success: false, message: '获取情绪统计失败' });
    }
});

// 添加自定义情绪标签
router.post('/mood-custom-tag', authService.verifyToken, async (req, res) => {
    try {
        const { tagName } = req.body;
        if (!tagName || !tagName.trim()) {
            return res.status(400).json({ success: false, message: '标签名称不能为空' });
        }
        const result = await moodDiaryService.addCustomTag(req.user.userId, tagName.trim());
        res.json(result);
    } catch (error) {
        console.error('Add custom tag error:', error);
        res.status(500).json({ success: false, message: '添加标签失败' });
    }
});

// 获取用户的自定义情绪标签列表
router.get('/mood-custom-tags', authService.verifyToken, async (req, res) => {
    try {
        const result = await moodDiaryService.getCustomTags(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get custom tags error:', error);
        res.status(500).json({ success: false, message: '获取标签列表失败' });
    }
});

// 删除自定义情绪标签
router.delete('/mood-custom-tag/:tagName', authService.verifyToken, async (req, res) => {
    try {
        const result = await moodDiaryService.deleteCustomTag(req.user.userId, req.params.tagName);
        res.json(result);
    } catch (error) {
        console.error('Delete custom tag error:', error);
        res.status(500).json({ success: false, message: '删除标签失败' });
    }
});

// ========== 医生搜索/筛选 API ==========
router.get('/doctors/search', async (req, res) => {
    try {
        const { keyword, department, minPrice, maxPrice, minScore, sortBy } = req.query;
        let sql = 'SELECT * FROM doctor WHERE 1=1';
        let params = [];

        if (keyword) {
            sql += ' AND (doctor_name LIKE ? OR specialized LIKE ? OR department LIKE ? OR introduction LIKE ?)';
            const kw = '%' + keyword + '%';
            params.push(kw, kw, kw, kw);
        }
        if (department) {
            sql += ' AND department = ?';
            params.push(department);
        }
        if (minPrice) {
            sql += ' AND money >= ?';
            params.push(parseInt(minPrice));
        }
        if (maxPrice) {
            sql += ' AND money <= ?';
            params.push(parseInt(maxPrice));
        }
        if (minScore) {
            sql += ' AND grade >= ?';
            params.push(parseFloat(minScore));
        }

        // 排序
        switch (sortBy) {
            case 'price_asc': sql += ' ORDER BY money ASC'; break;
            case 'price_desc': sql += ' ORDER BY money DESC'; break;
            case 'score': sql += ' ORDER BY grade DESC'; break;
            case 'experience': sql += ' ORDER BY work_year DESC'; break;
            default: sql += ' ORDER BY grade DESC, work_year DESC';
        }

        const db = require('./services/databaseService');
        const rows = await db.execute(sql, params);
        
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
            achievements: d.achievements
        }));
        res.json({ success: true, data: mapped, total: mapped.length });
    } catch (error) {
        console.error('Search doctors error:', error);
        res.status(500).json({ success: false, message: '搜索医生失败' });
    }
});

// 获取所有科室列表
router.get('/departments', async (req, res) => {
    try {
        const db = require('./services/databaseService');
        const rows = await db.execute(
            'SELECT DISTINCT department FROM doctor WHERE department IS NOT NULL AND department != "" ORDER BY department'
        );
        res.json({ success: true, data: rows.map(r => r.department) });
    } catch (error) {
        console.error('Get departments error:', error);
        res.status(500).json({ success: false, message: '获取科室列表失败' });
    }
});

// ========== 预约提醒 API ==========
// 获取用户的预约提醒列表
router.get('/reminders', authService.verifyToken, async (req, res) => {
    try {
        const result = await reminderService.getUserReminders(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get reminders error:', error);
        res.status(500).json({ success: false, message: '获取提醒失败' });
    }
});

// 标记提醒为已读
router.patch('/reminders/:id/read', authService.verifyToken, async (req, res) => {
    try {
        const result = await reminderService.markReminderRead(req.params.id, req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Mark reminder read error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 标记所有提醒为已读
router.patch('/reminders/read-all', authService.verifyToken, async (req, res) => {
    try {
        const result = await reminderService.markAllRemindersRead(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Mark all reminders read error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// 删除提醒
router.delete('/reminders/:id', authService.verifyToken, async (req, res) => {
    try {
        const result = await reminderService.deleteReminder(req.params.id, req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Delete reminder error:', error);
        res.status(500).json({ success: false, message: '操作失败' });
    }
});

// ========== 病历管理 API ==========
// 获取用户的病历列表
router.get('/medical-records', authService.verifyToken, async (req, res) => {
    try {
        const result = await medicalHistoryService.getUserRecords(req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get medical records error:', error);
        res.status(500).json({ success: false, message: '获取病历失败' });
    }
});

// 获取单个病历详情
router.get('/medical-records/:id', authService.verifyToken, async (req, res) => {
    try {
        const result = await medicalHistoryService.getRecordById(req.params.id, req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Get medical record error:', error);
        res.status(500).json({ success: false, message: '获取病历详情失败' });
    }
});

// 医生端 - 获取患者的病历列表
router.get('/doctors/patients/:patientId/medical-records', authService.verifyToken, async (req, res) => {
    try {
        const doctorId = req.user.userId;
        const patientId = parseInt(req.params.patientId);
        const result = await medicalHistoryService.getPatientRecords(doctorId, patientId);
        res.json(result);
    } catch (error) {
        console.error('Get patient medical records error:', error);
        res.status(500).json({ success: false, message: '获取患者病历失败' });
    }
});

// 医生端 - 创建/更新病历
router.post('/doctors/patients/:patientId/medical-records', authService.verifyToken, async (req, res) => {
    try {
        const doctorId = req.user.userId;
        const patientId = parseInt(req.params.patientId);
        const { appointmentId, content, status } = req.body;
        const result = await medicalHistoryService.createOrUpdateRecord(doctorId, patientId, appointmentId, content, status);
        res.json(result);
    } catch (error) {
        console.error('Create medical record error:', error);
        res.status(500).json({ success: false, message: '创建病历失败' });
    }
});

// 医生端 - 更新病历状态
router.patch('/medical-records/:id/status', authService.verifyToken, async (req, res) => {
    try {
        const result = await medicalHistoryService.updateRecordStatus(req.params.id, req.user.userId, req.body.status);
        res.json(result);
    } catch (error) {
        console.error('Update medical record status error:', error);
        res.status(500).json({ success: false, message: '更新病历状态失败' });
    }
});

// 用户端 - 删除病历
router.delete('/medical-records/:id', authService.verifyToken, async (req, res) => {
    try {
        const result = await medicalHistoryService.deleteRecord(req.params.id, req.user.userId);
        res.json(result);
    } catch (error) {
        console.error('Delete medical record error:', error);
        res.status(500).json({ success: false, message: '删除病历失败' });
    }
});


// ========== 挂载路由 ==========
app.use('/api', router);

// ========== 创建 HTTP 服务器并集成 WebSocket ==========
const server = http.createServer(app);
initSocketIO(server);

// ========== 启动服务 ==========
server.listen(port, () => {
    console.log('服务已启动，端口：' + port);
    emailService.cleanupExpiredCodes();
    
    // 启动预约提醒检查定时任务（每5分钟检查一次）
    setInterval(async () => {
        try {
            await reminderService.checkAndSendReminders();
        } catch (e) {
            console.error('[Reminder] 定时检查提醒失败:', e.message);
        }
    }, 5 * 60 * 1000);
    
    console.log('[Reminder] 预约提醒定时任务已启动（每5分钟检查一次）');
});
