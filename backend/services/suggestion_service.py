"""建议生成服务（LangChain 实现）"""
import logging
import re
from typing import Optional, Tuple, Dict, List

from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from prompts import SUGGESTION_PROMPT

logger = logging.getLogger(__name__)


class SuggestionService:
    """建议生成服务（基于 LangChain）"""

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4o-mini",
        temperature: float = 0.7,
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
        self._prompt = ChatPromptTemplate.from_messages([
            ("human", "{prompt}"),
        ])

    def _is_rate_limit_error(self, error: Exception) -> bool:
        msg = str(error) or ""
        return ("429" in msg) or ("rate limit" in msg.lower())

    def _get_fallback_models(self) -> List[str]:
        base = (self._base_url or "").lower()
        model = self.model or ""
        fallbacks: List[str] = []
        if "api-inference.modelscope.cn" in base:
            # ModelScope 免费推理不保证所有型号都开放 provider，默认不做模型回退
            fallbacks = []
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
                    base_url=self._base_url,
                )
                response = llm.invoke(messages)
                content = response.content if hasattr(response, "content") else str(response)
                if m != self.model:
                    logger.info("✅ 已回退模型生成建议成功: %s -> %s", self.model, m)
                return (content or "").strip()
            except Exception as e:
                last_error = e
                if self._is_rate_limit_error(e):
                    logger.warning("⏳ 模型 %s 触发限流(429)，尝试下一个回退模型...", m)
                    continue
                raise
        raise last_error or RuntimeError("生成建议失败: 未知错误")

    def _offline_suggestion(self, transcription: str, emotion_tags: Optional[list]) -> Dict:
        # 离线兜底：当免费推理限流/额度触发时，仍给用户一个可用的建议结构
        tags = [t for t in (emotion_tags or []) if isinstance(t, str)]
        tag_text = "、".join(tags) if tags else "当前情绪"

        main_content = (
            f"我能感受到你在表达一些{tag_text}相关的体验。先允许这些感受存在，"
            f"给自己一点空间与时间；如果你愿意，也可以用一句话描述此刻最想被理解的部分。"
        )
        actionable = [
            "1. 做 3 轮慢呼吸：吸气 4 秒、停 2 秒、呼气 6 秒。",
            "2. 给情绪一个名字：用 1 个词描述它（例如：紧绷/委屈/烦躁/空落）。",
            "3. 做一个小行动：喝水、洗把脸、走 3 分钟，帮助身体回到当下。",
        ]

        keywords = ["情绪管理", "正念呼吸", "放松冥想", "自我疗愈"]
        if any("愤" in t or "ang" in t.lower() for t in tags):
            keywords = ["愤怒管理", "情绪疏导", "正念呼吸", "压力释放"]
        elif any("焦" in t or "anx" in t.lower() for t in tags):
            keywords = ["缓解焦虑", "呼吸训练", "正念练习", "睡前放松"]
        elif any("悲" in t or "sad" in t.lower() for t in tags):
            keywords = ["情绪疗愈", "自我关怀", "走出低落", "温柔陪伴"]
        elif any("开" in t or "happy" in t.lower() for t in tags):
            keywords = ["积极心态", "提升自信", "感恩练习", "保持好状态"]

        return {
            "main_content": main_content,
            "actionable_suggestions": actionable,
            "video_keywords": keywords,
            "offline": True,
        }

    def generate_suggestion(
        self,
        transcription: str,
        emotion_tags: Optional[list] = None,
    ) -> Tuple[Optional[Dict], Optional[str]]:
        try:
            prompt_text = SUGGESTION_PROMPT.format(transcription=transcription)
            if emotion_tags and len(emotion_tags) > 0:
                tags_str = "、".join(emotion_tags)
                prompt_text = prompt_text.replace(
                    f"转录文字：\n{transcription}",
                    f"转录文字：\n{transcription}\n\n情感标签：{tags_str}",
                )

            logger.info("生成建议，文字长度: %s, 情感标签: %s", len(transcription), emotion_tags)

            messages = self._prompt.invoke({"prompt": prompt_text})
            result_text = self._invoke_with_fallback(messages)

            result = self._parse_suggestion_output(result_text)
            # 若模型省略了共情回应段（main_content 为空），用情感标签/文本做一个轻量共情兜底，
            # 避免前端出现“我为你整理了一些建议…”这种无效文案。
            if not (result.get("main_content") or "").strip():
                result["main_content"] = self._fallback_empathy(transcription=transcription, emotion_tags=emotion_tags)
            logger.info("建议生成成功")
            return result, None

        except Exception as e:
            if self._is_rate_limit_error(e):
                offline = self._offline_suggestion(transcription=transcription, emotion_tags=emotion_tags)
                logger.warning("🧩 建议生成触发限流，返回离线兜底建议")
                return offline, None
            error_msg = f"生成建议失败: {str(e)}"
            logger.error(error_msg, exc_info=True)
            return None, error_msg

    def _fallback_empathy(self, transcription: str, emotion_tags: Optional[list]) -> str:
        tags = [t for t in (emotion_tags or []) if isinstance(t, str) and t.strip()]
        top = tags[0] if tags else ""
        # 从文本里取一句“更像人话”的关键词，不做复杂 NLP，避免误判
        t = (transcription or "").strip().replace("\n", " ")
        t_short = t[:36] + ("…" if len(t) > 36 else "")

        if top:
            return f"听起来你现在有些{top}，这真的不容易。我们先从几个小步骤开始，让身心慢慢放松下来。"
        if t_short:
            return f"听到你提到“{t_short}”，我能感受到你此刻并不轻松。我们先从几个小步骤开始，让身心慢慢放松下来。"
        return "我能感受到你此刻并不轻松。我们先从几个小步骤开始，让身心慢慢放松下来。"

    def _parse_suggestion_output(self, output: str) -> Dict:
        result = {"main_content": "", "actionable_suggestions": [], "video_keywords": []}

        text = (output or "").replace("\r\n", "\n").replace("\r", "\n").strip()
        if not text:
            return result

        action_keys = ["可尝试的小事", "小事建议"]
        video_keys = ["推荐视频关键词", "视频关键词"]

        lines = text.split("\n")

        def _is_heading(line: str, keys: List[str]) -> bool:
            s = line.strip()
            if not s:
                return False
            if not any(k in s for k in keys):
                return False
            # 更像标题的特征：以 # 开头、含 emoji、或整行很短
            if s.startswith("#") or "🪞" in s or "🎬" in s:
                return True
            if len(s) <= 20:
                return True
            # “xxx：” 这种也常见
            if any(s.endswith(k) or s.endswith(k + "：") or s.endswith(k + ":") for k in keys):
                return True
            return False

        action_line_idx = next((i for i, l in enumerate(lines) if _is_heading(l, action_keys)), None)
        video_line_idx = next((i for i, l in enumerate(lines) if _is_heading(l, video_keys)), None)

        def _strip_heading_prefix(line: str, keys: List[str]) -> str:
            s = line.strip()
            # 去掉开头的 ###/emoji/括号
            s = re.sub(r"^\s*#{1,6}\s*", "", s)
            s = s.replace("🪞", "").replace("🎬", "")
            # 把标题词移除，保留标题行尾部可能携带的内容
            for k in keys:
                if k in s:
                    # 只移除第一次出现
                    before, after = s.split(k, 1)
                    # after 可能是 “：xxx”
                    after = after.lstrip(" ：:")
                    return after.strip()
            return ""

        def _parse_list_block(block: str) -> List[str]:
            items: List[str] = []
            current = ""
            num_re = re.compile(r"^\s*\d{1,2}\s*[\.\)、\)]\s*(.+)$")
            bullet_re = re.compile(r"^\s*[*\-•]\s*(.+)$")
            for raw in (block or "").split("\n"):
                line = raw.strip()
                if not line or line.startswith("---"):
                    continue
                m1 = num_re.match(line)
                m2 = bullet_re.match(line) if not m1 else None
                if m1 or m2:
                    if current:
                        items.append(current.strip())
                    current = (m1.group(1) if m1 else m2.group(1)).strip()
                else:
                    if current:
                        current += " " + line
            if current:
                items.append(current.strip())
            return items

        def _parse_keywords_block(block: str) -> List[str]:
            kws: List[str] = []
            for raw in (block or "").split("\n"):
                line = raw.strip()
                if not line or line.startswith("---"):
                    continue
                if line.startswith(("*", "-", "•")):
                    line = line[1:].strip()
                # 支持一行多个关键词
                parts = re.split(r"[、，,；;]\s*", line) if any(sep in line for sep in ["、", "，", ",", "；", ";"]) else [line]
                for p in parts:
                    p = p.strip()
                    if p:
                        kws.append(p)
            return kws

        # 1) 有标题：按标题切割
        if action_line_idx is not None:
            main_lines = lines[:action_line_idx]
            result["main_content"] = "\n".join(main_lines).strip()

            action_start = action_line_idx + 1
            action_inline = _strip_heading_prefix(lines[action_line_idx], action_keys)
            if action_inline:
                action_block = action_inline + "\n" + "\n".join(lines[action_start:(video_line_idx if (video_line_idx is not None and video_line_idx > action_line_idx) else len(lines))])
            else:
                action_block = "\n".join(lines[action_start:(video_line_idx if (video_line_idx is not None and video_line_idx > action_line_idx) else len(lines))])
            result["actionable_suggestions"] = _parse_list_block(action_block)

        # 2) 关键词标题
        if video_line_idx is not None:
            kw_start = video_line_idx + 1
            kw_inline = _strip_heading_prefix(lines[video_line_idx], video_keys)
            kw_block = (kw_inline + "\n" if kw_inline else "") + "\n".join(lines[kw_start:])
            result["video_keywords"] = _parse_keywords_block(kw_block)

        # 3) 没有 action 标题：用“第一个 1./2.”当作小事列表起点（避免 main_content 里混入小事）
        if action_line_idx is None:
            first_list_idx = next((i for i, l in enumerate(lines) if re.match(r"^\s*\d{1,2}\s*[\.\)、\)]\s*", l.strip())), None)
            if first_list_idx is not None:
                result["main_content"] = "\n".join(lines[:first_list_idx]).strip()
                tail = "\n".join(lines[first_list_idx:])
                # 若 tail 里含关键词标题，再切一次
                if video_line_idx is not None and video_line_idx >= first_list_idx:
                    action_block = "\n".join(lines[first_list_idx:video_line_idx])
                    result["actionable_suggestions"] = _parse_list_block(action_block)
                else:
                    result["actionable_suggestions"] = _parse_list_block(tail)

        # 4) 最后：如果 main_content 仍为空，就退回整段（避免空白）
        # 始终去掉“[共情回应]”这类头标记，让展示更干净
        if result["main_content"]:
            result["main_content"] = re.sub(r"(?m)^\s*\[?共情回应\]?\s*$", "", result["main_content"]).strip()

        # 若 main_content 为空，但已成功解析出小事/关键词，说明模型把“共情回应”省略了：
        # 这时不要把整段（包含小事/关键词）塞回 main_content，否则前端“分析与建议”会重复显示列表。
        if not result["main_content"]:
            if result["actionable_suggestions"] or result["video_keywords"]:
                # 这里先留空，让上层 generate_suggestion 用 emotion_tags 做更合适的共情兜底
                result["main_content"] = ""
            else:
                cleaned = re.sub(r"(?m)^\s*\[?共情回应\]?\s*$", "", text).strip()
                result["main_content"] = cleaned

        return result
