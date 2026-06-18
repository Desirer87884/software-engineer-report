// 编辑状态标记
let isEditing = false;

// 辅助函数：格式化日期
function formatDate(timestamp) {
    if (!timestamp) return '未设置';

    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

// 显示/隐藏模态框函数
function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('hidden');
    } else {
        console.error(`无法找到模态框元素: ${modalId}`);
    }
}

function hideModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('hidden');
    } else {
        console.error(`无法找到模态框元素: ${modalId}`);
    }
}

// 解析JWT Token获取用户信息
function parseJwt(token) {
    if (!token) return null;
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(function (c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    } catch (error) {
        console.error('解析JWT失败:', error);
        return null;
    }
}

// 显示提示消息（需要在HTML中添加toast容器）
function showToast(message, type = 'info') {
    // 创建toast元素
    const toast = document.createElement('div');
    toast.className = `fixed top-4 right-4 px-4 py-2 rounded-lg shadow-lg z-50 transition-all duration-500 transform translate-x-full opacity-0`;

    // 根据类型设置样式
    if (type === 'success') {
        toast.classList.add('bg-success', 'text-white');
    } else if (type === 'error') {
        toast.classList.add('bg-danger', 'text-white');
    } else if (type === 'warning') {
        toast.classList.add('bg-warning', 'text-white');
    } else {
        toast.classList.add('bg-primary', 'text-white');
    }

    // 设置消息内容
    toast.textContent = message;

    // 添加到页面
    document.body.appendChild(toast);

    // 触发动画
    setTimeout(() => {
        toast.classList.remove('translate-x-full', 'opacity-0');
        toast.classList.add('translate-x-0', 'opacity-100');
    }, 10);

    // 自动关闭
    setTimeout(() => {
        toast.classList.remove('translate-x-0', 'opacity-100');
        toast.classList.add('translate-x-full', 'opacity-0');

        // 移除元素
        setTimeout(() => {
            document.body.removeChild(toast);
        }, 500);
    }, 3000);
}

// 初始化用户个人资料
async function initUserProfile() {
    try {
        console.log('开始初始化用户信息...');
        // 从localStorage获取token
        const token = localStorage.getItem('token');
        if (!token) {
            throw new Error('未找到认证令牌，请重新登录');
        }

        // 从服务器获取用户信息
        const response = await fetch('/api/user-info', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                throw new Error('认证失败，请重新登录');
            }
            throw new Error(`服务器错误: ${response.status}`);
        }

        const data = await response.json();

        if (data.success) {
            console.log('成功获取用户信息:', data.user);
            // 更新页面上的用户信息
            updateProfileDisplay(data.user);

            // 保存用户信息到localStorage
            localStorage.setItem('user', JSON.stringify(data.user));

            // 更新当前用户名显示
            const currentUserElement = document.getElementById('current-user');
            if (currentUserElement) {
                currentUserElement.textContent = data.user.username;
            } else {
                console.error('未找到当前用户显示元素');
            }
        } else {
            throw new Error(data.message || '获取用户信息失败，请重试');
        }
    } catch (error) {
        console.error('初始化用户资料失败:', error);
        showToast(error.message, 'error');

        // 如果是认证错误，重定向到登录页
        if (error.message.includes('认证') || error.message.includes('令牌')) {
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 2000);
        }
    }
}

