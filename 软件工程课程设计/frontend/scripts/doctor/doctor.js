// 全局变量
let currentUser = null;

// ========== 辅助函数 ==========
const showToast = (message, type = 'info') => {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'fixed bottom-4 right-4 z-50 flex flex-col space-y-3';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `bg-white shadow-lg rounded-lg p-4 flex items-center border-l-4 ${
        type === 'success' ? 'border-success' : type === 'error' ? 'border-danger' : 'border-primary'
    } transform transition-all duration-500`;
    const icon = type === 'success' ? 'fa-check-circle text-success' : 
                 type === 'error' ? 'fa-exclamation-circle text-danger' : 'fa-info-circle text-primary';
    toast.innerHTML = `<i class="fa ${icon} mr-3 text-lg"></i><div><p class="font-medium">${message}</p></div>
        <button class="ml-auto text-gray-400 hover:text-gray-600" onclick="this.parentElement.remove()"><i class="fa fa-times"></i></button>`;
    container.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 500); }, 3000);
};

const checkAuth = () => {
    const token = localStorage.getItem('token');
    if (!token) { window.location.href = '/login'; return false; }
    return true;
};

const normalizeSexValue = (v) => {
    if (v === 'male' || v === '男') return '男';
    if (v === 'female' || v === '女') return '女';
    return v || '';
};

// 安全格式化日期时间，避免显示 "Invalid Date"
const safeFormatDate = (dateStr, format = 'datetime') => {
    if (!dateStr) return '-';
    try {
        // 处理 MySQL 返回的 "YYYY-MM-DD HH:mm:ss" 格式，替换空格为 T 以确保跨浏览器兼容
        let normalizedStr = dateStr;
        if (typeof normalizedStr === 'string' && normalizedStr.includes(' ')) {
            normalizedStr = normalizedStr.replace(' ', 'T');
        }
        const date = new Date(normalizedStr);
        if (isNaN(date.getTime())) return '-';
        if (format === 'time') {
            return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        }
        if (format === 'date') {
            return date.toLocaleDateString('zh-CN');
        }
        return date.toLocaleString('zh-CN');
    } catch (e) {
        return '-';
    }
};

// ========== 视图切换 ==========
function switchView(viewName) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    const target = document.getElementById('view-' + viewName);
    if (target) target.classList.add('active');
    
    document.querySelectorAll('.sidebar-link').forEach(el => el.classList.remove('active'));
    const link = document.querySelector(`.sidebar-link[data-view="${viewName}"]`);
    if (link) link.classList.add('active');
    
    // 加载对应数据
    if (viewName === 'appointments') loadAllAppointments();
    else if (viewName === 'pending') loadPendingAppointments(localStorage.getItem('token'), true);
    else if (viewName === 'patients') loadPatients();
    else if (viewName === 'medicalRecords') loadMedicalRecords();
    else if (viewName === 'patientChat') loadPatientConversations();
    else if (viewName === 'questions') loadDoctorQuestions();
    else if (viewName === 'consultations') loadConsultations(1);
    else if (viewName === 'stats') loadStats();
    else if (viewName === 'profile') renderProfile();
}

// ========== 切换视图（全局暴露） ==========
window.switchView = switchView;

// ========== 退出登录 ==========
function handleLogout() {
    if (confirm('确定要退出登录吗？')) {
        localStorage.removeItem('token');
        localStorage.removeItem('userInfo');
        window.location.href = '/login';
    }
}
window.handleLogout = handleLogout;

// ========== 关闭编辑弹窗 ==========
function closeEditModal() {
    document.getElementById('editProfileModal').style.display = 'none';
}
window.closeEditModal = closeEditModal;

// ========== 更新用户UI ==========
const updateUserUI = (data) => {
    if (!data) return;
    const name = data.doctor_name || data.name || data.username || '医生';
    const title = data.department ? data.department + ' · ' + (data.specialized || '心理咨询师') : (data.specialized || '心理咨询师');
    
    document.getElementById('header-name').textContent = name;
    document.getElementById('header-title').textContent = title || '心理咨询师';
    document.getElementById('sidebar-name').textContent = name;
    document.getElementById('sidebar-title').textContent = title || '心理咨询师';
    
    // 工作台欢迎
    const hour = new Date().getHours();
    const greeting = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
    document.getElementById('welcome-message').textContent = `${greeting}，${name}`;
};

// ========== 渲染错误 ==========
const renderError = (containerId, message) => {
    const container = document.getElementById(containerId);
    if (container) {
        container.innerHTML = `<div class="p-5 text-center text-gray-500">
            <i class="fa fa-exclamation-circle text-danger text-xl mb-2"></i><p>${message}</p></div>`;
    }
};

// ========== 设置当前日期 ==========
const setCurrentDate = () => {
    const now = new Date();
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    document.getElementById('current-date').textContent = 
        `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 星期${weekdays[now.getDay()]}`;
};

// ========== 加载统计数据（工作台概览） ==========
const loadDashboardStats = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        const response = await fetch('/api/doctors/stats', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取统计数据失败');
        const result = await response.json();
        if (result.success && result.data) {
            document.getElementById('stat-today').textContent = result.data.todayAppointments || 0;
            document.getElementById('stat-pending').textContent = result.data.pendingAppointments || 0;
            document.getElementById('stat-patients').textContent = result.data.patientCount || 0;
            document.getElementById('stat-total').textContent = result.data.totalAppointments || 0;
            document.getElementById('stat-consult').textContent = result.data.consultCount || 0;

            // 更新评价数据
            if (result.data.reviewStats) {
                const rs = result.data.reviewStats;
                const avgRating = rs.avgRating || 0;
                document.getElementById('stat-review').textContent = avgRating > 0 ? avgRating : '暂无';
            } else {
                document.getElementById('stat-review').textContent = '暂无';
            }

            // 更新待处理角标
            const badge = document.getElementById('pending-badge');
            if (badge) {
                const count = result.data.pendingAppointments || 0;
                badge.textContent = count;
                badge.style.display = count > 0 ? 'inline' : 'none';
            }
        }
    } catch (error) {
        console.error('加载统计数据失败:', error);
    }
};

// ========== 今日日程渲染 ==========
const renderTodayAppointments = (data) => {
    const container = document.getElementById('today-appointments-container');
    container.innerHTML = '';
    if (!data || data.length === 0) {
        container.innerHTML = `<div class="p-5 text-center text-gray-500">
            <i class="fa fa-calendar-check-o text-2xl mb-2"></i><p>今日暂无预约</p></div>`;
        return;
    }
    data.slice(0, 5).forEach((appt, index) => {
        const time = safeFormatDate(appt.appointment_time, 'time');
        const item = document.createElement('div');
        item.className = 'border-l-4 border-primary pl-4 py-3 fade-in bg-gray-50 rounded-r-lg';
        item.style.animationDelay = `${0.1 * index}s`;
        item.innerHTML = `<div class="flex items-center justify-between">
            <div><h4 class="font-medium text-dark">${appt.patient_name || '未知患者'}</h4>
            <p class="text-xs text-gray-500 mt-1">${appt.sex || '-'} · ${appt.age || '-'}岁</p></div>
            <span class="badge bg-primary/10 text-primary">${time}</span></div>`;
        container.appendChild(item);
    });
};

// ========== 加载今日日程 ==========
const loadTodayAppointments = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        const response = await fetch('/api/doctors/appointments/today', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取今日日程失败');
        const result = await response.json();
        if (result.success && result.data) {
            renderTodayAppointments(result.data);
        } else {
            renderError('today-appointments-container', '获取今日日程失败');
        }
    } catch (error) {
        console.error('加载今日日程失败:', error);
        renderError('today-appointments-container', '今日日程加载失败');
    }
};

// ========== 待处理预约预览（工作台） ==========
const renderPendingPreview = (data) => {
    const container = document.getElementById('pending-preview-container');
    container.innerHTML = '';
    if (!data || data.length === 0) {
        container.innerHTML = `<div class="p-5 text-center text-gray-500">
            <i class="fa fa-check-circle text-2xl text-success mb-2"></i><p>暂无待处理预约</p></div>`;
        return;
    }
    data.slice(0, 3).forEach((appt) => {
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between p-3 bg-gray-50 rounded-lg';
        item.innerHTML = `<div><h4 class="font-medium text-dark text-sm">${appt.patient_name || '未知'}</h4>
            <p class="text-xs text-gray-500">${safeFormatDate(appt.appointment_time)}</p></div>
            <div class="flex space-x-2">
                <button class="accept-btn px-3 py-1 text-xs border border-primary text-primary rounded-lg hover:bg-primary/5" data-id="${appt.appointment_id || appt.id}">接受</button>
                <button class="reject-btn px-3 py-1 text-xs border border-danger text-danger rounded-lg hover:bg-danger/5" data-id="${appt.appointment_id || appt.id}">拒绝</button>
            </div>`;
        container.appendChild(item);
    });
    // 绑定预览区的按钮
    document.querySelectorAll('#pending-preview-container .accept-btn, #pending-preview-container .reject-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            const status = btn.classList.contains('accept-btn') ? 'approved' : 'rejected';
            await updateAppointmentStatus(id, status);
        });
    });
};

// ========== 加载工作台数据 ==========
const loadDashboard = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        // 并行加载
        await Promise.all([
            loadDashboardStats(),
            loadTodayAppointments(),
            (async () => {
                try {
                    const res = await fetch('/api/doctors/appointments/pending', { headers: { 'Authorization': `Bearer ${token}` } });
                    if (res.ok) {
                        const result = await res.json();
                        renderPendingPreview(result.success && result.data ? result.data : []);
                    }
                } catch (e) { renderError('pending-preview-container', '加载失败'); }
            })()
        ]);
    } catch (error) {
        console.error('加载工作台数据失败:', error);
    }
};

