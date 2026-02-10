"""音频转文字服务 - 基于阿里云 DashScope"""
import base64
import logging
import mimetypes
from pathlib import Path
from typing import Tuple, Optional
import dashscope
import time

logger = logging.getLogger(__name__)


class SpeechToTextService:
    """音频转文字服务类 - 使用阿里云 Qwen ASR 模型"""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://dashscope-intl.aliyuncs.com/api/v1",
        model: str = "qwen3-asr-flash",
        enable_itn: bool = False,
        language: Optional[str] = None,
        timeout: int = 60  # 添加超时参数，默认60秒
    ):
        """
        初始化服务

        Args:
            api_key: DashScope API密钥
            base_url: API地址（新加坡地域或北京地域）
            model: ASR模型名称
            enable_itn: 是否启用逆文本归一化
            language: 音频语种（可选），如 "zh" 或 "en"
            timeout: API调用超时时间（秒）
        """
        self.api_key = api_key
        self.model = model
        self.enable_itn = enable_itn
        self.language = language
        self.timeout = timeout

        # 设置 DashScope 的 API 地址
        dashscope.base_http_api_url = base_url

        logger.info(f"初始化 DashScope ASR 服务: model={model}, base_url={base_url}, timeout={timeout}s")

    def _get_mime_type(self, file_path: str) -> str:
        """
        根据文件扩展名获取 MIME 类型
        
        Args:
            file_path: 音频文件路径
            
        Returns:
            MIME 类型字符串
        """
        # 尝试从文件扩展名推断
        mime_type, _ = mimetypes.guess_type(file_path)
        
        if mime_type and mime_type.startswith('audio/'):
            return mime_type
        
        # 根据常见音频格式手动映射
        ext = Path(file_path).suffix.lower()
        mime_map = {
            '.mp3': 'audio/mpeg',
            '.wav': 'audio/wav',
            '.m4a': 'audio/mp4',
            '.aac': 'audio/aac',
            '.ogg': 'audio/ogg',
            '.flac': 'audio/flac',
            '.opus': 'audio/opus'
        }
        
        return mime_map.get(ext, 'audio/mpeg')  # 默认使用 audio/mpeg

    def transcribe_audio(self, audio_file_path: str, max_retries: int = 2) -> Tuple[Optional[str], Optional[str], Optional[str]]:
        """
        音频转文字（带重试机制）

        Args:
            audio_file_path: 音频文件路径
            max_retries: 最大重试次数

        Returns:
            (转录文字, 错误信息, 情绪标签)
        """
        start_time = time.time()

        try:
            logger.info(f"⏱️ 开始转录音频: {audio_file_path}")

            # 检查文件是否存在
            file_path_obj = Path(audio_file_path)
            if not file_path_obj.exists():
                error_msg = f"音频文件不存在: {audio_file_path}"
                logger.error(error_msg)
                return None, error_msg, None

            # 获取文件大小
            file_size = file_path_obj.stat().st_size
            logger.info(f"📁 音频文件大小: {file_size / 1024:.2f} KB")

            # 获取 MIME 类型
            audio_mime_type = self._get_mime_type(audio_file_path)
            logger.info(f"🎵 检测到音频格式: {audio_mime_type}")

            # 读取文件并转换为 base64
            encode_start = time.time()
            base64_str = base64.b64encode(file_path_obj.read_bytes()).decode()
            data_uri = f"data:{audio_mime_type};base64,{base64_str}"
            encode_time = time.time() - encode_start
            logger.info(f"✅ Base64编码完成 (耗时: {encode_time:.2f}秒)")

            # 构造消息
            messages = [
                {"role": "system", "content": [{"text": ""}]},
                {"role": "user", "content": [{"audio": data_uri}]}
            ]

            # 构造 ASR 选项
            asr_options = {
                "enable_itn": self.enable_itn
            }

            # 如果指定了语种，添加到选项中
            if self.language:
                asr_options["language"] = self.language

            # 调用 DashScope API（带重试机制）
            logger.info(f"🌐 调用 DashScope API (最多重试{max_retries}次)...")
            api_start = time.time()

            response = None
            last_error = None

            for attempt in range(max_retries + 1):
                try:
                    if attempt > 0:
                        logger.info(f"🔄 第 {attempt + 1} 次尝试...")

                    response = dashscope.MultiModalConversation.call(
                        api_key=self.api_key,
                        model=self.model,
                        messages=messages,
                        result_format="message",
                        asr_options=asr_options
                    )

                    # 检查响应状态
                    if response.status_code == 200:
                        api_time = time.time() - api_start
                        logger.info(f"✅ API调用成功 (耗时: {api_time:.2f}秒)")
                        break
                    else:
                        # 获取更详细的错误信息
                        error_detail = ""
                        if hasattr(response, 'message'):
                            error_detail = response.message
                        elif hasattr(response, 'code'):
                            error_detail = f"错误代码: {response.code}"
                        last_error = f"API 调用失败，状态码: {response.status_code}, 详情: {error_detail}"
                        logger.warning(f"⚠️ {last_error}")

                        if attempt < max_retries:
                            wait_time = (attempt + 1) * 2  # 指数退避
                            logger.info(f"⏳ 等待 {wait_time} 秒后重试...")
                            time.sleep(wait_time)
                        else:
                            logger.error(f"❌ 达到最大重试次数，放弃")
                            return None, last_error, None

                except Exception as e:
                    last_error = f"API调用异常: {str(e)}"
                    logger.error(f"❌ {last_error}")

                    if attempt < max_retries:
                        wait_time = (attempt + 1) * 2
                        logger.info(f"⏳ 等待 {wait_time} 秒后重试...")
                        time.sleep(wait_time)
                    else:
                        logger.error(f"❌ 达到最大重试次数，放弃")
                        return None, last_error, None

            # 提取转录结果
            if hasattr(response, 'output') and response.output:
                # 从 response.output.choices 中提取文本
                if hasattr(response.output, 'choices') and response.output.choices:
                    choice = response.output.choices[0]
                    if hasattr(choice, 'message') and hasattr(choice.message, 'content'):
                        
                        annotation = ""
                        if hasattr(choice, 'message') and hasattr(choice.message, 'annotations'):
                            annotation_list = choice.message.annotations
                            if annotation_list and isinstance(annotation_list,list):
                                for item in annotation_list:
                                    if isinstance(item,dict) and 'emotion' in item:
                                        annotation = item['emotion']

                        # content 是一个列表，包含多个内容项
                        content_list = choice.message.content
                        if content_list and isinstance(content_list, list):
                            # 提取所有文本内容
                            text_parts = []
                            for item in content_list:
                                if isinstance(item, dict) and 'text' in item:
                                    text_parts.append(item['text'])
                            
                            transcription = ''.join(text_parts)
                            logger.info(f"转录成功，文本长度: {len(transcription)}")
                            return transcription, None , annotation
            
            # 如果无法提取结果
            error_msg = f"无法从响应中提取转录结果: {response}"
            logger.error(error_msg)
            # 统一返回三个值：(文本, 错误信息, 情绪标签)
            return None, error_msg, None
            
        except Exception as e:
            error_msg = f"转录音频异常: {str(e)}"
            logger.error(error_msg, exc_info=True)
            # 打印异常类型和详细信息
            logger.error(f"异常类型: {type(e).__name__}, 异常详情: {repr(e)}")
            # 统一返回三个值
            return None, error_msg, None
