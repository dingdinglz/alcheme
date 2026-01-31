"""限定日记（手账卡片）路由"""

import json
import logging
import re
from typing import Any, Dict, Optional, Tuple

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException

from config import get_config
from models.schemas import LimitedJournalRequest, LimitedJournalResponse, LimitedJournalTaskResponse
from models.user import User
from services.openai_service import OpenAIService
from services.poem_search_service import search_poem_line
from prompts import LIMITED_JOURNAL_PROMPT
from utils.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/journal",
    tags=["限定日记"],
)

POEM_LLM_SYSTEM_MESSAGE = """
你是一位中文“一句文案”推荐助手。
你要根据用户当天“发生的事 + 当时的感受 + 场景氛围”，给出一句贴合的中文句子：
- 可以是古诗词/现代诗句（优先选择公版/常见可检索的古诗词句）
- 也可以是“一句原创歌词风格”的句子（像歌词一样有节奏与画面感）

要求：
- 只输出“一句”，不要输出作者、题目、来源、解释、赏析
- 不要输出多行，不要输出引号/书名号
- 句子要有画面感，尽量贴近场景（例如：骑行/出游/归途/晚风/路上等）
- 不要引用或逐字复述现有流行歌曲的原句（避免版权问题）；如果用“歌词风格”，请原创一句
- 若用户场景明显是“现代骑行/自行车”，避免出现明显违和的意象（如骑驴等），可用“行旅/远行/路上/风”等意境替代
- 如果实在不确定，也要给一句通用但有场景感、带温柔情绪的句子
""".strip()


def _normalize_poem_line(text: str) -> str:
    t = (text or "").strip()
    if not t:
        return ""
    # 取第一行
    t = re.split(r"[\r\n]+", t)[0].strip()
    # 去掉常见引号/书名号包裹
    t = t.strip("“”\"'《》『』")
    # 去掉常见附带信息（如：——作者）
    if "——" in t:
        t = t.split("——", 1)[0].strip()
    if "-" in t and len(t) > 14:
        # 避免误伤“风-雨”等，只有在明显像尾注时才截断
        tail = t.split("-", 1)[1].strip()
        if len(tail) <= 10:
            t = t.split("-", 1)[0].strip()
    return t.strip()


def _is_good_poem_line(text: str) -> bool:
    t = (text or "").strip()
    if len(t) < 6 or len(t) > 40:
        return False
    han = re.findall(r"[\u4e00-\u9fff]", t)
    if len(han) < 6:
        return False
    bad = ["http", "www", "百度", "点击", "链接", "出处", "作者", "赏析", "译文", "注释", "拼音", "全诗", "原文"]
    if any(b in t for b in bad):
        return False
    return True


def _build_poem_user_message(anchor: str, summary_text: str) -> str:
    a = (anchor or "").strip()
    s = (summary_text or "").strip()
    core = a if a else s
    # 明确你给的例子：骑行 → 出游/路上 的意境
    hint = ""
    if re.search(r"(骑行|骑车|自行车|单车)", core):
        hint = "场景重点：骑行像出游/远行/路上，带晚风与开阔感。"
    return f"用户当天的事件与感受：{core}\n{hint}\n请给一句诗句或一句原创歌词风格的句子。"


def _try_llm_poem_line(*, config, poem_cfg, anchor: str, summary_text: str) -> str:
    """
    不依赖联网搜索的兜底：用 LLM 直接给一句贴合场景的诗句。
    失败返回空字符串，不影响主流程。
    """
    try:
        api_key = getattr(poem_cfg, "api_key", None) or config.openai.api_key
        model = getattr(poem_cfg, "llm_model", None) or config.openai.model
        llm = OpenAIService(
            api_key=api_key,
            model=model,
            temperature=min(config.openai.temperature, 0.7),
            max_tokens=min(config.openai.max_tokens, 256),
            base_url=config.openai.base_url,
        )
        user_message = _build_poem_user_message(anchor, summary_text)
        out, err = llm.process_text_with_system_message(POEM_LLM_SYSTEM_MESSAGE, user_message)
        if err or not out:
            return ""
        line = _normalize_poem_line(out)
        return line if _is_good_poem_line(line) else ""
    except Exception as e:
        logger.info("poem llm fallback failed: %s", e)
        return ""


