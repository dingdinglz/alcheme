import { ApiResponse, apiService } from './api';

export interface LimitedJournalTurn {
  question: string;
  answer: string;
  layer: number;
}

export interface CreateLimitedJournalRequest {
  conversation_history: LimitedJournalTurn[];
}

export interface CreateLimitedJournalData {
  poem_text?: string;
  summary_text: string;
  task_id: string;
  task_status: string;
  image_prompt?: string;
}

export interface LimitedJournalTaskData {
  task_id: string;
  task_status: string;
  image_url?: string | null;
}

class JournalService {
  async createLimitedJournal(
    conversationHistory: LimitedJournalTurn[],
    token: string
  ): Promise<ApiResponse<CreateLimitedJournalData>> {
    const body: CreateLimitedJournalRequest = {
      conversation_history: conversationHistory,
    };

    return apiService.post<ApiResponse<CreateLimitedJournalData>>(
      '/api/v1/journal/limited',
      body,
      token
    );
  }

  async getLimitedJournalTask(
    taskId: string,
    token: string
  ): Promise<ApiResponse<LimitedJournalTaskData>> {
    return apiService.get<ApiResponse<LimitedJournalTaskData>>(
      `/api/v1/journal/limited/task/${encodeURIComponent(taskId)}`,
      token
    );
  }
}

export const journalService = new JournalService();

