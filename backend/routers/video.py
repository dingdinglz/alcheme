"""视频转录路由"""
import os
import uuid
import logging
import time
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends

from config import get_config
from services import VideoService, SpeechToTextService, OpenAIService
from models.schemas import TranscriptionResponse
from models.user import User
from prompts import get_prompt
from utils.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/video",
    tags=["视频处理"]
)

@router.post("/process", response_model=TranscriptionResponse)
async def process_video(
    video: UploadFile = File(..., description="视频文件"),
    current_user: User = Depends(get_current_user)
):
    """
    一次上传完成处理（需要认证）：
    1) 保存视频
    2) 提取音频并转文字（含语音情绪）
    3) 分析面部情绪（YOLO）
    4) 返回 transcription + voice_emotion + face_emotion（overall_emotions/total_detections）

    说明：用于减少“同一视频上传两次”的耗时。
    """
    video_path = None
    audio_path = None
    start_time = time.time()

    try:
        config = get_config()

        # 1. 保存视频文件
        file_ext = Path(video.filename).suffix.lower().lstrip('.')
        if file_ext not in config.upload.allowed_video_formats:
            raise HTTPException(
                status_code=400,
                detail=f"不支持的视频格式。支持的格式: {', '.join(config.upload.allowed_video_formats)}"
            )

        unique_filename = f"{uuid.uuid4()}{Path(video.filename).suffix}"
        video_path = os.path.join(config.upload.temp_dir, unique_filename)
        with open(video_path, "wb") as f:
            content = await video.read()
            if len(content) > config.upload.max_file_size:
                raise HTTPException(
                    status_code=400,
                    detail=f"文件大小超过限制（最大{config.upload.max_file_size}字节）"
                )
            f.write(content)

        logger.info(f"✅ 视频文件已保存: {video_path}")

        video_service = VideoService()

        # 2. 提取音频 + 转文字
        logger.info("⏱️ 开始提取音频...")
        audio_path = video_service.extract_audio(video_path, config.upload.temp_dir)

        logger.info("⏱️ 开始音频转文字...")
        stt_service = SpeechToTextService(
            api_key=config.speech_to_text.api_key,
            base_url=config.speech_to_text.base_url,
            model=config.speech_to_text.model,
            enable_itn=config.speech_to_text.enable_itn,
            language=config.speech_to_text.language
        )
        transcription, error, voice_emotion = stt_service.transcribe_audio(audio_path)
        if error:
            raise HTTPException(status_code=500, detail=f"音频转文字失败: {error}")

        # 3. 面部情绪（可失败但不阻断主流程）
        face_emotion = None
        face_emotion_meta = None
        try:
            logger.info("⏱️ 开始面部情绪分析...")
            face_result = video_service.analyze_video_emotion(video_path)
            if isinstance(face_result, dict):
                stats = face_result.get("emotion_stats")
                # 统一返回结构：overall_emotions + total_detections
                if isinstance(stats, dict):
                    face_emotion = stats
                    # 额外返回一些元信息，便于定位“为什么只有一种情绪/100%”
                    overall = stats.get("overall_emotions") if isinstance(stats.get("overall_emotions"), dict) else {}
                    total = int(stats.get("total_detections") or 0)
                    unique = len([k for k, v in (overall or {}).items() if isinstance(v, (int, float)) and v > 0])
                    face_emotion_meta = {
                        "total_frames": face_result.get("total_frames"),
                        "fps": face_result.get("fps"),
                        "duration": face_result.get("duration"),
                        "processed_frames": face_result.get("processed_frames"),
                        "total_detections": total,
                        "unique_emotions": unique,
                        # 和当前实现保持一致（来自 video_service.py）
                        "sample_every_n_frames": 20,
                        "confidence_threshold": 0.3,
                    }
        except Exception as e:
            logger.warning(f"面部情绪分析失败（忽略，不影响流程）: {str(e)}")

        total_time = time.time() - start_time
        logger.info(f"🎉 process 完成，总耗时: {total_time:.2f}秒")

        return TranscriptionResponse(
            success=True,
            data={
                "transcription": transcription,
                "voice_emotion": voice_emotion,
                "face_emotion": face_emotion,
                "face_emotion_meta": face_emotion_meta,
            },
            message=f"处理成功 (耗时: {total_time:.2f}秒)"
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"处理失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"处理失败: {str(e)}")
    finally:
        # 清理临时文件
        if video_path and os.path.exists(video_path):
            try:
                os.remove(video_path)
                logger.info(f"已删除临时视频文件: {video_path}")
            except Exception as e:
                logger.warning(f"删除视频文件失败: {str(e)}")

        if audio_path and os.path.exists(audio_path):
            try:
                os.remove(audio_path)
                logger.info(f"已删除临时音频文件: {audio_path}")
            except Exception as e:
                logger.warning(f"删除音频文件失败: {str(e)}")


@router.post("/transcribe", response_model=TranscriptionResponse)
async def transcribe_video(
    video: UploadFile = File(..., description="视频文件"),
    prompt_type: str = Form(default="default", description="提示词类型: default/emotion/summary/keywords"),
    current_user: User = Depends(get_current_user)
):
    """
    视频转录和文字处理API（需要认证）

    需要在请求头中携带有效的JWT token：
    ```
    Authorization: Bearer <your_token>
    ```

    流程:
    1. 接收视频文件
    2. 提取音频
    3. 音频转文字
    4. OpenAI处理文字
    5. 返回结果
    """
    video_path = None
    audio_path = None
    start_time = time.time()

    try:
        # 加载配置
        config = get_config()

        # 1. 保存视频文件
        step_start = time.time()
        logger.info(f"⏱️ [步骤1] 用户 {current_user.phone} 上传视频文件: {video.filename}")

        # 验证文件格式
        file_ext = Path(video.filename).suffix.lower().lstrip('.')
        if file_ext not in config.upload.allowed_video_formats:
            raise HTTPException(
                status_code=400,
                detail=f"不支持的视频格式。支持的格式: {', '.join(config.upload.allowed_video_formats)}"
            )

        # 保存上传的视频文件（使用UUID避免文件名冲突）
        unique_filename = f"{uuid.uuid4()}{Path(video.filename).suffix}"
        video_path = os.path.join(config.upload.temp_dir, unique_filename)
        with open(video_path, "wb") as f:
            content = await video.read()
            # 检查文件大小
            if len(content) > config.upload.max_file_size:
                raise HTTPException(
                    status_code=400,
                    detail=f"文件大小超过限制（最大{config.upload.max_file_size}字节）"
                )
            f.write(content)

        step_time = time.time() - step_start
        logger.info(f"✅ [步骤1] 视频文件已保存: {video_path} (耗时: {step_time:.2f}秒)")

        # 2. 提取音频
        step_start = time.time()
        logger.info(f"⏱️ [步骤2] 开始提取音频...")
        video_service = VideoService()
        audio_path = video_service.extract_audio(video_path, config.upload.temp_dir)
        step_time = time.time() - step_start
        logger.info(f"✅ [步骤2] 音频提取成功: {audio_path} (耗时: {step_time:.2f}秒)")

        # 3. 音频转文字
        step_start = time.time()
        logger.info(f"⏱️ [步骤3] 开始音频转文字...")
        stt_service = SpeechToTextService(
            api_key=config.speech_to_text.api_key,
            base_url=config.speech_to_text.base_url,
            model=config.speech_to_text.model,
            enable_itn=config.speech_to_text.enable_itn,
            language=config.speech_to_text.language
        )

        transcription, error , emotion = stt_service.transcribe_audio(audio_path)
        if error:
            raise HTTPException(status_code=500, detail=f"音频转文字失败: {error}")

        step_time = time.time() - step_start
        logger.info(f"✅ [步骤3] 音频转文字成功，长度: {len(transcription)} (耗时: {step_time:.2f}秒)")

        """
        # 4. OpenAI处理文字
        openai_service = OpenAIService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=config.openai.temperature,
            max_tokens=config.openai.max_tokens,
            base_url=config.openai.base_url
        )

        # 获取提示词
        prompt = get_prompt(prompt_type)

        openai_result, error = openai_service.process_text(prompt, transcription)
        if error:
            raise HTTPException(status_code=500, detail=f"OpenAI处理失败: {error}")

        logger.info(f"OpenAI处理成功")
        """

        # 5. 返回结果
        total_time = time.time() - start_time
        logger.info(f"🎉 处理完成！总耗时: {total_time:.2f}秒")

        return TranscriptionResponse(
            success=True,
            data={
                "transcription": transcription,
                "emotion" : emotion
                #"openai_result": openai_result,
                #"prompt_type": prompt_type
            },
            message=f"处理成功 (耗时: {total_time:.2f}秒)"
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"处理失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"处理失败: {str(e)}")

    finally:
        # 清理临时文件
        if video_path and os.path.exists(video_path):
            try:
                os.remove(video_path)
                logger.info(f"已删除临时视频文件: {video_path}")
            except Exception as e:
                logger.warning(f"删除视频文件失败: {str(e)}")

        if audio_path and os.path.exists(audio_path):
            try:
                os.remove(audio_path)
                logger.info(f"已删除临时音频文件: {audio_path}")
            except Exception as e:
                logger.warning(f"删除音频文件失败: {str(e)}")


@router.post("/emotion", response_model=TranscriptionResponse)
async def analyze_video_emotion(
    video: UploadFile = File(..., description="视频文件"),
    current_user: User = Depends(get_current_user)
):
    """视频情绪分析API（需要认证）"""
    video_path = None

    try:
        config = get_config()

        logger.info(f"用户 {current_user.phone} 上传视频文件用于情绪分析: {video.filename}")

        file_ext = Path(video.filename).suffix.lower().lstrip('.')
        if file_ext not in config.upload.allowed_video_formats:
            raise HTTPException(
                status_code=400,
                detail=f"不支持的视频格式。支持的格式: {', '.join(config.upload.allowed_video_formats)}",
            )

        unique_filename = f"{uuid.uuid4()}{Path(video.filename).suffix}"
        video_path = os.path.join(config.upload.temp_dir, unique_filename)
        with open(video_path, "wb") as f:
            content = await video.read()
            if len(content) > config.upload.max_file_size:
                raise HTTPException(
                    status_code=400,
                    detail=f"文件大小超过限制（最大{config.upload.max_file_size}字节）",
                )
            f.write(content)

        logger.info(f"情绪分析视频文件已保存: {video_path}")

        video_service = VideoService()
        emotion_stats = video_service.analyze_video_emotion(video_path)

        return TranscriptionResponse(
            success=True,
            data={"emotion_stats": emotion_stats},
            message="处理成功",
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"情绪分析失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"情绪分析失败: {str(e)}")
    finally:
        if video_path and os.path.exists(video_path):
            try:
                os.remove(video_path)
                logger.info(f"已删除情绪分析临时视频文件: {video_path}")
            except Exception as e:
                logger.warning(f"删除情绪分析视频文件失败: {str(e)}")