// ========== 预约管理（全部预约） ==========
const loadAllAppointments = async () => {
    const container = document.getElementById('all-appointments-container');
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></div>`;
        const response = await fetch('/api/doctors/appointments/all', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('获取预约列表失败');
        const result = await response.json();
        if (!result.success || !result.data) {
            container.innerHTML = `<div class="p-5 text-center text-gray-500"><p>暂无预约记录</p></div>`;
            return;
        }
        const filter = document.getElementById('appointment-filter').value;
        let appointments = result.data;
        if (filter !== 'all') appointments = appointments.filter(a => a.status === filter);
        
        if (appointments.length === 0) {
            container.innerHTML = `<div class="p-5 text-center text-gray-500"><p>暂无符合条件的预约</p></div>`;
            return;
        }
        
        container.innerHTML = `<div class="overflow-x-auto"><table class="w-full text-sm">
            <thead><tr class="border-b border-gray-200">
                <th class="text-left py-3 px-3 text-gray-600 font-medium">患者</th>
                <th class="text-left py-3 px-3 text-gray-600 font-medium">性别/年龄</th>
                <th class="text-left py-3 px-3 text-gray-600 font-medium">预约时间</th>
                <th class="text-left py-3 px-3 text-gray-600 font-medium">状态</th>
                <th class="text-left py-3 px-3 text-gray-600 font-medium">操作</th>
            </tr></thead><tbody>${appointments.map(a => {
                const statusMap = { pending: '待处理', approved: '已通过', completed: '已完成', rejected: '已拒绝' };
                const statusColor = { pending: 'text-warning bg-warning/10', approved: 'text-success bg-success/10', completed: 'text-primary bg-primary/10', rejected: 'text-danger bg-danger/10' };
                return `<tr class="border-b border-gray-50 hover:bg-gray-50">
                    <td class="py-3 px-3 font-medium">${a.patient_name || '未知'}</td>
                    <td class="py-3 px-3 text-gray-500">${a.sex || '-'} / ${a.age || '-'}岁</td>
                    <td class="py-3 px-3 text-gray-500">${safeFormatDate(a.appointment_time)}</td>
                    <td class="py-3 px-3"><span class="badge ${statusColor[a.status] || 'text-gray-500 bg-gray-100'}">${statusMap[a.status] || a.status}</span></td>
                    <td class="py-3 px-3">${a.status === 'pending' ? 
                        `<button class="accept-btn text-xs px-2 py-1 border border-primary text-primary rounded hover:bg-primary/5" data-id="${a.appointment_id || a.id}">接受</button>
                         <button class="reject-btn text-xs px-2 py-1 border border-danger text-danger rounded hover:bg-danger/5 ml-1" data-id="${a.appointment_id || a.id}">拒绝</button>` : 
                        a.status === 'approved' ?
                        `<button class="complete-btn text-xs px-2 py-1 border border-success text-success rounded hover:bg-success/5" data-id="${a.appointment_id || a.id}">标记完成</button>` :
                        '<span class="text-gray-400">-</span>'}</td>
                </tr>`;
            }).join('')}</tbody></table></div>`;
        
        // 绑定按钮
        container.querySelectorAll('.accept-btn, .reject-btn, .complete-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.id;
                let status;
                if (btn.classList.contains('accept-btn')) status = 'approved';
                else if (btn.classList.contains('complete-btn')) status = 'completed';
                else status = 'rejected';
                await updateAppointmentStatus(id, status);
            });
        });
    } catch (error) {
        console.error('加载预约列表失败:', error);
        container.innerHTML = `<div class="p-5 text-center text-danger"><p>加载失败: ${error.message}</p></div>`;
    }
};

// ========== 更新预约状态 ==========
const updateAppointmentStatus = async (appointmentId, newStatus) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        const response = await fetch(`/api/doctors/appointments/${appointmentId}/status`, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        const result = await response.json();
        if (result.success) {
            showToast(`预约已${newStatus === 'approved' ? '接受' : '拒绝'}`, 'success');
            // 刷新数据
            loadPendingAppointments(token, true);
            loadAllAppointments();
            loadDashboardStats();
        } else {
            throw new Error(result.message || '操作失败');
        }
    } catch (error) {
        showToast(error.message || '操作失败', 'error');
    }
};

// ========== 加载待处理预约（完整视图） ==========
const loadPendingAppointments = async (token, forceRefresh = false) => {
    const container = document.getElementById('pending-appointments-container');
    if (!container) return;
    try {
        container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></div>`;
        const response = await fetch('/api/doctors/appointments/pending', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('获取待处理预约失败');
        const result = await response.json();
        if (result.success && result.data && result.data.length > 0) {
            container.innerHTML = result.data.map(appt => {
                const time = safeFormatDate(appt.appointment_time);
                return `<div class="border border-gray-100 rounded-lg p-4 hover:bg-gray-50 transition-colors">
                    <div class="flex items-start justify-between gap-4">
                        <div><h4 class="font-medium text-dark">${appt.patient_name || '未知患者'}</h4>
                        <p class="text-sm text-gray-500 mt-1">${appt.sex || '-'} · ${appt.age || '-'}岁</p>
                        <p class="text-xs text-gray-500 mt-2">预约时间: ${time}</p></div>
                        <div class="flex space-x-2">
                            <button class="accept-btn px-3 py-1.5 border border-primary text-primary rounded-lg hover:bg-primary/5 text-sm" data-id="${appt.appointment_id || appt.id}">接受</button>
                            <button class="reject-btn px-3 py-1.5 border border-danger text-danger rounded-lg hover:bg-danger/5 text-sm" data-id="${appt.appointment_id || appt.id}">拒绝</button>
                        </div>
                    </div>
                </div>`;
            }).join('');
            container.querySelectorAll('.accept-btn, .reject-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const id = btn.dataset.id;
                    const status = btn.classList.contains('accept-btn') ? 'approved' : 'rejected';
                    await updateAppointmentStatus(id, status);
                });
            });
        } else {
            container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-check-circle text-success text-2xl mb-2"></i><p>暂无待处理预约</p></div>`;
        }
    } catch (error) {
        container.innerHTML = `<div class="p-5 text-center text-red-500"><p>加载失败: ${error.message}</p></div>`;
    }
};

// ========== 加载患者列表 ==========
const loadPatients = async () => {
    const container = document.getElementById('patients-container');
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></div>`;
        const response = await fetch('/api/doctors/patients', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('获取患者列表失败');
        const result = await response.json();
        if (result.success && result.data && result.data.length > 0) {
            container.innerHTML = `<div class="overflow-x-auto"><table class="w-full text-sm">
                <thead><tr class="border-b border-gray-200">
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">患者姓名</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">性别</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">年龄</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">电话</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">就诊次数</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">最近就诊</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">操作</th>
                </tr></thead><tbody>${result.data.map(p =>
                    `<tr class="border-b border-gray-50 hover:bg-gray-50">
                        <td class="py-3 px-3 font-medium">${p.patient_name || '未知'}</td>
                        <td class="py-3 px-3 text-gray-500">${p.sex || '-'}</td>
                        <td class="py-3 px-3 text-gray-500">${p.age || '-'}</td>
                        <td class="py-3 px-3 text-gray-500">${p.phone || '-'}</td>
                        <td class="py-3 px-3"><span class="badge bg-primary/10 text-primary">${p.visit_count || 0}次</span></td>
                        <td class="py-3 px-3 text-gray-500">${safeFormatDate(p.last_visit, 'date')}</td>
                        <td class="py-3 px-3">
                            <button onclick="viewPatientMoodDiary(${p.user_id})" class="text-xs px-2 py-1 border border-purple-500 text-purple-500 rounded hover:bg-purple-50 transition-colors">
                                <i class="fa fa-book mr-1"></i>情绪日记
                            </button>
                            <button onclick="showPatientMedicalRecords(${p.user_id}, '${escapeHtml(p.patient_name || '未知')}')" class="text-xs px-2 py-1 border border-primary text-primary rounded hover:bg-primary-50 transition-colors ml-1">
                                <i class="fa fa-notes-medical mr-1"></i>病历
                            </button>
                        </td>
                    </tr>`
                ).join('')}</tbody></table></div>`;
        } else {
            container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-users text-2xl mb-2"></i><p>暂无患者数据</p></div>`;
        }
    } catch (error) {
        container.innerHTML = `<div class="p-5 text-center text-danger"><p>加载失败: ${error.message}</p></div>`;
    }
};

// ========== 加载咨询记录 ==========
const loadConsultations = async (page = 1) => {
    const container = document.getElementById('consultations-container');
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></div>`;
        const response = await fetch(`/api/doctors/consultations?page=${page}&limit=10`, { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('获取咨询记录失败');
        const result = await response.json();
        if (result.success && result.data && result.data.length > 0) {
            container.innerHTML = result.data.map(c => 
                `<div class="border border-gray-100 rounded-lg p-4 hover:bg-gray-50 transition-colors">
                    <div class="flex items-start justify-between">
                        <div>
                            <h4 class="font-medium text-dark">${c.patient_name || '未知患者'}</h4>
                            <p class="text-xs text-gray-500 mt-1">${c.sex || '-'} · ${c.age || '-'}岁</p>
                        </div>
                        <span class="text-xs text-gray-400">${safeFormatDate(c.last_msg_time)}</span>
                    </div>
                    <div class="flex items-center mt-3 space-x-4 text-sm">
                        <span class="flex items-center text-primary">
                            <i class="fa fa-user mr-1"></i>患者咨询: <strong class="ml-1">${c.patient_msg_count || 0}条</strong>
                        </span>
                        <span class="flex items-center text-success">
                            <i class="fa fa-user-md mr-1"></i>医生回复: <strong class="ml-1">${c.doctor_msg_count || 0}条</strong>
                        </span>
                        <span class="flex items-center text-gray-500">
                            <i class="fa fa-comments mr-1"></i>共 <strong class="ml-1">${c.total_msg_count || 0}条</strong>
                        </span>
                    </div>
                    <div class="mt-2 flex items-center text-xs text-gray-400">
                        <i class="fa fa-commenting mr-1"></i>
                        <span>会话数: ${c.conversation_count || 1}个</span>
                    </div>
                </div>`
            ).join('');
        } else {
            container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-comments text-2xl mb-2"></i><p>暂无咨询记录</p></div>`;
        }
        // 分页
        const pagination = document.getElementById('consultations-pagination');
        if (result.pagination) {
            const { page: currentPage, totalPages } = result.pagination;
            if (totalPages > 1) {
                pagination.innerHTML = Array.from({length: totalPages}, (_, i) => i + 1).map(p => 
                    `<button class="px-3 py-1 rounded ${p === currentPage ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'} text-sm" onclick="loadConsultations(${p})">${p}</button>`
                ).join('');
            } else {
                pagination.innerHTML = '';
            }
        }
    } catch (error) {
        container.innerHTML = `<div class="p-5 text-center text-danger"><p>加载失败: ${error.message}</p></div>`;
    }
};

