"""本地测试情绪总结与心理反馈功能的脚本。

不依赖启动 FastAPI 服务器，直接调用 EmotionSummaryService，
并复用 routers.emotion_summary 中的历史记忆拼接逻辑。
"""

import json
from pathlib import Path

from config import get_config
from services.emotion_summary_service import EmotionSummaryService
from routers.emotion_summary import _build_history_text  # 复用正式逻辑


def build_test_input(user_id: int, history_limit: int, text: str) -> str:
    """构造送入 EMOTION_SUMMARY_PROMPT 的 transcription 文本。"""
    base_dir = Path(__file__).resolve().parent
    memory_dir = base_dir / "memory"
    file_path = memory_dir / f"user_{user_id}.json"

    history_text = ""
    if file_path.exists():
        data = json.loads(file_path.read_text(encoding="utf-8"))
        history_text = _build_history_text(data, history_limit)

    parts: list[str] = []
    parts.append("当日情绪文本：")
    parts.append(text.strip())

    if history_text:
        parts.append("")
        parts.append("历史对话记忆：")
        parts.append(history_text)

    return "\n".join(parts)


def main() -> None:
    # 1. 配置测试参数（可根据需要手动修改）
    user_id = 999  # 使用示例用户 999，如果你有自己的用户记忆，可以改成对应的 ID
    history_limit = 5
    today_text = "今天虽然有点累，但和大家一起做项目、解决问题的过程让我觉得很充实也很开心。"

    # 2. 构造输入文本
    combined_text = build_test_input(user_id=user_id, history_limit=history_limit, text=today_text)

    # 3. 初始化 EmotionSummaryService
    config = get_config()
    service = EmotionSummaryService(
        api_key=config.openai.api_key,
        model=config.openai.model,
        temperature=config.openai.temperature,
        base_url=config.openai.base_url,
    )

    # 4. 调用生成函数
    result, error = service.generate_summary_and_feedback(transcription=combined_text)

    if error:
        print("调用失败：", error)
        return

    # 5. 打印结果
    print("=== 今日心情总结 ===")
    print(result.get("summary", "(无)"))
    print("\n=== 心理反馈 ===")
    print(result.get("feedback", "(无)"))
    print("\n=== 原始输出（调试用） ===")
    print(result.get("raw_output", "(无)"))


if __name__ == "__main__":
    main()
