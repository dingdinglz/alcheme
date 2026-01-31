"""OpenAI 服务（LangChain 实现）"""
import logging
from typing import Optional, Tuple, List

from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage

logger = logging.getLogger(__name__)


class OpenAIService:
    """基于 LangChain ChatOpenAI 的通用 LLM 服务"""

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4o-mini",
        temperature: float = 0.7,
        max_tokens: int = 2000,
        base_url: Optional[str] = None,
    ):
        self._api_key = api_key
        self._base_url = base_url or "https://api.openai.com/v1"
        self._llm = ChatOpenAI(
            api_key=api_key,
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            base_url=self._base_url,
        )
        self.model = model
        self.temperature = temperature
        self.max_tokens = max_tokens

    def _is_rate_limit_error(self, error: Exception) -> bool:
        msg = str(error) or ""
        return ("429" in msg) or ("rate limit" in msg.lower())

    def _get_fallback_models(self) -> List[str]:
        base = (self._base_url or "").lower()
        model = self.model or ""
        fallbacks: List[str] = []
        if "api-inference.modelscope.cn" in base:
            if model.strip() == "deepseek-ai/DeepSeek-V3.2":
                fallbacks = ["deepseek-ai/DeepSeek-V3.1", "deepseek-ai/DeepSeek-V3"]
            elif model.strip() == "deepseek-ai/DeepSeek-V3.2-Exp":
                fallbacks = ["deepseek-ai/DeepSeek-V3.2", "deepseek-ai/DeepSeek-V3.1", "deepseek-ai/DeepSeek-V3"]
        deduped: List[str] = []
        for m in fallbacks:
            if m and m != model and m not in deduped:
                deduped.append(m)
        return deduped

    def _invoke_with_fallback(self, messages) -> str:
        models_to_try = [self.model] + self._get_fallback_models()
        last_error: Optional[Exception] = None
        for m in models_to_try:
            try:
                llm = ChatOpenAI(
                    api_key=self._api_key,
                    model=m,
                    temperature=self.temperature,
                    max_tokens=self.max_tokens,
                    base_url=self._base_url,
                )
                response = llm.invoke(messages)
                content = response.content if hasattr(response, "content") else str(response)
                if m != self.model:
                    logger.info("✅ 已回退模型生成成功: %s -> %s", self.model, m)
                return (content or "").strip()
            except Exception as e:
                last_error = e
                if self._is_rate_limit_error(e):
                    logger.warning("⏳ 模型 %s 触发限流(429)，尝试下一个回退模型...", m)
                    continue
                raise
        raise last_error or RuntimeError("LLM 调用失败: 未知错误")

    def process_text(self, prompt: str, transcription: str) -> Tuple[Optional[str], Optional[str]]:
        """
        使用 LLM 处理文字（单轮 user 消息）
        Returns:
            (处理结果, 错误信息)
        """
        try:
            formatted = prompt.format(transcription=transcription)
            logger.info("开始调用 LLM, 模型: %s", self.model)
            content = self._invoke_with_fallback([HumanMessage(content=formatted)])
            logger.info("LLM 调用成功")
            return content or None, None
        except Exception as e:
            error_msg = f"LLM 调用失败: {str(e)}"
            logger.error(error_msg)
            return None, error_msg

    def process_text_with_system_message(
        self,
        system_message: str,
        user_message: str,
    ) -> Tuple[Optional[str], Optional[str]]:
        """
        使用 system + user 消息处理文字
        Returns:
            (处理结果, 错误信息)
        """
        try:
            logger.info("开始调用 LLM, 模型: %s", self.model)
            messages = [
                SystemMessage(content=system_message),
                HumanMessage(content=user_message),
            ]
            content = self._invoke_with_fallback(messages)
            logger.info("LLM 调用成功")
            return content or None, None
        except Exception as e:
            error_msg = f"LLM 调用失败: {str(e)}"
            logger.error(error_msg)
            return None, error_msg