// ========== 图表实例变量 ==========
let statsChartInstance = null;
let ratingChartInstance = null;
let monthlyApptChartInstance = null;
let monthlyReviewChartInstance = null;
let messageDistChartInstance = null;

// ========== 加载统计数据（统计页） ==========
const loadStats = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        const response = await fetch('/api/doctors/stats', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('获取统计数据失败');
        const result = await response.json();
        if (result.success && result.data) {
            const d = result.data;
            // 预约统计
            document.getElementById('stats-total').textContent = d.totalAppointments || 0;
            document.getElementById('stats-completed').textContent = d.completedAppointments || 0;
            document.getElementById('stats-patientCount').textContent = d.patientCount || 0;
            document.getElementById('stats-todayCount').textContent = d.todayAppointments || 0;
            document.getElementById('stats-todayCount2').textContent = d.todayAppointments || 0;
            document.getElementById('stats-pendingCount').textContent = d.pendingAppointments || 0;
            document.getElementById('stats-approvedCount').textContent = d.approvedAppointments || 0;
            document.getElementById('stats-rejectedCount').textContent = 
                (d.totalAppointments - d.pendingAppointments - d.approvedAppointments - d.completedAppointments) || 0;
            
            // 咨询统计
            document.getElementById('stats-consultCount').textContent = d.consultCount || 0;
            document.getElementById('stats-totalMessages').textContent = d.totalMessages || 0;
            document.getElementById('stats-patientMessages').textContent = d.patientMessages || 0;
            document.getElementById('stats-doctorMessages').textContent = d.doctorMessages || 0;
            
            // 用户评价统计
            if (d.reviewStats) {
                const rs = d.reviewStats;
                document.getElementById('stats-reviewTotal').textContent = rs.totalReviews || 0;
                document.getElementById('stats-avgRating').textContent = (rs.avgRating || 0) > 0 ? (rs.avgRating || 0) + '分' : '暂无';
                document.getElementById('stats-goodReviews').textContent = rs.goodReviews || 0;
                document.getElementById('stats-badReviews').textContent = rs.badReviews || 0;
            } else {
                document.getElementById('stats-reviewTotal').textContent = '0';
                document.getElementById('stats-avgRating').textContent = '暂无';
                document.getElementById('stats-goodReviews').textContent = '0';
                document.getElementById('stats-badReviews').textContent = '0';
            }
            
            // ===== 图表1: 预约状态分布（环形图） =====
            const ctx1 = document.getElementById('statsChart');
            if (ctx1) {
                if (statsChartInstance) statsChartInstance.destroy();
                statsChartInstance = new Chart(ctx1.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: ['待处理', '已通过', '已完成', '已拒绝'],
                        datasets: [{
                            data: [
                                d.pendingAppointments || 0,
                                d.approvedAppointments || 0,
                                d.completedAppointments || 0,
                                Math.max(0, (d.totalAppointments - d.pendingAppointments - d.approvedAppointments - d.completedAppointments)) || 0
                            ],
                            backgroundColor: ['#FF7D00', '#165DFF', '#00B42A', '#F53F3F'],
                            borderWidth: 0
                        }]
                    },
                    options: {
                        responsive: true,
                        plugins: { legend: { position: 'bottom' } }
                    }
                });
            }
            
            // ===== 图表2: 评分分布（柱状图） =====
            const ctx2 = document.getElementById('ratingChart');
            if (ctx2 && d.reviewStats && d.reviewStats.ratingDistribution) {
                if (ratingChartInstance) ratingChartInstance.destroy();
                const dist = d.reviewStats.ratingDistribution;
                const starLabels = ['1星', '2星', '3星', '4星', '5星'];
                const starData = [dist[1] || 0, dist[2] || 0, dist[3] || 0, dist[4] || 0, dist[5] || 0];
                const starColors = ['#F53F3F', '#FF7D00', '#FFC107', '#52C41A', '#165DFF'];
                ratingChartInstance = new Chart(ctx2.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: starLabels,
                        datasets: [{
                            label: '评价数量',
                            data: starData,
                            backgroundColor: starColors,
                            borderRadius: 6,
                            borderSkipped: false
                        }]
                    },
                    options: {
                        responsive: true,
                        scales: {
                            y: {
                                beginAtZero: true,
                                ticks: { stepSize: 1, precision: 0 }
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        return context.parsed.y + ' 条评价';
                                    }
                                }
                            }
                        }
                    }
                });
            }
            
            // ===== 图表3: 日预约趋势（折线图） =====
            const ctx3 = document.getElementById('monthlyApptChart');
            if (ctx3 && d.dailyAppointments && d.dailyAppointments.length > 0) {
                if (monthlyApptChartInstance) monthlyApptChartInstance.destroy();
                const days = d.dailyAppointments.map(m => {
                    // 将 "YYYY-MM-DD" 格式化为 "MM/DD"
                    const parts = m.day.split('-');
                    return parts[1] + '/' + parts[2];
                });
                const counts = d.dailyAppointments.map(m => m.count);
                monthlyApptChartInstance = new Chart(ctx3.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: days,
                        datasets: [{
                            label: '预约数量',
                            data: counts,
                            borderColor: '#165DFF',
                            backgroundColor: 'rgba(22, 93, 255, 0.1)',
                            fill: true,
                            tension: 0.4,
                            pointBackgroundColor: '#165DFF',
                            pointRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        scales: {
                            y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        return context.parsed.y + ' 个预约';
                                    }
                                }
                            }
                        }
                    }
                });
            } else if (ctx3) {
                // 无数据时显示提示
                const parent = ctx3.parentElement;
                if (parent) {
                    parent.innerHTML = `<div class="flex items-center justify-center h-48 text-gray-400">
                        <div class="text-center"><i class="fa fa-chart-line text-3xl mb-2"></i><p>暂无日预约数据</p></div>
                    </div>`;
                }
            }
            
            // ===== 图表4: 月度评价趋势（折线图） =====
            const ctx4 = document.getElementById('monthlyReviewChart');
            if (ctx4 && d.monthlyReviews && d.monthlyReviews.length > 0) {
                if (monthlyReviewChartInstance) monthlyReviewChartInstance.destroy();
                const months = d.monthlyReviews.map(m => m.month);
                const counts = d.monthlyReviews.map(m => m.count);
                const avgs = d.monthlyReviews.map(m => m.avg_rating);
                monthlyReviewChartInstance = new Chart(ctx4.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: months,
                        datasets: [
                            {
                                label: '评价数量',
                                data: counts,
                                borderColor: '#FF7D00',
                                backgroundColor: 'rgba(255, 125, 0, 0.1)',
                                fill: true,
                                tension: 0.4,
                                pointBackgroundColor: '#FF7D00',
                                pointRadius: 4,
                                yAxisID: 'y'
                            },
                            {
                                label: '平均评分',
                                data: avgs,
                                borderColor: '#52C41A',
                                backgroundColor: 'rgba(82, 196, 26, 0.1)',
                                fill: false,
                                tension: 0.4,
                                borderDash: [5, 5],
                                pointBackgroundColor: '#52C41A',
                                pointRadius: 4,
                                yAxisID: 'y1'
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        scales: {
                            y: {
                                beginAtZero: true,
                                position: 'left',
                                ticks: { stepSize: 1, precision: 0 },
                                title: { display: true, text: '评价数量' }
                            },
                            y1: {
                                beginAtZero: true,
                                position: 'right',
                                min: 0,
                                max: 5,
                                ticks: { stepSize: 1 },
                                title: { display: true, text: '平均评分' },
                                grid: { drawOnChartArea: false }
                            }
                        },
                        plugins: {
                            legend: { position: 'top' },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        if (context.dataset.label === '评价数量') {
                                            return context.parsed.y + ' 条评价';
                                        }
                                        return context.parsed.y + ' 分';
                                    }
                                }
                            }
                        }
                    }
                });
            } else if (ctx4) {
                const parent = ctx4.parentElement;
                if (parent) {
                    parent.innerHTML = `<div class="flex items-center justify-center h-48 text-gray-400">
                        <div class="text-center"><i class="fa fa-star text-3xl mb-2"></i><p>暂无月度评价数据</p></div>
                    </div>`;
                }
            }
            
            // ===== 图表5: 咨询消息分布（饼图） =====
            const ctx5 = document.getElementById('messageDistChart');
            if (ctx5) {
                if (messageDistChartInstance) messageDistChartInstance.destroy();
                const patientMsg = d.patientMessages || 0;
                const doctorMsg = d.doctorMessages || 0;
                const total = patientMsg + doctorMsg;
                if (total > 0) {
                    messageDistChartInstance = new Chart(ctx5.getContext('2d'), {
                        type: 'pie',
                        data: {
                            labels: ['患者消息', '医生回复'],
                            datasets: [{
                                data: [patientMsg, doctorMsg],
                                backgroundColor: ['#165DFF', '#00B42A'],
                                borderWidth: 0
                            }]
                        },
                        options: {
                            responsive: true,
                            plugins: {
                                legend: { position: 'bottom' },
                                tooltip: {
                                    callbacks: {
                                        label: function(context) {
                                            const value = context.parsed;
                                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                            const pct = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                                            return context.label + ': ' + value + ' 条 (' + pct + '%)';
                                        }
                                    }
                                }
                            }
                        }
                    });
                } else {
                    const parent = ctx5.parentElement;
                    if (parent) {
                        parent.innerHTML = `<div class="flex items-center justify-center h-48 text-gray-400">
                            <div class="text-center"><i class="fa fa-pie-chart text-3xl mb-2"></i><p>暂无消息数据</p></div>
                        </div>`;
                    }
                }
            }
        }
    } catch (error) {
        console.error('加载统计数据失败:', error);
    }
};

