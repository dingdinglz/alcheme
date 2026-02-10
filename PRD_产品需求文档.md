# Alcheme 产品需求文档 (PRD)

## 一、产品概述

### 1.1 产品定位
Alcheme 是一个基于 AI 的情绪健康练习工具，通过视频录制、AI 引导对话、情绪分析等功能，帮助用户系统化地觉察和改善情绪。

### 1.2 核心价值
- **三层递进式情绪引导**：从事件探索 → 感受细化 → 情绪认知
- **多模态情绪分析**：视频情绪识别 + 语音情绪识别 + 文字情绪分析
- **个性化建议生成**：基于用户情绪状态，提供可执行的生活建议

### 1.3 技术实现说明
- **LLM 层**：后端文本生成（引导问题、建议生成、记忆摘要）已统一使用 **LangChain**（`langchain-openai` 的 `ChatOpenAI` + `ChatPromptTemplate`），便于后续扩展 RAG、Agent 或切换模型。语音转写仍使用 DashScope API，未使用 LangChain。

---

## 二、核心功能模块

### 2.1 用户认证模块

#### 功能描述
用户注册、登录、个人信息管理

#### 输入输出
- **注册**
  - Input: `phone` (手机号), `password` (密码)
  - Output: 用户ID、JWT Token

- **登录**
  - Input: `phone`, `password`
  - Output: JWT Token、用户基本信息

- **用户信息**
  - Input: JWT Token
  - Output: `user_id`, `phone`, `nickname`, `memory` (用户画像)

---

### 2.2 引导问题生成模块

#### 功能描述
生成三层递进式引导问题，帮助用户深度觉察情绪

#### 2.2.1 初始问题生成（第一层）

**API 端点**: `POST /api/v1/guide/initial`

**输入 (Input)**:
```json
{
  "weather": "晴天"  // 可选，天气信息
}
```

**内部处理流程**:
1. 从数据库获取用户信息 (`current_user.memory` - 用户画像)
2. 构建环境信息：
   - 当前时间（小时、星期、时段：清晨/上午/中午/下午/晚上/深夜）
   - 天气信息（如果提供）
3. 调用 `GuideQuestionService.generate_initial_question()`

**服务层处理** (`backend/services/guide_question_service.py`):
- **Input**: 
  - `weather` (天气)
  - `user_profile` (用户画像，来自 `current_user.memory`)
- **Prompt 构建**:
  - System Message: 定义角色为"资深心理引导提问师"
  - User Message: 包含环境信息和用户画像
- **调用 OpenAI API**:
  - Model: `DeepSeek-V3.2` (从 `config.yml` 读取)
  - Temperature: `0.8`
  - Max Tokens: `150`
- **Output**: 第一层引导问题（字符串）

**输出 (Output)**:
```json
{
  "success": true,
  "message": "初始引导问题生成成功",
  "data": {
    "question": "今天的阳光有点温柔呀，它有没有让你想到什么让你印象深刻的事情？",
    "layer": 1,
    "description": "第一层：环境关联式情绪事件探索"
  }
}
```

#### 2.2.2 后续问题生成（第二层/第三层）

**API 端点**: `POST /api/v1/guide/follow-up`

**输入 (Input)**:
```json
{
  "previous_question": "今天的阳光有点温柔呀...",
  "user_response": "我想到了今天早上...",  // 用户的视频转录文字
  "question_layer": 1,  // 当前层级 (1=第一层已回答, 2=第二层已回答)
  "conversation_history": [  // 可选
    {"question": "...", "answer": "..."}
  ]
}
```

**内部处理流程**:
1. 验证 `question_layer` (必须在 1-3 之间)
2. 确定下一层 (`next_layer = question_layer + 1`)
3. 调用 `GuideQuestionService.generate_follow_up_question()`

**服务层处理** (`backend/services/guide_question_service.py`):
- **Input**: 
  - `previous_question` (上一个问题)
  - `user_response` (用户回答的转录文字)
  - `question_layer` (当前层级)
  - `conversation_history` (可选，对话历史)