// 更新个人资料显示
function updateProfileDisplay(user) {
    console.log('更新个人资料显示:', user);

    // 基本信息
    const profileName = document.getElementById('profile-name');
    if (profileName) profileName.textContent = user.username || '未设置';

    const profileNameInput = document.getElementById('profile-name-input');
    if (profileNameInput) profileNameInput.value = user.username || '';

    const profileEmail = document.getElementById('profile-email');
    if (profileEmail) profileEmail.textContent = user.email || '未设置';

    const profileEmailInput = document.getElementById('profile-email-input');
    if (profileEmailInput) profileEmailInput.value = user.email || '';

    const profileUserId = document.getElementById('profile-user-id');
    if (profileUserId) profileUserId.textContent = user.userId || '未设置';

    const profileCreateTime = document.getElementById('profile-create-time');
    if (profileCreateTime) profileCreateTime.textContent = formatDate(user.createTime) || '未设置';

    const profileLastLogin = document.getElementById('profile-last-login');
    if (profileLastLogin) profileLastLogin.textContent = formatDate(user.lastLogin) || '未设置';

    // 更新用户类型显示
    const userTypeElement = document.getElementById('profile-user-type-display');
    if (userTypeElement) {
        // 根据userType字段动态显示
        if (user.userType === 'user') {
            userTypeElement.textContent = '普通用户';
            userTypeElement.className = 'px-3 py-1 bg-primary/10 text-primary rounded-full text-sm';
        } else if (user.userType === 'doctor') {
            userTypeElement.textContent = '专业医生';
            userTypeElement.className = 'px-3 py-1 bg-success/10 text-success rounded-full text-sm';
        } else if (user.userType === 'admin') {
            userTypeElement.textContent = '管理员';
            userTypeElement.className = 'px-3 py-1 bg-warning/10 text-warning rounded-full text-sm';
        } else {
            userTypeElement.textContent = user.userType || '未知类型';
            userTypeElement.className = 'px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm';
        }
    }

    // 头像
    const profileAvatar = document.getElementById('profile-avatar');
    if (profileAvatar) {
        profileAvatar.src = `https://picsum.photos/200/200?random=${user.userId || Math.random()}`;
    }

    // 详细信息
    const profileGender = document.getElementById('profile-gender');
    if (profileGender) profileGender.value = user.sex || 'male';

    const profileAge = document.getElementById('profile-age');
    if (profileAge) profileAge.value = user.age || '';

    const profilePhone = document.getElementById('profile-phone');
    if (profilePhone) profilePhone.value = user.phone || '';

    const profileIdentity = document.getElementById('profile-identity');
    if (profileIdentity) profileIdentity.value = user.identity || '';

    const profileAddress = document.getElementById('profile-address');
    if (profileAddress) profileAddress.value = user.address || '';

    const profileBio = document.getElementById('profile-bio');
    if (profileBio) profileBio.value = user.bio || '';
}

// 切换编辑模式
function toggleEditMode() {
    console.log('切换编辑模式，当前状态:', isEditing);
    isEditing = !isEditing;

    // 这里不再重复选择按钮，因为在事件绑定阶段已经确认存在

    const formFields = document.querySelectorAll('#profile-name-input, #profile-gender, #profile-age, #profile-phone, #profile-email-input, #profile-identity, #profile-address, #profile-bio');
    console.log(`找到 ${formFields.length} 个表单字段`);

    // 更新按钮状态
    const editProfileBtn = document.getElementById('edit-profile-btn');
    if (editProfileBtn) {
        if (isEditing) {
            // 进入编辑模式
            console.log('进入编辑模式');
            editProfileBtn.innerHTML = '<i class="fa fa-save mr-2"></i> 保存资料';
            editProfileBtn.classList.remove('bg-primary');
            editProfileBtn.classList.add('bg-success');

            // 启用表单字段
            formFields.forEach(field => {
                console.log(`启用字段: ${field.id}`);
                field.removeAttribute('readonly');
                field.classList.add('border-primary/50');
            });

            // 启用头像上传
            const avatarUploadLabel = document.querySelector('label[for="avatar-upload"]');
            if (avatarUploadLabel) {
                avatarUploadLabel.classList.remove('hidden');
            } else {
                console.log('未找到头像上传标签');
            }
        } else {
            // 退出编辑模式，保存资料
            console.log('退出编辑模式，保存资料');
            saveProfileChanges();

            editProfileBtn.innerHTML = '<i class="fa fa-edit mr-2"></i> 编辑资料';
            editProfileBtn.classList.remove('bg-success');
            editProfileBtn.classList.add('bg-primary');

            // 禁用表单字段
            formFields.forEach(field => {
                console.log(`禁用字段: ${field.id}`);
                field.setAttribute('readonly', 'readonly');
                field.classList.remove('border-primary/50');
            });

            // 禁用头像上传
            const avatarUploadLabel = document.querySelector('label[for="avatar-upload"]');
            if (avatarUploadLabel) {
                avatarUploadLabel.classList.add('hidden');
            } else {
                console.log('未找到头像上传标签');
            }
        }
    } else {
        console.error('在toggleEditMode中找不到编辑按钮！');
    }
}

