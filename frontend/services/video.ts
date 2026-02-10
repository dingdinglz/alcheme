import { ApiResponse, apiService } from './api';

// 引导问题相关接口
export interface InitialQuestionResponse {
    question: string;
    layer: number;
    description: string;
}

export interface FollowUpQuestionResponse {
    question: string | null;
    layer: number | null;
    description: string;
    finished?: boolean;
}

// 视频转录响应
export interface TranscriptionResponse {
    transcription: string;
    emotion: string;
}

// 一次上传处理结果（转录 + 语音情绪 + 面部情绪）
export interface ProcessVideoResponse {
    transcription: string;
    voice_emotion: string;
    face_emotion: {
        overall_emotions?: Record<string, number>;
        total_detections?: number;
        [key: string]: unknown;
    } | null;
}

// 视频情绪分析响应
export interface EmotionAnalysisResponse {
    emotion_stats: {
        angry: number;
        disgust: number;
        fear: number;
        happy: number;
        sad: number;
        surprise: number;
        neutral: number;
    };
}

class VideoService {
    /**
     * 获取初始引导问题（第一层）
     */
    async getInitialQuestion(weather: string, token: string): Promise<ApiResponse<InitialQuestionResponse>> {
        return apiService.post<ApiResponse<InitialQuestionResponse>>(
            '/api/v1/guide/initial',
            { weather },
            token
        );
    }

    /**
     * 获取后续引导问题（第二层或第三层）
     * @param faceEmotion 本段视频面部情绪统计（emotion_stats），用于生成更贴合的追问
     * @param voiceEmotion 本段语音情绪标签，用于生成更贴合的追问
     */
    async getFollowUpQuestion(
        previousQuestion: string,
        userResponse: string,
        questionLayer: number,
        token: string,
        faceEmotion?: { overall_emotions?: Record<string, number>; [key: string]: unknown } | null,
        voiceEmotion?: string | null
    ): Promise<ApiResponse<FollowUpQuestionResponse>> {
        const body: Record<string, unknown> = {
            previous_question: previousQuestion,
            user_response: userResponse,
            question_layer: questionLayer,
        };
        if (faceEmotion != null) body.face_emotion = faceEmotion;
        if (voiceEmotion != null && voiceEmotion !== '') body.voice_emotion = voiceEmotion;
        return apiService.post<ApiResponse<FollowUpQuestionResponse>>(
            '/api/v1/guide/follow-up',
            body,
            token
        );
    }

    /**
     * 上传视频并转录为文字，返回转录文本和语音情绪
     * 注意：视频转录包含多个步骤（上传、提取音频、转录），可能需要较长时间
     */
    async transcribeVideo(videoUri: string, token: string): Promise<ApiResponse<TranscriptionResponse>> {
        const file = {
            uri: videoUri,
            type: 'video/mp4',
            name: `recording_${Date.now()}.mp4`,
        };

        // 视频转录设置180秒超时（包含上传、音频提取、转录等步骤）
        return apiService.uploadFile<ApiResponse<TranscriptionResponse>>(
            '/api/v1/video/transcribe',
            file,
            'video',
            token,
            180000 // 3分钟超时
        );
    }

    /**
     * 一次上传：转录 + 面部情绪（推荐）
     */
    async processVideo(videoUri: string, token: string): Promise<ApiResponse<ProcessVideoResponse>> {
        const file = {
            uri: videoUri,
            type: 'video/mp4',
            name: `recording_${Date.now()}.mp4`,
        };
        return apiService.uploadFile<ApiResponse<ProcessVideoResponse>>(
            '/api/v1/video/process',
            file,
            'video',
            token,
            180000 // 3分钟超时
        );
    }

    /**
     * 上传视频并分析面部情绪
     */
    async analyzeVideoEmotion(videoUri: string, token: string): Promise<ApiResponse<EmotionAnalysisResponse>> {
        const file = {
            uri: videoUri,
            type: 'video/mp4',
            name: `recording_${Date.now()}.mp4`,
        };

        return apiService.uploadFile<ApiResponse<EmotionAnalysisResponse>>(
            '/api/v1/video/emotion',
            file,
            'video',
            token
        );
    }
}

export const videoService = new VideoService();
