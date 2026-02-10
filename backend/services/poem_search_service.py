"""联网搜索诗句（用于限定日记：今日一句）"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, Iterable, List, Optional, Tuple

import httpx

from config import PoemSearchConfig

logger = logging.getLogger(__name__)


def _get_by_dot_path(obj: Any, path: Optional[str]) -> Any:
    if not path:
        return obj
    cur = obj
    for part in [p for p in path.split(".") if p]:
        if isinstance(cur, dict):
            cur = cur.get(part)
            continue
        if isinstance(cur, list):
            if part.isdigit():
                idx = int(part)
                cur = cur[idx] if 0 <= idx < len(cur) else None
                continue
            return None
        return None
    return cur


def _extract_candidates_from_text(text: str) -> List[str]:
    """
    从任意搜索返回文本里尽量抽取“像诗句的一句话”候选。
    说明：不同搜索 API 返回结构差异很大，这里用一些启发式规则尽量稳健。
    """
    if not text:
        return []

    t = re.sub(r"\s+", " ", str(text)).strip()
    if not t:
        return []

    candidates: List[str] = []

    # 1) 优先抓引号内的句子
    for m in re.finditer(r"[“\"『《](.{6,60}?)[”\"』》]", t):
        candidates.append(m.group(1).strip())

    # 2) 再按常见标点断句
    for seg in re.split(r"[。！？；;]\s*", t):
        seg = seg.strip(" -—–·,，:：")
        if seg:
            candidates.append(seg)

    # 3) 去重保序
    seen = set()
    out: List[str] = []
    for c in candidates:
        c = c.strip()
        if not c or c in seen:
            continue
        seen.add(c)
        out.append(c)
    return out


def _is_poem_like(line: str) -> bool:
    if not line:
        return False

    s = line.strip()
    if len(s) < 6 or len(s) > 40:
        return False

    # 必须包含较多中文字符
    han = re.findall(r"[\u4e00-\u9fff]", s)
    if len(han) < 6:
        return False

    # 排除明显的网页/解释性内容
    bad = ["http", "www", "百度", "点击", "链接", "出处", "作者", "赏析", "译文", "注释", "拼音", "全诗", "原文"]
    if any(b in s for b in bad):
        return False

    return True


def _pick_best_line(texts: Iterable[str]) -> str:
    best = ""
    best_score = -1
    for t in texts:
        for cand in _extract_candidates_from_text(t):
            if not _is_poem_like(cand):
                continue
            # 简单打分：长度适中、含“景物/出行”词略加分
            score = 0
            score -= abs(len(cand) - 16)  # 越接近 16 越好
            if re.search(r"(风|月|夜|路|云|雨|星|灯|山|水|舟|桥|花|树|尘|远|行|归)", cand):
                score += 3
            if score > best_score:
                best_score = score
                best = cand
    return best.strip()


def _build_query(anchor: str, summary_text: str) -> str:
    """
    把“当天场景 + 感受”压缩成搜索 query（尽量少泄露原文，但要能搜到贴合语境的诗句）。
    """
    text = f"{anchor} {summary_text}".strip()

    tags: List[str] = []

    def hit(words: List[str]) -> bool:
        return any(w in text for w in words)

    # 场景锚点（按你举例：骑行应偏出游/远行）
    if hit(["骑行", "骑车", "自行车", "单车"]):
        tags += ["骑行", "出游", "远行", "路上", "晚风"]
    elif hit(["旅行", "出游", "远行", "出门"]):
        tags += ["出游", "远行", "路上", "天光"]
    elif hit(["散步", "走路", "步行"]):
        tags += ["散步", "黄昏", "街灯", "微风"]
    elif hit(["地铁", "公交", "通勤", "上班", "下班"]):
        tags += ["通勤", "人潮", "灯火", "归途"]
    elif hit(["雨", "下雨", "雨天"]):
        tags += ["雨天", "街灯", "湿润", "晚风"]
    elif hit(["海", "沙滩", "海边"]):
        tags += ["海边", "潮声", "远方"]
    else:
        # 通用兜底：给“场景+情绪”的可搜索标签
        tags += ["日常", "心情", "场景", "诗句"]

    # 情绪锚点（只加一些高频描述词，避免泄露细节）
    if hit(["焦虑", "紧张", "不安"]):
        tags += ["惆怅", "不安"]
    if hit(["开心", "快乐", "轻松"]):
        tags += ["轻快"]
    if hit(["难过", "悲伤", "委屈"]):
        tags += ["惆怅"]
    if hit(["愤怒", "生气", "烦躁"]):
        tags += ["郁结"]

    # 去重保序
    seen = set()
    tags2 = []
    for x in tags:
        if x in seen:
            continue
        seen.add(x)
        tags2.append(x)

    return " ".join(tags2 + ["诗句", "名句"])


async def search_poem_line(
    *,
    cfg: Optional[PoemSearchConfig],
    anchor: str,
    summary_text: str,
) -> Tuple[str, Optional[str], str]:
    """
    返回 (poem_text, error_message, query)
    - poem_text: 为空表示没有搜到/未启用
    - error_message: 失败原因（仅用于日志/调试）
    - query: 实际使用的搜索 query（便于调试）
    """
    if not cfg or not getattr(cfg, "enabled", True):
        return "", None, ""
    if not cfg.base_url:
        return "", "poem_search.base_url 未配置", ""

    query = _build_query(anchor, summary_text)
    if not query:
        return "", "query 为空", ""

    method = (cfg.method or "GET").upper().strip()
    headers: Dict[str, str] = dict(cfg.extra_headers or {})

    params: Dict[str, Any] = {}
    json_body: Optional[Dict[str, Any]] = None

    if method == "GET":
        params[cfg.query_param or "q"] = query
    else:
        json_body = {cfg.query_param or "q": query}

    # 鉴权：header 或 query/body 参数
    if cfg.api_key:
        if cfg.api_key_header:
            headers[cfg.api_key_header] = f"{cfg.api_key_prefix or ''}{cfg.api_key}"
        elif cfg.api_key_param:
            if method == "GET":
                params[cfg.api_key_param] = cfg.api_key
            else:
                assert json_body is not None
                json_body[cfg.api_key_param] = cfg.api_key

    try:
        async with httpx.AsyncClient(timeout=cfg.timeout_seconds or 15.0) as client:
            if method == "GET":
                resp = await client.get(cfg.base_url, params=params, headers=headers)
            else:
                resp = await client.post(cfg.base_url, params=params, headers=headers, json=json_body)
            resp.raise_for_status()

            content_type = (resp.headers.get("content-type") or "").lower()
            if "application/json" in content_type:
                data = resp.json()
                items = _get_by_dot_path(data, cfg.items_path)

                text_fields = list(cfg.text_fields or [])
                texts: List[str] = []

                def collect_from_obj(o: Any) -> None:
                    if isinstance(o, str):
                        texts.append(o)
                        return
                    if isinstance(o, dict):
                        for k in text_fields:
                            v = o.get(k)
                            if isinstance(v, str) and v.strip():
                                texts.append(v.strip())

                if isinstance(items, list):
                    for it in items[:10]:
                        collect_from_obj(it)
                else:
                    collect_from_obj(data)

                poem = _pick_best_line(texts)
                if poem:
                    return poem, None, query
                return "", "未从 JSON 响应中提取到诗句候选", query

            # 非 JSON：当作纯文本
            poem = _pick_best_line([resp.text])
            if poem:
                return poem, None, query
            return "", "未从文本响应中提取到诗句候选", query
    except Exception as e:
        logger.warning("poem search failed: %s", e)
        return "", str(e), query