// 保存个人资料修改
async function saveProfileChanges() {
    console.log('开始保存个人资料...');
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            throw new Error('未找到认证令牌，请重新登录');
        }

        // 获取表单数据
        const userData = {
            newUsername: document.getElementById('profile-name-input')?.value || '',
            email: document.getElementById('profile-email-input')?.value || '',
            phone: document.getElementById('profile-phone')?.value || '',
            sex: document.getElementById('profile-gender')?.value || 'male',
            age: document.getElementById('profile-age')?.value || '',
            identity: document.getElementById('profile-identity')?.value || '',
            address: document.getElementById('profile-address')?.value || '',
            bio: document.getElementById('profile-bio')?.value || ''
        };

        // 验证表单数据
        if (!userData.newUsername || !userData.email) {
            showToast('用户名和邮箱不能为空', 'warning');
            return;
        }

        // 特殊处理：将空的年龄字段转换为null而不是空字符串
        if (userData.age === '') {
            userData.age = null; // 或者可以设置为默认值，如0
        } else {
            // 确保年龄是有效的整数
            userData.age = parseInt(userData.age, 10);
            if (isNaN(userData.age)) {
                showToast('年龄必须是数字', 'warning');
                return;
            }
        }

        console.log('准备发送用户数据:', userData);

        // 发送数据到服务器
        const response = await fetch('/api/update-user', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(userData)
        });

        if (!response.ok) {
            throw new Error(`更新失败 (${response.status})`);
        }

        const data = await response.json();

        if (data.success) {
            console.log('资料更新成功');
            showToast('资料更新成功', 'success');

            // 更新本地存储的用户信息
            const storedUser = JSON.parse(localStorage.getItem('user')) || {};
            const updatedUser = {
                ...storedUser,
                username: userData.newUsername,
                email: userData.email,
                phone: userData.phone,
                sex: userData.sex,
                age: userData.age,
                identity: userData.identity,
                address: userData.address,
                bio: userData.bio
            };
            localStorage.setItem('user', JSON.stringify(updatedUser));

            // 更新页面显示
            updateProfileDisplay(updatedUser);

            // 更新导航栏用户名
            const currentUserElement = document.getElementById('current-user');
            if (currentUserElement) {
                currentUserElement.textContent = userData.newUsername;
            }
        } else {
            console.error('资料更新失败:', data.message);
            showToast(data.message || '更新失败，请重试', 'error');
        }
    } catch (error) {
        console.error('保存资料错误:', error);
        showToast('服务器错误，请稍后重试', 'error');
    }
}

// 处理头像上传

function handleAvatarUpload(event) {
    console.log('处理头像上传...');
    const file = event.target.files[0];
    if (!file) return;

    // 预览头像
    const reader = new FileReader();
    reader.onload = function (e) {
        const profileAvatar = document.getElementById('profile-avatar');
        if (profileAvatar) profileAvatar.src = e.target.result;

        const userAvatar = document.getElementById('user-avatar');
        if (userAvatar) userAvatar.src = e.target.result;
    };
    reader.readAsDataURL(file);

    // 实际项目中需要发送到服务器
    // const formData = new FormData();
    // formData.append('avatar', file);
    // fetch('/api/upload-avatar', {
    //   method: 'POST',
    //   headers: {
    //     'Authorization': `Bearer ${localStorage.getItem('token')}`
    //   },
    //   body: formData
    // })
    // .then(response => response.json())
    // .then(data => {
    //   if (data.success) {
    //     showToast('头像更新成功', 'success');
    //   } else {
    //     showToast(data.message || '头像更新失败', 'error');
    //   }
    // })
    // .catch(error => {
    //   console.error('上传头像错误:', error);
    //   showToast('服务器错误，请稍后重试', 'error');
    // });
}