// ========== 个人信息渲染 ==========
const renderProfile = async () => {
    const data = currentUser;
    if (!data) return;
    document.getElementById('profile-name').textContent = data.doctor_name || data.name || data.username || '-';
    document.getElementById('profile-title-text').textContent = data.specialized || '心理咨询师';
    
    // 从数据库获取最新的评分
    try {
        const token = localStorage.getItem('token');
        const response = await fetch('/api/doctors/stats', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
            const result = await response.json();
            if (result.success && result.data) {
                const grade = result.data.currentGrade || 0;
                document.getElementById('profile-grade').textContent = grade > 0 ? grade : '暂无评分';
            } else {
                document.getElementById('profile-grade').textContent = data.grade || '暂无评分';
            }
        } else {
            document.getElementById('profile-grade').textContent = data.grade || '暂无评分';
        }
    } catch (e) {
        console.error('获取评分失败:', e);
        document.getElementById('profile-grade').textContent = data.grade || '暂无评分';
    }
    document.getElementById('p-name').textContent = data.doctor_name || '-';
    document.getElementById('p-sex').textContent = data.sex || '-';
    document.getElementById('p-age').textContent = data.age || '-';
    document.getElementById('p-phone').textContent = data.phone || '-';
    document.getElementById('p-department').textContent = data.department || '-';
    document.getElementById('p-specialized').textContent = data.specialized || '-';
    document.getElementById('p-money').textContent = data.money ? '¥' + data.money : '-';
    document.getElementById('p-work-year').textContent = data.work_year ? data.work_year + '年' : '-';
    document.getElementById('p-introduction').textContent = data.introduction || '暂无简介';
};

// ========== 编辑个人信息弹窗 ==========
function showEditProfileModal() {
    if (!currentUser) {
        showToast('请稍后，正在加载数据...', 'info');
        return;
    }
    const data = currentUser;
    document.getElementById('edit-doctor-name').value = data.doctor_name || '';
    document.getElementById('edit-sex').value = normalizeSexValue(data.sex) || '';
    document.getElementById('edit-age').value = data.age || '';
    document.getElementById('edit-phone').value = data.phone || '';
    document.getElementById('edit-title').value = data.specialized || '';
    document.getElementById('edit-price').value = data.money || '';
    document.getElementById('edit-experience').value = data.work_year || '';
    document.getElementById('edit-department').value = data.department || '';
    document.getElementById('edit-introduction').value = data.introduction || '';
    document.getElementById('editProfileModal').style.display = 'flex';
}
window.showEditProfileModal = showEditProfileModal;

// ========== 更新医生信息 ==========
document.getElementById('editProfileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const doctorId = currentUser.user_id || currentUser.userId;
    const formData = {
        doctor_name: document.getElementById('edit-doctor-name').value,
        sex: document.getElementById('edit-sex').value,
        age: document.getElementById('edit-age').value,
        phone: document.getElementById('edit-phone').value,
        specialized: document.getElementById('edit-title').value,
        money: document.getElementById('edit-price').value,
        work_year: document.getElementById('edit-experience').value,
        department: document.getElementById('edit-department').value,
        introduction: document.getElementById('edit-introduction').value
    };
    try {
        const response = await fetch(`/api/doctors/${doctorId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify(formData)
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || '更新失败');
        showToast('个人信息更新成功', 'success');
        closeEditModal();
        // 重新加载数据
        window.location.reload();
    } catch (error) {
        showToast(error.message || '更新失败', 'error');
    }
});

// ========== 筛选事件 ==========
document.getElementById('appointment-filter')?.addEventListener('change', () => {
    loadAllAppointments();
});

// ========== 刷新按钮 ==========
document.getElementById('refresh-btn')?.addEventListener('click', () => {
    showToast('正在刷新...', 'info');
    window.location.reload();
});

// ========== 移动端菜单 ==========
document.getElementById('mobile-menu-button')?.addEventListener('click', () => {
    const sidebar = document.querySelector('aside');
    sidebar.classList.toggle('hidden');
    sidebar.classList.toggle('fixed');
    sidebar.classList.toggle('inset-y-0');
    sidebar.classList.toggle('left-0');
    sidebar.classList.toggle('z-40');
});

// ========== 侧边栏导航 ==========
document.querySelectorAll('.sidebar-link').forEach(link => {
    link.addEventListener('click', () => {
        const view = link.dataset.view;
        if (view) switchView(view);
        // 移动端自动关闭侧边栏
        if (window.innerWidth < 768) {
            document.querySelector('aside')?.classList.add('hidden');
        }
    });
});

// ========== 通知提醒功能 ==========
async function loadNotifications() {
    const token = localStorage.getItem('token');
    if (!token) return;
    
    try {
        const response = await fetch('/api/notifications', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取通知失败');
        const result = await response.json();
        if (result.success && result.data) {
            const data = result.data;
            const badge = document.getElementById('notification-badge');
            const list = document.getElementById('notification-list');
            
            // 计算总通知数
            const totalCount = data.notifications ? data.notifications.length : 0;
            
            // 更新角标
            if (badge) {
                if (totalCount > 0) {
                    badge.textContent = totalCount > 99 ? '99+' : totalCount;
                    badge.classList.remove('hidden');
                } else {
                    badge.classList.add('hidden');
                }
            }
            
            // 更新侧边栏角标
            const patientChatBadge = document.getElementById('patientChat-badge');
            if (patientChatBadge) {
                if (data.unreadMessages > 0) {
                    patientChatBadge.textContent = data.unreadMessages > 99 ? '99+' : data.unreadMessages;
                    patientChatBadge.style.display = 'inline';
                } else {
                    patientChatBadge.style.display = 'none';
                }
            }
            
            const pendingBadge = document.getElementById('pending-badge');
            if (pendingBadge) {
                pendingBadge.textContent = data.pendingAppointments || 0;
            }

            
            // 更新通知列表
            if (list) {
                if (data.notifications && data.notifications.length > 0) {
                    list.innerHTML = data.notifications.map(n => {
                        const iconMap = {
                            'pending_appointment': 'fa-hourglass-half text-warning',
                            'approved_appointment': 'fa-check-circle text-success',
                            'unread_message': 'fa-comment text-primary'
                        };
                        const icon = iconMap[n.type] || 'fa-bell text-gray-400';
                        return `
                            <div class="flex items-start p-3 hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-b-0 group">
                                <a href="${n.link || '#'}" onclick="dismissNotification('${n.type}')" class="flex items-start flex-1 min-w-0">
                                    <div class="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                                        <i class="fa ${icon}"></i>
                                    </div>
                                    <div class="ml-3 flex-1 min-w-0">
                                        <p class="text-sm text-gray-700">${n.message}</p>
                                        <p class="text-xs text-gray-400 mt-0.5">${formatChatTime(n.time)}</p>
                                    </div>
                                </a>
                                <button onclick="event.stopPropagation(); dismissNotification('${n.type}')" class="ml-2 w-6 h-6 rounded-full flex items-center justify-center text-gray-300 hover:text-danger hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0" title="忽略此通知">
                                    <i class="fa fa-times text-xs"></i>
                                </button>
                            </div>
                        `;
                    }).join('');
                } else {
                    list.innerHTML = `
                        <div class="p-4 text-center text-gray-400 text-sm">
                            <i class="fa fa-bell-slash text-xl mb-1"></i>
                            <p>暂无新通知</p>
                        </div>
                    `;
                }
            }
        }
    } catch (error) {
        console.error('加载通知失败:', error);
    }
}

// 忽略某类通知
async function dismissNotification(type) {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        const response = await fetch(`/api/notifications/${type}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await response.json();
        if (result.success) {
            showToast('通知已忽略', 'success');
            loadNotifications();
        } else {
            throw new Error(result.message || '操作失败');
        }
    } catch (error) {
        showToast('操作失败: ' + error.message, 'error');
    }
}
window.dismissNotification = dismissNotification;

// 通知按钮交互
document.addEventListener('DOMContentLoaded', () => {
    const notifBtn = document.getElementById('notification-btn');
    const notifDropdown = document.getElementById('notification-dropdown');
    const notifRefresh = document.getElementById('notification-refresh');
    
    if (notifBtn && notifDropdown) {
        notifBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isHidden = notifDropdown.classList.contains('hidden');
            notifDropdown.classList.toggle('hidden');
            if (isHidden) {
                loadNotifications();
            }
        });
        
        document.addEventListener('click', (e) => {
            if (!notifBtn.contains(e.target) && !notifDropdown.contains(e.target)) {
                notifDropdown.classList.add('hidden');
            }
        });
    }
    
    if (notifRefresh) {
        notifRefresh.addEventListener('click', (e) => {
            e.preventDefault();
            loadNotifications();
        });
    }
    
    // 用户下拉菜单交互
    const userInfo = document.getElementById('header-user-info');
    const userDropdown = document.getElementById('user-dropdown');
    if (userInfo && userDropdown) {
        userInfo.addEventListener('click', (e) => {
            e.stopPropagation();
            userDropdown.classList.toggle('hidden');
        });
        document.addEventListener('click', (e) => {
            if (!userInfo.contains(e.target) && !userDropdown.contains(e.target)) {
                userDropdown.classList.add('hidden');
            }
        });
    }
    
    // 头部退出登录
    const headerLogout = document.getElementById('header-logout');
    if (headerLogout) {
        headerLogout.addEventListener('click', (e) => {
            e.preventDefault();
            handleLogout();
        });
    }
});

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth()) return;
    setCurrentDate();
    
    // 加载用户信息
    const token = localStorage.getItem('token');
    try {
        const response = await fetch('/api/doctors/current', { headers: { 'Authorization': `Bearer ${token}` } });
        if (response.ok) {
            const result = await response.json();
            if (result.success && result.data) {
                currentUser = result.data;
                updateUserUI(result.data);
                localStorage.setItem('userInfo', JSON.stringify(result.data));
            }
        }
    } catch (error) {
        console.error('获取用户信息失败:', error);
    }
    
    // 加载工作台数据
    await loadDashboard();
    
    // 加载通知
    await loadNotifications();
    
    // 检查 URL 参数，跳转到指定视图（从通知点击跳转过来）
    const urlParams = new URLSearchParams(window.location.search);
    const viewParam = urlParams.get('view');
    if (viewParam) {
        switchView(viewParam);
        // 清除 URL 参数，避免刷新后重复跳转
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
    }
    
    // 自动刷新
    setInterval(() => {
        loadDashboardStats();
        loadNotifications();
    }, 60000);
});

