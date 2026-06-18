const db = require('./databaseService');

/**
 * 获取所有问题列表（支持按类型筛选、分页、排序）
 */
async function getQuestions({ type, page, sortBy } = {}) {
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
    const countRows = await db.execute(countSql, countParams);
    const total = countRows[0]?.total || 0;
    const totalPages = Math.ceil(total / pageSize);

    // 查询列表（LIMIT/OFFSET 使用模板字符串避免 mysql2 execute 的参数绑定问题）
    let sql = `SELECT q.*, u.sname as user_name,
               (SELECT COUNT(*) FROM question_review qr WHERE qr.question_id = q.question_id) as reply_count
               FROM question q 
               LEFT JOIN user u ON q.user_id = u.user_id`;
    let params = [];

    if (type) {
        sql += ' WHERE q.question_type = ?';
        params.push(type);
    }

    // 排序
    if (sortBy === 'hot') {
        sql += ' ORDER BY q.question_like DESC, q.question_time DESC';
    } else {
        sql += ' ORDER BY q.question_time DESC';
    }

    // 分页（直接拼接 LIMIT/OFFSET 数值，避免参数化问题）
    sql += ` LIMIT ${pageSize} OFFSET ${offset}`;

    const rows = await db.execute(sql, params);
    return { success: true, questions: rows, pagination: { currentPage: pageNum, totalPages, total } };
}

/**
 * 创建问题
 */
async function createQuestion(userId, { question_type, simple_description, succinct_elucidation }) {
    // 确保 user 表中存在该用户记录（处理注册时未同步插入 user 表的存量用户）
    const userRows = await db.execute('SELECT * FROM user WHERE user_id = ?', [userId]);
    if (userRows.length === 0) {
        const loginRows = await db.execute('SELECT * FROM login WHERE user_id = ?', [userId]);
        if (loginRows.length > 0) {
            await db.execute(
                'INSERT INTO user (user_id, sname, phone) VALUES (?, ?, ?)',
                [userId, loginRows[0].username, loginRows[0].phone]
            );
        }
    }
    const result = await db.execute(
        'INSERT INTO question (user_id, question_time, question_type, simple_description, succinct_elucidation) VALUES (?, NOW(), ?, ?, ?)',
        [userId, question_type, simple_description, succinct_elucidation]
    );
    // 返回完整的问题数据，供前端直接使用
    const newQuestionId = result.insertId;
    const newRows = await db.execute(
        `SELECT q.*, u.sname as user_name 
         FROM question q 
         LEFT JOIN user u ON q.user_id = u.user_id 
         WHERE q.question_id = ?`,
        [newQuestionId]
    );
    if (newRows.length > 0) {
        const q = newRows[0];
        return {
            success: true,
            message: '问题创建成功',
            question: {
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
                user_name: q.user_name
            }
        };
    }
    return { success: true, message: '问题创建成功' };
}

/**
 * 获取问题的回复列表
 */
async function getQuestionReviews(questionId) {
    const rows = await db.execute(
        `SELECT qr.*, d.doctor_name 
         FROM question_review qr 
         LEFT JOIN doctor d ON qr.doctor_id = d.doctor_id 
         WHERE qr.question_id = ? 
         ORDER BY qr.review_time DESC`,
        [questionId]
    );
    return { success: true, reviews: rows };
}

/**
 * 创建问题回复
 */
async function createReview(doctorId, questionId, review) {
    await db.execute(
        'INSERT INTO question_review (doctor_id, question_id, review, review_time) VALUES (?, ?, ?, NOW())',
        [doctorId, questionId, review]
    );
    // 返回完整的回复数据（含医生姓名）
    const rows = await db.execute(
        `SELECT qr.*, d.doctor_name 
         FROM question_review qr 
         LEFT JOIN doctor d ON qr.doctor_id = d.doctor_id 
         WHERE qr.review_id = LAST_INSERT_ID()`,
        []
    );
    const reviewData = rows.length > 0 ? rows[0] : null;
    return { 
        success: true, 
        message: '回复创建成功',
        review: reviewData ? {
            review_id: reviewData.review_id,
            doctor_id: reviewData.doctor_id,
            question_id: reviewData.question_id,
            review: reviewData.review,
            review_time: reviewData.review_time,
            doctor_name: reviewData.doctor_name || '医生'
        } : null
    };
}

/**
 * 点赞/取消点赞问题
 */
async function likeQuestion(questionId, userId) {
    // 先查询当前点赞数
    const rows = await db.execute(
        'SELECT question_like FROM question WHERE question_id = ?',
        [questionId]
    );
    if (!rows || rows.length === 0) {
        return { success: false, message: '问题不存在' };
    }
    const currentLikes = rows[0].question_like || 0;
    const newLikes = currentLikes + 1;
    await db.execute(
        'UPDATE question SET question_like = ? WHERE question_id = ?',
        [newLikes, questionId]
    );
    return { success: true, likesCount: newLikes };
}

/**
 * 收藏问题
 */
async function bookmarkQuestion(questionId, userId) {
    // 检查是否已收藏
    const existing = await db.execute(
        'SELECT id FROM question_bookmark WHERE user_id = ? AND question_id = ?',
        [userId, questionId]
    );
    if (existing.length > 0) {
        // 已收藏，取消收藏
        await db.execute(
            'DELETE FROM question_bookmark WHERE user_id = ? AND question_id = ?',
            [userId, questionId]
        );
        return { success: true, bookmarked: false, message: '已取消收藏' };
    } else {
        // 未收藏，添加收藏
        await db.execute(
            'INSERT INTO question_bookmark (user_id, question_id) VALUES (?, ?)',
            [userId, questionId]
        );
        return { success: true, bookmarked: true, message: '收藏成功' };
    }
}

/**
 * 获取用户收藏的问题列表
 */
async function getUserBookmarks(userId) {
    const rows = await db.execute(
        `SELECT qb.question_id, qb.created_at as bookmark_time,
                q.*, u.sname as user_name,
                (SELECT COUNT(*) FROM question_review qr WHERE qr.question_id = q.question_id) as reply_count
         FROM question_bookmark qb
         JOIN question q ON qb.question_id = q.question_id
         LEFT JOIN user u ON q.user_id = u.user_id
         WHERE qb.user_id = ?
         ORDER BY qb.created_at DESC`,
        [userId]
    );
    return { success: true, bookmarks: rows };
}

/**
 * 检查用户是否已收藏某问题
 */
async function checkBookmark(questionId, userId) {
    const rows = await db.execute(
        'SELECT id FROM question_bookmark WHERE user_id = ? AND question_id = ?',
        [userId, questionId]
    );
    return { success: true, bookmarked: rows.length > 0 };
}

module.exports = {
    getQuestions,
    createQuestion,
    getQuestionReviews,
    createReview,
    likeQuestion,
    bookmarkQuestion,
    getUserBookmarks,
    checkBookmark
};
