/**
 * WebSocket 实时消息推送服务
 * 使用 Socket.IO 实现实时双向通信
 */
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./authService');

let io = null;

// 存储在线用户映射: { userId: [socketId, ...] }
const onlineUsers = new Map();

/**
 * 初始化 WebSocket 服务
 * @param {http.Server} server - HTTP 服务器实例
 */
function initSocketIO(server) {
    io = new Server(server, {
        cors: {
            origin: '*',
            methods: ['GET', 'POST']
        }
    });

    // 认证中间件 - 验证 token
    io.use((socket, next) => {
        const token = socket.handshake.auth.token || socket.handshake.query.token;
        if (!token) {
            return next(new Error('未提供认证令牌'));
        }
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            socket.userId = decoded.userId;
            socket.userType = decoded.userType;
            next();
        } catch (err) {
            return next(new Error('认证令牌无效'));
        }
    });

    io.on('connection', (socket) => {
        const userId = socket.userId;
        console.log(`[SocketIO] 用户 ${userId} 已连接 (socketId: ${socket.id})`);

        // 记录用户在线状态
        if (!onlineUsers.has(userId)) {
            onlineUsers.set(userId, new Set());
        }
        onlineUsers.get(userId).add(socket.id);

        // 加入个人房间（用于私信推送）
        socket.join(`user:${userId}`);

        // 如果是医生，加入医生房间
        if (socket.userType === 'doctor') {
            socket.join(`doctor:${userId}`);
        }

        // 广播在线状态
        broadcastOnlineStatus(userId, true);

        // 处理加入会话房间
        socket.on('join-conversation', (conversationId) => {
            socket.join(`conversation:${conversationId}`);
            console.log(`[SocketIO] 用户 ${userId} 加入会话房间 conversation:${conversationId}`);
        });

        // 处理离开会话房间
        socket.on('leave-conversation', (conversationId) => {
            socket.leave(`conversation:${conversationId}`);
        });

        // 处理正在输入状态
        socket.on('typing', (data) => {
            const { conversationId, isTyping } = data;
            socket.to(`conversation:${conversationId}`).emit('user-typing', {
                userId,
                isTyping
            });
        });

        // 处理消息已读
        socket.on('mark-read', (data) => {
            const { conversationId } = data;
            socket.to(`conversation:${conversationId}`).emit('messages-read', {
                userId,
                conversationId
            });
        });

        // 处理断开连接
        socket.on('disconnect', () => {
            console.log(`[SocketIO] 用户 ${userId} 已断开 (socketId: ${socket.id})`);
            const userSockets = onlineUsers.get(userId);
            if (userSockets) {
                userSockets.delete(socket.id);
                if (userSockets.size === 0) {
                    onlineUsers.delete(userId);
                    broadcastOnlineStatus(userId, false);
                }
            }
        });
    });

    console.log('[SocketIO] WebSocket 服务已初始化');
    return io;
}

/**
 * 广播在线状态
 */
function broadcastOnlineStatus(userId, isOnline) {
    if (!io) return;
    io.emit('user-online-status', { userId, isOnline });
}

/**
 * 发送新消息通知（实时推送）
 * @param {Object} message - 消息对象
 * @param {number} message.conversationId - 会话ID
 * @param {number} message.senderId - 发送者ID
 * @param {number} message.receiverId - 接收者ID
 * @param {string} message.content - 消息内容
 * @param {string} message.timestamp - 时间戳
 */
function sendNewMessageNotification(message) {
    if (!io) return;
    
    // 向会话房间广播新消息
    io.to(`conversation:${message.conversationId}`).emit('new-message', message);
    
    // 向接收者个人房间发送通知
    io.to(`user:${message.receiverId}`).emit('message-notification', {
        conversationId: message.conversationId,
        senderId: message.senderId,
        content: message.content.substring(0, 50),
        timestamp: message.timestamp,
        unreadCount: 1
    });
}

/**
 * 发送预约状态变更通知
 * @param {number} userId - 用户ID
 * @param {Object} appointment - 预约信息
 */
function sendAppointmentNotification(userId, appointment) {
    if (!io) return;
    io.to(`user:${userId}`).emit('appointment-update', {
        type: 'appointment_status_change',
        appointmentId: appointment.id,
        status: appointment.status,
        doctorName: appointment.doctor_name,
        appointmentTime: appointment.appointment_time,
        message: getAppointmentStatusMessage(appointment)
    });
}

/**
 * 发送预约提醒通知
 * @param {number} userId - 用户ID
 * @param {Object} reminder - 提醒信息
 */
function sendAppointmentReminder(userId, reminder) {
    if (!io) return;
    io.to(`user:${userId}`).emit('appointment-reminder', reminder);
}

/**
 * 获取预约状态变更消息
 */
function getAppointmentStatusMessage(appointment) {
    const statusMessages = {
        'approved': `您的预约（${appointment.doctor_name}，${appointment.appointment_time}）已通过审核`,
        'rejected': `您的预约（${appointment.doctor_name}，${appointment.appointment_time}）已被拒绝`,
        'completed': `您的预约（${appointment.doctor_name}，${appointment.appointment_time}）已完成`,
        'cancelled': `您的预约（${appointment.doctor_name}，${appointment.appointment_time}）已取消`
    };
    return statusMessages[appointment.status] || '预约状态已更新';
}

/**
 * 获取在线用户列表
 */
function getOnlineUsers() {
    return Array.from(onlineUsers.keys());
}

/**
 * 检查用户是否在线
 */
function isUserOnline(userId) {
    return onlineUsers.has(userId) && onlineUsers.get(userId).size > 0;
}

/**
 * 获取 Socket.IO 实例
 */
function getIO() {
    return io;
}

module.exports = {
    initSocketIO,
    sendNewMessageNotification,
    sendAppointmentNotification,
    sendAppointmentReminder,
    getOnlineUsers,
    isUserOnline,
    getIO
};
