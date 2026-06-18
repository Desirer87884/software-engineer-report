const VALUE_MAPS = {
    userType: {
        doctor: '医生',
        admin: '管理员',
        user: '用户',
        patient: '用户'
    },
    user_type: {
        doctor: '医生',
        admin: '管理员',
        user: '用户',
        patient: '用户'
    },
    sex: {
        male: '男',
        female: '女',
        unknown: '未知',
        other: '其他'
    },
    gender: {
        male: '男',
        female: '女',
        unknown: '未知',
        other: '其他'
    },
    status: {
        pending: '待确认',
        approved: '已接受',
        rejected: '已拒绝',
        cancel: '已取消',
        cancelled: '已取消',
        canceled: '已取消',
        completed: '已完成',
        processing: '处理中',
        active: '进行中',
        inactive: '未启用',
        online: '在线',
        offline: '离线'
    },
    service_type: {
        consultation: '心理咨询',
        follow_up: '复诊咨询',
        first_visit: '初诊咨询',
        online: '线上咨询',
        offline: '线下咨询'
    },
    question_type: {
        study_pressure: '学业压力',
        relationship_issues: '人际关系问题',
        job_anxiety: '就业焦虑',
        emotional_fluctuation: '情绪波动',
        sleep_problem: '睡眠问题',
        self_identity: '自我认同问题',
        internet_addiction: '互联网成瘾',
        financial_pressure: '财务压力',
        social_anxiety: '社交焦虑',
        parental_pressure: '来自家长的心理压力'
    },
    type: {
        study_pressure: '学业压力',
        relationship_issues: '人际关系问题',
        job_anxiety: '就业焦虑',
        emotional_fluctuation: '情绪波动',
        sleep_problem: '睡眠问题',
        self_identity: '自我认同问题',
        internet_addiction: '互联网成瘾',
        financial_pressure: '财务压力',
        social_anxiety: '社交焦虑',
        parental_pressure: '来自家长的心理压力'
    }
};

const MESSAGE_MAP = {
    success: '操作成功',
    failed: '操作失败',
    error: '发生错误',
    unauthorized: '未授权访问',
    forbidden: '没有访问权限',
    not_found: '未找到相关数据',
    invalid_token: '登录状态无效，请重新登录',
    missing_token: '缺少登录凭证'
};

function translateByKey(key, value) {
    if (typeof value !== 'string') return value;
    const mapper = VALUE_MAPS[key];
    if (!mapper) return value;
    return mapper[value] || value;
}

function translateMessage(value) {
    if (typeof value !== 'string') return value;
    return MESSAGE_MAP[value] || value;
}

function getLocalizedFieldName(key) {
    return key.includes('_') ? `${key}_text` : `${key}Text`;
}

function localizeValue(value, parentKey = '') {
    if (Array.isArray(value)) {
        return value.map((item) => localizeValue(item, parentKey));
    }

    if (value && typeof value === 'object') {
        const localized = {};
        Object.entries(value).forEach(([key, childValue]) => {
            if (key === 'message' || key === 'detail') {
                localized[key] = translateMessage(childValue);
                return;
            }

            localized[key] = localizeValue(childValue, key);

            const translatedValue = translateByKey(key, childValue);
            if (typeof childValue === 'string' && translatedValue !== childValue) {
                localized[getLocalizedFieldName(key)] = translatedValue;
            }
        });
        return localized;
    }

    return value;
}

function localizeResponseMiddleware(req, res, next) {
    const originalJson = res.json.bind(res);

    res.json = (payload) => {
        const localizedPayload = localizeValue(payload);
        return originalJson(localizedPayload);
    };

    next();
}

module.exports = {
    localizeValue,
    localizeResponseMiddleware
};
