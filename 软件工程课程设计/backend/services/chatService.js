const db = require('./databaseService');

/**
 * 获取用户的会话列表
 */
async function getConversations(userId) {
    const rows = await db.execute(
        `SELECT c.*, d.doctor_name 
         FROM conversations c 
         LEFT JOIN doctor d ON c.doctor_id = d.doctor_id 
         WHERE c.patient_id = ? 
         ORDER BY c.created_at DESC`,
        [userId]
    );
    return { success: true, conversations: rows };
}

/**
 * 获取医生的会话列表（医生端查看患者发来的会话）
 */
async function getDoctorConversations(doctorId) {
    const rows = await db.execute(
        `SELECT c.*, u.sname as patient_name, u.sex as patient_sex, u.age as patient_age,
                (SELECT content FROM messages WHERE conversation_id = c.conversation_id ORDER BY sent_time DESC LIMIT 1) as last_message,
                (SELECT sent_time FROM messages WHERE conversation_id = c.conversation_id ORDER BY sent_time DESC LIMIT 1) as last_message_time,
                (SELECT COUNT(*) FROM messages WHERE conversation_id = c.conversation_id AND sender_id != ? AND (c.doctor_last_read_time IS NULL OR sent_time > c.doctor_last_read_time)) as unread_count
         FROM conversations c 
         LEFT JOIN user u ON c.patient_id = u.user_id 
         WHERE c.doctor_id = ? 
         ORDER BY COALESCE((SELECT sent_time FROM messages WHERE conversation_id = c.conversation_id ORDER BY sent_time DESC LIMIT 1), c.created_at) DESC`,
        [doctorId, doctorId]
    );
    
    // 按患者合并会话：同一个患者有多个会话时合并为一个
    const mergedMap = new Map();
    for (const row of rows) {
        const patientId = row.patient_id;
        if (mergedMap.has(patientId)) {
            // 合并到已有记录
            const existing = mergedMap.get(patientId);
            existing.conversation_ids.push(row.conversation_id);
            // 使用最新的消息（保留时间最晚的消息）
            if (row.last_message_time && (!existing.last_message_time || new Date(row.last_message_time) > new Date(existing.last_message_time))) {
                existing.last_message = row.last_message;
                existing.last_message_time = row.last_message_time;
            }
            // 累加未读数
            existing.unread_count = (existing.unread_count || 0) + (row.unread_count || 0);
            // 使用最新的会话ID作为主会话ID
            existing.conversation_id = row.conversation_id;
        } else {
            mergedMap.set(patientId, {
                ...row,
                conversation_ids: [row.conversation_id]
            });
        }
    }
    
    const merged = Array.from(mergedMap.values());
    // 按最后消息时间排序
    merged.sort((a, b) => {
        const timeA = a.last_message_time ? new Date(a.last_message_time) : new Date(0);
        const timeB = b.last_message_time ? new Date(b.last_message_time) : new Date(0);
        return timeB - timeA;
    });
    
    return { success: true, conversations: merged };
}

/**
 * 标记会话为已读（更新医生最后阅读时间）
 */
async function markConversationAsRead(conversationId) {
    await db.execute(
        'UPDATE conversations SET doctor_last_read_time = NOW() WHERE conversation_id = ?',
        [conversationId]
    );
}

/**
 * 获取会话详情（含消息），同时标记为已读
 */
async function getConversation(conversationId) {
    const rows = await db.execute(
        'SELECT * FROM conversations WHERE conversation_id = ?',
        [conversationId]
    );
    if (rows.length === 0) {
        return { success: false, message: '会话不存在' };
    }
    // 标记医生已读此会话
    await markConversationAsRead(conversationId);
    const messages = await db.execute(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY sent_time ASC',
        [conversationId]
    );
    const mappedMessages = messages.map(m => ({
        id: m.id,
        conversationId: m.conversation_id,
        senderId: m.sender_id,
        content: m.content,
        senderType: m.sender_id === rows[0].patient_id ? 'user' : 'doctor',
        timestamp: m.sent_time
    }));
    console.log('[getConversation] conversationId:', conversationId, 'patient_id:', rows[0].patient_id, 'messages count:', mappedMessages.length);
    mappedMessages.forEach(m => console.log('[getConversation] msg id:', m.id, 'senderId:', m.senderId, 'senderType:', m.senderType, 'content:', m.content.substring(0, 30)));
    
    // 获取该患者与同一医生之间的所有会话ID（用于前端轮询所有会话中的医生回复）
    const allConversationRows = await db.execute(
        'SELECT conversation_id FROM conversations WHERE patient_id = ? AND doctor_id = ? ORDER BY created_at ASC',
        [rows[0].patient_id, rows[0].doctor_id]
    );
    const conversationIds = allConversationRows.map(c => c.conversation_id);
    
    return {
        success: true,
        conversation: {
            ...rows[0],
            conversation_ids: conversationIds
        },
        messages: mappedMessages
    };
}