- **Prompt 构建**:
  - 根据 `next_layer` 选择不同的 System Message:
    - Layer 2: "情绪体验细化描绘" - 引导用户描述心理与生理感受
    - Layer 3: "情绪认知与分类" - 引导用户为情绪找到定位或类别
  - User Message: 包含上一个问题和用户回答
- **调用 OpenAI API**:
  - Model: `DeepSeek-V3.2`
  - Temperature: `0.8`
  - Max Tokens: `200`
- **Output**: 下一层引导问题（字符串），如果 `question_layer >= 3` 则返回 `None`

**输出 (Output)**:
```json
{
  "success": true,
  "message": "第2层引导问题生成成功",
  "data": {
    "question": "当那件事情发生时，你的心、身体或者脑海里分别出现了什么反应呢？",
    "layer": 2,
    "description": "第二层：情绪体验细化描绘"
  }
}
```

**如果已完成第三层**:
```json
{
  "success": true,
  "message": "三层对话已完成",
  "data": {
    "question": null,
    "layer": null,
    "finished": true,
    "description": "对话已完成，模型已在第三层提问后停止"
  }
}
```

---

### 2.3 视频转录模块

#### 功能描述
接收用户上传的视频，提取音频，转录音频为文字，并提取语音情绪

**API 端点**: `POST /api/v1/video/transcribe`

**输入 (Input)**:
- `video`: 视频文件 (multipart/form-data)
- `prompt_type`: 提示词类型 (可选，当前未使用)

**内部处理流程**:

1. **视频文件验证和保存**
   - 验证文件格式 (支持: mp4, avi, mov, mkv, flv, wmv)
   - 验证文件大小 (最大 1GB)
   - 保存到临时目录 (`./temp/`)，文件名使用 UUID

2. **提取音频**
   - 调用 `VideoService.extract_audio()`
   - **Input**: 视频文件路径
   - **处理**: 使用 `moviepy.VideoFileClip` 提取音频轨道
   - **Output**: WAV 格式音频文件路径 (`pcm_s16le` 编码)

3. **音频转文字**
   - 调用 `SpeechToTextService.transcribe_audio()`
   - **Input**: 音频文件路径
   - **处理**:
     - 读取音频文件，转换为 base64
     - 构建 data URI: `data:{mime_type};base64,{base64_str}`
     - 调用 DashScope API (`dashscope.MultiModalConversation.call`)
     - Model: `qwen3-asr-flash`
     - API: `https://dashscope.aliyuncs.com/api/v1`
   - **Output**: 
     - `transcription` (转录文字)
     - `emotion` (语音情绪标签，从 `response.output.choices[0].message.annotations` 提取)

**输出 (Output)**:
```json
{
  "success": true,
  "message": "处理成功",
  "data": {
    "transcription": "我想到了今天早上...",
    "emotion": "neutral"  // 从 DashScope API 的 annotations 中提取
  }
}
```

**文件清理**:
- 处理完成后自动删除临时视频文件和音频文件

---

### 2.4 视频情绪分析模块

#### 功能描述
使用 YOLO 模型分析视频中的人脸情绪

**API 端点**: `POST /api/v1/video/emotion`

**输入 (Input)**:
- `video`: 视频文件 (multipart/form-data)

**内部处理流程**:
1. 验证和保存视频文件（同转录模块）
2. 调用 `VideoService.analyze_video_emotion()`
   - **Input**: 视频文件路径
   - **处理**:
     - 加载 YOLO 模型：
       - 人脸检测模型: `yolo11n-seg.pt`
       - 情绪识别模型A: `modelA_yolo11s_96.pt`
       - 情绪识别模型B: `modelB_yolo11s_128.pt`
     - 逐帧处理视频（每 20 帧处理一次）
     - 使用集成模型预测情绪（两个模型结果取平均）
     - 情绪标签: `['angry', 'disgust', 'fear', 'happy', 'neutral', 'sad', 'surprise']`
   - **Output**: 情绪统计信息

