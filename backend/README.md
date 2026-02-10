# Alcheme Backend

## 技术说明

- **LLM 层**：已切换为 LangChain（`langchain-openai` + `ChatOpenAI`），统一通过 `config.openai`（含 DeepSeek 兼容 base_url）调用。引导问题、建议生成、记忆摘要等均使用 `ChatPromptTemplate` + `invoke`。
- **语音转写**：仍使用 DashScope API（`speech_to_text.py`），未使用 LangChain。

## 运行

```bash
uv sync
uv run main.py
```

配置见 `config.example.yml`，复制为 `config.yml` 并填写密钥等。
