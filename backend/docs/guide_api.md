# 引导问题 API 文档

## 概述

引导问题模块提供三层递进式对话功能，帮助用户探索和识别情绪状态。

**基础路径**: `/api/v1/guide`

**认证方式**: 所有接口都需要在请求头中携带有效的JWT token

```
Authorization: Bearer <your_token>
```

---

## 接口列表

### 1. 获取初始引导问题

**接口描述**: 获取第一个引导问题

**请求方式**: `POST`

**请求路径**: `/api/v1/guide/initial`

#### 请求参数

**Headers**:
| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| Authorization | string | 是 | Bearer token格式的JWT令牌 |

**Body** (JSON):
| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| weather | string | 否 | 天气信息（如："晴天"、"多云"、"雨天"等） |

#### 请求示例

```bash
curl -X POST "http://localhost:8000/api/v1/guide/initial" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -H "Content-Type: application/json" \
  -d '{
    "weather": "晴天"
  }'
```

```json
{
  "weather": "晴天"
}
```

#### 响应参数

| 参数名 | 类型 | 说明 |
|--------|------|------|
| success | boolean | 请求是否成功 |
| message | string | 响应消息 |
| data | object | 返回数据对象 |
| data.question | string | 生成的引导问题 |
| data.layer | integer | 当前问题层级（1） |
| data.description | string | 层级描述 |

#### 响应示例

**成功响应** (200):
```json
{
  "success": true,
  "message": "初始引导问题生成成功",
  "data": {
    "question": "今天天气很好，你有什么特别的感受吗？",
    "layer": 1,
    "description": "第一层：环境关联式情绪事件探索"
  }
}
```

**错误响应** (401 未授权):
```json
{
  "success": false,
  "message": "认证失败",
  "error": "Invalid or expired token"
}
```

**错误响应** (500 服务器错误):
```json
{
  "success": false,
  "message": "生成初始引导问题失败: 详细错误信息"
}
```

---

### 2. 获取后续引导问题

**接口描述**: 用户回答完上一个问题后调用此接口，获取下一层引导问题（第二层或第三层）

**请求方式**: `POST`

**请求路径**: `/api/v1/guide/follow-up`

#### 请求参数

**Headers**:
| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| Authorization | string | 是 | Bearer token格式的JWT令牌 |

**Body** (JSON):
| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| previous_question | string | 是 | 上一个问题的内容 |
| user_response | string | 是 | 用户的视频转录文字回答 |
| question_layer | integer | 是 | 当前完成的问题层级（1/2/3） |

#### 请求示例

```bash
curl -X POST "http://localhost:8000/api/v1/guide/follow-up" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -H "Content-Type: application/json" \
  -d '{
    "previous_question": "今天天气很好，你有什么特别的感受吗？",
    "user_response": "我感觉有点焦虑，工作压力很大",
    "question_layer": 1
  }'
```

```json
{
  "previous_question": "今天天气很好，你有什么特别的感受吗？",
  "user_response": "我感觉有点焦虑，工作压力很大",
  "question_layer": 1
}
```

#### 响应参数

| 参数名 | 类型 | 说明 |
|--------|------|------|
| success | boolean | 请求是否成功 |
| message | string | 响应消息 |
| data | object | 返回数据对象 |
| data.question | string/null | 生成的引导问题（如果对话结束则为null） |
| data.layer | integer/null | 当前问题层级（2或3，如果对话结束则为null） |
| data.description | string | 层级描述 |
| data.finished | boolean | 对话是否已完成（仅在对话结束时存在） |

#### 响应示例

**成功响应 - 第二层问题** (200):
```json
{
  "success": true,
  "message": "第2层引导问题生成成功",
  "data": {
    "question": "能具体描述一下这种焦虑的感觉吗？比如身体上有什么变化？",
    "layer": 2,
    "description": "第二层：情绪体验细化描绘"
  }
}
```

