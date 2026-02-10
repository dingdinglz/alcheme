import { ApiResponse, apiService } from './api';

// 用户数据类型定义
export interface User {
    user_id: number;
    phone: string;
    nickname: string;
    memory?: string | null;
    has_onboarded?: boolean;
    has_seen_guide?: boolean;
    created_at?: string | null;
}

// 注册请求参数
export interface RegisterRequest {
    phone: string;
    password: string;
}

// 注册响应数据
export interface RegisterResponse {
    user_id: number;
    phone: string;
    nickname: string;
}

// 登录请求参数
export interface LoginRequest {
    phone: string;
    password: string;
}

// 登录响应数据
export interface LoginResponse {
    access_token: string;
    token_type: string;
    user: {
        user_id: number;
        phone: string;
        nickname: string;
        has_onboarded?: boolean;
        has_seen_guide?: boolean;
    };
}

// 用户信息响应
export interface ProfileResponse {
    user_id: number;
    phone: string;
    nickname: string;
    memory?: string | null;
    has_onboarded?: boolean;
    has_seen_guide?: boolean;
    created_at?: string | null;
}

// 更新用户信息请求参数
export interface UpdateProfileRequest {
    nickname?: string;
    password?: string;
    memory?: string;
    has_onboarded?: boolean;
    has_seen_guide?: boolean;
}

// 更新用户信息响应
export interface UpdateProfileResponse {
    user_id: number;
    phone: string;
    nickname: string;
}

class AuthService {
    /**
     * 用户注册
     */
    async register(phone: string, password: string): Promise<ApiResponse<RegisterResponse>> {
        return apiService.post<ApiResponse<RegisterResponse>>('/api/v1/auth/register', {
            phone,
            password,
        });
    }

    /**
     * 用户登录
     */
    async login(phone: string, password: string): Promise<ApiResponse<LoginResponse>> {
        return apiService.post<ApiResponse<LoginResponse>>('/api/v1/auth/login', {
            phone,
            password,
        });
    }

    /**
     * 获取当前用户信息
     */
    async getProfile(token: string): Promise<ApiResponse<ProfileResponse>> {
        return apiService.get<ApiResponse<ProfileResponse>>('/api/v1/auth/profile', token);
    }

    /**
     * 更新当前用户信息
     */
    async updateProfile(
        token: string,
        data: UpdateProfileRequest
    ): Promise<ApiResponse<UpdateProfileResponse>> {
        return apiService.put<ApiResponse<UpdateProfileResponse>>('/api/v1/auth/profile', data, token);
    }
}

export const authService = new AuthService();
