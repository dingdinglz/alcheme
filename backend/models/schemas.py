"""数据模型定义"""
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


# ==================== 视频转录相关模型 ====================

class VideoTranscribeRequest(BaseModel):
    """视频转录请求模型"""
    prompt_type: str = Field(
        default="default",
        description="提示词类型: default/emotion/summary/keywords"
    )


class TranscriptionResponse(BaseModel):
    """转录响应模型"""
    success: bool = Field(description="是否成功")
    data: Optional[dict] = Field(default=None, description="返回数据")
    message: str = Field(default="", description="消息")


class TranscriptionData(BaseModel):
    """转录数据模型"""
    transcription: str = Field(description="原始转录文字")
    openai_result: str = Field(description="OpenAI处理后的结果")
    task_id: Optional[str] = Field(default=None, description="任务ID")


class ErrorResponse(BaseModel):
    """错误响应模型"""
    success: bool = Field(default=False, description="是否成功")
    message: str = Field(description="错误信息")
    error: Optional[str] = Field(default=None, description="详细错误")


# ==================== 用户认证相关模型 ====================

class RegisterRequest(BaseModel):
    """注册请求模型"""
    phone: str = Field(description="手机号，必须是11位数字")
    password: str = Field(min_length=6, description="密码，至少6位")


class LoginRequest(BaseModel):
    """登录请求模型"""
    phone: str = Field(description="手机号")
    password: str = Field(description="密码")


class UpdateProfileRequest(BaseModel):
    """更新用户信息请求模型"""
    nickname: Optional[str] = Field(default=None, description="昵称")
    password: Optional[str] = Field(default=None, min_length=6, description="新密码，至少6位")


class UserInfo(BaseModel):
    """用户信息模型"""
    user_id: int = Field(description="用户ID")
    phone: str = Field(description="手机号")
    nickname: str = Field(description="昵称")
    
    class Config:
        from_attributes = True


class UserInfoDetail(BaseModel):
    """用户详细信息模型"""
    user_id: int = Field(description="用户ID")
    phone: str = Field(description="手机号")
    nickname: str = Field(description="昵称")
    memory: Optional[str] = Field(default=None, description="对用户的记忆")
    created_at: datetime = Field(description="创建时间")
    
    class Config:
        from_attributes = True


class LoginResponse(BaseModel):
    """登录响应模型"""
    success: bool = Field(description="是否成功")
    message: str = Field(description="消息")
    data: dict = Field(description="返回数据")


class AuthResponse(BaseModel):
    """认证响应模型"""
    success: bool = Field(description="是否成功")
    message: str = Field(description="消息")
    data: Optional[dict] = Field(default=None, description="返回数据")


# ==================== 引导问题相关模型 ====================

class InitialQuestionRequest(BaseModel):
    """初始引导问题请求模型"""
    weather: Optional[str] = Field(default=None, description="天气信息")


class FollowUpQuestionRequest(BaseModel):
    """后续引导问题请求模型"""
    previous_question: str = Field(description="上一个问题")
    user_response: str = Field(description="用户的视频转录回答")
    question_layer: int = Field(description="当前问题层级 (1/2/3)")
    conversation_history: Optional[list] = Field(default=None, description="对话历史")


class QuestionResponse(BaseModel):
    """引导问题响应模型"""
    success: bool = Field(description="是否成功")
    message: str = Field(description="消息")
    data: Optional[dict] = Field(default=None, description="返回数据")


# ==================== 建议生成相关模型 ====================

class SuggestionRequest(BaseModel):
    """建议生成请求模型"""
    transcription: str = Field(description="用户的文字内容（视频转录）")
    emotion_tags: Optional[list] = Field(default=None, description="情感标签列表")


class SuggestionResponse(BaseModel):
    """
    建议生成响应模型
    
    data 字段包含：
    - main_content: 生成结果（主要内容）
    - actionable_suggestions: 可尝试的小事列表
    - video_keywords: 推荐视频关键词列表
    """
    success: bool = Field(description="是否成功")
    message: str = Field(description="消息")
    data: Optional[dict] = Field(default=None, description="返回数据")


class EmotionSummaryRequest(BaseModel):
    """情绪总结与反馈请求模型"""
    transcription: str = Field(description="用户的文字内容（当日情绪文本或转录）")
    history_limit: Optional[int] = Field(default=5, description="用于情绪分析的历史记忆条数上限")


class EmotionSummaryResponse(BaseModel):
    """
    情绪总结与反馈响应模型
    
    data 字段包含：
    - summary: 今日心情总结
    - feedback: 心理反馈
    - raw_output: 原始模型输出（可选，用于调试或展示完整文本）
    """
    success: bool = Field(description="是否成功")
    message: str = Field(description="消息")
    data: Optional[dict] = Field(default=None, description="返回数据")


class UserMemoryCreate(BaseModel):
    """创建用户记忆的请求模型"""
    responses: List[str] = Field(description="前两轮用户回答（事件描述 + 感受细化）")
    importance_label: str = Field(description="第三轮用户回答，作为重要度标签，例如：值得珍视的、让人难受的、平静的")
    emotion_tags: Optional[List[str]] = Field(default=None, description="情绪标签列表，例如 [\"happy\",\"neutral\"]")
    occurred_at: Optional[datetime] = Field(default=None, description="事件发生时间（可选，不填则使用记录创建时间）")


class UserMemoryItem(BaseModel):
    """单条用户记忆"""
    id: int = Field(description="记忆ID")
    summary: str = Field(description="记忆摘要（AI自动生成）")
    responses: List[str] = Field(description="前两轮用户回答")
    importance_label: str = Field(description="第三轮回答，重要度标签")
    emotion_tags: Optional[List[str]] = Field(default=None, description="情绪标签列表")
    occurred_at: Optional[datetime] = Field(default=None, description="事件发生时间")
    created_at: datetime = Field(description="记录创建时间")


class UserMemoryListResponse(BaseModel):
    """用户记忆列表响应"""
    success: bool = Field(description="是否成功")
    message: str = Field(description="消息")
    data: Optional[dict] = Field(default=None, description="返回数据（包含 items 列表）")
