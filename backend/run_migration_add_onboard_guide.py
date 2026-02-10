"""一次性迁移：为 users 表添加 has_onboarded、has_seen_guide 列。使用 config.yml 中的数据库配置。"""
import sys
from pathlib import Path
from urllib.parse import quote_plus

# 确保 backend 为当前目录，便于加载 config
if Path("config.yml").exists():
    pass
elif Path("backend/config.yml").exists():
    sys.path.insert(0, str(Path(__file__).resolve().parent))
else:
    print("请在项目 backend 目录下运行: uv run run_migration_add_onboard_guide.py")
    sys.exit(1)

from sqlalchemy import create_engine, text

from config import get_config


def main():
    config = get_config()
    db = config.database
    encoded_password = quote_plus(db.password)
    url = (
        f"mysql+pymysql://{db.user}:{encoded_password}"
        f"@{db.host}:{db.port}/{db.database}?charset=utf8mb4"
    )
    engine = create_engine(url)
    sqls = [
        "ALTER TABLE users ADD COLUMN has_onboarded TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已完成档案'",
        "ALTER TABLE users ADD COLUMN has_seen_guide TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已看过21天目标'",
    ]
    with engine.connect() as conn:
        for s in sqls:
            try:
                conn.execute(text(s))
                conn.commit()
                print("执行成功:", s[:60] + "...")
            except Exception as e:
                if "Duplicate column name" in str(e):
                    print("列已存在，跳过:", s[:50] + "...")
                    conn.rollback()
                else:
                    print("执行失败:", e)
                    conn.rollback()
                    raise
    print("迁移完成。")


if __name__ == "__main__":
    main()
