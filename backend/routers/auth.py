"""用户认证路由"""
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from models.database import get_db
from models.user import User
from models.schemas import (
    RegisterRequest,
    LoginRequest,
    UpdateProfileRequest,
    UserInfo,
    UserInfoDetail,
    LoginResponse,
    AuthResponse
)
from services.auth_service import AuthService
from utils.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/auth",
    tags=["用户认证"]
)


@router.post("/register", response_model=AuthResponse)
async def register(
    request: RegisterRequest,
    db: Session = Depends(get_db)
):
    """
    用户注册
    
    - **phone**: 手机号，必须是11位数字
    - **password**: 密码，至少6位
    """
    try:
        # 验证手机号格式
        if not AuthService.validate_phone(request.phone):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="手机号格式不正确，必须是11位数字"
            )
        
        # 检查手机号是否已存在
        existing_user = AuthService.get_user_by_phone(db, request.phone)
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="该手机号已被注册"
            )
        
        # 创建用户
        user = AuthService.create_user(
            db=db,
            phone=request.phone,
            password=request.password,
            nickname="momo"  # 默认昵称
        )
        
        logger.info(f"用户注册成功: {user.phone}")
        
        return AuthResponse(
            success=True,
            message="注册成功",
            data={
                "user_id": user.id,
                "phone": user.phone,
                "nickname": user.nickname
            }
        )
        
    except HTTPException:
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="该手机号已被注册"
        )
    except Exception as e:
        logger.error(f"注册失败: {str(e)}", exc_info=True)
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"注册失败: {str(e)}"
        )


@router.post("/login", response_model=LoginResponse)
async def login(
    request: LoginRequest,
    db: Session = Depends(get_db)
):
    """
    用户登录
    
    - **phone**: 手机号
    - **password**: 密码
    
    成功后返回JWT访问令牌
    """
    try:
        # 验证用户身份
        user = AuthService.authenticate_user(db, request.phone, request.password)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="手机号或密码错误"
            )
        
        # 生成JWT token
        access_token = AuthService.generate_token(user)
        
        logger.info(f"用户登录成功: {user.phone}")
        
        return LoginResponse(
            success=True,
            message="登录成功",
            data={
                "access_token": access_token,
                "token_type": "bearer",
                "user": {
                    "user_id": user.id,
                    "phone": user.phone,
                    "nickname": user.nickname,
                    "has_onboarded": getattr(user, "has_onboarded", False),
                    "has_seen_guide": getattr(user, "has_seen_guide", False),
                }
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"登录失败: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"登录失败: {str(e)}"
        )


@router.get("/profile", response_model=AuthResponse)
async def get_profile(
    current_user: User = Depends(get_current_user)
):
    """
    获取当前用户信息
    
    需要在请求头中携带有效的JWT token：
    ```
    Authorization: Bearer <your_token>
    ```
    """
    try:
        return AuthResponse(
            success=True,
            message="获取成功",
            data={
                "user_id": current_user.id,
                "phone": current_user.phone,
                "nickname": current_user.nickname,
                "memory": current_user.memory,
                "has_onboarded": getattr(current_user, "has_onboarded", False),
                "has_seen_guide": getattr(current_user, "has_seen_guide", False),
                "created_at": current_user.created_at.isoformat() if current_user.created_at else None
            }
        )
    except Exception as e:
        logger.error(f"获取用户信息失败: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取用户信息失败: {str(e)}"
        )


@router.put("/profile", response_model=AuthResponse)
async def update_profile(
    request: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    更新当前用户信息
    
    需要在请求头中携带有效的JWT token：
    ```
    Authorization: Bearer <your_token>
    ```
    
    - **nickname**: 新昵称（可选）
    - **password**: 新密码，至少6位（可选）
    """
    try:
        # 检查是否有内容需要更新
        if (request.nickname is None and request.password is None and request.memory is None
                and request.has_onboarded is None and request.has_seen_guide is None):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="请至少提供一个需要更新的字段"
            )
        
        # 更新用户信息
        updated_user = AuthService.update_user_info(
            db=db,
            user=current_user,
            nickname=request.nickname,
            password=request.password,
            memory=request.memory,
            has_onboarded=request.has_onboarded,
            has_seen_guide=request.has_seen_guide,
        )
        
        logger.info(f"用户信息更新成功: {updated_user.phone}")
        
        return AuthResponse(
            success=True,
            message="更新成功",
            data={
                "user_id": updated_user.id,
                "phone": updated_user.phone,
                "nickname": updated_user.nickname,
                "memory": updated_user.memory,
                "has_onboarded": getattr(updated_user, "has_onboarded", False),
                "has_seen_guide": getattr(updated_user, "has_seen_guide", False),
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"更新用户信息失败: {str(e)}", exc_info=True)
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"更新用户信息失败: {str(e)}"
        )
