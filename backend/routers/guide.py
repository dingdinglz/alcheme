"""引导问题路由"""
import logging
from fastapi import APIRouter, Depends, HTTPException, Body

from config import get_config
from services import GuideQuestionService
from models.schemas import (
    InitialQuestionRequest,
    FollowUpQuestionRequest,
    QuestionResponse
)
from models.user import User
from utils.dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/guide",
    tags=["引导问题"]
)


@router.post("/initial", response_model=QuestionResponse)
async def get_initial_question(
    request: InitialQuestionRequest = Body(...),
    current_user: User = Depends(get_current_user)
):
    """
    获取初始引导问题（第一层：环境关联式情绪事件探索）
    
    用户打开应用时调用此接口，获取第一个引导问题。
    
    需要在请求头中携带有效的JWT token：
    ```
    Authorization: Bearer <your_token>
    ```
    """
    try:
        config = get_config()
        
        # 创建引导问题服务
        guide_service = GuideQuestionService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=config.openai.temperature,
            base_url=config.openai.base_url
        )
        
        # 获取用户画像（从用户的 memory 字段）
        user_profile = current_user.memory if current_user.memory else None
        
        logger.info(f"用户 {current_user.phone} 请求初始引导问题")
        
        # 生成初始问题
        question, error = guide_service.generate_initial_question(
            weather=request.weather,
            user_profile=user_profile
        )
        
        if error:
            is_rate_limited = ("429" in error) or ("rate limit" in error.lower()) or ("限流" in error)
            raise HTTPException(status_code=429 if is_rate_limited else 500, detail=error)
        
        return QuestionResponse(
            success=True,
            message="初始引导问题生成成功",
            data={
                "question": question,
                "layer": 1,
                "description": "第一层：环境关联式情绪事件探索"
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"生成初始引导问题失败: {str(e)}", exc_info=True)
        msg = str(e)
        is_rate_limited = ("429" in msg) or ("rate limit" in msg.lower()) or ("限流" in msg)
        raise HTTPException(status_code=429 if is_rate_limited else 500, detail=f"生成初始引导问题失败: {msg}")


@router.post("/follow-up", response_model=QuestionResponse)
async def get_follow_up_question(
    request: FollowUpQuestionRequest = Body(...),
    current_user: User = Depends(get_current_user)
):
    """
    获取后续引导问题（第二层或第三层）
    
    用户回答完上一个问题后调用此接口，获取下一个引导问题。
    
    参数说明：
    - previous_question: 上一个问题内容
    - user_response: 用户的视频转录文字回答
    - question_layer: 当前完成的问题层级 (1表示完成第一层, 2表示完成第二层)
    - conversation_history: 对话历史（可选），格式: [{"question": "...", "answer": "..."}, ...]
    
    返回：
    - 如果 question_layer < 3，返回下一层问题
    - 如果 question_layer >= 3，返回 None（表示对话结束）
    
    需要在请求头中携带有效的JWT token：
    ```
    Authorization: Bearer <your_token>
    ```
    """
    try:
        config = get_config()
        
        # 验证 question_layer
        if request.question_layer < 1 or request.question_layer > 3:
            raise HTTPException(status_code=400, detail="question_layer 必须在1-3之间")
                
        # 创建引导问题服务
        guide_service = GuideQuestionService(
            api_key=config.openai.api_key,
            model=config.openai.model,
            temperature=config.openai.temperature,
            base_url=config.openai.base_url
        )
                
        logger.info(f"用户 {current_user.phone} 请求第 {request.question_layer + 1} 层引导问题")
        
        # 生成后续问题（传入本段面部与语音情绪，用于调整追问）
        question, error = guide_service.generate_follow_up_question(
            previous_question=request.previous_question,
            user_response=request.user_response,
            question_layer=request.question_layer,
            conversation_history=request.conversation_history,
            face_emotion=request.face_emotion,
            voice_emotion=request.voice_emotion,
        )
        
        if error:
            is_rate_limited = ("429" in error) or ("rate limit" in error.lower()) or ("限流" in error)
            raise HTTPException(status_code=429 if is_rate_limited else 500, detail=error)
        
        # 如果已经是第三层，返回对话结束标识
        if question is None and request.question_layer >= 3:
            return QuestionResponse(
                success=True,
                message="三层对话已完成",
                data={
                    "question": None,
                    "layer": None,
                    "finished": True,
                    "description": "对话已完成，模型已在第三层提问后停止"
                }
            )
        
        # 确定层级描述
        next_layer = request.question_layer + 1
        layer_descriptions = {
            2: "第二层：情绪体验细化描绘",
            3: "第三层：情绪认知与分类"
        }
        
        return QuestionResponse(
            success=True,
            message=f"第{next_layer}层引导问题生成成功",
            data={
                "question": question,
                "layer": next_layer,
                "description": layer_descriptions.get(next_layer, "")
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"生成后续引导问题失败: {str(e)}", exc_info=True)
        msg = str(e)
        is_rate_limited = ("429" in msg) or ("rate limit" in msg.lower()) or ("限流" in msg)
        raise HTTPException(status_code=429 if is_rate_limited else 500, detail=f"生成后续引导问题失败: {msg}")

