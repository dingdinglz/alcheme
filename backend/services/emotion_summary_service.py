"""情绪总结与心理反馈服务"""
import logging
from typing import Optional, Tuple, Dict

from openai import OpenAI

from prompts import EMOTION_SUMMARY_PROMPT

logger = logging.getLogger(__name__)


class EmotionSummaryService:
    """情绪总结与心理反馈生成服务类"""

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4o-mini",
        temperature: float = 0.7,
        base_url: Optional[str] = None,
    ):
        """初始化情绪总结服务

        Args:
            api_key: OpenAI API 密钥
            model: 模型名称
            temperature: 温度参数
            base_url: 自定义 API 端点（可选）
        """
        self.client = OpenAI(api_key=api_key, base_url=base_url)
        self.model = model
        self.temperature = temperature

    def generate_summary_and_feedback(
        self,
        transcription: str,
    ) -> Tuple[Optional[Dict], Optional[str]]:
        """生成情绪总结与心理反馈

        Args:
            transcription: 已拼接好的文本内容（当日情绪文本 + 历史记忆）

        Returns:
            (结果字典, 错误信息)
            结果格式:
            {
                "summary": "今日心情总结",
                "feedback": "心理反馈",
                "raw_output": "原始模型输出"
            }
        """
        try:
            prompt = EMOTION_SUMMARY_PROMPT.format(transcription=transcription)

            logger.info("开始生成情绪总结与心理反馈")

            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {
                        "role": "user",
                        "content": prompt,
                    }
                ],
                temperature=self.temperature,
            )

            output = response.choices[0].message.content.strip()

            result = self._parse_output(output)

            logger.info("情绪总结与心理反馈生成成功")
            return result, None

        except Exception as e:
            error_msg = f"生成情绪总结与心理反馈失败: {str(e)}"
            logger.error(error_msg, exc_info=True)
            return None, error_msg

    def _parse_output(self, output: str) -> Dict:
        """解析情绪总结与心理反馈输出文本

        Args:
            output: 模型输出的完整文本

        Returns:
            解析后的结果字典
        """
        result: Dict[str, str] = {
            "summary": "",
            "feedback": "",
            "raw_output": output,
        }

        summary_marker = "【今日心情总结】"
        feedback_marker = "【心理反馈】"

        text = output.strip()
        summary_index = text.find(summary_marker)
        feedback_index = text.find(feedback_marker)

        if summary_index != -1:
            start = summary_index + len(summary_marker)
            if feedback_index != -1 and feedback_index > start:
                summary_text = text[start:feedback_index]
            else:
                summary_text = text[start:]
            result["summary"] = summary_text.strip()

        if feedback_index != -1:
            start = feedback_index + len(feedback_marker)
            feedback_text = text[start:]
            result["feedback"] = feedback_text.strip()

        return result
