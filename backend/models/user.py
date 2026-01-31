"""用户表模型"""
from sqlalchemy import Column, BigInteger, String, Text, DateTime, Boolean
from sqlalchemy.sql import func
from models.database import Base


class User(Base):
    """用户表"""
    __tablename__ = "users"
    
    id = Column(BigInteger, primary_key=True, autoincrement=True, comment="用户ID")
    phone = Column(String(20), unique=True, nullable=False, index=True, comment="手机号")
    nickname = Column(String(100), nullable=False, default="momo", comment="昵称")
    password_hash = Column(String(255), nullable=False, comment="密码哈希")
    memory = Column(Text, nullable=True, comment="对用户的记忆")
    has_onboarded = Column(Boolean, nullable=False, default=False, comment="是否已完成档案")
    has_seen_guide = Column(Boolean, nullable=False, default=False, comment="是否已看过21天目标")
    created_at = Column(DateTime, server_default=func.now(), comment="创建时间")
    updated_at = Column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        comment="更新时间"
    )
    
    def __repr__(self):
        return f"<User(id={self.id}, phone={self.phone}, nickname={self.nickname})>"
