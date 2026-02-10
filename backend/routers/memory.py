"""用户记忆路由（基于本地文件存储）"""
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Any

from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session

from config import get_config
from models.database import get_db
from models.user import User
from models.schemas import (
    UserMemoryCreate,
    UserMemoryItem,
    UserMemoryListResponse,
    DailySessionMemoryRequest,
    DailySessionMemoryResponse,
)
from services.auth_service import AuthService
from services.openai_service import OpenAIService
from utils.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/memory",
    tags=["用户记忆"],
)

# 本地 memory 文件目录：放在 backend/memory 下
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
        # 如果文件损坏，返回空结构，避免整个服务崩溃
        return {"user_id": user_id, "items": []}


def _save_user_memories(user_id: int, data: Dict[str, Any]) -> None:
    """将用户记忆保存到本地文件"""
    file_path = _get_user_memory_file(user_id)
    try:
        file_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    except Exception as e:
        logger.error(f"写入用户记忆文件失败: {str(e)}", exc_info=True)
        raise


PROFILE_HEADER = "【长期画像】"
RECENT_HEADER = "【近期摘要】"
LEGACY_HEADER = "【长期记忆】"


def _split_layered_memory(existing: str) -> tuple[str, str, List[str]]:
    """
    将 users.memory 拆成：
    - profile_part：首次档案等（长期画像/近期摘要 之前的内容）
    - long_profile：长期画像正文（不含 header）
    - recent_entries：近期摘要条目（- YYYY-MM-DD：summary）
    兼容旧格式：存在【长期记忆】时，将其条目视为 recent_entries，long_profile 置空。
    """
    text = (existing or "").strip()
    if not text:
        return "", "", []

    profile_part = text
    long_profile = ""
    recent_entries: List[str] = []

    if PROFILE_HEADER in text:
        before, after = text.split(PROFILE_HEADER, 1)
        profile_part = before.strip()

        if RECENT_HEADER in after:
            long_part, recent_part = after.split(RECENT_HEADER, 1)
        else:
            long_part, recent_part = after, ""

        # long_profile：去掉空行与可能残留的 header 行
        long_lines = [l.strip() for l in long_part.splitlines() if l.strip()]
        long_lines = [l for l in long_lines if not (l.startswith("【") and l.endswith("】"))]
        long_profile = "\n".join(long_lines).strip()

        recent_entries = [l.strip() for l in recent_part.splitlines() if l.strip().startswith("-")]
        return profile_part, long_profile, recent_entries

    # 兼容旧格式：把【长期记忆】当作近期摘要
    if LEGACY_HEADER in text:
        before, after = text.split(LEGACY_HEADER, 1)
        profile_part = before.strip()
        recent_entries = [l.strip() for l in after.splitlines() if l.strip().startswith("-")]
        return profile_part, "", recent_entries

    return text, "", []


def _build_layered_memory(profile_part: str, long_profile: str, recent_entries: List[str]) -> str:
    parts: List[str] = []
    if (profile_part or "").strip():
        parts.append(profile_part.strip())
    parts.append(PROFILE_HEADER)
    if (long_profile or "").strip():
        parts.append(long_profile.strip())
    parts.append(RECENT_HEADER)
    parts.extend([e.strip() for e in recent_entries if e.strip()])
    return "\n".join(parts).strip()


def _merge_layered_memory(
    existing: str,
    daily_summary: str,
    date_str: str,
    updated_long_profile: str,
    max_chars: int = 2200,
    keep_days: int = 14,
) -> str:
    profile_part, long_profile, recent_entries = _split_layered_memory(existing)

    # 更新长期画像（如果 LLM 生成了就用新值，否则保留旧值）
    long_profile = (updated_long_profile or "").strip() or (long_profile or "").strip()

    # 更新近期摘要列表（按天去重）
    entry = f"- {date_str}：{(daily_summary or '').strip()}".strip()
    recent_entries = [e for e in recent_entries if not e.startswith(f"- {date_str}：")]
    recent_entries.append(entry)
    recent_entries = recent_entries[-keep_days:]

    merged = _build_layered_memory(profile_part=profile_part, long_profile=long_profile, recent_entries=recent_entries)

    # 超长时优先丢弃最旧的近期摘要，再压缩长期画像
    while len(merged) > max_chars and len(recent_entries) > 1:
        recent_entries = recent_entries[1:]
        merged = _build_layered_memory(profile_part=profile_part, long_profile=long_profile, recent_entries=recent_entries)

    if len(merged) > max_chars and long_profile:
        # 粗暴截断长期画像，避免爆炸（LLM 上下文也更稳）
        truncated_long = long_profile[:600] + ("…" if len(long_profile) > 600 else "")
        merged = _build_layered_memory(profile_part=profile_part, long_profile=truncated_long, recent_entries=recent_entries)

    return merged


