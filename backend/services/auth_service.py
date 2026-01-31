"""认证服务"""
import re
from typing import Optional
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from models.user import User
from utils.jwt import create_access_token

# 密码加密上下文
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


class AuthService:
    """认证服务类"""
    
    @staticmethod
    def validate_phone(phone: str) -> bool:
        """
        验证手机号格式
        
        Args:
            phone: 手机号字符串
            
        Returns:
            是否为有效的11位数字手机号
        """
        pattern = r'^\d{11}$'
        return bool(re.match(pattern, phone))
    
    @staticmethod
    def hash_password(password: str) -> str:
        """
        对密码进行哈希加密
        
        Args:
            password: 明文密码
            
        Returns:
            加密后的密码哈希
        """
        return pwd_context.hash(password)
    
    @staticmethod
    def verify_password(plain_password: str, hashed_password: str) -> bool:
        """
        验证密码是否正确
        
        Args:
            plain_password: 明文密码
            hashed_password: 加密后的密码哈希
            
        Returns:
            密码是否匹配
        """
        return pwd_context.verify(plain_password, hashed_password)
    
    @staticmethod
    def create_user(db: Session, phone: str, password: str, nickname: str = "momo") -> User:
        """
        创建新用户
        
        Args:
            db: 数据库会话
            phone: 手机号
            password: 明文密码
            nickname: 昵称，默认为"momo"
            
        Returns:
            创建的用户对象
        """
        # 密码加密
        password_hash = AuthService.hash_password(password)
        
        # 创建用户
        user = User(
            phone=phone,
            password_hash=password_hash,
            nickname=nickname
        )
        
        db.add(user)
        db.commit()
        db.refresh(user)
        
        return user
    
    @staticmethod
    def get_user_by_phone(db: Session, phone: str) -> Optional[User]:
        """
        根据手机号获取用户
        
        Args:
            db: 数据库会话
            phone: 手机号
            
        Returns:
            用户对象，如果不存在则返回None
        """
        return db.query(User).filter(User.phone == phone).first()
    
    @staticmethod
    def authenticate_user(db: Session, phone: str, password: str) -> Optional[User]:
        """
        验证用户身份
        
        Args:
            db: 数据库会话
            phone: 手机号
            password: 明文密码
            
        Returns:
            如果验证成功返回用户对象，否则返回None
        """
        user = AuthService.get_user_by_phone(db, phone)
        if not user:
            return None
        
        if not AuthService.verify_password(password, user.password_hash):
            return None
        
        return user
    
    @staticmethod
    def generate_token(user: User) -> str:
        """
        为用户生成JWT访问令牌
        
        Args:
            user: 用户对象
            
        Returns:
            JWT token字符串
        """
        token_data = {
            "user_id": user.id,
            "phone": user.phone
        }
        
        return create_access_token(token_data)
    
    @staticmethod
    def update_user_info(
        db: Session,
        user: User,
        nickname: Optional[str] = None,
        password: Optional[str] = None,
        memory: Optional[str] = None,
        has_onboarded: Optional[bool] = None,
        has_seen_guide: Optional[bool] = None,
    ) -> User:
        """
        更新用户信息
        
        Args:
            db: 数据库会话
            user: 用户对象
            nickname: 新昵称（可选）
            password: 新密码（可选）
            memory: 对用户的记忆，如 onboarding 档案（可选）
            has_onboarded: 是否已完成档案（可选）
            has_seen_guide: 是否已看过21天目标（可选）
            
        Returns:
            更新后的用户对象
        """
        if nickname is not None:
            user.nickname = nickname
        
        if password is not None:
            user.password_hash = AuthService.hash_password(password)
        
        if memory is not None:
            user.memory = memory
        
        if has_onboarded is not None:
            user.has_onboarded = has_onboarded
        
        if has_seen_guide is not None:
            user.has_seen_guide = has_seen_guide
        
        db.commit()
        db.refresh(user)
        
        return user