**输出 (Output)**:
```json
{
  "success": true,
  "message": "处理成功",
  "data": {
    "emotion_stats": {
      "overall_emotions": {
        "happy": 15,
        "neutral": 8,
        "sad": 2
      },
      "total_detections": 25
    },
    "video_name": "xxx.mp4",
    "total_frames": 600,
    "fps": 30,
    "duration": 20.0,
    "processed_frames": 30
  }
}
```

---

### 2.5 建议生成模块

#### 功能描述
基于用户的文字内容和情绪标签，生成个性化生活建议和视频关键词

**API 端点**: `POST /api/v1/suggestion/generate`

**输入 (Input)**:
```json
{
  "transcription": "我想到了今天早上...",  // 用户的视频转录文字
  "emotion_tags": ["焦虑", "失落"]  // 可选，情感标签列表
}
```

**内部处理流程**:
1. 调用 `SuggestionService.generate_suggestion()`
   - **Input**: 
     - `transcription` (转录文字)
     - `emotion_tags` (情绪标签列表，可选)
   - **Prompt 构建**:
     - 使用 `SUGGESTION_PROMPT` (从 `backend/prompts.py` 读取)
     - 替换 `{transcription}` 占位符
     - 如果有 `emotion_tags`，添加到 prompt 中
   - **调用 OpenAI API**:
     - Model: `DeepSeek-V3.2`
     - Temperature: `0.7`
     - Messages: `[{"role": "user", "content": prompt}]`
   - **输出解析**:
     - 使用 `_parse_suggestion_output()` 解析模型输出
     - 提取三个部分：
       - `main_content`: 共情回应（主要内容）
       - `actionable_suggestions`: 可尝试的小事列表（从 "### 🪞可尝试的小事" 部分提取）
       - `video_keywords`: 推荐视频关键词列表（从 "### 🎬推荐视频关键词" 部分提取）

**输出 (Output)**:
```json
{
  "success": true,
  "message": "建议生成成功",
  "data": {
    "main_content": "我理解你现在的感受...",
    "actionable_suggestions": [
      "1. 尝试深呼吸练习（帮助缓解焦虑，让身体放松）",
      "2. 写下你的感受（通过文字表达，帮助梳理情绪）"
    ],
    "video_keywords": [
      "情绪复盘技巧",
      "缓解焦虑冥想",
      "自我关怀练习",
      "情绪管理方法"
    ]
  }
}
```

---

## 三、数据流图

### 3.1 完整用户流程

```
用户注册/登录
    ↓
获取初始引导问题 (Layer 1)
    Input: weather, user_profile
    Output: question (第一层问题)
    ↓
用户录制视频回答
    ↓
视频转录
    Input: video file
    Process: 提取音频 → DashScope ASR
    Output: transcription, emotion (语音情绪)
    ↓
获取第二层问题 (Layer 2)
    Input: previous_question, user_response, question_layer=1
    Output: question (第二层问题)
    ↓
用户录制视频回答
    ↓
视频转录
    Output: transcription, emotion
    ↓
获取第三层问题 (Layer 3)
    Input: previous_question, user_response, question_layer=2
    Output: question (第三层问题)
    ↓
用户录制视频回答
    ↓
视频转录
    Output: transcription, emotion
    ↓
生成建议
    Input: transcription, emotion_tags
    Output: main_content, actionable_suggestions, video_keywords
```

### 3.2 数据依赖关系

```
用户画像 (user.memory)
    ↓
    ├─→ 初始问题生成 (结合环境信息)
    │
    └─→ 后续问题生成 (结合对话历史)

视频文件
    ↓
    ├─→ 音频提取 → ASR转录 → transcription + emotion
    │
    └─→ YOLO情绪分析 → emotion_stats

transcription + emotion_tags
    ↓
    └─→ 建议生成 → main_content + actionable_suggestions + video_keywords
```

