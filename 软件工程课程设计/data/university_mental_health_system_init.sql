CREATE DATABASE IF NOT EXISTS university_mental_health_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE university_mental_health_system;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS conversations;
DROP TABLE IF EXISTS medical_history;
DROP TABLE IF EXISTS appointment;
DROP TABLE IF EXISTS question_review;
DROP TABLE IF EXISTS counseling_records;
DROP TABLE IF EXISTS question;
DROP TABLE IF EXISTS doctor;
DROP TABLE IF EXISTS user;
DROP TABLE IF EXISTS login;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE login (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  email VARCHAR(45) UNIQUE DEFAULT NULL,
  user_type ENUM('doctor', 'user', 'admin') NOT NULL,
  phone VARCHAR(20) DEFAULT NULL,
  create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户登录信息表';

CREATE TABLE user (
  user_id INT PRIMARY KEY,
  sname VARCHAR(50),
  sex VARCHAR(10),
  age INT,
  phone VARCHAR(20),
  identity VARCHAR(45),
  address VARCHAR(100),
  definition TEXT,
  CONSTRAINT fk_user_login FOREIGN KEY (user_id) REFERENCES login(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='普通用户信息表';

CREATE TABLE doctor (
  doctor_id INT PRIMARY KEY,
  doctor_name VARCHAR(50) UNIQUE,
  sex VARCHAR(10),
  age INT,
  phone VARCHAR(20),
  specialized VARCHAR(100),
  money INT,
  work_year INT,
  grade DOUBLE,
  department VARCHAR(45),
  introduction TEXT,
  education TEXT,
  expertise TEXT,
  achievements TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='医生信息表';

CREATE TABLE question (
  question_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  question_time DATETIME NOT NULL,
  question_type VARCHAR(50),
  simple_description VARCHAR(100) NOT NULL,
  succinct_elucidation TEXT NOT NULL,
  question_like INT DEFAULT 0,
  CONSTRAINT fk_question_user FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='问题表';

CREATE TABLE question_review (
  review_id INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id INT NOT NULL,
  question_id INT NOT NULL,
  review TEXT NOT NULL,
  review_time DATETIME NOT NULL,
  review_like INT DEFAULT 0,
  CONSTRAINT fk_review_doctor FOREIGN KEY (doctor_id) REFERENCES doctor(doctor_id) ON DELETE CASCADE,
  CONSTRAINT fk_review_question FOREIGN KEY (question_id) REFERENCES question(question_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='问题回答表';

CREATE TABLE counseling_records (
  consultation_id INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id INT,
  question_time DATETIME NOT NULL,
  context TEXT,
  user_id INT,
  problem_description TEXT,
  question_type VARCHAR(50) NOT NULL,
  CONSTRAINT fk_counseling_doctor FOREIGN KEY (doctor_id) REFERENCES doctor(doctor_id) ON DELETE SET NULL,
  CONSTRAINT fk_counseling_user FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='咨询记录表';

CREATE TABLE appointment (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  doctor_id INT NOT NULL,
  appointment_time DATETIME NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_doctor_status (doctor_id, status),
  CONSTRAINT fk_appointment_user FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_appointment_doctor FOREIGN KEY (doctor_id) REFERENCES doctor(doctor_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='预约表';

CREATE TABLE medical_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  doctor_id INT NOT NULL,
  appointment_id INT NOT NULL,
  content TEXT NOT NULL,
  status ENUM('draft', 'submitted', 'reviewed') DEFAULT 'draft',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_medical_user FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_medical_doctor FOREIGN KEY (doctor_id) REFERENCES doctor(doctor_id) ON DELETE CASCADE,
  CONSTRAINT fk_medical_appointment FOREIGN KEY (appointment_id) REFERENCES appointment(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='病历表';

CREATE TABLE conversations (
  conversation_id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  doctor_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  doctor_last_read_time DATETIME DEFAULT NULL COMMENT '医生最后阅读时间',
  CONSTRAINT fk_conversation_user FOREIGN KEY (patient_id) REFERENCES user(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_conversation_doctor FOREIGN KEY (doctor_id) REFERENCES doctor(doctor_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='会话表';

CREATE TABLE messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  sender_id INT NOT NULL,
  content TEXT NOT NULL,
  sent_time DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_message_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息表';

INSERT INTO login (user_id, username, password, email, user_type, phone) VALUES
(1, '陈思远', '123456', 'chensiyuan@qq.com', 'user', '13800138001'),
(2, '林雨桐', '123456', 'linyutong@qq.com', 'user', '13900139002'),
(3, '周明辉', '123456', 'zhouminghui@qq.com', 'user', '13700137003'),
(4, '王小明', '123456', 'wangxiaoming@qq.com', 'user', '13600136004'),
(5, '李小红', '123456', 'lixiaohong@qq.com', 'user', '13500135005'),
(11001, '刘建国', '123456', 'liujianguo@hospital.com', 'doctor', '13800001101'),
(11002, '陈美玲', '123456', 'chenmeiling@hospital.com', 'doctor', '13800001102'),
(20001, '张伟', '123456', 'zhangwei@qq.com', 'user', '18138543666');

INSERT INTO user (user_id, sname, sex, age, phone, identity, address, definition) VALUES
(1, '陈思远', '男', 24, '13800138001', '研究生', '广东省广州市天河区五山路381号华南理工大学', '无重大病史，偶有季节性过敏，近期因学业压力出现轻度失眠症状'),
(2, '林雨桐', '女', 22, '13900139002', '本科生', '广东省深圳市南山区粤海街道深圳大学', '身体健康，无过敏史，家族有轻度焦虑史，本人情绪敏感型体质'),
(3, '周明辉', '男', 28, '13700137003', '程序员', '广东省佛山市禅城区季华五路33号', '长期伏案工作导致颈椎不适，近半年因工作压力出现间歇性头痛，无其他病史'),
(4, '王小明', '男', 22, '13600136004', '本科生', '江苏省南京市鼓楼区汉口路22号南京大学', '既往体健，无慢性病史，近期因考研压力出现睡眠障碍'),
(5, '李小红', '女', 23, '13500135005', '研究生', '浙江省杭州市西湖区余杭塘路866号浙江大学', '有轻度贫血史，平时注意调理，无其他慢性疾病，近期因求职焦虑咨询'),
(20001, '张伟', '男', 19, '18138543666', '大一学生', '广东省广州市番禺区广州大学城中山大学', '既往体健，无重大疾病史，高中时期曾因升学压力接受过短期心理辅导');

INSERT INTO doctor (doctor_id, doctor_name, sex, age, phone, specialized, money, work_year, grade, department, introduction, education, expertise, achievements) VALUES
(1, '张明远', '男', 35, '13800138001', '学业压力', 200, 10, 4.8, '心理咨询科', '国家二级心理咨询师，擅长学业压力疏导与青少年成长辅导，累计服务学生超1000人次', '华南师范大学心理学硕士', '学业压力干预、认知行为疗法', '服务学生 1000+，获评2024年度优秀心理咨询师'),
(2, '李婉晴', '女', 32, '13900139002', '人际关系', 180, 8, 4.6, '心理咨询科', '温和耐心的咨询风格，擅长人际沟通障碍修复与情绪支持，来访者满意度96%', '北京师范大学心理学硕士', '人际关系修复、团体心理辅导', '来访者满意度 96%，主持团体辅导50+场'),
(3, '王志刚', '男', 45, '13700137003', '就业焦虑', 280, 15, 4.9, '职业心理咨询科', '资深职业规划师，擅长就业焦虑疏导与职业发展规划，帮助上千名来访者找到职业方向', '北京大学精神卫生博士', '职业规划咨询、焦虑障碍干预', '资深职业咨询师，高校特聘就业指导专家'),
(4, '赵雪梅', '女', 38, '13600136004', '情绪波动', 150, 12, 4.5, '心理咨询科', '温暖包容的咨询风格，擅长情绪管理训练与压力释放，与多所高校合作开展心理健康项目', '中科院心理所心理咨询师', '情绪管理、正念减压训练', '高校心理健康合作项目负责人'),
(5, '钱国华', '男', 50, '13500135005', '睡眠问题', 300, 20, 4.9, '睡眠心理科', '临床心理学博士，专注睡眠障碍研究与治疗二十载，拥有丰富的临床经验', '复旦大学临床心理学博士', '睡眠障碍诊疗、失眠认知行为治疗', '发表睡眠研究论文20余篇，临床案例超3000例'),
(6, '孙雅琴', '女', 36, '13400134006', '自我认同问题', 220, 9, 4.7, '心理咨询科', '亲和力强，擅长自我认同探索和LGBTQ+友善咨询，团体辅导经验丰富', '华东师范大学心理学硕士', '自我认同咨询、叙事疗法', '团体辅导经验丰富，主持自我成长工作坊80+期'),
(7, '周浩宇', '男', 42, '13300133007', '互联网成瘾', 190, 14, 4.6, '行为心理科', '专注成瘾行为研究与矫正，对青少年网络成瘾干预有丰富案例经验', '武汉大学临床心理学硕士', '成瘾行为干预、家庭系统治疗', '成瘾行为干预案例500+，受邀开展校园讲座100+场'),
(8, '吴芳华', '女', 33, '13200132008', '财务压力', 160, 7, 4.4, '心理咨询科', '擅长压力管理与家庭经济议题咨询，曾参与多个社区心理健康项目', '四川大学应用心理学硕士', '压力管理、家庭财务心理辅导', '社区心理健康项目咨询师，服务家庭300+'),
(9, '郑文博', '男', 48, '13100131009', '社交焦虑', 250, 18, 4.8, '心理咨询科', '心理学博士，长期从事社交焦虑研究与个案督导，帮助众多来访者走出社交困境', '浙江大学心理学博士', '社交焦虑认知行为治疗、个案督导', '长期担任心理咨询师督导，培养咨询师50+名'),
(10, '王丽华', '女', 39, '13000130010', '亲子关系', 210, 11, 4.7, '家庭心理咨询科', '资深家庭治疗师，擅长亲子关系协调与家庭教育指导，多次受邀为高校家长开设讲座', '中国医科大学家庭治疗师', '家庭系统治疗、亲子沟通训练', '高校家长讲座特邀讲师，家庭教育指导师培训师'),
(11, '何宇', '女', 22, '13800138002', '学业压力', 200, 5, 5.0, '心理咨询科', '年轻有活力的咨询师，擅长与青年学生建立信任关系，提供学业与成长支持', '中山大学心理咨询师', '学生心理辅导、学业规划', '校园心理咨询服务，深受学生好评'),
(12, '唐志远', '男', 35, '19709101111', '学业压力', 200, 10, 4.8, '心理咨询科', '经验丰富的心理咨询师，擅长学业压力疏导与学习方法指导', '华中师范大学心理学硕士', '学业压力干预、学习策略指导', '累计咨询时长2000+小时'),
(11001, '刘建国', '男', 45, '13800001101', '精神医学', 350, 18, 4.9, '精神科', '主任医师，擅长精神疾病诊断与药物治疗结合心理治疗，临床经验丰富', '北京协和医学院精神卫生专业博士', '精神疾病诊疗、药物心理联合治疗', '主任医师，发表SCI论文30余篇，省科技进步奖获得者'),
(11002, '陈美玲', '女', 38, '13800001102', '心理咨询', 260, 12, 4.8, '心理科', '心理科副主任，擅长各类心理问题的综合评估与咨询，服务态度温和专业', '北京大学心理学硕士', '综合心理评估、认知行为治疗', '心理科副主任，年度优秀医师，服务患者满意度98%');

INSERT INTO appointment (id, user_id, doctor_id, appointment_time, status) VALUES
(1, 20001, 11001, '2026-05-20 10:00:00', 'pending'),
(2, 1, 11, '2026-05-26 10:00:00', 'pending'),
(3, 1, 11, '2026-05-27 12:00:00', 'approved'),
(4, 1, 11, '2026-05-28 12:00:00', 'approved'),
(5, 1, 11, '2026-05-29 12:00:00', 'cancel'),
-- 为陈美玲医生(11002)添加测试预约数据
(6, 1, 11002, '2026-05-12 09:00:00', 'pending'),
(7, 2, 11002, '2026-05-12 10:30:00', 'approved'),
(8, 3, 11002, '2026-05-12 14:00:00', 'pending'),
(9, 4, 11002, '2026-05-13 09:30:00', 'approved'),
(10, 5, 11002, '2026-05-14 15:00:00', 'completed');

INSERT INTO question (question_id, user_id, question_time, question_type, simple_description, succinct_elucidation, question_like) VALUES
(1, 1, NOW(), '职业压力,睡眠问题', '工作压力大导致失眠如何缓解?', '最近工作压力很大，每晚都难以入睡，尝试了很多方法都没有明显效果，有什么专业有效的缓解方法吗?', 24),
(2, 2, DATE_SUB(NOW(), INTERVAL 1 DAY), '人际关系问题,职业压力', '如何改善与同事的关系?', '在工作中与某些同事相处不融洽，经常产生摩擦，沟通也存在障碍，该怎么改善这种情况?', 36),
(3, 3, DATE_SUB(NOW(), INTERVAL 3 DAY), '工作效率,时间管理', '如何提高工作效率和专注力?', '总是感觉工作时间不够用，任务堆积如山，注意力也很难长时间集中，有什么实用的方法可以提高工作效率和专注力?', 42),
(22, 2, NOW(), '学业压力', '考研复习压力大导致入睡困难怎么办?', '临近考研，每天复习到凌晨但躺下后大脑仍很清醒，尝试过听白噪音、喝温牛奶都无效，求专业缓解失眠的方法。', 18),
(23, 5, '2026-05-26 15:10:00', '学习压力', '中考前紧张导致早醒该如何调整?', '距离中考仅剩2周，每天凌晨4点就会醒来且无法再入睡，白天注意力难以集中，希望获得调整作息的方法。', 27),
(24, 1, NOW(), '睡眠问题', '长期高压工作引发睡眠呼吸暂停如何处理?', '因长期高压工作，近期被家人发现睡眠中频繁出现呼吸暂停，伴随严重打鼾，担心健康问题，求专业诊断和改善建议。', 30),
(25, 1, NOW(), '睡眠问题', '创业初期压力过大引发长期失眠如何治疗?', '创业初期面临资金和业务双重压力，已连续1个月每天仅睡3-4小时，出现心悸和头晕症状，求医学层面的干预建议。', 42),
(26, 1, '2026-05-25 18:45:00', '就业焦虑', '应届生秋招失利引发焦虑如何缓解？', '连续面试10家公司未收到 offer，怀疑自身能力，每天失眠多梦，求职业规划与心理调节建议。', 82),
(27, 1, NOW(), '情绪波动', '莫名情绪低落且暴躁该怎么调整？', '近一个月经常无原因流泪、对小事发脾气，感觉失控，担心是心理问题，求专业疏导方法。', 47),
(28, 1, NOW(), '自我认同问题', '职场新人频繁自我否定怎么办？', '入职3个月常被领导指出不足，逐渐怀疑自己不适合这份工作，做事畏手畏脚，求建立自信的方法。', 31);

INSERT INTO counseling_records (doctor_id, question_time, problem_description, question_type, context, user_id) VALUES
(1, '2026-02-27 15:45:00', '应届毕业生面试失败 7 次后出现自我否定倾向', '就业焦虑', '开展职业优势分析，进行自信心重建训练', 1),
(2, '2026-02-28 21:15:00', '产后三个月情绪持续低落与亢奋交替出现', '情绪波动', '实施双相情感筛查，建立情绪日记监测机制', 2),
(2, '2026-05-20 23:00:00', 'IT 工程师连续失眠两个月，伴随心悸手抖症状', '睡眠问题', '教授渐进式肌肉放松法，建议褪黑素用量监控', 1),
(1, '2026-05-12 09:45:00', '35 岁女性职业转型期产生严重身份认知困惑', '自我认同问题', '运用叙事疗法重构人生故事线', 2),
(3, '2026-05-02 18:20:00', '大学生日均游戏时间超 9 小时，出现学业预警', '互联网成瘾', '制定数字戒断计划，建立现实社交奖励机制', 1),
(4, '2026-04-01 16:10:00', '创业者公司资金链断裂后产生焦虑性消费', '财务压力', '开展财务风险评估，配套正念减压训练', 1),
(1, '2026-04-28 14:00:00', '钢琴家母亲强迫女儿每日练琴 6 小时引发亲子冲突', '来自家长的心理压力', '实施家庭系统治疗，调整成就期待阈值', 1),
-- 为陈美玲医生(11002)添加咨询记录
(11002, '2026-05-10 10:30:00', '大学生学业压力导致情绪低落', '学业压力', '开展压力疏导，制定学习计划调整建议', 1),
(11002, '2026-05-08 14:00:00', '职场新人焦虑情绪咨询', '就业焦虑', '进行职业规划指导，缓解焦虑情绪', 2),
(11002, '2026-05-06 09:00:00', '人际关系敏感问题咨询', '人际关系', '开展社交技能训练，提升自信心', 3);

INSERT INTO question_review (doctor_id, question_id, review, review_time, review_like) VALUES
(1, 22, '临近考研，复习压力大很常见。建议你调整学习节奏，睡前避免高强度学习，也可以尝试冥想与呼吸放松训练。', '2026-05-28 12:00:00', 4),
(2, 24, '这种情况需要重视，建议及时就医进行睡眠监测，并同步调整工作节奏、体重和生活习惯。', '2026-05-28 02:00:00', 666),
(3, 25, '建议建立规律作息、减少睡前电子产品使用，并及时寻求专业心理支持。', '2026-05-28 08:00:00', 77),
(4, 26, '先分析失利原因，优化简历和面试表现，同时拓宽求职渠道，不要过度否定自己。', '2026-05-28 20:00:00', 12),
(5, 27, '情绪波动可能和压力、生活习惯等有关，建议记录情绪变化并尝试积极放松方法。', '2026-05-28 12:30:00', 31),
(6, 28, '建议把工作任务拆成小目标，及时肯定自己，也可以记录每天的进步。', '2026-05-28 13:00:00', 22);

INSERT INTO medical_history (user_id, doctor_id, appointment_id, content, status) VALUES
(1, 11, 3, '主诉：近期学业压力大，入睡困难，多梦易醒，持续约3周。\n诊断：轻度焦虑伴睡眠障碍。\n处理建议：1.建议规律作息，每天固定时间就寝；2.睡前1小时避免使用电子设备；3.推荐正念冥想练习；4.必要时可短期使用助眠药物。\n随访计划：2周后复诊评估效果。', 'submitted'),
(1, 11, 4, '主诉：复诊，自述睡眠质量有所改善，但仍存在入睡困难。\n诊断：焦虑状态（改善中）。\n处理建议：1.继续坚持规律作息；2.增加日间有氧运动30分钟/天；3.继续正念练习；4.建议参加团体心理辅导。\n随访计划：1个月后复诊。', 'reviewed'),
-- 为刘建国医生(11001)添加病历
(20001, 11001, 1, '主诉：大一新生，入学后出现适应困难，情绪低落，注意力不集中，持续约1个月。\n诊断：适应性障碍伴轻度抑郁情绪。\n处理建议：1.建议参加新生适应团体辅导；2.建立规律的作息和运动习惯；3.每周一次心理咨询跟踪；4.必要时考虑药物治疗。\n随访计划：2周后复诊。', 'submitted'),
-- 为陈美玲医生(11002)添加病历
(1, 11002, 6, '主诉：研究生，因论文压力出现焦虑情绪，伴胸闷、心悸，持续约2周。\n诊断：广泛性焦虑障碍（轻度）。\n处理建议：1.认知行为疗法，识别并调整负面思维；2.呼吸放松训练，每日练习3次；3.合理安排论文写作计划；4.建议与导师加强沟通。\n随访计划：1周后复诊。', 'submitted'),
(2, 11002, 7, '主诉：大二女生，宿舍人际关系紧张，感到被孤立，情绪低落，食欲下降。\n诊断：人际关系困扰伴适应问题。\n处理建议：1.开展人际交往技能训练；2.鼓励参与社团活动拓展社交圈；3.与辅导员沟通宿舍调整可能性；4.定期心理咨询支持。\n随访计划：2周后复诊。', 'submitted'),
(4, 11002, 9, '主诉：大三学生，考研复习期间出现严重焦虑，失眠，注意力无法集中。\n诊断：考试焦虑综合征。\n处理建议：1.制定科学复习计划，劳逸结合；2.正念减压训练；3.适当运动释放压力；4.必要时短期使用抗焦虑药物。\n随访计划：1周后复诊评估。', 'submitted'),
(5, 11002, 10, '主诉：研二学生，求职季焦虑，自我否定，对未来感到迷茫，伴失眠。\n诊断：职业焦虑伴轻度抑郁状态。\n处理建议：1.职业规划咨询，明确求职方向；2.认知重构，增强自我效能感；3.简历和面试技巧指导；4.建立求职支持小组。\n随访计划：2周后复诊。', 'reviewed');

INSERT INTO conversations (conversation_id, patient_id, doctor_id, created_at) VALUES
(1, 1, 11001, NOW()),
(2, 20001, 11002, NOW());

INSERT INTO messages (conversation_id, sender_id, content, sent_time) VALUES
(1, 1, '医生您好，我最近睡眠一直不好。', NOW()),
(1, 11001, '你好，我是刘建国医生，我们可以先从作息和压力源开始分析。', NOW()),
(2, 20001, '陈医生您好，我想咨询一下情绪问题。', NOW());

CREATE TABLE IF NOT EXISTS appointment_review (
  id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL,
  user_id INT NOT NULL,
  doctor_id INT NOT NULL,
  rating INT NOT NULL DEFAULT 5 COMMENT '评分 1-5',
  comment TEXT COMMENT '评价内容',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_appt_review_appointment FOREIGN KEY (appointment_id) REFERENCES appointment(id) ON DELETE CASCADE,
  CONSTRAINT fk_appt_review_user FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_appt_review_doctor FOREIGN KEY (doctor_id) REFERENCES doctor(doctor_id) ON DELETE CASCADE,
  UNIQUE KEY uk_appointment_review (appointment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='预约评价表';

ALTER TABLE login AUTO_INCREMENT = 20002;

ALTER TABLE question AUTO_INCREMENT = 29;
ALTER TABLE appointment AUTO_INCREMENT = 11;
ALTER TABLE question_review AUTO_INCREMENT = 7;
ALTER TABLE counseling_records AUTO_INCREMENT = 11;
ALTER TABLE medical_history AUTO_INCREMENT = 8;
ALTER TABLE conversations AUTO_INCREMENT = 3;
ALTER TABLE messages AUTO_INCREMENT = 4;