**成功响应 - 第三层问题** (200):
```json
{
  "success": true,
  "message": "第3层引导问题生成成功",
  "data": {
    "question": "从你的描述来看，你觉得这种情绪更偏向于哪一类？",
    "layer": 3,
    "description": "第三层：情绪认知与分类"
  }
}
```

**成功响应 - 对话结束** (200):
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

**错误响应** (400 参数错误):
```json
{
  "detail": "question_layer 必须在1-3之间"
}
```

**错误响应** (401 未授权):
```json
{
  "success": false,
  "message": "认证失败",
  "error": "Invalid or expired token"
}
```

**错误响应** (500 服务器错误):
```json
{
  "success": false,
  "message": "生成后续引导问题失败: 详细错误信息"
}
```

---

## 使用流程

### 完整对话流程示例

#### 步骤1: 获取初始问题（第一层）

```
POST /api/v1/guide/initial
{
  "weather": "晴天"
}

响应:
{
  "success": true,
  "data": {
    "question": "今天天气很好，你有什么特别的感受吗？",
    "layer": 1
  }
}
```

#### 步骤2: 用户回答后获取第二层问题

```
POST /api/v1/guide/follow-up
{
  "previous_question": "今天天气很好，你有什么特别的感受吗？",
  "user_response": "我感觉有点焦虑，工作压力很大",
  "question_layer": 1,
  "conversation_history": [
    {
      "question": "今天天气很好，你有什么特别的感受吗？",
      "answer": "我感觉有点焦虑，工作压力很大"
    }
  ]
}

响应:
{
  "success": true,
  "data": {
    "question": "能具体描述一下这种焦虑的感觉吗？",
    "layer": 2
  }
}
```

#### 步骤3: 用户回答后获取第三层问题

```
POST /api/v1/guide/follow-up
{
  "previous_question": "能具体描述一下这种焦虑的感觉吗？",
  "user_response": "我感觉心跳加速，手心出汗，总是担心工作做不好",
  "question_layer": 2,
  "conversation_history": [
    {
      "question": "今天天气很好，你有什么特别的感受吗？",
      "answer": "我感觉有点焦虑，工作压力很大"
    },
    {
      "question": "能具体描述一下这种焦虑的感觉吗？",
      "answer": "我感觉心跳加速，手心出汗，总是担心工作做不好"
    }
  ]
}

响应:
{
  "success": true,
  "data": {
    "question": "从你的描述来看，你觉得这种情绪更偏向于哪一类？",
    "layer": 3
  }
}
```

#### 步骤4: 用户回答第三层问题后，对话结束

```
POST /api/v1/guide/follow-up
{
  "previous_question": "从你的描述来看，你觉得这种情绪更偏向于哪一类？",
  "user_response": "我觉得是焦虑和担忧",
  "question_layer": 3,
  "conversation_history": [...]
}

响应:
{
  "success": true,
  "message": "三层对话已完成",
  "data": {
    "question": null,
    "layer": null,
    "finished": true
  }
}
```

---

## 注意事项

1. **认证要求**: 所有接口都需要携带有效的JWT token，否则会返回401错误
2. **层级限制**: `question_layer` 参数必须在1-3之间，超出范围会返回400错误
3. **对话结束标识**: 当 `question_layer` 为3且用户已回答完第三层问题后，接口会返回 `finished: true` 标识对话结束
4. **对话历史**: 建议在每次调用 `/follow-up` 接口时传递完整的对话历史，以便AI生成更准确的后续问题
5. **用户画像**: 初始问题会根据用户的 `memory` 字段（用户画像）进行个性化生成

---

## 错误码说明

| HTTP状态码 | 说明 |
|-----------|------|
| 200 | 请求成功 |
| 400 | 参数错误（如 question_layer 超出范围） |
| 401 | 未授权（token无效或过期） |
| 500 | 服务器内部错误 |

---