document.addEventListener('DOMContentLoaded', function () {
    console.log('DOM加载完成，开始初始化个人信息页面...');

    // 初始化用户信息
    initUserProfile();

    // 侧边栏切换功能
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const sidebar = document.getElementById('sidebar');

    if (sidebarToggle && sidebar) {
        console.log('绑定侧边栏切换事件');
        sidebarToggle.addEventListener('click', function () {
            sidebar.classList.toggle('sidebar-expanded');
            sidebar.classList.toggle('sidebar-collapsed');

            const sidebarTexts = document.querySelectorAll('.sidebar-text');
            sidebarTexts.forEach(text => {
                text.classList.toggle('hidden');
            });

            // 移动端支持
            if (window.innerWidth < 640) {
                if (sidebar.classList.contains('sidebar-expanded')) {
                    sidebar.style.display = 'block';
                } else {
                    sidebar.style.display = 'none';
                }
            }
        });
    } else {
        console.error('未找到侧边栏相关元素');
    }

    // 用户菜单下拉功能
    const userMenuButton = document.getElementById('user-menu-button');
    const userDropdown = document.getElementById('user-dropdown');

    if (userMenuButton && userDropdown) {
        console.log('绑定用户菜单下拉事件');
        userMenuButton.addEventListener('click', function () {
            userDropdown.classList.toggle('hidden');
        });

        // 点击其他区域关闭下拉菜单
        document.addEventListener('click', function (event) {
            if (!userMenuButton.contains(event.target) && !userDropdown.contains(event.target)) {
                userDropdown.classList.add('hidden');
            }
        });
    } else {
        console.error('未找到用户菜单相关元素');
    }

    // 修改密码模态框
    const changePasswordBtn = document.getElementById('change-password-btn');
    const passwordModal = document.getElementById('password-modal');
    const closeModalButtons = document.querySelectorAll('.close-modal');

    if (changePasswordBtn && passwordModal) {
        console.log('绑定修改密码按钮事件');
        changePasswordBtn.addEventListener('click', function () {
            showModal('password-modal');
        });

        closeModalButtons.forEach(button => {
            button.addEventListener('click', function () {
                hideModal('password-modal');
            });
        });

        // 点击模态框外部关闭
        passwordModal.addEventListener('click', function (event) {
            if (event.target === passwordModal) {
                hideModal('password-modal');
            }
        });
    } else {
        console.error('未找到修改密码相关元素');
    }

    // 修改密码表单提交
    const changePasswordForm = document.getElementById('change-password-form');
    if (changePasswordForm) {
        console.log('绑定修改密码表单提交事件');
        changePasswordForm.addEventListener('submit', async function (event) {
            event.preventDefault();

            const currentPassword = document.getElementById('current-password')?.value || '';
            const newPassword = document.getElementById('new-password')?.value || '';
            const confirmPassword = document.getElementById('confirm-password')?.value || '';

            // 简单验证
            if (!currentPassword || !newPassword || !confirmPassword) {
                showToast('请填写完整信息', 'warning');
                return;
            }

            if (newPassword !== confirmPassword) {
                showToast('两次输入的新密码不一致', 'warning');
                return;
            }

            try {
                // 调用修改密码API
                const response = await fetch('/api/change-password', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${localStorage.getItem('token')}`
                    },
                    body: JSON.stringify({
                        currentPassword,
                        newPassword
                    })
                });

                const data = await response.json();

                if (data.success) {
                    showToast('密码修改成功，请使用新密码登录', 'success');
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    setTimeout(() => {
                        window.location.href = 'login.html';
                    }, 1500);
                } else {
                    showToast(data.message || '密码修改失败', 'error');
                }
            } catch (error) {
                console.error('修改密码错误:', error);
                showToast('服务器错误，请稍后重试', 'error');
            }
        });
    } else {
        console.error('未找到修改密码表单');
    }

    // 编辑资料按钮
    const editProfileBtn = document.getElementById('edit-profile-btn');
    if (editProfileBtn) {
        console.log('找到编辑按钮，绑定点击事件');
        editProfileBtn.addEventListener('click', toggleEditMode);
    } else {
        console.error('未找到编辑按钮！请检查HTML结构中是否存在ID为"edit-profile-btn"的元素');

        // 尝试查找所有按钮元素，帮助调试
        const allButtons = document.querySelectorAll('button');
        console.log(`页面上找到 ${allButtons.length} 个按钮元素：`);
        allButtons.forEach((btn, index) => {
            console.log(`按钮 ${index + 1}: ID=${btn.id}, 文本=${btn.textContent.trim()}`);
        });
    }

    // 头像上传
    const avatarUpload = document.getElementById('avatar-upload');
    if (avatarUpload) {
        console.log('绑定头像上传事件');
        avatarUpload.addEventListener('change', handleAvatarUpload);
    } else {
        console.log('未找到头像上传元素');
    }

    // 注销账户逻辑
    const deleteAccountBtn = document.getElementById('delete-account-btn');
    const deleteAccountModal = document.getElementById('delete-account-modal');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    const deletePasswordInput = document.getElementById('delete-account-password');

    if (deleteAccountBtn && deleteAccountModal && cancelDeleteBtn && confirmDeleteBtn && deletePasswordInput) {
        console.log('绑定账户注销相关事件');

        // 显示注销确认模态框
        deleteAccountBtn.addEventListener('click', function () {
            showModal('delete-account-modal');
            deletePasswordInput.value = ''; // 清空密码输入框
        });

        // 取消注销
        cancelDeleteBtn.addEventListener('click', function () {
            hideModal('delete-account-modal');
        });

        // 确认注销
        confirmDeleteBtn.addEventListener('click', async function () {
            const password = deletePasswordInput.value.trim();
            if (!password) {
                showToast('请输入密码以确认操作', 'warning');
                return;
            }

            try {
                // 禁用确认按钮，显示加载状态
                confirmDeleteBtn.disabled = true;
                confirmDeleteBtn.innerHTML = '<i class="fa fa-spinner fa-spin mr-2"></i> 处理中...';

                // 从token中获取用户ID
                const token = localStorage.getItem('token');
                if (!token) {
                    throw new Error('未找到认证令牌');
                }

                const decodedToken = parseJwt(token);
                const userId = decodedToken.userId;

                if (!userId) {
                    throw new Error('无法从令牌中获取用户ID');
                }

                // 发送注销请求到后端
                const response = await fetch(`/api/users/${userId}`, {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({password}) // 传递密码进行身份验证
                });

                if (!response.ok) {
                    // 获取详细的错误信息
                    const errorData = await response.json();
                    throw new Error(`注销失败 (${response.status}): ${errorData.message || '未知错误'}`);
                }

                const result = await response.json();
                if (result.success) {
                    showToast('账户已成功注销', 'success');

                    // 清除本地存储的token和用户信息
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');

                    // 延迟后跳转到登录页面
                    setTimeout(() => {
                        window.location.href = 'login.html';
                    }, 1500);
                } else {
                    throw new Error(result.message || '注销失败');
                }
            } catch (error) {
                console.error('注销账户失败:', error);
                showToast(error.message || '注销失败，请重试', 'error');
            } finally {
                // 恢复按钮状态
                confirmDeleteBtn.disabled = false;
                confirmDeleteBtn.innerHTML = '<i class="fa fa-trash mr-2"></i>确认注销';
            }
        });
    } else {
        console.error('未找到账户注销相关的部分或全部元素');
    }

    // ========== 病历相关功能 ==========
    // 全局变量
    let mrCurrentPage = 1;
    const mrRecordsPerPage = 10;
    let mrTotalPages = 1;
    let mrAllRecords = [];

    // 辅助函数
    function mrSafeFormatDate(dateStr, format = 'datetime') {
        if (!dateStr) return '-';
        try {
            let normalizedStr = dateStr;
            if (typeof normalizedStr === 'string' && normalizedStr.includes(' ')) {
                normalizedStr = normalizedStr.replace(' ', 'T');
            }
            const date = new Date(normalizedStr);
            if (isNaN(date.getTime())) return '-';
            if (format === 'date') {
                return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
            }
            if (format === 'relative') {
                const now = new Date();
                const diff = now - date;
                const minutes = Math.floor(diff / 60000);
                const hours = Math.floor(diff / 3600000);
                const days = Math.floor(diff / 86400000);
                if (minutes < 1) return '刚刚';
                if (minutes < 60) return `${minutes}分钟前`;
                if (hours < 24) return `${hours}小时前`;
                if (days < 7) return `${days}天前`;
                return date.toLocaleDateString('zh-CN');
            }
            return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
        } catch (e) {
            return '-';
        }
    }

    function mrEscapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // 页面切换
    window.switchToMedicalRecords = function() {
        document.getElementById('user-profile').classList.add('hidden');
        document.getElementById('medical-records-section').classList.remove('hidden');
        // 更新侧边栏高亮
        document.querySelectorAll('.menu-item').forEach(item => item.classList.remove('menu-active'));
        document.querySelector('.menu-item[data-page="personmedicalrecord"]').classList.add('menu-active');
        // 加载病历数据
        loadMedicalRecords();
    };

    window.switchToProfile = function() {
        document.getElementById('medical-records-section').classList.add('hidden');
        document.getElementById('user-profile').classList.remove('hidden');
        document.querySelectorAll('.menu-item').forEach(item => item.classList.remove('menu-active'));
        document.querySelector('.menu-item[data-page="personalinformation"]').classList.add('menu-active');
    };

    // 加载病历数据
    window.loadMedicalRecords = async function() {
        const token = localStorage.getItem('token');
        if (!token) return;

        const tbody = document.getElementById('mr-recordsBody');
        tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-gray-500">
            <i class="fa fa-spinner fa-spin text-xl mb-2"></i><p>加载中...</p></td></tr>`;

        try {
            const response = await fetch('/api/medical-records', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    localStorage.removeItem('token');
                    window.location.href = 'login.html';
                    return;
                }
                throw new Error('获取病历失败');
            }

            const result = await response.json();

            if (result.success && result.data) {
                mrAllRecords = result.data || [];
                mrTotalPages = Math.ceil(mrAllRecords.length / mrRecordsPerPage) || 1;
                updateMRStats();
                renderMRCurrentPage();
            } else {
                mrAllRecords = [];
                mrTotalPages = 1;
                updateMRStats();
                tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-gray-500">
                    <i class="fa fa-folder-open text-3xl mb-2 block"></i><p>暂无病历记录</p></td></tr>`;
            }
        } catch (error) {
            console.error('加载病历失败:', error);
            document.getElementById('mr-recordsBody').innerHTML =
                `<tr><td colspan="6" class="py-8 text-center text-red-500"><p>加载失败: ${error.message}</p></td></tr>`;
        }
    };

    // 更新统计
    function updateMRStats() {
        document.getElementById('mr-totalRecords').textContent = mrAllRecords.length || 0;

        const doctorSet = new Set();
        let reviewedCount = 0;
        mrAllRecords.forEach(r => {
            if (r.doctorName) doctorSet.add(r.doctorName);
            if (r.status === 'reviewed') reviewedCount++;
        });
        document.getElementById('mr-totalDoctors').textContent = doctorSet.size || 0;
        document.getElementById('mr-reviewedCount').textContent = reviewedCount;

        if (mrAllRecords.length > 0) {
            const sorted = [...mrAllRecords].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
            document.getElementById('mr-latestUpdate').textContent = mrSafeFormatDate(sorted[0].updatedAt || sorted[0].createdAt, 'relative');
        } else {
            document.getElementById('mr-latestUpdate').textContent = '--';
        }
    }

    // 渲染当前页
    function renderMRCurrentPage() {
        const searchTerm = document.getElementById('mr-searchInput').value.trim().toLowerCase();
        let filtered = mrAllRecords;
        if (searchTerm) {
            filtered = mrAllRecords.filter(r =>
                (r.doctorName || '').toLowerCase().includes(searchTerm) ||
                (r.department || '').toLowerCase().includes(searchTerm) ||
                (r.specialized || '').toLowerCase().includes(searchTerm) ||
                (r.content || '').toLowerCase().includes(searchTerm)
            );
        }

        mrTotalPages = Math.ceil(filtered.length / mrRecordsPerPage) || 1;
        if (mrCurrentPage > mrTotalPages) mrCurrentPage = mrTotalPages;

        const start = (mrCurrentPage - 1) * mrRecordsPerPage;
        const end = Math.min(start + mrRecordsPerPage, filtered.length);
        const pageData = filtered.slice(start, end);

        renderMRRecords(pageData);
        updateMRPagination(filtered.length);
    }

    // 病历内容翻译：将内容中的英文状态词替换为中文
    function mrTranslateContent(text) {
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
            // 匹配英文状态词（前后为标点、空格或字符串边界）
            const regex = new RegExp(`\\b${en}\\b`, 'gi');
            result = result.replace(regex, zh);
        }
        return result;
    }

    // 渲染病历记录
    function renderMRRecords(records) {
        const tbody = document.getElementById('mr-recordsBody');
        tbody.innerHTML = '';

        if (records.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-gray-500">
                <i class="fa fa-folder-open text-3xl mb-2 block"></i>
                <p>暂无病历记录</p>
            </td></tr>`;
            return;
        }

        const statusMap = { draft: '草稿', submitted: '已提交', reviewed: '已审阅' };
        const statusColor = {
            draft: 'bg-gray-50 text-gray-500',
            submitted: 'bg-yellow-50 text-yellow-600',
            reviewed: 'bg-green-50 text-green-600'
        };
        const statusIcon = {
            draft: 'fa fa-pen',
            submitted: 'fa fa-clock',
            reviewed: 'fa fa-check-circle'
        };

        records.forEach((r) => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-gray-200 hover:bg-gray-50 transition-colors';

            tr.innerHTML = `
                <td class="py-3 px-4">
                    <div class="flex items-center">
                        <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium flex-shrink-0">
                            ${(r.doctorName || '?').charAt(0)}
                        </div>
                        <div class="ml-3">
                            <p class="text-sm font-medium text-dark">${mrEscapeHtml(r.doctorName || '未知医生')}</p>
                        </div>
                    </div>
                </td>
                <td class="py-3 px-4 text-sm text-gray-600">
                    <span class="block">${mrEscapeHtml(r.department || '-')}</span>
                    ${r.specialized ? `<span class="text-xs text-gray-400">${mrEscapeHtml(r.specialized)}</span>` : ''}
                </td>
                <td class="py-3 px-4 text-center">
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${statusColor[r.status] || 'bg-gray-100 text-gray-600'}">
                        <i class="${statusIcon[r.status] || 'fa fa-file'} mr-1"></i>
                        ${statusMap[r.status] || r.status || '未知'}
                    </span>
                </td>
                <td class="py-3 px-4 text-sm text-gray-500 max-w-[250px]">
                    <p class="whitespace-pre-wrap break-words leading-relaxed">${mrEscapeHtml(mrTranslateContent(r.content || '暂无记录内容'))}</p>
                </td>
                <td class="py-3 px-4 text-sm text-gray-500">
                    ${mrSafeFormatDate(r.appointmentTime, 'date')}
                </td>
                <td class="py-3 px-4 text-center">
                    <button onclick="openMRDeleteModal(${r.id})"
                            class="inline-flex items-center px-3 py-1.5 text-xs text-danger bg-danger/5 hover:bg-danger/10 rounded-lg transition-colors">
                        <i class="fa fa-trash-can mr-1"></i> 删除
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // 更新分页
    function updateMRPagination(totalRecords) {
        document.getElementById('mr-totalCount').textContent = totalRecords;

        const startRecord = (mrCurrentPage - 1) * mrRecordsPerPage + 1;
        const endRecord = Math.min(mrCurrentPage * mrRecordsPerPage, totalRecords);
        document.getElementById('mr-pageRange').textContent = totalRecords > 0 ? `${startRecord}-${endRecord}` : '0-0';

        const pageNumbersContainer = document.getElementById('mr-pageNumbers');
        pageNumbersContainer.innerHTML = '';

        let startPage = Math.max(1, mrCurrentPage - 2);
        let endPage = Math.min(startPage + 4, mrTotalPages);
        if (endPage - startPage < 4) {
            startPage = Math.max(1, endPage - 4);
        }

        for (let i = startPage; i <= endPage; i++) {
            const button = document.createElement('button');
            button.className = `w-10 h-10 rounded-lg border border-gray-200 text-sm ${
                i === mrCurrentPage ? 'bg-primary text-white font-medium' : 'hover:border-primary hover:text-primary transition-colors'
            }`;
            button.textContent = i;
            button.addEventListener('click', () => {
                mrCurrentPage = i;
                renderMRCurrentPage();
            });
            pageNumbersContainer.appendChild(button);
        }

        document.getElementById('mr-prevPage').disabled = mrCurrentPage === 1;
        document.getElementById('mr-nextPage').disabled = mrCurrentPage === mrTotalPages || mrTotalPages === 0;
    }

    // 删除弹窗
    let mrDeleteTargetId = null;

    window.openMRDeleteModal = function(recordId) {
        mrDeleteTargetId = recordId;
        document.getElementById('mr-delete-modal').classList.remove('hidden');
    };

    window.closeMRDeleteModal = function() {
        document.getElementById('mr-delete-modal').classList.add('hidden');
        mrDeleteTargetId = null;
    };

    window.confirmMRDelete = async function() {
        if (!mrDeleteTargetId) return;

        const btn = document.getElementById('mr-confirm-delete-btn');
        btn.disabled = true;
        btn.innerHTML = '<i class="fa fa-spinner fa-spin mr-2"></i>删除中...';

        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`/api/medical-records/${mrDeleteTargetId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();
            if (data.success) {
                closeMRDeleteModal();
                loadMedicalRecords();
            } else {
                showToast(data.message || '删除失败', 'error');
                btn.disabled = false;
                btn.innerHTML = '<i class="fa fa-trash-can mr-2"></i>确认删除';
            }
        } catch (error) {
            console.error('删除病历失败:', error);
            showToast('删除失败，请重试', 'error');
            btn.disabled = false;
            btn.innerHTML = '<i class="fa fa-trash-can mr-2"></i>确认删除';
        }
    };

    // 搜索事件
    document.getElementById('mr-searchInput').addEventListener('input', () => {
        mrCurrentPage = 1;
        renderMRCurrentPage();
    });

    // 分页按钮事件
    document.getElementById('mr-prevPage').addEventListener('click', () => {
        if (mrCurrentPage > 1) {
            mrCurrentPage--;
            renderMRCurrentPage();
        }
    });
    document.getElementById('mr-nextPage').addEventListener('click', () => {
        if (mrCurrentPage < mrTotalPages) {
            mrCurrentPage++;
            renderMRCurrentPage();
        }
    });
});
