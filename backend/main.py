"""FastAPI主应用"""
import logging
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

from config import get_config
from routers import health_router, video_router, auth_router, guide_router, suggestion_router, memory_router, journal_router
from models.database import init_database

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# 创建FastAPI应用
app = FastAPI(
    title="Alcheme Video Transcription API",
    description="视频转录和文字处理API",
    version="1.0.0"
)

# CORS：允许网页版调用 API（开发时放宽，避免 "Failed to fetch"）
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 开发环境允许任意来源；生产请改为具体域名
    allow_credentials=False,  # 使用 "*" 时须为 False
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# 注册路由
app.include_router(health_router)
app.include_router(auth_router)
app.include_router(video_router)
app.include_router(guide_router)
app.include_router(suggestion_router)
app.include_router(memory_router)
app.include_router(journal_router)


@app.on_event("startup")
async def startup_event():
    """应用启动时的初始化"""
    logger.info("应用启动中...")
    
    # 加载配置
    config = get_config()
    
    # 初始化数据库
    try:
        init_database()
        logger.info("数据库初始化成功")
    except Exception as e:
        logger.error(f"数据库初始化失败: {str(e)}", exc_info=True)
        raise
    
    # 创建临时目录
    Path(config.upload.temp_dir).mkdir(parents=True, exist_ok=True)
    
    logger.info("应用启动完成")


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    """全局异常处理"""
    logger.error(f"未处理的异常: {str(exc)}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "message": "服务器内部错误",
            "error": str(exc)
        }
    )


def main():
    """启动服务"""
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )


if __name__ == "__main__":
    main()