@router.post("/events", response_model=UserMemoryListResponse)
async def create_memory_event(
    request: UserMemoryCreate = Body(...),
    current_user: User = Depends(get_current_user),
):
    """创建一条用户生活事件记忆（本地文件存储）"""
    try:
        config = get_config()
        
        # 1. 验证输入
        if not request.responses or len(request.responses) != 2:
            raise HTTPException(
                status_code=400,
                detail="responses 必须包含两个元素（前两轮用户回答）"
            )
        
        if not request.importance_label or not request.importance_label.strip():
            raise HTTPException(
                status_code=400,
                detail="importance_label 不能为空（第三轮用户回答）"
            )
        
        # 2. 调用 OpenAI 生成 summary
        openai_service = OpenAIService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=0.7,
            base_url=config.openai.base_url,
        )
        
        # 构造 prompt
        combined_text = f"""
第一轮回答（事件描述）：
{request.responses[0]}

第二轮回答（感受细化）：
{request.responses[1]}

用户对这段记忆的评价：{request.importance_label}
"""
        
        summary_prompt = f"""请根据以下用户的三轮回答，生成一个简洁的记忆摘要（50字以内），抓住核心事件和情绪体验。

{combined_text}

请直接返回摘要，不要添加任何额外说明。"""
        
        logger.info(f"用户 {current_user.id} 请求创建记忆，开始生成 summary")
        
        summary, error = openai_service.process_text_with_system_message(
            system_message="你是一个擅长提炼用户记忆核心的助手。",
            user_message=summary_prompt
        )
        
        if error:
            logger.error(f"生成 summary 失败: {error}")
            # 如果生成失败，使用默认摘要
            summary = f"{request.responses[0][:30]}..."
        else:
            summary = summary.strip()
        
        logger.info(f"生成的 summary: {summary}")
        
        # 3. 加载现有记忆
        data = _load_user_memories(current_user.id)
        items: List[Dict[str, Any]] = data.get("items", [])

        # 简单的本地自增 ID
        next_id = items[-1]["id"] + 1 if items else 1

        now = datetime.now(timezone.utc)

        new_item = {
            "id": next_id,
            "type": "treasured",
            "summary": summary,
            "responses": request.responses,
            "importance_label": request.importance_label,
            "emotion_tags": request.emotion_tags or [],
            "occurred_at": request.occurred_at.isoformat() if request.occurred_at else None,
            "created_at": now.isoformat(),
        }

        items.append(new_item)
        data["items"] = items

        _save_user_memories(current_user.id, data)

        item_model = UserMemoryItem(
            id=new_item["id"],
            summary=new_item["summary"],
            responses=new_item["responses"],
            importance_label=new_item["importance_label"],
            emotion_tags=new_item["emotion_tags"],
            occurred_at=datetime.fromisoformat(new_item["occurred_at"]) if new_item["occurred_at"] else None,
            created_at=datetime.fromisoformat(new_item["created_at"]),
        )

        return UserMemoryListResponse(
            success=True,
            message="记忆创建成功（本地文件）",
            data={"items": [item_model]},
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"创建用户记忆失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"创建用户记忆失败: {str(e)}")


@router.get("/events", response_model=UserMemoryListResponse)
async def list_memory_events(
    current_user: User = Depends(get_current_user),
    limit: int = 20,
):
    """获取当前用户最近的记忆列表（按创建时间倒序，本地文件存储）"""
    try:
        data = _load_user_memories(current_user.id)
        items: List[Dict[str, Any]] = data.get("items", [])

        # 按 created_at 倒序排序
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

        result_items: List[UserMemoryItem] = []
        for item in items_limited:
            occurred_at = None
            if item.get("occurred_at"):
                try:
                    occurred_at = datetime.fromisoformat(item["occurred_at"])
                except Exception:
                    occurred_at = None

            created_at = _parse_created_at(item)

            result_items.append(
                UserMemoryItem(
                    id=item.get("id", 0),
                    summary=item.get("summary", ""),
                    responses=item.get("responses", []),
                    importance_label=item.get("importance_label", ""),
                    emotion_tags=item.get("emotion_tags") or [],
                    occurred_at=occurred_at,
                    created_at=created_at,
                )
            )

        return UserMemoryListResponse(
            success=True,
            message="获取记忆列表成功（本地文件）",
            data={"items": result_items},
        )

    except Exception as e:
        logger.error(f"获取用户记忆失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"获取用户记忆失败: {str(e)}")


@router.post("/daily", response_model=DailySessionMemoryResponse)
async def create_daily_session_memory(
    request: DailySessionMemoryRequest = Body(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    将当天三轮对话生成“当日记忆摘要”，并合并写入 users.memory（长期记忆，用于后续 LLM 上下文）。
    不保存完整对话原文，仅保存摘要。
    """
    try:
        if not request.conversation_history or len(request.conversation_history) == 0:
            raise HTTPException(status_code=400, detail="conversation_history 不能为空")

        config = get_config()
        now = request.occurred_at or datetime.now(timezone.utc)
        date_str = now.date().isoformat()

        # 拼接为 LLM 可读的结构化内容（不落库）
        turns_text = "\n".join(
            f"第{t.layer}轮\nQ: {t.question}\nA: {t.answer}".strip()
            for t in request.conversation_history
        )
        mood_text = f"整体心情：{request.mood_type}\n" if request.mood_type else ""

        system_message = "你是一个擅长提炼用户长期记忆的心理陪伴助手。"
        user_message = (
            "请根据下面这一天的三轮对话，生成一个“当日记忆摘要”（1-3句，80字以内），"
            "包含：关键事件/情绪体验/触发点或有效的小策略（若有）。\n"
            "只输出摘要本身，不要标题，不要列表。\n\n"
            f"{mood_text}{turns_text}"
        )

        openai_service = OpenAIService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=0.4,
            max_tokens=180,
            base_url=config.openai.base_url,
        )

        daily_summary, err = openai_service.process_text_with_system_message(
            system_message=system_message,
            user_message=user_message,
        )

        if err or not daily_summary:
            # 兜底：用前三轮回答拼一个简短摘要
            joined = "；".join((t.answer or "").strip().replace("\n", " ") for t in request.conversation_history)
            daily_summary = (joined[:80] + ("…" if len(joined) > 80 else "")).strip() or "记录了今天的一段对话。"

        # 分层记忆：更新长期画像（规律/偏好/触发点/有效策略）+ 近期摘要（更细）
        existing_memory = current_user.memory or ""
        profile_part, long_profile, recent_entries = _split_layered_memory(existing_memory)

        # 让模型在“长期画像”里做压缩与归纳，不输出日期、不复述原文
        profile_system = "你是一个擅长把用户长期心理与偏好提炼成画像的助手。"
        recent_hint = "\n".join(recent_entries[-5:]) if recent_entries else ""
        profile_user = (
            "请根据【既有长期画像】、【近期摘要（可选）】以及【今日摘要】，更新一份【长期画像】。\n"
            "要求：\n"
            "- 不要出现日期；不要复述对话原文；不要输出标题。\n"
            "- 用 4~8 行要点，每行以“- ”开头。\n"
            "- 内容聚焦：常见情绪主题、主要触发点、偏好/价值、有效策略/安抚方式。\n"
            "- 总字数不超过 350 字。\n\n"
            f"【既有长期画像】\n{long_profile or '（空）'}\n\n"
            f"【近期摘要（可选）】\n{recent_hint or '（空）'}\n\n"
            f"【今日摘要】\n{daily_summary}\n"
        )

        profile_service = OpenAIService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=0.2,
            max_tokens=260,
            base_url=config.openai.base_url,
        )
        updated_long_profile, profile_err = profile_service.process_text_with_system_message(
            system_message=profile_system,
            user_message=profile_user,
        )
        if profile_err or not updated_long_profile:
            updated_long_profile = long_profile or ""

        # 合并写入 users.memory（限制长度，避免无限增长）
        updated_memory = _merge_layered_memory(
            existing=existing_memory,
            daily_summary=daily_summary,
            date_str=date_str,
            updated_long_profile=updated_long_profile,
            max_chars=2200,
            keep_days=14,
        )

        AuthService.update_user_info(db=db, user=current_user, memory=updated_memory)

        # 可选：把当日摘要写入本地文件（不影响 /events items）
        try:
            data = _load_user_memories(current_user.id)
            daily_list = data.get("daily_summaries")
            if not isinstance(daily_list, list):
                daily_list = []
            daily_list.append(
                {
                    "date": date_str,
                    "summary": daily_summary,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            data["daily_summaries"] = daily_list[-30:]  # 只保留最近30条摘要
            _save_user_memories(current_user.id, data)
        except Exception:
            # 本地文件失败不影响主流程
            pass

        return DailySessionMemoryResponse(
            success=True,
            message="当日记忆摘要生成成功",
            data={
                "daily_summary": daily_summary,
                "long_profile": updated_long_profile,
                "updated_memory": updated_memory,
                "date": date_str,
            },
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"生成当日记忆摘要失败: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"生成当日记忆摘要失败: {str(e)}")
