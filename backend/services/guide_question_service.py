"""引导问题生成服务（LangChain 实现）"""
import logging
import time
from datetime import datetime
from typing import Optional, Tuple, List

from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate

logger = logging.getLogger(__name__)

# 第一层：初始问题
INITIAL_SYSTEM = """你是一位资深心理引导提问师，专注于情绪觉察与温柔陪伴式沟通。
你温柔、稳重、具有高度同理心。

现在请生成第一层问题：环境关联式情绪事件探索。

要求：
1. 结合环境信息，提出一个开放式问题
2. 引导用户回忆当天影响心情的事件
3. 语言温柔、非评判性
4. 最多两句话，总字数不超过100字
5. 只输出问题本身，不要其他内容"""

INITIAL_USER = """环境信息：{env_info}

用户画像：{user_profile}"""

# 第二层：情绪体验细化描绘
FOLLOW_UP_LAYER2_SYSTEM = """你是一位资深心理引导提问师。

现在请生成第二层问题：情绪体验细化描绘。

要求：
1. 基于用户的回答，提出追问
2. 引导用户更细致地描述心理与生理的感受
3. 语言温柔、非评判性
4. 最多两句话，总字数不超过100字
5. 只输出问题本身，不要其他内容
6. 问题要体现本段回答时的情绪参考：{emotion_context}
示例：
- "当那件事情发生时，你的心、身体或者脑海里分别出现了什么反应呢？"
- "那一刻，你的内心和身体有什么样的感觉？"
"""

# 第三层：情绪认知与分类
FOLLOW_UP_LAYER3_SYSTEM = """你是一位资深心理引导提问师。

现在请生成第三层问题：情绪认知与分类。

要求：
1. 引导用户为情绪找到定位或类别
2. 帮助他们完成对当下感受的认知
3. 语言温柔、非评判性
4. 最多两句话，总字数不超过100字
5. 可以提供选项（如a/b/c），让用户选择
6. 只输出问题本身，不要其他内容

示例：
- "如果让你为这种情绪选一个归类，它更像是：a. 值得珍视、让人回味的记忆；b. 让人难受、希望随时间淡去的回忆；c. 平静、已经沉淀下来的回忆？"
- "这种感觉对你来说，更接近哪种状态呢？"
"""

FOLLOW_UP_USER = """上一个问题：{previous_question}

用户的回答：{user_response}
{emotion_context}
对话历史：
{conversation_history}"""