/**
 * 获取患者与医生的合并会话（合并同一患者的所有会话消息）
 * 医生端使用此接口查看某个患者的完整聊天记录
 */
async function getPatientMergedConversation(patientId, doctorId) {
    // 查找该患者与医生之间的所有会话
    const conversationRows = await db.execute(
        'SELECT * FROM conversations WHERE patient_id = ? AND doctor_id = ? ORDER BY created_at ASC',
        [patientId, doctorId]
    );
    
    if (conversationRows.length === 0) {
        return { success: false, message: '未找到会话' };
    }
    
    // 收集所有会话ID
    const conversationIds = conversationRows.map(c => c.conversation_id);
    const latestConversation = conversationRows[conversationRows.length - 1];
    
    // 标记所有会话为已读
    for (const cId of conversationIds) {
        await markConversationAsRead(cId);
    }
    
    // 查询该患者与医生之间的所有消息（跨所有会话）
    const placeholders = conversationIds.map(() => '?').join(',');
    const messages = await db.execute(
        `SELECT * FROM messages WHERE conversation_id IN (${placeholders}) ORDER BY sent_time ASC`,
        conversationIds
    );
    
    return {
        success: true,
        conversation: {
            ...latestConversation,
            conversation_ids: conversationIds,
            all_conversation_ids: conversationIds
        },
        messages: messages.map(m => ({
            id: m.id,
            conversationId: m.conversation_id,
            senderId: m.sender_id,
            content: m.content,
            senderType: m.sender_id === patientId ? 'user' : 'doctor',
            timestamp: m.sent_time
        }))
    };
}

/**
 * 创建新会话
 */
async function createConversation(patientId, doctorId) {
    // 确保用户在 user 表中存在（conversations 表有外键约束关联 user 表）
    const userRows = await db.execute('SELECT COUNT(*) as count FROM user WHERE user_id = ?', [patientId]);
    if (userRows[0].count === 0) {
        // 如果用户不在 user 表中，自动创建一条记录
        const loginRows = await db.execute('SELECT username, phone FROM login WHERE user_id = ?', [patientId]);
        if (loginRows.length > 0) {
            await db.execute(
                'INSERT INTO user (user_id, sname, phone) VALUES (?, ?, ?)',
                [patientId, loginRows[0].username, loginRows[0].phone]
            );
        } else {
            return { success: false, message: '用户不存在' };
        }
    }

    const pool = db.getPool();
    const [result] = await pool.execute(
        'INSERT INTO conversations (patient_id, doctor_id, created_at) VALUES (?, ?, NOW())',
        [patientId, doctorId]
    );
    const conversationId = result.insertId;
    return { success: true, conversationId };
}

/**
 * 获取会话中的消息
 */
async function getMessages(conversationId) {
    const rows = await db.execute(
        'SELECT * FROM messages WHERE conversation_id = ? ORDER BY sent_time ASC',
        [conversationId]
    );
    return { success: true, messages: rows };
}

/**
 * 发送消息
 */
async function sendMessage(conversationId, senderId, content) {
    const pool = db.getPool();
    const [result] = await pool.execute(
        'INSERT INTO messages (conversation_id, sender_id, content, sent_time) VALUES (?, ?, ?, NOW())',
        [conversationId, senderId, content]
    );
    // 获取插入的消息ID
    const messageId = result.insertId;
    // 如果医生发送消息，自动标记会话为已读
    await markConversationAsRead(conversationId);
    return { success: true, message: '消息已发送', messageId };
}

/**
 * 检查会话是否存在
 */
async function checkConversationExists(conversationId) {
    const rows = await db.execute(
        'SELECT COUNT(*) as count FROM conversations WHERE conversation_id = ?',
        [conversationId]
    );
    return rows[0].count > 0;
}

/**
 * 获取用户的咨询记录（从 messages 表统计，类似医生端的 getDoctorConsultations）
 * 按医生分组，统计每个医生的咨询情况
 */
