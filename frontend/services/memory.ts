import { ApiResponse, apiService } from './api';

export interface DailyConversationTurn {
  question: string;
  answer: string;
  layer: number;
  voice_emotion?: string | null;
  face_emotion?: Record<string, unknown> | null;
}

export interface DailySessionMemoryRequest {
  conversation_history: DailyConversationTurn[];
  mood_type?: string | null;
  occurred_at?: string | null; // ISO string
}

export interface DailySessionMemoryData {
  daily_summary: string;
  updated_memory: string;
  date: string;
}

class MemoryService {
  async createDailySessionMemory(
    conversationHistory: DailyConversationTurn[],
    token: string,
    moodType?: string | null,
    occurredAt?: string | null
  ): Promise<ApiResponse<DailySessionMemoryData>> {
    const body: DailySessionMemoryRequest = {
      conversation_history: conversationHistory,
    };
    if (moodType) body.mood_type = moodType;
    if (occurredAt) body.occurred_at = occurredAt;

    return apiService.post<ApiResponse<DailySessionMemoryData>>(
      '/api/v1/memory/daily',
      body,
      token
    );
  }
}

export const memoryService = new MemoryService();