def _extract_json_object(text: str) -> Optional[Dict[str, Any]]:
    if not text:
        return None
    t = text.strip()
    # 去掉常见 code fence
    t = re.sub(r"^```(?:json)?\s*", "", t)
    t = re.sub(r"\s*```$", "", t)
    # 直接尝试
    try:
        obj = json.loads(t)
        return obj if isinstance(obj, dict) else None
    except Exception:
        pass
    # 尝试抓取第一个 {...}
    m = re.search(r"\{[\s\S]*\}", t)
    if not m:
        return None
    try:
        obj = json.loads(m.group(0))
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def _build_transcription(req: LimitedJournalRequest) -> str:
    parts = []
    for t in req.conversation_history:
        parts.append(f"问题：{t.question}\n回答：{t.answer}")
    return "\n\n".join(parts).strip()


def _build_content_anchor(req: LimitedJournalRequest) -> str:
    """
    从用户当日对话里抽取一个“内容锚点”，强制把图像语义绑回当天事件。
    这里不做复杂 NLP，直接取回答拼接后的前 N 个字符（去换行）作为主题提示即可。
    """
    raw = " ".join([(t.answer or "").strip() for t in req.conversation_history if (t.answer or "").strip()]).strip()
    raw = re.sub(r"\s+", " ", raw)
    raw = raw[:80]
    return raw


def _build_transport_constraints(transcription: str) -> str:
    """
    从用户对话里提取“交通工具/场景硬约束”，避免图像模型把自行车画成电动车/摩托车。
    """
    t = re.sub(r"\s+", " ", (transcription or "")).strip()
    if not t:
        return ""

    has_bicycle = bool(re.search(r"(自行车|单车|脚踏车|山地车|公路车)", t))
    has_ebike = bool(re.search(r"(电动车|电瓶车|摩托|机车|踏板车|小电驴)", t))

    if has_bicycle and not has_ebike:
        return "重要画面约束：交通工具必须是自行车（可见脚踏板与链条、细轮胎/车架），禁止出现电动车/电瓶车/摩托车/踏板车。"
    if has_bicycle and has_ebike:
        # 用户同时提到了两者时，更明确要求“自行车”优先
        return "重要画面约束：如果出现交通工具，请优先画自行车（可见脚踏板与链条），不要画电动车/摩托车。"
    if has_ebike and not has_bicycle:
        return "重要画面约束：交通工具是电动车/电瓶车风格（有电机/踏板），不要画自行车。"
    return ""


