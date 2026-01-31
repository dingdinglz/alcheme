"""视频处理服务"""
import os
from pathlib import Path
from typing import Tuple
from moviepy import VideoFileClip
import logging
import cv2
import numpy as np
from ultralytics import YOLO
from collections import Counter

logger = logging.getLogger(__name__)

EMOTION_LABELS = ['angry', 'disgust', 'fear', 'happy', 'neutral', 'sad', 'surprise']

_seg_model = None
_modelA = None
_modelB = None


def _get_base_dir() -> str:
    """获取backend根目录路径"""
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load_emotion_models():
    """加载并缓存情绪分析相关模型"""
    global _seg_model, _modelA, _modelB
    if _seg_model is None or _modelA is None or _modelB is None:
        base_dir = _get_base_dir()
        seg_model_path = os.path.join(base_dir, 'weights', 'Yolo-FaceEmotionAI', 'models', 'yolo11n-seg.pt')
        modelA_path = os.path.join(base_dir, 'weights', 'YOLO', 'modelA_yolo11s_96.pt')
        modelB_path = os.path.join(base_dir, 'weights', 'YOLO', 'modelB_yolo11s_128.pt')

        logger.info(f"加载人脸检测模型: {seg_model_path}")
        logger.info(f"加载情绪识别模型A: {modelA_path}")
        logger.info(f"加载情绪识别模型B: {modelB_path}")

        _seg_model = YOLO(seg_model_path)
        _modelA = YOLO(modelA_path)
        _modelB = YOLO(modelB_path)

    return _seg_model, _modelA, _modelB


def _predict_emotion_ensemble(face_image, modelA, modelB):
    """使用集成模型预测情绪"""
    try:
        resultA = modelA.predict(face_image, imgsz=96, verbose=False)
        probsA = resultA[0].probs.data.cpu().numpy()

        resultB = modelB.predict(face_image, imgsz=128, verbose=False)
        probsB = resultB[0].probs.data.cpu().numpy()

        avg_probs = (probsA + probsB) / 2.0
        pred_idx = int(np.argmax(avg_probs))
        emotion = EMOTION_LABELS[pred_idx]
        confidence = float(avg_probs[pred_idx])

        return emotion, confidence
    except Exception as e:
        logger.error(f"情绪预测失败: {e}")
        return 'unknown', 0.0


def _analyze_emotions_simple(all_emotions):
    """统计所有检测到的情绪信息"""
    emotion_counter = Counter(all_emotions)
    return {
        'overall_emotions': dict(emotion_counter),
        'total_detections': len(all_emotions),
    }


def _analyze_video_emotions(video_path, seg_model, modelA, modelB):
    """分析单个视频的情绪分类"""
    logger.info(f"开始分析视频情绪: {os.path.basename(video_path)}")

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        logger.error(f"无法打开视频文件: {video_path}")
        return None

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS)
    duration = total_frames / fps if fps and fps > 0 else 0

    all_emotions = []
    processed_frames = 0
    frame_count = 0

    try:
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            frame_count += 1
            if frame_count % 20 != 0:
                continue

            seg_results = seg_model(frame, verbose=False)

            for r in seg_results:
                if r.boxes is None or len(r.boxes) == 0:
                    continue

                for box in r.boxes:
                    class_id = int(box.cls.item())
                    if class_id == 0:
                        x1, y1, x2, y2 = map(int, box.xyxy[0].cpu().numpy())
                        face_image = frame[y1:y2, x1:x2]

                        if face_image.size > 0:
                            emotion, confidence = _predict_emotion_ensemble(face_image, modelA, modelB)
                            if confidence > 0.3:
                                all_emotions.append(emotion)

            processed_frames += 1
    except Exception as e:
        logger.error(f"处理视频时出错: {e}")
    finally:
        cap.release()
        cv2.destroyAllWindows()

    emotion_stats = _analyze_emotions_simple(all_emotions)

    return {
        'video_name': os.path.basename(video_path),
        'total_frames': total_frames,
        'fps': fps,
        'duration': duration,
        'processed_frames': processed_frames,
        'emotion_stats': emotion_stats,
    }


class VideoService:
    """视频处理服务类"""


    @staticmethod
    def analyze_video_emotion(video_path: str) -> dict:
        """使用YOLO模型对视频进行情绪分析"""
        seg_model, modelA, modelB = _load_emotion_models()
        result = _analyze_video_emotions(video_path, seg_model, modelA, modelB)
        if result is None:
            raise Exception("视频情绪分析失败")
        return result

    @staticmethod
    def extract_audio(video_path: str, output_dir: str) -> str:
        """
        从视频文件中提取音频（优化版本）

        Args:
            video_path: 视频文件路径
            output_dir: 输出目录

        Returns:
            音频文件路径

        Raises:
            Exception: 提取音频失败时抛出异常
        """
        try:
            # 确保输出目录存在
            Path(output_dir).mkdir(parents=True, exist_ok=True)

            # 获取视频文件名（不含扩展名）
            video_filename = Path(video_path).stem
            audio_path = os.path.join(output_dir, f"{video_filename}.wav")

            logger.info(f"开始从视频中提取音频: {video_path}")

            # 加载视频文件（优化：不加载视频帧，只加载音频）
            video = VideoFileClip(video_path, audio=True, fps_source='fps')

            # 提取音频
            audio = video.audio
            if audio is None:
                raise ValueError("视频文件中没有音频轨道")

            # 保存为WAV格式（优化参数）
            # 使用16kHz采样率（语音识别足够）和单声道以减少文件大小和处理时间
            audio.write_audiofile(
                audio_path,
                codec='pcm_s16le',
                fps=16000,  # 降低采样率到16kHz（语音识别推荐值）
                nbytes=2,   # 16位音频
                bitrate='64k',  # 降低比特率
                logger=None,  # 禁用 moviepy 的进度日志（部分版本不支持 verbose 参数）
                ffmpeg_params=["-ac", "1"]  # 转换为单声道
            )

            # 关闭资源
            audio.close()
            video.close()

            logger.info(f"音频提取成功: {audio_path}")
            return audio_path

        except Exception as e:
            logger.error(f"提取音频失败: {str(e)}")
            raise Exception(f"提取音频失败: {str(e)}")
    
    @staticmethod
    def validate_video_file(file_path: str, allowed_formats: list) -> Tuple[bool, str]:
        """
        验证视频文件
        
        Args:
            file_path: 文件路径
            allowed_formats: 允许的格式列表
            
        Returns:
            (是否有效, 错误信息)
        """
        if not os.path.exists(file_path):
            return False, "文件不存在"
        
        # 检查文件扩展名
        file_ext = Path(file_path).suffix.lower().lstrip('.')
        if file_ext not in allowed_formats:
            return False, f"不支持的视频格式。支持的格式: {', '.join(allowed_formats)}"
        
        return True, ""
    
    @staticmethod
    def get_video_info(video_path: str) -> dict:
        """
        获取视频信息
        
        Args:
            video_path: 视频文件路径
            
        Returns:
            视频信息字典
        """
        try:
            video = VideoFileClip(video_path)
            info = {
                "duration": video.duration,  # 时长（秒）
                "size": video.size,  # 分辨率 (width, height)
                "fps": video.fps,  # 帧率
                "has_audio": video.audio is not None,
            }
            video.close()
            return info
        except Exception as e:
            logger.error(f"获取视频信息失败: {str(e)}")
            return {}
