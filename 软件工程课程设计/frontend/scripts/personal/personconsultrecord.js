// personconsultrecord.js

document.addEventListener('DOMContentLoaded', () => {
    // 初始化用户信息
    initUserInfo();

    // 获取并显示预约记录
    fetchAppointmentRecords();

    // 返回顶部按钮
    const backToTopBtn = document.getElementById('backToTop');

    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            backToTopBtn.classList.remove('translate-y-20', 'opacity-0');
            backToTopBtn.classList.add('translate-y-0', 'opacity-100');
        } else {
            backToTopBtn.classList.add('translate-y-20', 'opacity-0');
            backToTopBtn.classList.remove('translate-y-0', 'opacity-100');
        }
    });

    backToTopBtn.addEventListener('click', () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });

    // 导航栏滚动效果
    const navbar = document.getElementById('navbar');
    window.addEventListener('scroll', () => {
        if (window.scrollY > 10) {
            navbar.classList.add('shadow-md');
        } else {
            navbar.classList.remove('shadow-md');
        }
    });
});

// 从服务器获取用户信息
async function initUserInfo() {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            console.error('未找到token，用户可能未登录');
            return;
        }

        const response = await fetch('/api/user-info', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const data = await response.json();
            if (data.success && data.user) {
                localStorage.setItem('user', JSON.stringify(data.user));
                updateUserInfoUI({detail: data.user});
            } else {
                console.error('获取用户信息失败:', data.message);
            }
        } else {
            console.error('获取用户信息失败，状态码:', response.status);
        }
    } catch (error) {
        console.error('获取用户信息错误:', error);
    }
}

// 更新用户信息UI
function updateUserInfoUI(event) {
    const user = event.detail;

    // 更新顶部导航栏用户信息
    document.getElementById('user-name').textContent = user.username || '未设置';
    document.getElementById('user-avatar').src = `https://picsum.photos/32/32?random=${user.userId || Math.random()}`;
}

