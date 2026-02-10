import Constants from 'expo-constants';
import { Platform } from 'react-native';

// 网页预览时固定连本机后端；Native 用 app.config 或内网 IP
const configured = Constants.expoConfig?.extra?.apiBaseUrl || 'http://192.168.2.126:8000';
const isWeb = Platform.OS === 'web';
const API_BASE_URL = isWeb ? 'http://127.0.0.1:8000' : configured;

export interface ApiResponse<T> {
    success: boolean;
    message: string;
    data: T;
}

export interface ApiError {
    detail: string;
}

class ApiService {
    private baseUrl: string;

    constructor(baseUrl: string) {
        this.baseUrl = baseUrl;
        console.log("初始化到：" + this.baseUrl)
    }

    private async request<T>(
        endpoint: string,
        options: RequestInit = {}
    ): Promise<T> {
        const url = `${this.baseUrl}${endpoint}`;

        const defaultHeaders: HeadersInit = {
            'Content-Type': 'application/json',
        };

        const config: RequestInit = {
            ...options,
            headers: {
                ...defaultHeaders,
                ...options.headers,
            },
        };

        try {
            const response = await fetch(url, config);
            const data = await response.json();

            if (!response.ok) {
                // 处理 API 错误响应
                const error = data as ApiError;
                throw new Error(error.detail || `HTTP error! status: ${response.status}`);
            }

            return data;
        } catch (error) {
            if (error instanceof Error) {
                // 登录等请求出现 "Failed to fetch" 多为后端未启动或地址不对
                const msg = error.message || '';
                if (msg === 'Failed to fetch' || msg.includes('Network request failed') || msg.includes('Load failed')) {
                    throw new Error(
                        `无法连接服务器（${this.baseUrl}）。请先在本机启动后端：打开终端运行 cd backend 再运行 uv run main.py，然后在浏览器访问 ${this.baseUrl}/health 确认返回正常。`
                    );
                }
                throw error;
            }
            throw new Error('网络请求失败，请检查网络连接');
        }
    }

    async get<T>(endpoint: string, token?: string): Promise<T> {
        const headers: HeadersInit = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        return this.request<T>(endpoint, {
            method: 'GET',
            headers,
        });
    }

    async post<T>(endpoint: string, body?: any, token?: string): Promise<T> {
        const headers: HeadersInit = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        return this.request<T>(endpoint, {
            method: 'POST',
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });
    }

    async put<T>(endpoint: string, body?: any, token?: string): Promise<T> {
        const headers: HeadersInit = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        return this.request<T>(endpoint, {
            method: 'PUT',
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });
    }

    async delete<T>(endpoint: string, token?: string): Promise<T> {
        const headers: HeadersInit = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        return this.request<T>(endpoint, {
            method: 'DELETE',
            headers,
        });
    }

    async uploadFile<T>(
        endpoint: string,
        file: { uri: string; type: string; name: string },
        fieldName: string = 'video',
        token?: string,
        timeout: number = 120000 // 默认120秒超时
    ): Promise<T> {
        const url = `${this.baseUrl}${endpoint}`;
        let uri = file.uri;
        if (Platform.OS === 'android' && uri.startsWith('file://') === false) {
            uri = uri.startsWith('/') ? `file://${uri}` : uri;
        }
        const safeName = file.name.endsWith('.mp4') ? file.name : `${file.name.replace(/\.[^.]+$/, '')}.mp4`;

        console.log('上传文件到:', url);
        console.log('文件 URI:', uri, 'name:', safeName);
        console.log(`⏱️ 设置超时时间: ${timeout / 1000}秒`);

        try {
            const formData = new FormData();
            formData.append(fieldName, {
                uri,
                type: file.type,
                name: safeName,
            } as unknown as Blob);

            const headers: Record<string, string> = {
                Accept: 'application/json',
            };
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            console.log('开始上传（fetch + FormData）...');

            // 创建超时Promise
            const timeoutPromise = new Promise<never>((_, reject) => {
                setTimeout(() => {
                    reject(new Error(`请求超时（${timeout / 1000}秒）。视频处理时间较长，请稍后重试或使用更短的视频。`));
                }, timeout);
            });

            // 创建fetch Promise
            const fetchPromise = fetch(url, {
                method: 'POST',
                headers,
                body: formData,
            });

            // 使用Promise.race实现超时
            const response = await Promise.race([fetchPromise, timeoutPromise]);

            const responseText = await response.text();
            console.log('上传响应状态:', response.status);

            if (response.status >= 200 && response.status < 300) {
                try {
                    return JSON.parse(responseText) as T;
                } catch (e) {
                    throw new Error('解析响应失败');
                }
            }
            let errorDetail = `上传失败: ${response.status}`;
            try {
                const errorData = JSON.parse(responseText) as { detail?: string };
                if (errorData.detail) errorDetail = errorData.detail;
            } catch (_) {}
            throw new Error(errorDetail);
        } catch (error) {
            console.error('上传出错:', error);
            if (error instanceof Error) {
                throw error;
            }
            throw new Error('网络请求失败，请检查网络连接');
        }
    }
}

export const apiService = new ApiService(API_BASE_URL);