class GuideQuestionService:
    """引导问题生成服务（基于 LangChain）"""

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4o-mini",
        temperature: float = 0.8,
        base_url: Optional[str] = None,
    ):
        self._api_key = api_key
        self._base_url = base_url or "https://api.openai.com/v1"
        self._llm = ChatOpenAI(
            api_key=api_key,
            model=model,
            temperature=temperature,
            base_url=self._base_url,
        )
        self.model = model
        self.temperature = temperature

        self._initial_prompt = ChatPromptTemplate.from_messages([
            ("system", INITIAL_SYSTEM),
            ("human", INITIAL_USER),
        ])
        self._follow_up_prompt = ChatPromptTemplate.from_messages([
            ("system", "{system_message}"),
            ("human", FOLLOW_UP_USER),
        ])

    def _is_rate_limit_error(self, error: Exception) -> bool:
        msg = str(error) or ""
        return ("429" in msg) or ("rate limit" in msg.lower())

    def _is_model_unsupported_error(self, error: Exception) -> bool:
        msg = (str(error) or "").lower()
        # ModelScope 常见：模型 ID 未开放/无 provider
        return ("no provider supported" in msg) or ("model id" in msg and "provider" in msg)

    def _get_fallback_models(self) -> List[str]:
        """
        针对部分兼容 OpenAI 的第三方网关（如 ModelScope 免费推理），不同 model 会有不同限流。
        当命中 429 时，尝试切换同系列的其它模型以绕开单模型限流。
        """
        base = (self._base_url or "").lower()
        model = self.model or ""

        fallbacks: List[str] = []
        if "api-inference.modelscope.cn" in base:
            # 注意：ModelScope 免费推理并不保证所有 DeepSeek 型号都有 provider。
            # 为避免 400（no provider supported）影响体验，这里默认不做模型回退；当 429 时走离线兜底文案。
            fallbacks = []

        # 去重、去掉与当前模型相同项
        deduped: List[str] = []
        for m in fallbacks:
            if m and m != model and m not in deduped:
                deduped.append(m)
        return deduped

    def _invoke_with_fallback(self, messages, max_tokens: int) -> str:
        models_to_try = [self.model] + self._get_fallback_models()
        last_error: Optional[Exception] = None

        for m in models_to_try:
            try:
                llm = ChatOpenAI(
                    api_key=self._api_key,
                    model=m,
                    temperature=self.temperature,
                    base_url=self._base_url,
                ).bind(max_tokens=max_tokens)
                response = llm.invoke(messages)
                content = (response.content or "").strip()
                if m != self.model:
                    logger.info("✅ 已回退模型生成成功: %s -> %s", self.model, m)
                return content
            except Exception as e:
                last_error = e
                if self._is_rate_limit_error(e):
                    logger.warning("⏳ 模型 %s 触发限流(429)，尝试下一个回退模型...", m)
                    continue
                if self._is_model_unsupported_error(e):
                    logger.warning("⚠️ 模型 %s 未开放/无 provider，尝试下一个回退模型...", m)
                    continue
                raise

        # 所有模型都被限流/失败
        raise last_error or RuntimeError("LLM 调用失败: 未知错误")

    def _offline_initial_question(self, env_info: str, user_profile: str) -> str:
        # 轻量离线兜底：避免免费推理额度/限流导致流程卡死
        env = env_info.replace("当前时间：", "").strip()
        if user_profile and len(user_profile) > 0:
            return f"在这个{env}，结合你平时的状态，你愿意说说今天发生了什么让你心里有点波动吗？"
        return f"在这个{env}，你愿意分享一下今天发生了什么让你心里有点波动吗？"

    def _offline_follow_up_question(self, next_layer: int, user_response: str) -> str:
        snippet = (user_response or "").strip().replace("\n", " ")
        if len(snippet) > 18:
            snippet = snippet[:18] + "…"
        if next_layer == 2:
            if snippet:
                return f"当你提到“{snippet}”时，你的身体和内心分别有什么感受？"
            return "那一刻，你的身体和内心分别有什么感受？"
        # layer 3
        return "如果要给这种感受选一个名字，它更像：a. 焦虑 b. 难过 c. 愤怒 d. 平静？你更接近哪一个？"

    def _get_time_period(self, hour: int) -> str:
        if 5 <= hour < 8:
            return "清晨"
        elif 8 <= hour < 12:
            return "上午"
        elif 12 <= hour < 14:
            return "中午"
        elif 14 <= hour < 18:
            return "下午"
        elif 18 <= hour < 22:
            return "晚上"
        else:
            return "深夜"

    def _get_day_of_week(self, weekday: int) -> str:
        days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
        return days[weekday]

    def _build_environment_info(self, weather: Optional[str] = None) -> str:
        now = datetime.now()
        current_time = now.strftime("%H:%M")
        day_of_week = self._get_day_of_week(now.weekday())
        time_period = self._get_time_period(now.hour)
        env_info = f"当前时间：{current_time}，{day_of_week}，{time_period}"
        if weather:
            env_info += f"，天气：{weather}"
        return env_info

    def generate_initial_question(
        self,
        weather: Optional[str] = None,
        user_profile: Optional[str] = None,
        max_retries: int = 3,
    ) -> Tuple[Optional[str], Optional[str]]:
        """
        生成初始引导问题（带重试机制）

        Args:
            weather: 天气信息
            user_profile: 用户画像
            max_retries: 最大重试次数

        Returns:
            (问题文本, 错误信息)
        """
        env_info = self._build_environment_info(weather)
        user_profile = user_profile or ""

        logger.info("⏱️ 生成初始引导问题（第一层），环境信息: %s", env_info)

        messages = self._initial_prompt.invoke({
            "env_info": env_info,
            "user_profile": user_profile,
        })

        # 带重试的 API 调用（429 时自动回退模型）
        for attempt in range(max_retries + 1):
            try:
                if attempt > 0:
                    logger.info(f"🔄 第 {attempt + 1} 次尝试生成问题...")

                question = self._invoke_with_fallback(messages, max_tokens=150)

                logger.info("✅ 初始引导问题生成成功: %s", question)
                return question, None

            except Exception as e:
                error_msg = str(e)
                logger.error(f"❌ 生成问题失败 (尝试 {attempt + 1}/{max_retries + 1}): {error_msg}")

                is_rate_limit = self._is_rate_limit_error(e)
                is_unsupported = self._is_model_unsupported_error(e)

                if is_rate_limit or is_unsupported:
                    # 免费推理的常见情况：429/模型 provider 不可用 -> 直接离线兜底，保证流程可继续
                    offline = self._offline_initial_question(env_info=env_info, user_profile=user_profile)
                    logger.warning("🧩 使用离线兜底初始问题（原因：%s）: %s", "429限流" if is_rate_limit else "模型不可用", offline)
                    return offline, None

                if attempt < max_retries:
                    # 429/网络抖动等情况，短等待后重试（避免一次性等待 10/20/30s 影响体验）
                    wait_time = 2 if is_rate_limit else (attempt + 1) * 2
                    logger.info(f"⏳ 等待 {wait_time} 秒后重试...")
                    time.sleep(wait_time)
                    continue

                # 最终失败
                if is_rate_limit:
                    return None, f"生成初始引导问题失败（达到免费推理限流/额度上限）: {error_msg}"
                return None, f"生成初始引导问题失败: {error_msg}"

        return None, "生成初始引导问题失败: 未知错误"

    def _format_emotion_context(
        self,
        face_emotion: Optional[dict] = None,
        voice_emotion: Optional[str] = None,
    ) -> str:
        """将面部与语音情绪格式化为供模型参考的简短描述。"""
        parts = []
        if voice_emotion:
            voice_labels = {
                "angry": "愤怒", "disgust": "厌恶", "fear": "恐惧",
                "happy": "开心", "neutral": "中性/平静", "sad": "悲伤",
                "surprise": "惊讶",
            }
            label = voice_labels.get(voice_emotion.lower(), voice_emotion)
            parts.append(f"语音情绪：{label}")
        if face_emotion:
            overall = face_emotion.get("overall_emotions") if isinstance(face_emotion, dict) else None
            if overall and isinstance(overall, dict):
                # 取占比最高的 1～2 个情绪
                sorted_emotions = sorted(
                    (k for k, v in overall.items() if isinstance(v, (int, float)) and v > 0),
                    key=lambda k: overall[k],
                    reverse=True,
                )[:2]
                face_labels = {
                    "angry": "愤怒", "disgust": "厌恶", "fear": "恐惧",
                    "happy": "开心", "neutral": "中性", "sad": "悲伤",
                    "surprise": "惊讶",
                }
                labels = [face_labels.get(e, e) for e in sorted_emotions]
                if labels:
                    parts.append("面部情绪倾向：" + "、".join(labels))
        if not parts:
            return ""
        return "本段回答时的情绪参考（可用于调整追问语气与方向）：" + "；".join(parts) + "\n"

    def generate_follow_up_question(
        self,
        previous_question: str,
        user_response: str,
        question_layer: int,
        conversation_history: Optional[list] = None,
        face_emotion: Optional[dict] = None,
        voice_emotion: Optional[str] = None,
    ) -> Tuple[Optional[str], Optional[str]]:
        try:
            if question_layer >= 3:
                logger.info("已完成三层问题，不再生成新问题")
                return None, None

            next_layer = question_layer + 1
            if next_layer == 2:
                system_message = FOLLOW_UP_LAYER2_SYSTEM
            elif next_layer == 3:
                system_message = FOLLOW_UP_LAYER3_SYSTEM
            else:
                return None, "无效的问题层级"

            history_text = ""
            if conversation_history:
                history_text = "\n\n".join(
                    f"Q: {item.get('question', '')}\nA: {item.get('answer', '')}"
                    for item in conversation_history
                )

            emotion_context = self._format_emotion_context(face_emotion=face_emotion, voice_emotion=voice_emotion)
            logger.info("生成第%s层引导问题，情绪上下文: %s", next_layer, emotion_context[:80] if emotion_context else "无")

            messages = self._follow_up_prompt.invoke({
                "system_message": system_message,
                "previous_question": previous_question,
                "user_response": user_response,
                "emotion_context": emotion_context,
                "conversation_history": history_text,
            })
            question = self._invoke_with_fallback(messages, max_tokens=200)

            logger.info("第%s层引导问题生成成功: %s", next_layer, question)
            return question, None

        except Exception as e:
            if self._is_rate_limit_error(e) or self._is_model_unsupported_error(e):
                offline = self._offline_follow_up_question(next_layer=question_layer + 1, user_response=user_response)
                logger.warning("🧩 使用离线兜底后续问题: %s", offline)
                return offline, None
            error_msg = f"生成后续引导问题失败: {str(e)}"
            logger.error(error_msg, exc_info=True)
            return None, error_msg
