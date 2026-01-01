"""情绪总结与心理反馈路由"""
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Body

from config import get_config
from models.user import User
from models.schemas import EmotionSummaryRequest, EmotionSummaryResponse
from services.emotion_summary_service import EmotionSummaryService
from utils.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/emotion-summary",
    tags=["情绪总结"],
)

BASE_DIR = Path(__file__).resolve().parent.parent
MEMORY_DIR = BASE_DIR / "memory"
MEMORY_DIR.mkdir(parents=True, exist_ok=True)


def _get_user_memory_file(user_id: int) -> Path:
    return MEMORY_DIR / f"user_{user_id}.json"


def _load_user_memories(user_id: int) -> Dict[str, Any]:
    """从本地文件加载用户记忆"""
    file_path = _get_user_memory_file(user_id)
    if not file_path.exists():
        return {"user_id": user_id, "items": []}

    try:
        content = file_path.read_text(encoding="utf-8")
        data = json.loads(content)
        if "items" not in data or not isinstance(data["items"], list):
            data["items"] = []
        return data
    except Exception as e:
        logger.error(f"读取用户记忆文件失败: {str(e)}", exc_info=True)
        return {"user_id": user_id, "items": []}


def _build_history_text(data: Dict[str, Any], limit: int) -> str:
    """将用户记忆列表整理为用于提示词的文本"""
    items: List[Dict[str, Any]] = data.get("items", [])
    if not items or limit <= 0:
        return ""

    def _parse_created_at(item: Dict[str, Any]) -> datetime:
        created_at_str = item.get("created_at")
        if not created_at_str:
            return datetime.fromtimestamp(0, tz=timezone.utc)
        try:
            return datetime.fromisoformat(created_at_str)
        except Exception:
            return datetime.fromtimestamp(0, tz=timezone.utc)

    items_sorted = sorted(items, key=_parse_created_at, reverse=True)
    items_limited = items_sorted[:limit]

    lines: List[str] = []
    for item in items_limited:
        summary = item.get("summary", "")
        importance_label = item.get("importance_label", "")
        emotion_tags = item.get("emotion_tags") or []
        responses = item.get("responses") or []
        created_at = item.get("created_at", "")

        emotion_str = "、".join(emotion_tags)
        responses_str = " / ".join(responses)

        lines.append(
            f"时间: {created_at}\n"
            f"摘要: {summary}\n"
            f"评价: {importance_label}\n"
            f"情绪标签: {emotion_str}\n"
            f"原始回答: {responses_str}\n"
        )

    return "\n".join(lines).strip()


@router.post("/generate", response_model=EmotionSummaryResponse)
async def generate_emotion_summary(
    request: EmotionSummaryRequest = Body(...),
    current_user: User = Depends(get_current_user),
):
    """生成用户当日情绪总结并给出心理反馈（基于历史记忆）"""
    try:
        config = get_config()

        history_limit = request.history_limit or 0
        history_text = ""
        try:
            if history_limit > 0:
                memory_data = _load_user_memories(current_user.id)
                history_text = _build_history_text(memory_data, history_limit)
        except Exception as e:
            logger.error(f"构建历史记忆文本失败: {str(e)}", exc_info=True)
            history_text = ""

        parts: List[str] = []
        parts.append("当日情绪文本：")
        parts.append(request.transcription.strip())

        if history_text:
            parts.append("")
            parts.append("历史对话记忆：")
            parts.append(history_text)

        combined_text = "\n".join(parts)

        emotion_service = EmotionSummaryService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=config.openai.temperature,
            base_url=config.openai.base_url,
        )

        logger.info(f"用户 {current_user.phone} 请求情绪总结与心理反馈")

        result, error = emotion_service.generate_summary_and_feedback(
            transcription=combined_text,
        )

        if error:
            raise HTTPException(status_code=500, detail=error)

        return EmotionSummaryResponse(
            success=True,
            message="情绪总结与心理反馈生成成功",
            data=result,
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"生成情绪总结与心理反馈失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"生成情绪总结与心理反馈失败: {str(e)}")
