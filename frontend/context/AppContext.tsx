import { authService, User } from '@/services/auth';
import { SuggestionResponse } from '@/services/suggestion';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

export interface MoodRecord {
    date: string; // YYYY-MM-DD
    moodType: 'good' | 'mid' | 'bad';
    suggestion: SuggestionResponse;
}

type AppContextType = {
    isLoggedIn: boolean;
    /** 已从服务端拉取过档案/21天状态，避免未同步时闪一下档案页 */
    profileSynced: boolean;
    hasOnboarded: boolean;
    hasDailySession: boolean;
    hasSeenGuide: boolean;
    user: User | null;
    token: string | null;
    isLoading: boolean;
    moodHistory: Record<string, MoodRecord>;
    login: (token: string, user: User) => Promise<void>;
    logout: () => Promise<void>;
    completeOnboarding: () => Promise<void>;
    completeDailySession: () => void;
    resetDailySession: () => void;
    markGuideSeen: () => Promise<void>;
    loadUserProfile: () => Promise<void>;
    saveMoodRecord: (record: MoodRecord) => Promise<void>;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

const TOKEN_KEY = '@alcheme:token';
const USER_KEY = '@alcheme:user';
const MOOD_HISTORY_KEY = '@alcheme:mood_history';
const ONBOARDED_KEY = '@alcheme:has_onboarded';
const DAILY_SESSION_KEY = '@alcheme:has_daily_session';
const SEEN_GUIDE_KEY = '@alcheme:has_seen_guide';

export const AppProvider = ({ children }: { children: ReactNode }) => {
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [profileSynced, setProfileSynced] = useState(false);
    const [hasOnboarded, setHasOnboarded] = useState(false);
    const [hasDailySession, setHasDailySession] = useState(false);
    const [hasSeenGuide, setHasSeenGuide] = useState(false);
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [moodHistory, setMoodHistory] = useState<Record<string, MoodRecord>>({});

    // 应用启动时恢复登录状态
    useEffect(() => {
        restoreSession();
    }, []);

    const restoreSession = async () => {
        try {
            const savedToken = await AsyncStorage.getItem(TOKEN_KEY);
            const savedUser = await AsyncStorage.getItem(USER_KEY);
            const savedMoodHistory = await AsyncStorage.getItem(MOOD_HISTORY_KEY);
            const savedOnboarded = await AsyncStorage.getItem(ONBOARDED_KEY);
            const savedDailySession = await AsyncStorage.getItem(DAILY_SESSION_KEY);
            const savedSeenGuide = await AsyncStorage.getItem(SEEN_GUIDE_KEY);

            if (savedMoodHistory) {
                try {
                    setMoodHistory(JSON.parse(savedMoodHistory));
                } catch (e) {
                    console.error('Failed to parse mood history:', e);
                }
            }

            if (savedToken && savedUser) {
                setToken(savedToken);
                const parsedUser = JSON.parse(savedUser);
                setUser(parsedUser);
                setIsLoggedIn(true);
                setProfileSynced(false);
                if (savedDailySession === 'true') setHasDailySession(true);
                // 不从本地读档案/21天，等 getProfile 返回后再设，避免闪一下档案页
                try {
                    const response = await authService.getProfile(savedToken);
                    if (response.success) {
                        setUser(response.data);
                        await AsyncStorage.setItem(USER_KEY, JSON.stringify(response.data));
                        setHasOnboarded(!!response.data.has_onboarded);
                        setHasSeenGuide(!!response.data.has_seen_guide);
                        await AsyncStorage.setItem(ONBOARDED_KEY, response.data.has_onboarded ? 'true' : 'false');
                        await AsyncStorage.setItem(SEEN_GUIDE_KEY, response.data.has_seen_guide ? 'true' : 'false');
                    }
                } catch (error) {
                    console.log('Token expired, clearing session');
                    await clearSession();
                } finally {
                    setProfileSynced(true);
                }
            } else {
                setProfileSynced(true);
            }
        } catch (error) {
            console.error('Failed to restore session:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const login = async (newToken: string, newUser: User) => {
        try {
            setToken(newToken);
            setUser(newUser);
            setIsLoggedIn(true);
            const onboarded = newUser.has_onboarded === true;
            const seenGuide = newUser.has_seen_guide === true;
            setHasOnboarded(onboarded);
            setHasSeenGuide(seenGuide);
            setProfileSynced(true);

            await AsyncStorage.setItem(TOKEN_KEY, newToken);
            await AsyncStorage.setItem(USER_KEY, JSON.stringify(newUser));
            await AsyncStorage.setItem(ONBOARDED_KEY, onboarded ? 'true' : 'false');
            await AsyncStorage.setItem(SEEN_GUIDE_KEY, seenGuide ? 'true' : 'false');
        } catch (error) {
            console.error('Failed to save session:', error);
            throw error;
        }
    };

    const clearSession = async () => {
        setIsLoggedIn(false);
        setProfileSynced(false);
        setHasOnboarded(false);
        setHasDailySession(false);
        setHasSeenGuide(false);
        setUser(null);
        setToken(null);

        await AsyncStorage.removeItem(TOKEN_KEY);
        await AsyncStorage.removeItem(USER_KEY);
        await AsyncStorage.removeItem(ONBOARDED_KEY);
        await AsyncStorage.removeItem(DAILY_SESSION_KEY);
        await AsyncStorage.removeItem(SEEN_GUIDE_KEY);
    };

    const logout = async () => {
        await clearSession();
    };

    const loadUserProfile = async () => {
        if (!token) {
            throw new Error('No token available');
        }

        try {
            const response = await authService.getProfile(token);
            if (response.success) {
                setUser(response.data);
                await AsyncStorage.setItem(USER_KEY, JSON.stringify(response.data));
            }
        } catch (error) {
            console.error('Failed to load user profile:', error);
            // 如果是认证错误，清除会话
            if (error instanceof Error && error.message.includes('认证')) {
                await clearSession();
            }
            throw error;
        }
    };

    const saveMoodRecord = async (record: MoodRecord) => {
        try {
            const newHistory = { ...moodHistory, [record.date]: record };
            setMoodHistory(newHistory);
            await AsyncStorage.setItem(MOOD_HISTORY_KEY, JSON.stringify(newHistory));
        } catch (error) {
            console.error('Failed to save mood record:', error);
        }
    };

    const completeOnboarding = async () => {
        setHasOnboarded(true);
        try {
            await AsyncStorage.setItem(ONBOARDED_KEY, 'true');
            if (token) {
                await authService.updateProfile(token, { has_onboarded: true });
                const res = await authService.getProfile(token);
                if (res.success && res.data) setUser(res.data);
            }
        } catch (_) {}
    };
    const completeDailySession = async () => {
        setHasDailySession(true);
        try {
            await AsyncStorage.setItem(DAILY_SESSION_KEY, 'true');
        } catch (_) {}
    };
    const resetDailySession = () => setHasDailySession(false);

    const markGuideSeen = async () => {
        setHasSeenGuide(true);
        try {
            await AsyncStorage.setItem(SEEN_GUIDE_KEY, 'true');
            if (token) {
                await authService.updateProfile(token, { has_seen_guide: true });
                const res = await authService.getProfile(token);
                if (res.success && res.data) setUser(res.data);
            }
        } catch (_) {}
    };

    return (
        <AppContext.Provider
            value={{
                isLoggedIn,
                profileSynced,
                hasOnboarded,
                hasDailySession,
                hasSeenGuide,
                user,
                token,
                isLoading,
                moodHistory,
                login,
                logout,
                completeOnboarding,
                completeDailySession,
                resetDailySession,
                markGuideSeen,
                loadUserProfile,
                saveMoodRecord,
            }}
        >
            {children}
        </AppContext.Provider>
    );
};

export const useApp = () => {
    const context = useContext(AppContext);
    if (context === undefined) {
        throw new Error('useApp must be used within an AppProvider');
    }
    return context;
};