async function getUserConsultations(userId, page = 1, limit = 10) {
    const offset = Number((page - 1) * limit);
    const limitNum = Number(limit);
    
    // 获取该用户咨询过的所有医生（去重），并统计消息数
    // 注意：由于 c.patient_id 在 WHERE 中已固定为 userId，子查询中直接用 ? 替代 c.patient_id
    const doctorRows = await db.execute(
        `SELECT c.doctor_id, d.doctor_name, d.sex, d.age, d.department, d.specialized, d.grade, d.money, d.work_year,
                COUNT(DISTINCT c.conversation_id) as conversation_count,
                (SELECT COUNT(*) FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = ? AND c2.doctor_id = c.doctor_id AND m.sender_id = ?) as user_msg_count,
                (SELECT COUNT(*) FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = ? AND c2.doctor_id = c.doctor_id AND m.sender_id = c.doctor_id) as doctor_msg_count,
                (SELECT MAX(m.sent_time) FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = ? AND c2.doctor_id = c.doctor_id) as last_msg_time,
                (SELECT content FROM messages m 
                 JOIN conversations c2 ON m.conversation_id = c2.conversation_id 
                 WHERE c2.patient_id = ? AND c2.doctor_id = c.doctor_id 
                 ORDER BY m.sent_time DESC LIMIT 1) as last_message
         FROM conversations c
         LEFT JOIN doctor d ON c.doctor_id = d.doctor_id
         WHERE c.patient_id = ?
         GROUP BY c.doctor_id, d.doctor_name, d.sex, d.age, d.department, d.specialized, d.grade, d.money, d.work_year
         ORDER BY last_msg_time DESC
         LIMIT ` + limitNum + ` OFFSET ` + offset,
        [Number(userId), Number(userId), Number(userId), Number(userId), Number(userId), Number(userId)]
    );
    
    // 总医生数
    const countResult = await db.execute(
        'SELECT COUNT(DISTINCT doctor_id) as count FROM conversations WHERE patient_id = ?',
        [userId]
    );
    const total = countResult[0].count || 0;
    
    // 格式化数据
    const data = doctorRows.map(row => ({
        doctor_id: row.doctor_id,
        doctor_name: row.doctor_name || '未知医生',
        sex: row.sex,
        age: row.age,
        department: row.department,
        specialized: row.specialized,
        grade: row.grade,
        money: row.money,
        work_year: row.work_year,
        conversation_count: row.conversation_count || 0,
        user_msg_count: row.user_msg_count || 0,
        doctor_msg_count: row.doctor_msg_count || 0,
        total_msg_count: (row.user_msg_count || 0) + (row.doctor_msg_count || 0),
        last_msg_time: row.last_msg_time,
        last_message: row.last_message
    }));
    
    return {
        success: true,
        data: data,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * 获取用户的咨询统计信息（从 messages 表统计）
 */
async function getUserConsultStats(userId) {
    // 咨询过的医生总数
    const doctorCountResult = await db.execute(
        'SELECT COUNT(DISTINCT doctor_id) as count FROM conversations WHERE patient_id = ?',
        [userId]
    );
    const doctorCount = doctorCountResult[0].count || 0;
    
    // 总消息数
    const msgCountResult = await db.execute(
        `SELECT COUNT(*) as count FROM messages m
         JOIN conversations c ON m.conversation_id = c.conversation_id
         WHERE c.patient_id = ?`,
        [userId]
    );
    const totalMessages = msgCountResult[0].count || 0;
    
    // 医生回复数
    const doctorMsgResult = await db.execute(
        `SELECT COUNT(*) as count FROM messages m
         JOIN conversations c ON m.conversation_id = c.conversation_id
         WHERE c.patient_id = ? AND m.sender_id = c.doctor_id`,
        [userId]
    );
    const doctorReplies = doctorMsgResult[0].count || 0;
    
    // 最近咨询时间
    const lastMsgResult = await db.execute(
        `SELECT m.sent_time, d.doctor_name FROM messages m
         JOIN conversations c ON m.conversation_id = c.conversation_id
         LEFT JOIN doctor d ON c.doctor_id = d.doctor_id
         WHERE c.patient_id = ?
         ORDER BY m.sent_time DESC LIMIT 1`,
        [userId]
    );
    
    let latestConsult = null;
    if (lastMsgResult.length > 0) {
        const now = new Date();
        const consultDate = new Date(lastMsgResult[0].sent_time);
        const diffTime = Math.abs(now - consultDate);
        const daysAgo = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        latestConsult = {
            doctorName: lastMsgResult[0].doctor_name || '未知',
            daysAgo: daysAgo,
            lastTime: lastMsgResult[0].sent_time
        };
    }
    
    return {
        success: true,
        doctorCount,
        totalMessages,
        doctorReplies,
        latestConsult
    };
}

module.exports = {
    getConversations,
    getDoctorConversations,
    getConversation,
    getPatientMergedConversation,
    createConversation,
    getMessages,
    sendMessage,
    checkConversationExists,
    getUserConsultations,
    getUserConsultStats
};


