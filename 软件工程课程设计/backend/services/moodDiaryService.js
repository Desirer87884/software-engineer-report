const db = require('./databaseService');

/**
 * 创建或更新情绪日记
 */
async function saveDiary(userId, { diaryDate, moodScore, sleepQuality, emotionTags, eventRecord, allowShare }) {
    // 检查当天是否已有日记
    const existing = await db.execute(
        'SELECT id FROM mood_diary WHERE user_id = ? AND diary_date = ?',
        [userId, diaryDate]
    );

    if (existing.length > 0) {
        // 更新
        await db.execute(
            `UPDATE mood_diary SET mood_score = ?, sleep_quality = ?, emotion_tags = ?, 
             event_record = ?, allow_share = ? WHERE user_id = ? AND diary_date = ?`,
            [moodScore, sleepQuality, emotionTags || null, eventRecord || null, allowShare !== undefined ? allowShare : 1, userId, diaryDate]
        );
        return { success: true, message: '日记更新成功', isNew: false };
    } else {
        // 创建
        await db.execute(
            `INSERT INTO mood_diary (user_id, diary_date, mood_score, sleep_quality, emotion_tags, event_record, allow_share) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [userId, diaryDate, moodScore, sleepQuality || null, emotionTags || null, eventRecord || null, allowShare !== undefined ? allowShare : 1]
        );
        return { success: true, message: '日记保存成功', isNew: true };
    }
}

/**
 * 获取某天的日记
 */
async function getDiaryByDate(userId, date) {
    const rows = await db.execute(
        'SELECT * FROM mood_diary WHERE user_id = ? AND diary_date = ?',
        [userId, date]
    );
    return { success: true, diary: rows.length > 0 ? rows[0] : null };
}

/**
 * 获取日期范围内的日记列表
 */
async function getDiariesByDateRange(userId, startDate, endDate) {
    const rows = await db.execute(
        `SELECT id, diary_date, mood_score, sleep_quality, emotion_tags, event_record, allow_share, created_at, updated_at
         FROM mood_diary 
         WHERE user_id = ? AND diary_date >= ? AND diary_date <= ?
         ORDER BY diary_date DESC`,
        [userId, startDate, endDate]
    );
    return { success: true, diaries: rows };
}

/**
 * 获取所有日记（按月）
 */
async function getDiariesByMonth(userId, year, month) {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    // 使用本地日期，避免 toISOString() 的 UTC 时区偏移问题
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return getDiariesByDateRange(userId, startDate, endDate);
}

/**
 * 获取情绪统计数据
 */
async function getMoodStats(userId, days = 30) {
    const now = new Date();
    // 使用本地日期字符串，避免 toISOString() 的 UTC 时区偏移问题
    const formatLocalDate = (d) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };
    const endDate = new Date(now);
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - days);
    const startStr = formatLocalDate(startDate);
    const endStr = formatLocalDate(endDate);

    // 获取日期范围内的日记
    const diaries = await db.execute(
        `SELECT diary_date, mood_score, sleep_quality, emotion_tags
         FROM mood_diary 
         WHERE user_id = ? AND diary_date >= ? AND diary_date <= ?
         ORDER BY diary_date ASC`,
        [userId, startStr, endStr]
    );

    // 计算统计数据
    const moodScores = diaries.map(d => ({ date: d.diary_date, score: d.mood_score }));
    const avgMood = diaries.length > 0 
        ? (diaries.reduce((sum, d) => sum + d.mood_score, 0) / diaries.length).toFixed(1) 
        : 0;

    // 情绪标签统计
    const tagCount = {};
    diaries.forEach(d => {
        if (d.emotion_tags) {
            d.emotion_tags.split(',').forEach(tag => {
                const t = tag.trim();
                if (t) tagCount[t] = (tagCount[t] || 0) + 1;
            });
        }
    });
    const tagStats = Object.entries(tagCount).map(([name, count]) => ({ name, count }));

    // 睡眠-情绪关联
    const sleepMoodData = diaries
        .filter(d => d.sleep_quality !== null)
        .map(d => ({ sleep: d.sleep_quality, mood: d.mood_score, date: d.diary_date }));

    return {
        success: true,
        stats: {
            totalDays: diaries.length,
            avgMood: parseFloat(avgMood),
            moodScores,
            tagStats,
            sleepMoodData
        }
    };
}

/**
 * 添加自定义情绪标签
 */
async function addCustomTag(userId, tagName) {
    // 检查是否已存在
    const existing = await db.execute(
        'SELECT id FROM mood_custom_tag WHERE user_id = ? AND tag_name = ?',
        [userId, tagName]
    );
    if (existing.length > 0) {
        return { success: false, message: '标签已存在' };
    }
    await db.execute(
        'INSERT INTO mood_custom_tag (user_id, tag_name) VALUES (?, ?)',
        [userId, tagName]
    );
    return { success: true, message: '标签添加成功' };
}

/**
 * 获取用户的自定义情绪标签
 */
async function getCustomTags(userId) {
    const rows = await db.execute(
        'SELECT id, tag_name FROM mood_custom_tag WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
    );
    return { success: true, tags: rows.map(r => r.tag_name) };
}

/**
 * 删除自定义情绪标签
 */
async function deleteCustomTag(userId, tagName) {
    await db.execute(
        'DELETE FROM mood_custom_tag WHERE user_id = ? AND tag_name = ?',
        [userId, tagName]
    );
    return { success: true, message: '标签已删除' };
}

module.exports = {
    saveDiary,
    getDiaryByDate,
    getDiariesByDateRange,
    getDiariesByMonth,
    getMoodStats,
    addCustomTag,
    getCustomTags,
    deleteCustomTag
};