// 获取并显示预约记录
async function fetchAppointmentRecords() {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            console.error('未找到token，用户可能未登录');
            return;
        }

        // 从localStorage获取用户ID
        const user = JSON.parse(localStorage.getItem('user'));
        if (!user || !user.userId) {
            console.error('未找到用户ID');
            return;
        }

        // 调用API获取该用户的预约记录
        const response = await fetch(`/api/appointments/user/${user.userId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const data = await response.json();
            if (data.success && data.appointments) {
                // 更新统计信息
                updateAppointmentStats(data.appointments);

                // 生成预约记录列表
                generateAppointmentList(data.appointments);
            } else {
                console.error('获取预约记录失败:', data.message);
                // 显示无记录提示
                showNoRecordsMessage();
            }
        } else {
            console.error('获取预约记录失败，状态码:', response.status);
            showNoRecordsMessage();
        }
    } catch (error) {
        console.error('获取预约记录错误:', error);
        showNoRecordsMessage();
    }
}

// 更新预约统计信息
function updateAppointmentStats(appointments) {
    // 计算总预约次数
    const totalCount = appointments.length;

    // 找到最近的预约
    const sortedAppointments = [...appointments].sort((a, b) => {
        return new Date(b.appointmentTime) - new Date(a.appointmentTime);
    });

    const latestAppointment = sortedAppointments[0];

    // 计算平均评分
    const ratedAppointments = appointments.filter(appt => appt.rating);
    let averageRating = 0;

    if (ratedAppointments.length > 0) {
        const totalRating = ratedAppointments.reduce((sum, appt) => sum + appt.rating, 0);
        averageRating = (totalRating / ratedAppointments.length).toFixed(1);
    }

    // 更新页面统计信息
    document.querySelector('.grid-cols-3 .text-3xl.font-bold:first-child').textContent = totalCount;

    if (latestAppointment) {
        const timeDiff = Math.floor((new Date() - new Date(latestAppointment.appointmentTime)) / (1000 * 60 * 60 * 24));
        document.querySelector('.grid-cols-3 .text-3xl.font-bold:nth-child(2)').textContent =
            timeDiff === 0 ? '今天' : `${timeDiff}天前`;

        document.querySelector('.grid-cols-3 .text-neutral-500.text-sm:last-child').textContent =
            `${latestAppointment.doctorName} - ${latestAppointment.department}`;
    } else {
        document.querySelector('.grid-cols-3 .text-3xl.font-bold:nth-child(2)').textContent = '无记录';
        document.querySelector('.grid-cols-3 .text-neutral-500.text-sm:last-child').textContent = '';
    }

    document.querySelector('.grid-cols-3 .text-3xl.font-bold:last-child').textContent = averageRating;

    // 更新星级评分
    const starsContainer = document.querySelector('.grid-cols-3 .flex.items-center.text-yellow-400');
    if (starsContainer) {
        starsContainer.innerHTML = '';

        // 添加星星
        for (let i = 1; i <= 5; i++) {
            const starIcon = document.createElement('i');
            starIcon.className = i <= averageRating ? 'fa-solid fa-star' :
                (i - 0.5 <= averageRating ? 'fa-solid fa-star-half-stroke' : 'fa-regular fa-star');
            starsContainer.appendChild(starIcon);
        }

        // 添加评分文本
        const ratingText = document.createElement('span');
        ratingText.className = 'ml-2 text-neutral-700 text-sm';
        ratingText.textContent = `基于${ratedAppointments.length}次评价`;
        starsContainer.appendChild(ratingText);
    }
}

// 生成预约记录列表
function generateAppointmentList(appointments) {
    const tableBody = document.querySelector('table tbody');
    if (!tableBody) return;

    // 清空现有内容
    tableBody.innerHTML = '';

    if (appointments.length === 0) {
        showNoRecordsMessage();
        return;
    }

    // 对预约按时间排序，最新的在前
    appointments.sort((a, b) => new Date(b.appointmentTime) - new Date(a.appointmentTime));

    // 生成表格行
    appointments.forEach(appointment => {
        const row = document.createElement('tr');
        row.className = 'border-b border-neutral-200 hover:bg-neutral-50 transition-colors';

        // 设置行内容
        row.innerHTML = `
      <td class="py-3 px-4 text-sm text-neutral-600">#${appointment.appointmentId}</td>
      <td class="py-3 px-4">
        <div class="flex items-center">
          <img src="https://picsum.photos/32/32?random=${appointment.doctorId}" alt="${appointment.doctorName}" class="w-8 h-8 rounded-full mr-2">
          <span class="text-sm font-medium">${appointment.doctorName}</span>
        </div>
      </td>
      <td class="py-3 px-4 text-sm text-neutral-600">${getAppointmentTypeText(appointment.appointmentType)}</td>
      <td class="py-3 px-4 text-sm text-neutral-600">${formatDateTime(appointment.appointmentTime)}</td>
      <td class="py-3 px-4">
        <span class="${getStatusClass(appointment.status)}">${getStatusText(appointment.status)}</span>
      </td>
      <td class="py-3 px-4">
        <button class="view-detail-btn text-primary hover:text-primary/80 text-sm mr-3 transition-colors" data-id="${appointment.appointmentId}">查看详情</button>
        ${getActionButton(appointment)}
      </td>
    `;

        tableBody.appendChild(row);
    });

    // 添加查看详情按钮事件
    document.querySelectorAll('.view-detail-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const appointmentId = btn.getAttribute('data-id');
            viewAppointmentDetail(appointmentId);
        });
    });

    // 添加评价按钮事件
    document.querySelectorAll('.leave-rating-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const appointmentId = btn.getAttribute('data-id');
            showRatingModal(appointmentId);
        });
    });
}

// 预约类型文本映射
function getAppointmentTypeText(type) {
    const types = {
        'video': '视频咨询',
        'inPerson': '面对面咨询',
        'phone': '电话咨询'
    };
    return types[type] || type;
}

// 状态文本映射
function getStatusText(status) {
    const statusMap = {
        'pending': '待确认',
        'confirmed': '已确认',
        'completed': '已完成',
        'cancelled': '已取消',
        'noShow': '未到场'
    };
    return statusMap[status] || status;
}

// 状态样式映射
function getStatusClass(status) {
    const classMap = {
        'pending': 'bg-yellow-100 text-yellow-700 text-xs px-2 py-1 rounded-full',
        'confirmed': 'bg-blue-100 text-blue-700 text-xs px-2 py-1 rounded-full',
        'completed': 'bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full',
        'cancelled': 'bg-red-100 text-red-700 text-xs px-2 py-1 rounded-full',
        'noShow': 'bg-gray-100 text-gray-700 text-xs px-2 py-1 rounded-full'
    };
    return classMap[status] || 'bg-gray-100 text-gray-700 text-xs px-2 py-1 rounded-full';
}

// 获取操作按钮
function getActionButton(appointment) {
    if (appointment.status === 'completed' && !appointment.rating) {
        return `<button class="leave-rating-btn text-yellow-500 hover:text-yellow-600 text-sm transition-colors" data-id="${appointment.appointmentId}">评价</button>`;
    } else if (appointment.status === 'completed' && appointment.rating) {
        return `<button class="text-neutral-500 hover:text-neutral-600 text-sm transition-colors">已评价</button>`;
    } else if (appointment.status === 'pending' || appointment.status === 'confirmed') {
        return `<button class="cancel-appointment-btn text-red-500 hover:text-red-600 text-sm transition-colors" data-id="${appointment.appointmentId}">取消</button>`;
    }
    return '';
}

// 格式化日期时间
function formatDateTime(dateTime) {
    if (!dateTime) return '';

    const date = new Date(dateTime);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// 显示无记录消息
function showNoRecordsMessage() {
    const tableBody = document.querySelector('table tbody');
    if (!tableBody) return;

    tableBody.innerHTML = `
    <tr>
      <td colspan="6" class="py-8 text-center text-neutral-500">
        <div class="flex flex-col items-center">
          <i class="fa-solid fa-calendar-xmark text-4xl mb-3 text-neutral-300"></i>
          <p>暂无预约记录</p>
          <a href="appointment.html" class="text-primary hover:underline mt-2">立即预约</a>
        </div>
      </td>
    </tr>
  `;
}

// 查看预约详情
function viewAppointmentDetail(appointmentId) {
    // 在实际应用中，这里应该获取详细信息并显示在模态框中
    alert(`查看预约详情: ${appointmentId}`);

    // 实际项目中应该调用API获取详情
    /*
    fetch(`/api/appointments/${appointmentId}`)
      .then(response => response.json())
      .then(data => {
        // 显示详情模态框
        showAppointmentDetailModal(data.appointment);
      })
      .catch(error => {
        console.error('获取预约详情失败:', error);
        alert('获取预约详情失败');
      });
    */
}

// 显示评价模态框
function showRatingModal(appointmentId) {
    // 这里应该创建并显示评价模态框
    alert(`评价预约: ${appointmentId}`);

    // 实际项目中应该实现评价功能
    /*
    // 创建模态框
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
    modal.innerHTML = `
      <div class="bg-white rounded-xl shadow-lg p-6 w-full max-w-md">
        <h3 class="text-lg font-semibold mb-4">评价咨询</h3>

        <div class="mb-4">
          <label class="block text-sm font-medium text-neutral-700 mb-2">评分</label>
          <div class="flex text-yellow-400 text-xl">
            <i class="fa-solid fa-star cursor-pointer hover:text-yellow-500 rating-star" data-rating="1"></i>
            <i class="fa-solid fa-star cursor-pointer hover:text-yellow-500 rating-star" data-rating="2"></i>
            <i class="fa-solid fa-star cursor-pointer hover:text-yellow-500 rating-star" data-rating="3"></i>
            <i class="fa-solid fa-star cursor-pointer hover:text-yellow-500 rating-star" data-rating="4"></i>
            <i class="fa-solid fa-star cursor-pointer hover:text-yellow-500 rating-star" data-rating="5"></i>
          </div>
        </div>

        <div class="mb-4">
          <label class="block text-sm font-medium text-neutral-700 mb-2">评论</label>
          <textarea class="w-full px-4 py-2 border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary" rows="3" placeholder="请分享您的咨询体验..."></textarea>
        </div>

        <div class="flex justify-end space-x-3">
          <button class="close-modal px-4 py-2 border border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors">取消</button>
          <button class="submit-rating px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">提交评价</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // 添加事件处理
    const closeBtn = modal.querySelector('.close-modal');
    const submitBtn = modal.querySelector('.submit-rating');
    const stars = modal.querySelectorAll('.rating-star');

    let selectedRating = 0;

    stars.forEach(star => {
      star.addEventListener('click', () => {
        selectedRating = parseInt(star.getAttribute('data-rating'));
        updateStars(selectedRating);
      });
    });

    function updateStars(rating) {
      stars.forEach(star => {
        const starRating = parseInt(star.getAttribute('data-rating'));
        if (starRating <= rating) {
          star.classList.remove('fa-regular');
          star.classList.add('fa-solid');
        } else {
          star.classList.remove('fa-solid');
          star.classList.add('fa-regular');
        }
      });
    }

    closeBtn.addEventListener('click', () => {
      document.body.removeChild(modal);
    });

    submitBtn.addEventListener('click', () => {
      const comment = modal.querySelector('textarea').value;

      if (!selectedRating) {
        alert('请选择评分');
        return;
      }

      // 提交评价
      submitRating(appointmentId, selectedRating, comment);

      // 关闭模态框
      document.body.removeChild(modal);
    });
    */
}

// 提交评价
function submitRating(appointmentId, rating, comment) {
    // 实际项目中应该调用API提交评价
    console.log('提交评价:', {appointmentId, rating, comment});

    // 模拟成功后刷新页面
    setTimeout(() => {
        fetchAppointmentRecords();
    }, 500);
}