---

## 四、技术架构

### 4.1 后端技术栈
- **框架**: FastAPI
- **数据库**: MySQL (SQLAlchemy ORM)
- **AI 服务**:
  - DeepSeek API (引导问题生成、建议生成)
  - 阿里云 DashScope (音频转文字)
  - YOLO 模型 (视频情绪识别，本地部署)

### 4.2 前端技术栈
- **框架**: React Native + Expo
- **状态管理**: Context API
- **路由**: Expo Router

### 4.3 配置管理
- **配置文件**: `backend/config.yml`
- **关键配置项**:
  - OpenAI (DeepSeek): `api_key`, `model`, `base_url`, `temperature`, `max_tokens`
  - DashScope: `api_key`, `base_url`, `model`, `enable_itn`, `language`
  - 文件上传: `temp_dir`, `max_file_size`, `allowed_video_formats`

---

## 五、关键提示词 (Prompts)

### 5.1 引导问题生成 Prompt

**位置**: `backend/prompts.py` - `QUESTION_GENERATION_PROMPT`

**用途**: 定义三层引导问题的生成逻辑（当前未直接使用，逻辑在 `GuideQuestionService` 中实现）

### 5.2 建议生成 Prompt

**位置**: `backend/prompts.py` - `SUGGESTION_PROMPT`

**用途**: 生成个性化建议

**关键要素**:
- 角色设定: 资深心理咨询师与情绪引导师
- 输入: 事件陈述 (transcription) + 情绪标签 (emotion_tags)
- 输出格式:
  - 共情回应 (2句话)
  - 可尝试的小事 (1-2个，带说明)
  - 推荐视频关键词 (3-4个)

---

## 六、数据模型

### 6.1 用户模型 (`models/user.py`)
- `user_id`: 用户ID
- `phone`: 手机号
- `password`: 密码 (加密存储)
- `nickname`: 昵称
- `memory`: 用户画像 (JSON 字符串，存储历史对话摘要)
- `created_at`: 创建时间

### 6.2 记忆模型 (`models/schemas.py` - `UserMemoryItem`)
- `id`: 记忆ID
- `summary`: 记忆摘要 (AI 生成)
- `responses`: 前两轮用户回答
- `importance_label`: 第三轮回答，重要度标签
- `emotion_tags`: 情绪标签列表
- `occurred_at`: 事件发生时间
- `created_at`: 记录创建时间

---

## 七、错误处理

### 7.1 常见错误场景
1. **视频上传失败**: 文件格式不支持、文件过大
2. **音频转文字失败**: DashScope API 调用失败、网络超时
3. **AI 生成失败**: OpenAI API 调用失败、Token 超限
4. **情绪分析失败**: YOLO 模型加载失败、视频格式不支持

### 7.2 错误响应格式
```json
{
  "success": false,
  "message": "错误描述",
  "error": "详细错误信息"  // 可选
}
```

---

## 八、性能要求

### 8.1 响应时间
- 引导问题生成: < 3秒
- 视频转录: < 10秒 (取决于视频时长)
- 建议生成: < 5秒
- 视频情绪分析: < 30秒 (取决于视频时长)

### 8.2 并发支持
- 支持多用户同时使用
- 数据库连接池: 5个连接
- 临时文件自动清理

---

## 九、安全要求

### 9.1 认证授权
- JWT Token 认证
- Token 有效期: 7天
- 密码加密存储

### 9.2 数据隐私
- 视频文件仅存储在临时目录，处理完成后自动删除
- 用户数据加密传输 (HTTPS)
- 用户画像数据仅用于个性化问题生成

---

## 十、未来扩展

### 10.1 计划功能
- 用户记忆管理 (已实现 API，前端待接入)
- 情绪趋势可视化
- 长期数据分析和报告
- 社交功能 (可选)

### 10.2 优化方向
- 视频压缩优化，降低带宽成本
- ASR 结果缓存，避免重复转录
- 批量处理优化，提高并发能力