// ========== 患者咨询（聊天功能） ==========
let currentPatientConversationId = null;
let patientConversations = [];

// 加载患者的会话列表
async function loadPatientConversations() {
    const token = localStorage.getItem('token');
    if (!token) return;
    const listContainer = document.getElementById('patientChat-list');
    try {
        listContainer.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></div>`;
        const response = await fetch('/api/doctors/patient-conversations', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取会话列表失败');
        const result = await response.json();
        if (result.success && result.conversations && result.conversations.length > 0) {
            patientConversations = result.conversations;
            // 更新未读消息角标
            const totalUnread = result.conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
            const badge = document.getElementById('patientChat-badge');
            if (badge) {
                badge.textContent = totalUnread;
                badge.style.display = totalUnread > 0 ? 'inline' : 'none';
            }
            listContainer.innerHTML = result.conversations.map(c => `
                <div class="conversation-item p-3 border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors relative ${currentPatientConversationId == c.conversation_id ? 'bg-primary/5' : ''}"
                     onclick="selectPatientConversation(${c.conversation_id})">
                    <div class="flex items-center">
                        <div class="relative flex-shrink-0">
                            <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
                                ${(c.patient_name || '?').charAt(0)}
                            </div>
                            ${c.unread_count > 0 ? `<span class="absolute -top-1 -right-1 bg-danger text-white text-xs rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 font-medium shadow-sm z-10">${c.unread_count > 99 ? '99+' : c.unread_count}</span>` : ''}
                        </div>
                            <div class="ml-3 flex-1 min-w-0">
                                <div class="flex items-center justify-between">
                                    <h4 class="font-medium text-dark text-sm truncate">${c.patient_name || '未知患者'}</h4>
                                    <span class="text-xs text-gray-400 flex-shrink-0 ml-1">${c.last_message_time ? formatChatTime(c.last_message_time) : ''}</span>
                                </div>
                                <p class="text-xs text-gray-400 truncate">${c.last_message || '暂无消息'}</p>
                            </div>
                    </div>
                </div>
            `).join('');

        } else {
            listContainer.innerHTML = `<div class="p-5 text-center text-gray-500">
                <i class="fa fa-comments text-2xl mb-2"></i><p>暂无患者咨询</p></div>`;
            document.getElementById('patientChat-badge').style.display = 'none';
        }
    } catch (error) {
        console.error('加载会话列表失败:', error);
        listContainer.innerHTML = `<div class="p-5 text-center text-danger"><p>加载失败: ${error.message}</p></div>`;
    }
}

// 选择会话（使用合并会话API，显示该患者的所有消息）
async function selectPatientConversation(conversationId) {
    currentPatientConversationId = conversationId;
    const token = localStorage.getItem('token');
    if (!token) return;
    
    // 高亮选中的会话
    document.querySelectorAll('.conversation-item').forEach(el => {
        el.classList.remove('bg-primary/5');
    });
    const selectedEl = document.querySelector(`.conversation-item[onclick*="${conversationId}"]`);
    if (selectedEl) selectedEl.classList.add('bg-primary/5');
    
    // 从会话列表中找到该会话对应的患者ID
    const conv = patientConversations.find(c => c.conversation_id == conversationId);
    if (!conv) {
        showToast('未找到会话信息', 'error');
        return;
    }
    const patientId = conv.patient_id;
    
    try {
        // 使用合并会话API，获取该患者与当前医生的所有消息
        const response = await fetch(`/api/doctors/patient/${patientId}/merged-conversation`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取会话详情失败');
        const result = await response.json();
        if (result.success) {
            // 更新头部信息
            const headerEl = document.getElementById('patientChat-header');
            headerEl.innerHTML = `
                <div class="flex items-center">
                    <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
                        ${(conv.patient_name || '?').charAt(0)}
                    </div>
                    <div class="ml-3">
                        <h4 class="font-medium text-dark">${conv.patient_name || '未知患者'}</h4>
                    </div>
                </div>
            `;
            
            // 显示消息
            const messagesEl = document.getElementById('patientChat-messages');
            if (result.messages && result.messages.length > 0) {
                messagesEl.innerHTML = result.messages.map(msg => {
                    const isDoctor = msg.senderType === 'doctor';
                    const time = formatChatTime(msg.timestamp);
                    return `
                        <div class="flex ${isDoctor ? 'justify-end' : 'justify-start'}">
                            <div class="max-w-[75%]">
                                <div class="${isDoctor ? 'bg-primary text-white rounded-lg rounded-tr-none' : 'bg-gray-100 text-gray-800 rounded-lg rounded-tl-none'} p-3 text-sm">
                                    ${escapeHtml(msg.content)}
                                </div>
                                <div class="flex ${isDoctor ? 'justify-end' : 'justify-start'} mt-1">
                                    <span class="text-xs text-gray-400">${time}</span>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                messagesEl.innerHTML = `<div class="flex items-center justify-center h-full">
                    <div class="text-center text-gray-400">
                        <i class="fa fa-commenting text-3xl mb-2"></i>
                        <p>暂无消息，等待患者发送消息</p>
                    </div>
                </div>`;
            }
            
            // 显示输入区域
            document.getElementById('patientChat-inputArea').classList.remove('hidden');
            
            // 滚动到底部
            setTimeout(() => {
                messagesEl.scrollTop = messagesEl.scrollHeight;
            }, 100);
            
            // 标记已读后刷新会话列表，更新未读角标
            await loadPatientConversations();
        }
    } catch (error) {
        console.error('加载会话详情失败:', error);
        showToast('加载消息失败: ' + error.message, 'error');
    }

}

// 医生回复消息（回复到该患者最新的会话中）
async function sendDoctorReply() {
    const inputEl = document.getElementById('patientChat-input');
    const content = inputEl.value.trim();
    if (!content) {
        showToast('请输入回复内容', 'info');
        return;
    }
    if (!currentPatientConversationId) {
        showToast('请先选择一个会话', 'info');
        return;
    }
    
    const token = localStorage.getItem('token');
    if (!token) return;
    
    // 找到该患者对应的最新会话ID
    const conv = patientConversations.find(c => c.conversation_id == currentPatientConversationId);
    if (!conv) {
        showToast('未找到会话信息', 'error');
        return;
    }
    // 使用最新的会话ID（conversation_ids中最后一个）
    const conversationIds = conv.conversation_ids || [conv.conversation_id];
    const latestConversationId = conversationIds[conversationIds.length - 1];
    
    try {
        const response = await fetch(`/api/doctors/conversations/${latestConversationId}/reply`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ content })
        });
        if (!response.ok) throw new Error('发送回复失败');
        const result = await response.json();
        if (result.success) {
            // 清空输入框
            inputEl.value = '';
            // 刷新消息（使用合并会话API刷新）
            await selectPatientConversation(currentPatientConversationId);
            // 刷新会话列表（更新最后消息）
            await loadPatientConversations();
            showToast('回复已发送', 'success');
        } else {
            throw new Error(result.message || '发送失败');
        }
    } catch (error) {
        console.error('发送回复失败:', error);
        showToast('发送失败: ' + error.message, 'error');
    }
}

// 按 Enter 发送（Shift+Enter 换行）
document.addEventListener('DOMContentLoaded', () => {
    // 为患者咨询输入框添加键盘事件
    const chatInput = document.getElementById('patientChat-input');
    if (chatInput) {
        chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendDoctorReply();
            }
        });
    }
    
    // 患者搜索功能
    const searchInput = document.getElementById('patientChat-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const keyword = e.target.value.toLowerCase().trim();
            const items = document.querySelectorAll('.conversation-item');
            items.forEach(item => {
                const text = item.textContent.toLowerCase();
                item.style.display = text.includes(keyword) ? '' : 'none';
            });
        });
    }
});