async def _submit_modelscope_image_task(
    *,
    api_key: str,
    base_url: str,
    model: str,
    prompt: str,
    size: str,
) -> Tuple[Optional[str], Optional[str]]:
    base = (base_url or "").rstrip("/") + "/"
    url = f"{base}v1/images/generations"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-ModelScope-Async-Mode": "true",
    }
    payload = {
        "model": model,
        "prompt": prompt,
        "size": size,
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(url, headers=headers, content=json.dumps(payload, ensure_ascii=False).encode("utf-8"))
            resp.raise_for_status()
            data = resp.json()
            task_id = data.get("task_id")
            if not task_id:
                return None, f"ModelScope 返回缺少 task_id: {data}"
            return str(task_id), None
    except Exception as e:
        return None, f"提交图片任务失败: {e}"


async def _get_modelscope_task(
    *,
    api_key: str,
    base_url: str,
    task_id: str,
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    base = (base_url or "").rstrip("/") + "/"
    url = f"{base}v1/tasks/{task_id}"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-ModelScope-Task-Type": "image_generation",
    }
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            return resp.json(), None
    except Exception as e:
        return None, f"查询图片任务失败: {e}"


@router.post("/limited", response_model=LimitedJournalResponse)
async def create_limited_journal(
    request: LimitedJournalRequest = Body(...),
    current_user: User = Depends(get_current_user),
):
    if not request.conversation_history:
        raise HTTPException(status_code=400, detail="conversation_history 不能为空")

    config = get_config()

    # 1) 先用现有 LLM 生成 summary_text + image_prompt（不改原来的视频表情识别代码）
    transcription = _build_transcription(request)
    llm = OpenAIService(
        api_key=config.openai.api_key,
        model=config.openai.model,
        temperature=min(config.openai.temperature, 0.7),
        max_tokens=min(config.openai.max_tokens, 1200),
        base_url=config.openai.base_url,
    )
    output, err = llm.process_text(LIMITED_JOURNAL_PROMPT, transcription)
    if err:
        raise HTTPException(status_code=500, detail=f"生成限定日记文案失败: {err}")

    obj = _extract_json_object(output or "")
    summary_text = (obj or {}).get("summary_text") if isinstance(obj, dict) else None
    image_prompt = (obj or {}).get("image_prompt") if isinstance(obj, dict) else None
    summary_text = (str(summary_text).strip() if summary_text else "").strip()
    image_prompt = (str(image_prompt).strip() if image_prompt else "").strip()

    if not summary_text:
        summary_text = "你今天经历了很多，也值得被温柔照顾。"
    if not image_prompt:
        image_prompt = "竖版手账卡片，治愈梦幻绘画插画风，轻水晶质感与柔光通透，金色渐变点缀，瓶中嫩芽与星尘，简洁高级，无文字无水印，非摄影不写实"

    # 强制风格后缀：避免模型跑成“摄影写实”
    style_suffix = "，治愈梦幻绘画插画风，轻水晶质感，柔光通透，非摄影不写实，无文字无水印无logo"
    if style_suffix not in image_prompt:
        image_prompt = (image_prompt + style_suffix).strip()

    # 强制内容锚点：避免生成“和当天无关的通用卡片”
    anchor = _build_content_anchor(request)
    if anchor:
        transport_constraints = _build_transport_constraints(transcription)
        image_prompt = (
            f"主题锚点（来自用户当天对话）：{anchor}。"
            "请把锚点内容转化为画面符号元素，确保与当天事件强相关（不要画通用图）。"
            + (transport_constraints if transport_constraints else "")
            + image_prompt
        )

    # 2) 联网搜索一句诗（今日一句）：失败不影响主流程
    poem_text = ""
    try:
        poem_cfg = getattr(config, "poem_search", None)
        poem_text, poem_err, poem_query = await search_poem_line(cfg=poem_cfg, anchor=anchor, summary_text=summary_text)
        if poem_err:
            logger.info("poem_search skipped/failed: %s (query=%s)", poem_err, poem_query)
    except Exception as e:
        logger.warning("poem_search error: %s", e)

    # 兜底：若未配置联网搜索/没搜到结果，用 LLM 给一句（尽量贴合场景）
    if not poem_text:
        poem_cfg = getattr(config, "poem_search", None)
        poem_text = _try_llm_poem_line(config=config, poem_cfg=poem_cfg, anchor=anchor, summary_text=summary_text)

    # 3) 提交 ModelScope 文生图任务（真实出图）
    modelscope_cfg = getattr(config, "modelscope_image", None)
    api_key = getattr(modelscope_cfg, "api_key", None) or config.openai.api_key
    base_url = getattr(modelscope_cfg, "base_url", None) or "https://api-inference.modelscope.cn/"
    model = getattr(modelscope_cfg, "model", None) or "Qwen/Qwen-Image"
    size = getattr(modelscope_cfg, "size", None) or "1024x1536"

    task_id, submit_err = await _submit_modelscope_image_task(
        api_key=api_key,
        base_url=base_url,
        model=model,
        prompt=image_prompt,
        size=size,
    )
    if submit_err or not task_id:
        raise HTTPException(status_code=500, detail=submit_err or "提交图片任务失败")

    return LimitedJournalResponse(
        success=True,
        message="限定日记已创建",
        data={
            "poem_text": poem_text,
            "summary_text": summary_text,
            "image_prompt": image_prompt,
            "task_id": task_id,
            "task_status": "PENDING",
        },
    )


@router.get("/limited/task/{task_id}", response_model=LimitedJournalTaskResponse)
async def get_limited_journal_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
):
    config = get_config()
    modelscope_cfg = getattr(config, "modelscope_image", None)
    api_key = getattr(modelscope_cfg, "api_key", None) or config.openai.api_key
    base_url = getattr(modelscope_cfg, "base_url", None) or "https://api-inference.modelscope.cn/"

    data, err = await _get_modelscope_task(api_key=api_key, base_url=base_url, task_id=task_id)
    if err or not isinstance(data, dict):
        raise HTTPException(status_code=500, detail=err or "查询图片任务失败")

    status = str(data.get("task_status") or "")
    image_url = None
    if status == "SUCCEED":
        output_images = data.get("output_images") or []
        if isinstance(output_images, list) and output_images:
            image_url = output_images[0]

    return LimitedJournalTaskResponse(
        success=True,
        message="ok",
        data={
            "task_id": task_id,
            "task_status": status,
            "image_url": image_url,
        },
    )

