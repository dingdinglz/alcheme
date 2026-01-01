"""路由模块"""
from .health import router as health_router
from .video import router as video_router
from .auth import router as auth_router
from .guide import router as guide_router
from .suggestion import router as suggestion_router
from .memory import router as memory_router
from .emotion_summary import router as emotion_summary_router

__all__ = [
    "health_router",
    "video_router",
    "auth_router",
    "guide_router",
    "suggestion_router",
    "memory_router",
    "emotion_summary_router",
]