// 辅助函数
function formatChatTime(dateStr) {
    if (!dateStr) return '';
    try {
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return '';
        const now = new Date();
        const isToday = date.toDateString() === now.toDateString();
        if (isToday) {
            return date.getHours().toString().padStart(2, '0') + ':' + date.getMinutes().toString().padStart(2, '0');
        }
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        if (date.toDateString() === yesterday.toDateString()) {
            return '昨天 ' + date.getHours().toString().padStart(2, '0') + ':' + date.getMinutes().toString().padStart(2, '0');
        }
        return (date.getMonth() + 1) + '/' + date.getDate();
    } catch (e) {
        return '';
    }
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 病历内容翻译：将内容中的英文状态词替换为中文
function translateContent(text) {
    if (!text) return '';
    const statusTranslations = {
        'pending': '待处理',
        'completed': '已完成',
        'cancelled': '已取消',
        'cancel': '已取消',
        'rejected': '已拒绝',
        'submitted': '已提交',
        'reviewed': '已审阅',
        'draft': '草稿'
    };
    let result = text;
    for (const [en, zh] of Object.entries(statusTranslations)) {
        const regex = new RegExp(`\\b${en}\\b`, 'gi');
        result = result.replace(regex, zh);
    }
    return result;
}

// ========== 问题回复功能 ==========
let doctorQuestionsCurrentPage = 1;
let doctorQuestionsTotalPages = 1;
let doctorQuestionsFilter = 'all';

// 加载问题列表（医生端）- 使用新 API 支持分页和当前医生回复状态
async function loadDoctorQuestions(page = 1) {
    const container = document.getElementById('questions-container');
    const token = localStorage.getItem('token');
    if (!token) return;
    
    const filter = document.getElementById('questions-filter')?.value || 'all';
    doctorQuestionsFilter = filter;
    doctorQuestionsCurrentPage = page;
    
    try {
        container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>正在加载问题列表...</p></div>`;
        
        // 使用新的 doctor-questions API，后端已按当前医生回复状态过滤
        const response = await fetch(`/api/doctor-questions?type=&page=${page}&sortBy=newest`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取问题列表失败');
        const result = await response.json();
        
        let questions = result.data || result.questions || [];
        const pagination = result.pagination || { currentPage: 1, totalPages: 1 };
        doctorQuestionsTotalPages = pagination.totalPages;
        
        // 根据筛选条件过滤（使用后端返回的 hasReply 字段，判断当前医生是否已回复）
        if (filter === 'unanswered') {
            questions = questions.filter(q => !q.hasReply);
        } else if (filter === 'answered') {
            questions = questions.filter(q => q.hasReply);
        }
        
        if (questions.length === 0) {
            container.innerHTML = `<div class="p-5 text-center text-gray-500">
                <i class="fa fa-question-circle text-2xl mb-2"></i>
                <p>${filter === 'unanswered' ? '暂无未回复的问题' : filter === 'answered' ? '暂无已回复的问题' : '暂无问题'}</p></div>`;
            // 仍然显示分页
            renderDoctorQuestionsPagination();
            return;
        }
        
        // 更新未回复问题角标（统计当前医生未回复的问题数）
        const unansweredCount = questions.filter(q => !q.hasReply).length;
        const badge = document.getElementById('questions-badge');
        if (badge) {
            badge.textContent = unansweredCount;
            badge.style.display = unansweredCount > 0 ? 'inline' : 'none';
        }
        
        container.innerHTML = questions.map(q => {
            const hasReply = q.hasReply;
            const titleEscaped = escapeHtml(q.title || '');
            return `
            <div class="bg-white rounded-xl shadow-card p-5 card-hover cursor-pointer" onclick="showAnswerModal(${q.question_id}, '${titleEscaped}')">
                <div class="flex items-start justify-between">
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center space-x-2 mb-2">
                            <span class="badge ${q.type === '心理困惑' ? 'bg-purple-100 text-purple-600' : q.type === '人际关系' ? 'bg-blue-100 text-blue-600' : q.type === '情绪管理' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'}">${q.type || '其他'}</span>
                            <span class="text-xs text-gray-400">${safeFormatDate(q.time)}</span>
                            ${hasReply ? '<span class="badge bg-success/10 text-success"><i class="fa fa-check mr-1"></i>已回复</span>' : '<span class="badge bg-warning/10 text-warning"><i class="fa fa-clock mr-1"></i>待回复</span>'}
                        </div>
                        <h3 class="font-semibold text-dark text-base mb-1">${escapeHtml(q.title || '无标题')}</h3>
                        <p class="text-sm text-gray-500 line-clamp-2">${escapeHtml(q.content || '无内容')}</p>
                        <div class="flex items-center mt-3 text-xs text-gray-400">
                            <span><i class="fa fa-user mr-1"></i>${escapeHtml(q.userName || '匿名用户')}</span>
                            <span class="mx-2">|</span>
                            <span><i class="fa fa-thumbs-up mr-1"></i>${q.like || q.likeCount || 0}</span>
                            <span class="mx-2">|</span>
                            <span><i class="fa fa-comment mr-1"></i>${q.replyCount || 0} 条回复</span>
                        </div>
                    </div>
                    <button onclick="event.stopPropagation(); showAnswerModal(${q.question_id}, '${titleEscaped}')" class="ml-4 px-4 py-2 ${hasReply ? 'bg-gray-100 text-gray-600 hover:bg-gray-200' : 'bg-primary text-white hover:bg-primary/90'} rounded-lg text-sm transition-colors flex-shrink-0">
                        <i class="fa ${hasReply ? 'fa-edit' : 'fa-reply'} mr-1"></i>${hasReply ? '再次回复' : '回复'}
                    </button>
                </div>
            </div>`;
        }).join('');
        
        // 渲染分页控件
        renderDoctorQuestionsPagination();
        
    } catch (error) {
        console.error('加载问题列表失败:', error);
        container.innerHTML = `<div class="p-5 text-center text-danger"><p>加载失败: ${error.message}</p></div>`;
    }
}

// 渲染医生端问题列表分页控件
function renderDoctorQuestionsPagination() {
    // 移除旧的分页控件
    const oldPagination = document.getElementById('doctor-questions-pagination');
    if (oldPagination) oldPagination.remove();
    
    if (doctorQuestionsTotalPages <= 1) return;
    
    const container = document.getElementById('questions-container');
    const paginationDiv = document.createElement('div');
    paginationDiv.id = 'doctor-questions-pagination';
    paginationDiv.className = 'flex items-center justify-center space-x-2 mt-4';
    
    // 上一页
    const prevBtn = document.createElement('button');
    prevBtn.className = `px-3 py-2 rounded-lg text-sm ${doctorQuestionsCurrentPage <= 1 ? 'bg-gray-100 text-gray-300 cursor-not-allowed' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors'}`;
    prevBtn.innerHTML = '<i class="fa fa-angle-left"></i>';
    prevBtn.disabled = doctorQuestionsCurrentPage <= 1;
    prevBtn.onclick = () => { if (doctorQuestionsCurrentPage > 1) loadDoctorQuestions(doctorQuestionsCurrentPage - 1); };
    paginationDiv.appendChild(prevBtn);
    
    // 页码
    const maxPagesToShow = 5;
    let startPage = Math.max(1, doctorQuestionsCurrentPage - Math.floor(maxPagesToShow / 2));
    let endPage = Math.min(startPage + maxPagesToShow - 1, doctorQuestionsTotalPages);
    if (endPage - startPage + 1 < maxPagesToShow) {
        startPage = Math.max(1, endPage - maxPagesToShow + 1);
    }
    
    for (let i = startPage; i <= endPage; i++) {
        const pageBtn = document.createElement('button');
        pageBtn.className = `px-4 py-2 rounded-lg text-sm ${i === doctorQuestionsCurrentPage ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors'}`;
        pageBtn.textContent = i;
        pageBtn.onclick = () => loadDoctorQuestions(i);
        paginationDiv.appendChild(pageBtn);
    }
    
    // 下一页
    const nextBtn = document.createElement('button');
    nextBtn.className = `px-3 py-2 rounded-lg text-sm ${doctorQuestionsCurrentPage >= doctorQuestionsTotalPages ? 'bg-gray-100 text-gray-300 cursor-not-allowed' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors'}`;
    nextBtn.innerHTML = '<i class="fa fa-angle-right"></i>';
    nextBtn.disabled = doctorQuestionsCurrentPage >= doctorQuestionsTotalPages;
    nextBtn.onclick = () => { if (doctorQuestionsCurrentPage < doctorQuestionsTotalPages) loadDoctorQuestions(doctorQuestionsCurrentPage + 1); };
    paginationDiv.appendChild(nextBtn);
    
    container.parentNode.appendChild(paginationDiv);
}

window.loadDoctorQuestions = loadDoctorQuestions;

// 显示回复模态框（含历史回复记录）
async function showAnswerModal(questionId, questionTitle) {
    // 移除已存在的模态框
    const existingModal = document.getElementById('answerModal');
    if (existingModal) existingModal.remove();
    
    const modal = document.createElement('div');
    modal.id = 'answerModal';
    modal.className = 'fixed inset-0 bg-black bg-opacity-30 z-50 flex items-center justify-center fade-in';
    modal.innerHTML = `
        <div class="bg-white rounded-xl shadow-lg w-full max-w-3xl mx-4 overflow-hidden" style="max-height: 85vh;">
            <div class="flex items-center justify-between p-5 border-b">
                <h3 class="text-lg font-semibold text-dark">回复问题</h3>
                <button onclick="closeAnswerModal()" class="text-gray-400 hover:text-gray-600">
                    <i class="fa fa-times"></i>
                </button>
            </div>
            <div class="p-5 overflow-y-auto" style="max-height: calc(85vh - 140px);">
                <div class="mb-4">
                    <label class="text-sm font-medium text-gray-700">问题标题</label>
                    <p class="mt-1 text-dark font-medium">${escapeHtml(questionTitle)}</p>
                </div>
                
                <!-- 历史回复列表 -->
                <div id="history-reviews-container" class="mb-4">
                    <div class="text-center text-gray-400 py-4">
                        <i class="fa fa-spinner fa-spin text-lg"></i>
                        <p class="text-sm mt-1">正在加载历史回复...</p>
                    </div>
                </div>
                
                <!-- 分隔线 -->
                <hr class="my-4 border-gray-200">
                
                <!-- 回复输入 -->
                <div class="space-y-2">
                    <label class="text-sm font-medium text-gray-700">我的回复</label>
                    <textarea id="answer-content" rows="4" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all resize-none" placeholder="请输入您的专业回复..."></textarea>
                </div>
            </div>
            <div class="flex justify-end space-x-3 p-5 border-t bg-gray-50">
                <button onclick="closeAnswerModal()" class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors">取消</button>
                <button onclick="submitDoctorAnswer(${questionId})" class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">
                    <i class="fa fa-paper-plane mr-2"></i>提交回复
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    
    // 异步加载历史回复
    loadQuestionReviews(questionId);
}
window.showAnswerModal = showAnswerModal;

// 加载问题的历史回复
async function loadQuestionReviews(questionId) {
    const container = document.getElementById('history-reviews-container');
    if (!container) return;
    
    try {
        const response = await fetch(`/api/questions/${questionId}/reviews`);
        if (!response.ok) throw new Error('获取回复列表失败');
        const result = await response.json();
        
        if (result.success && result.reviews && result.reviews.length > 0) {
            container.innerHTML = `
                <label class="text-sm font-medium text-gray-700 mb-2 block">历史回复（${result.reviews.length} 条）</label>
                <div class="space-y-3">
                    ${result.reviews.map(r => `
                        <div class="bg-gray-50 rounded-lg p-4 border border-gray-100">
                            <div class="flex items-center justify-between mb-2">
                                <span class="text-sm font-medium text-primary">
                                    <i class="fa fa-user-md mr-1"></i>${escapeHtml(r.doctor_name || '医生')}
                                </span>
                                <span class="text-xs text-gray-400">${safeFormatDate(r.review_time)}</span>
                            </div>
                            <p class="text-sm text-gray-700 leading-relaxed">${escapeHtml(r.review)}</p>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            container.innerHTML = `
                <div class="text-center text-gray-400 py-4 bg-gray-50 rounded-lg">
                    <i class="fa fa-comment-o text-2xl mb-1"></i>
                    <p class="text-sm">暂无历史回复</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('加载历史回复失败:', error);
        container.innerHTML = `
            <div class="text-center text-gray-400 py-4">
                <i class="fa fa-exclamation-circle text-warning text-lg"></i>
                <p class="text-sm mt-1">加载历史回复失败</p>
            </div>
        `;
    }
}

// 关闭回复模态框
function closeAnswerModal() {
    const modal = document.getElementById('answerModal');
    if (modal) modal.remove();
}
window.closeAnswerModal = closeAnswerModal;

// 提交医生回复
async function submitDoctorAnswer(questionId) {
    const content = document.getElementById('answer-content')?.value.trim();
    if (!content) {
        showToast('请输入回复内容', 'info');
        return;
    }
    
    const token = localStorage.getItem('token');
    if (!token) return;
    
    try {
        const response = await fetch(`/api/questions/${questionId}/reviews`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ review: content })
        });
        
        if (!response.ok) throw new Error('提交回复失败');
        const result = await response.json();
        
        if (result.success) {
            showToast('回复提交成功', 'success');
            closeAnswerModal();
            // 刷新问题列表
            loadDoctorQuestions();
        } else {
            throw new Error(result.message || '提交回复失败');
        }
    } catch (error) {
        console.error('提交回复失败:', error);
        showToast('提交回复失败: ' + error.message, 'error');
    }
}
window.submitDoctorAnswer = submitDoctorAnswer;

// 问题筛选事件
document.addEventListener('DOMContentLoaded', () => {
    const filterEl = document.getElementById('questions-filter');
    if (filterEl) {
        filterEl.addEventListener('change', () => {
            loadDoctorQuestions();
        });
    }
});

// ========== 患者情绪日记功能 ==========

// 查看患者情绪日记
async function viewPatientMoodDiary(patientId) {
    const token = localStorage.getItem('token');
    if (!token) return;
    
    // 切换到情绪日记视图
    switchView('moodDiary');
    
    const container = document.getElementById('patient-mood-diaries-container');
    container.innerHTML = `<div class="p-5 text-center text-gray-500">
        <i class="fa fa-spinner fa-spin text-xl mb-2"></i>
        <p>正在加载情绪日记...</p>
    </div>`;
    
    try {
        const response = await fetch(`/api/doctors/patients/${patientId}/mood-diaries`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('获取情绪日记失败');
        const result = await response.json();
        
        if (result.success && result.data) {
            renderPatientMoodDiaries(result.data);
        } else {
            container.innerHTML = `<div class="p-5 text-center text-gray-500">
                <i class="fa fa-exclamation-circle text-warning text-2xl mb-2"></i>
                <p>${result.message || '获取情绪日记失败'}</p>
            </div>`;
        }
    } catch (error) {
        console.error('加载情绪日记失败:', error);
        container.innerHTML = `<div class="p-5 text-center text-danger">
            <i class="fa fa-exclamation-circle text-2xl mb-2"></i>
            <p>加载失败: ${error.message}</p>
        </div>`;
    }
}
window.viewPatientMoodDiary = viewPatientMoodDiary;

// 渲染患者情绪日记
function renderPatientMoodDiaries(data) {
    const container = document.getElementById('patient-mood-diaries-container');
    
    if (!data || !data.diaries || data.diaries.length === 0) {
        container.innerHTML = `<div class="p-5 text-center text-gray-500">
            <i class="fa fa-book text-4xl mb-3 text-purple-300"></i>
            <p class="text-lg font-medium text-gray-600 mb-1">暂无分享的情绪日记</p>
            <p class="text-sm text-gray-400">该患者尚未分享任何情绪日记，或已关闭"允许咨询师查看"选项</p>
        </div>`;
        return;
    }
    
    const patient = data.patient || {};
    const patientInfo = `<div class="bg-gradient-to-r from-purple-50 to-blue-50 rounded-xl p-4 mb-4 border border-purple-100">
        <div class="flex items-center">
            <div class="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-bold text-lg">
                ${(patient.patient_name || '?').charAt(0)}
            </div>
            <div class="ml-3">
                <h3 class="font-semibold text-dark">${patient.patient_name || '未知患者'}</h3>
                <p class="text-sm text-gray-500">${patient.sex || '-'} · ${patient.age || '-'}岁</p>
            </div>
            <div class="ml-auto text-sm text-purple-600 bg-purple-50 px-3 py-1 rounded-full">
                <i class="fa fa-book mr-1"></i>共 ${data.diaries.length} 篇日记
            </div>
        </div>
    </div>`;
    
    const diariesHtml = data.diaries.map(diary => {
        // 心情评分显示
        const moodScore = diary.mood_score || 0;
        const moodEmoji = moodScore >= 8 ? '😄' : moodScore >= 6 ? '🙂' : moodScore >= 4 ? '😐' : moodScore >= 2 ? '😔' : '😢';
        const moodColor = moodScore >= 8 ? 'text-green-500' : moodScore >= 6 ? 'text-blue-500' : moodScore >= 4 ? 'text-yellow-500' : 'text-orange-500';
        
        // 睡眠质量显示
        const sleepQuality = diary.sleep_quality || 0;
        const sleepText = sleepQuality >= 4 ? '良好' : sleepQuality >= 2 ? '一般' : '较差';
        const sleepColor = sleepQuality >= 4 ? 'text-green-500' : sleepQuality >= 2 ? 'text-yellow-500' : 'text-red-500';
        
        // 情绪标签
        const tags = diary.emotion_tags ? diary.emotion_tags.split(',').filter(t => t.trim()) : [];
        
        // 事件记录
        const eventRecord = diary.event_record || '';
        
        return `<div class="bg-white border border-gray-100 rounded-xl p-5 hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between mb-3">
                <div class="flex items-center space-x-2">
                    <span class="text-2xl">${moodEmoji}</span>
                    <span class="font-semibold text-dark">${safeFormatDate(diary.diary_date, 'date')}</span>
                </div>
                <div class="flex items-center space-x-3">
                    <span class="text-sm ${moodColor}">
                        <i class="fa fa-heart mr-1"></i>心情 ${moodScore}/10
                    </span>
                    <span class="text-sm ${sleepColor}">
                        <i class="fa fa-bed mr-1"></i>睡眠 ${sleepText}
                    </span>
                </div>
            </div>
            
            ${tags.length > 0 ? `
            <div class="flex flex-wrap gap-1.5 mb-3">
                ${tags.map(tag => `<span class="badge bg-purple-50 text-purple-600 border border-purple-100">${escapeHtml(tag.trim())}</span>`).join('')}
            </div>` : ''}
            
            ${eventRecord ? `
            <div class="bg-gray-50 rounded-lg p-3 text-sm text-gray-700 leading-relaxed">
                ${escapeHtml(eventRecord)}
            </div>` : `
            <div class="text-sm text-gray-400 italic">
                暂无事件记录
            </div>`}
            
            <div class="mt-2 text-xs text-gray-400 text-right">
                更新于 ${safeFormatDate(diary.updated_at)}
            </div>
        </div>`;
    }).join('');
    
    container.innerHTML = patientInfo + diariesHtml;
}

// 关闭情绪日记视图，返回患者管理
function closeMoodDiaryView() {
    switchView('patients');
}
window.closeMoodDiaryView = closeMoodDiaryView;

// ========== 病历管理视图加载 ==========
async function loadMedicalRecords() {
    const container = document.getElementById('medical-records-container');
    const token = localStorage.getItem('token');
    if (!token) return;
    
    try {
        container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></div>`;
        const response = await fetch('/api/doctors/patients', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('获取患者列表失败');
        const result = await response.json();
        
        if (result.success && result.data && result.data.length > 0) {
            container.innerHTML = `<div class="overflow-x-auto"><table class="w-full text-sm">
                <thead><tr class="border-b border-gray-200">
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">患者姓名</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">性别</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">年龄</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">就诊次数</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">最近就诊</th>
                    <th class="text-left py-3 px-3 text-gray-600 font-medium">操作</th>
                </tr></thead><tbody>${result.data.map(p =>
                    `<tr class="border-b border-gray-50 hover:bg-gray-50">
                        <td class="py-3 px-3 font-medium">${p.patient_name || '未知'}</td>
                        <td class="py-3 px-3 text-gray-500">${p.sex || '-'}</td>
                        <td class="py-3 px-3 text-gray-500">${p.age || '-'}</td>
                        <td class="py-3 px-3"><span class="badge bg-primary/10 text-primary">${p.visit_count || 0}次</span></td>
                        <td class="py-3 px-3 text-gray-500">${safeFormatDate(p.last_visit, 'date')}</td>
                        <td class="py-3 px-3">
                            <button onclick="showPatientMedicalRecords(${p.user_id}, '${escapeHtml(p.patient_name || '未知')}')" class="text-xs px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">
                                <i class="fa fa-notes-medical mr-1"></i>查看病历
                            </button>
                        </td>
                    </tr>`
                ).join('')}</tbody></table></div>`;
        } else {
            container.innerHTML = `<div class="p-5 text-center text-gray-500"><i class="fa fa-notes-medical text-4xl mb-3 text-primary/30"></i>
                <p class="text-lg font-medium text-gray-600 mb-1">暂无患者数据</p>
                <p class="text-sm text-gray-400">当有患者预约并完成就诊后，您可以在这里管理他们的病历</p>
            </div>`;
        }
    } catch (error) {
        console.error('加载病历管理列表失败:', error);
        container.innerHTML = `<div class="p-5 text-center text-danger"><p>加载失败: ${error.message}</p></div>`;
    }
}
window.loadMedicalRecords = loadMedicalRecords;

// ========== WebSocket 实时通知 ==========
let doctorSocket = null;

function initDoctorWebSocket() {
    const token = localStorage.getItem('token');
    if (!token || !window.io) return;
    
    if (doctorSocket) {
        doctorSocket.close();
        doctorSocket = null;
    }
    
    try {
        const serverUrl = window.location.origin;
        doctorSocket = io(serverUrl, {
            auth: { token: token },
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000
        });
        
        doctorSocket.on('connect', () => {
            console.log('[Doctor WebSocket] 已连接');
            doctorSocket.emit('join');
        });
        
        doctorSocket.on('new_message', (data) => {
            console.log('[Doctor WebSocket] 收到新消息:', data);
            if (data && data.message) {
                // 更新通知徽标
                updateNotificationBadge();
                // 如果当前在患者咨询视图，刷新会话列表
                const activeView = document.querySelector('.view-section.active');
                if (activeView && activeView.id === 'view-patientChat') {
                    loadPatientConversations();
                }
                // 显示通知提示
                showToast('收到患者新消息', 'info');
            }
        });
        
        doctorSocket.on('appointment_reminder', (data) => {
            console.log('[Doctor WebSocket] 收到预约提醒:', data);
            if (data) {
                updateNotificationBadge();
                showToast(data.title || '预约提醒', 'info');
            }
        });
        
        doctorSocket.on('appointment_update', (data) => {
            console.log('[Doctor WebSocket] 预约状态更新:', data);
            updateNotificationBadge();
            // 刷新当前视图
            const activeView = document.querySelector('.view-section.active');
            if (activeView) {
                const viewId = activeView.id;
                if (viewId === 'view-dashboard') {
                    loadDashboardData();
                } else if (viewId === 'view-appointments') {
                    loadAllAppointments();
                } else if (viewId === 'view-pending') {
                    loadPendingAppointments();
                }
            }
        });
        
        doctorSocket.on('disconnect', (reason) => {
            console.log('[Doctor WebSocket] 已断开:', reason);
        });
        
        doctorSocket.on('connect_error', (error) => {
            console.warn('[Doctor WebSocket] 连接失败:', error.message);
        });
    } catch (error) {
        console.warn('[Doctor WebSocket] 初始化失败:', error.message);
    }
}

// 更新通知徽标
async function updateNotificationBadge() {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch('/api/notifications', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await response.json();
        if (result.success && result.data) {
            const data = result.data;
            const badge = document.getElementById('notification-badge');
            const total = data.pendingAppointments + data.unreadMessages;
            if (total > 0) {
                badge.textContent = total;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
            
            // 更新侧边栏角标
            const patientChatBadge = document.getElementById('patientChat-badge');
            if (patientChatBadge) {
                if (data.unreadMessages > 0) {
                    patientChatBadge.textContent = data.unreadMessages > 99 ? '99+' : data.unreadMessages;
                    patientChatBadge.style.display = 'inline';
                } else {
                    patientChatBadge.style.display = 'none';
                }
            }
            
            const pendingBadge = document.getElementById('pending-badge');
            if (pendingBadge) {
                pendingBadge.textContent = data.pendingAppointments || 0;
            }
        }
    } catch (e) {
        console.debug('更新通知徽标失败:', e.message);
    }
}


// ========== 病历管理功能 ==========
// 显示患者病历
async function showPatientMedicalRecords(patientId, patientName) {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`/api/doctors/patients/${patientId}/medical-records`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await response.json();
        
        if (!result.success) {
            showToast(result.message || '获取病历失败', 'error');
            return;
        }
        
        // 创建病历弹窗
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 bg-black bg-opacity-30 z-50 flex items-center justify-center fade-in';
        modal.id = 'medical-records-modal';
        
        let recordsHtml = '';
        if (result.data && result.data.length > 0) {
            recordsHtml = result.data.map(r => `
                <div class="bg-gray-50 rounded-lg p-4 mb-3 border border-gray-200">
                    <div class="flex items-center justify-between mb-2">
                        <div>
                            <span class="text-sm font-medium text-dark">就诊时间: ${safeFormatDate(r.appointmentTime)}</span>
                            <span class="text-xs text-gray-400 ml-2">医生: ${escapeHtml(r.doctorName || '未知医生')}</span>
                        </div>
                        <span class="badge ${r.status === 'submitted' ? 'bg-green-50 text-green-600' : r.status === 'draft' ? 'bg-yellow-50 text-yellow-600' : 'bg-blue-50 text-blue-600'}">
                            ${r.status === 'submitted' ? '已提交' : r.status === 'draft' ? '草稿' : '已审阅'}
                        </span>
                    </div>
                    <div class="text-sm text-gray-700 whitespace-pre-wrap">${escapeHtml(translateContent(r.content || '暂无记录'))}</div>
                    <div class="mt-2 text-xs text-gray-400">创建于 ${safeFormatDate(r.createdAt)}</div>
                </div>
            `).join('');

        } else {
            recordsHtml = '<div class="text-center text-gray-400 py-8"><i class="fa fa-file-text-o text-4xl mb-2"></i><p>暂无病历记录</p></div>';
        }
        
        modal.innerHTML = `
            <div class="bg-white rounded-xl shadow-lg w-full max-w-2xl mx-4 overflow-hidden">
                <div class="flex items-center justify-between p-5 border-b">
                    <h3 class="text-lg font-semibold text-dark">
                        <i class="fa fa-notes-medical text-primary mr-2"></i>${escapeHtml(patientName)} 的病历
                    </h3>
                    <button onclick="document.getElementById('medical-records-modal').remove()" class="text-gray-400 hover:text-gray-600">
                        <i class="fa fa-times"></i>
                    </button>
                </div>
                <div class="p-5 max-h-[60vh] overflow-y-auto">
                    ${recordsHtml}
                </div>
                <div class="p-4 border-t border-gray-100 flex justify-end space-x-3">
                    <button onclick="document.getElementById('medical-records-modal').remove()" class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors">关闭</button>
                    <button onclick="showCreateMedicalRecordForm(${patientId}, '${escapeHtml(patientName)}')" class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">
                        <i class="fa fa-plus mr-1"></i>新建病历
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    } catch (error) {
        console.error('获取病历失败:', error);
        showToast('获取病历失败', 'error');
    }
}
window.showPatientMedicalRecords = showPatientMedicalRecords;

// 显示创建病历表单
function showCreateMedicalRecordForm(patientId, patientName) {
    // 关闭已有病历弹窗
    const existingModal = document.getElementById('medical-records-modal');
    if (existingModal) existingModal.remove();
    
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-30 z-50 flex items-center justify-center fade-in';
    modal.id = 'create-medical-record-modal';
    
    modal.innerHTML = `
        <div class="bg-white rounded-xl shadow-lg w-full max-w-2xl mx-4 overflow-hidden">
            <div class="flex items-center justify-between p-5 border-b">
                <h3 class="text-lg font-semibold text-dark">
                    <i class="fa fa-plus-circle text-primary mr-2"></i>新建病历 - ${escapeHtml(patientName)}
                </h3>
                <button onclick="document.getElementById('create-medical-record-modal').remove()" class="text-gray-400 hover:text-gray-600">
                    <i class="fa fa-times"></i>
                </button>
            </div>
            <form id="create-medical-record-form" class="p-5">
                <div class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">关联预约</label>
                        <select id="record-appointment-id" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none">
                            <option value="">请选择预约（可选）</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">病历内容 <span class="text-danger">*</span></label>
                        <textarea id="record-content" rows="8" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none" placeholder="请输入病历内容，包括主诉、诊断、治疗方案等..." required></textarea>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">状态</label>
                        <select id="record-status" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none">
                            <option value="draft">草稿</option>
                            <option value="submitted">提交</option>
                        </select>
                    </div>
                </div>
                <div class="mt-6 flex justify-end space-x-3">
                    <button type="button" onclick="document.getElementById('create-medical-record-modal').remove()" class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors">取消</button>
                    <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">
                        <i class="fa fa-save mr-1"></i>保存病历
                    </button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    
    // 加载该患者的已完成预约作为关联选项
    loadPatientAppointmentsForRecord(patientId);
    
    // 绑定表单提交
    document.getElementById('create-medical-record-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await submitMedicalRecord(patientId);
    });
}

// 加载患者的已完成预约
async function loadPatientAppointmentsForRecord(patientId) {
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`/api/doctors/appointments/all`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await response.json();
        if (result.success && result.data) {
            const select = document.getElementById('record-appointment-id');
            const patientAppts = result.data.filter(a => String(a.user_id) === String(patientId) && (a.status === 'completed' || a.status === 'approved'));
            patientAppts.forEach(a => {
                const option = document.createElement('option');
                option.value = a.id;
                option.textContent = `${safeFormatDate(a.appointment_time)} - ${a.status === 'completed' ? '已完成' : '已通过'}`;
                select.appendChild(option);
            });
        }
    } catch (e) {
        console.error('加载预约列表失败:', e);
    }
}

// 提交病历
async function submitMedicalRecord(patientId) {
    const content = document.getElementById('record-content').value.trim();
    if (!content) {
        showToast('请输入病历内容', 'error');
        return;
    }
    
    const appointmentId = document.getElementById('record-appointment-id').value;
    const status = document.getElementById('record-status').value;
    
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`/api/doctors/patients/${patientId}/medical-records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ appointmentId: appointmentId || null, content, status })
        });
        const result = await response.json();
        
        if (result.success) {
            showToast('病历保存成功', 'success');
            // 先获取患者姓名再移除弹窗
            const modal = document.getElementById('create-medical-record-modal');
            const nameEl = modal ? modal.querySelector('h3') : null;
            const patientName = nameEl ? nameEl.textContent.replace('新建病历 - ', '') : '未知患者';
            modal.remove();
            // 重新打开病历列表
            showPatientMedicalRecords(patientId, patientName);

        } else {
            showToast(result.message || '保存失败', 'error');
        }
    } catch (error) {
        console.error('保存病历失败:', error);
        showToast('保存病历失败', 'error');
    }
}

// 在患者管理中添加病历按钮
function addMedicalRecordButtonToPatientCard(patientId, patientName) {
    // 这个函数会在渲染患者卡片时被调用
    return `<button onclick="showPatientMedicalRecords(${patientId}, '${escapeHtml(patientName)}')" class="px-3 py-1.5 bg-purple-50 text-purple-600 rounded-lg text-xs hover:bg-purple-100 transition-colors">
        <i class="fa fa-notes-medical mr-1"></i>病历
    </button>`;
}

// 在页面加载完成后初始化 WebSocket
document.addEventListener('DOMContentLoaded', function() {
    // 延迟初始化 WebSocket，确保页面其他部分先加载
    setTimeout(initDoctorWebSocket, 2000);
    
    // 每60秒刷新一次通知徽标
    setInterval(updateNotificationBadge, 60000);
});
