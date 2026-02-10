"""数据库连接管理"""
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session
from typing import Generator
from urllib.parse import quote_plus

from config import get_config

# 创建Base类
Base = declarative_base()

# 全局变量
engine = None
SessionLocal = None


def init_database():
    """初始化数据库连接"""
    global engine, SessionLocal

    config = get_config()
    db_config = config.database

    # 对密码进行 URL 编码，避免特殊字符（如 @、:）导致解析错误
    encoded_password = quote_plus(db_config.password)

    # 构建数据库连接URL
    database_url = (
        f"mysql+pymysql://{db_config.user}:{encoded_password}"
        f"@{db_config.host}:{db_config.port}/{db_config.database}"
        f"?charset=utf8mb4"
    )

    # 创建数据库引擎
    engine = create_engine(
        database_url,
        pool_size=db_config.pool_size,
        pool_recycle=db_config.pool_recycle,
        pool_pre_ping=True,  # 连接池预检查
        echo=False,  # 生产环境设置为False
    )

    # 创建会话工厂
    SessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )

    # 创建所有表
    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """
    获取数据库会话
    用作FastAPI依赖项
    """
    if SessionLocal is None:
        raise RuntimeError("数据库未初始化，请先调用 init_database()")

    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
