-- 为 users 表增加档案/21天目标标记（方案1：服务端存储）
-- 若表已存在且无以下列，可执行；新建库由 SQLAlchemy 根据 model 自动建表则无需执行。
-- MySQL: 若列已存在会报错，可忽略或先检查。
ALTER TABLE users ADD COLUMN has_onboarded TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已完成档案';
ALTER TABLE users ADD COLUMN has_seen_guide TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已看过21天目标';
