import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { memoryService } from '@/services/memory';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, ScrollView, StyleSheet, TouchableOpacity, useColorScheme, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, Layout } from 'react-native-reanimated';

interface ConversationRecord {
    question: string;
    answer: string;
    layer: number;
    voiceEmotion: string;
    faceEmotion: {
        overall_emotions?: Record<string, number>;
        total_detections?: number;
        // 兼容旧结构：{ emotion_stats: { overall_emotions: ... } }
        emotion_stats?: {
            overall_emotions?: Record<string, number>;
            total_detections?: number;
        };
        [key: string]: unknown;
    } | null;
    faceEmotionMeta?: {
        total_frames?: number;
        fps?: number;
        duration?: number;
        processed_frames?: number;
        total_detections?: number;
        unique_emotions?: number;
        sample_every_n_frames?: number;
        confidence_threshold?: number;
        [key: string]: unknown;
    } | null;
}

const EMOTION_MAP: Record<string, string> = {
    angry: '愤怒',
    disgust: '厌恶',
    disgusted: '厌恶',
    fear: '恐惧',
    fearful: '恐惧',
    happy: '开心',
    neutral: '中性',
    sad: '悲伤',
    surprise: '惊讶',
    surprised: '惊讶'
};

const EMOTION_COLORS: Record<string, string> = {
    angry: '#FF4D4F',
    disgust: '#52C41A',
    disgusted: '#52C41A',
    fear: '#722ED1',
    fearful: '#722ED1',
    happy: '#FAAD14',
    neutral: '#8C8C8C',
    sad: '#1890FF',
    surprise: '#EB2F96',
    surprised: '#EB2F96'
};

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function VideoResultScreen() {
    const router = useRouter();
    const { token, loadUserProfile } = useApp();
    const params = useLocalSearchParams();
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = Colors[colorScheme ?? 'light'];
    const [generating] = useState(false);
    const dailyMemorySavedRef = useRef(false);

    let conversationHistory: ConversationRecord[] = [];
    try {
        if (params.history) {
            conversationHistory = JSON.parse(params.history as string);
        }
    } catch (e) {
        console.error('Failed to parse history:', e);
    }

    // 每次完成三轮会话后，把当日摘要写入后端 users.memory（长期记忆）
    useEffect(() => {
        if (!token) return;
        if (dailyMemorySavedRef.current) return;
        if (!conversationHistory || conversationHistory.length === 0) return;

        dailyMemorySavedRef.current = true;

        const turns = conversationHistory.map((r) => ({
            question: r.question,
            answer: r.answer,
            layer: r.layer,
            voice_emotion: r.voiceEmotion || null,
        }));

        (async () => {
            try {
                const res = await memoryService.createDailySessionMemory(turns, token);
                if (!res?.success) {
                    console.warn('createDailySessionMemory failed:', res);
                    return;
                }
                // 刷新一次 profile，把最新 memory 同步到前端缓存（失败也不影响主流程）
                try {
                    await loadUserProfile();
                } catch (_) {}
            } catch (e) {
                console.warn('createDailySessionMemory error:', e);
            }
        })();
    }, [token, params.history]);

    const handleGoToLimitedJournal = () => {
        // 进入“限定日记”页：沿用当前会话 history 作为输入
        router.push({
            pathname: '/limited-journal',
            params: { history: params.history as string },
        });
    };

    const calculateOverallMood = (history: ConversationRecord[]): 'good' | 'mid' | 'bad' => {
        let goodScore = 0;
        let midScore = 0;
        let badScore = 0;

        history.forEach(record => {
            // 统计面部情绪
            const stats =
                record.faceEmotion?.overall_emotions ||
                record.faceEmotion?.emotion_stats?.overall_emotions;
            if (stats) {
                goodScore += (stats.happy || 0) + (stats.surprise || 0);
                midScore += (stats.neutral || 0);
                badScore += (stats.angry || 0) + (stats.disgust || 0) + (stats.fear || 0) + (stats.sad || 0);
            }
        });

        // 找出最大值
        if (goodScore >= midScore && goodScore >= badScore) return 'good';
        if (badScore > goodScore && badScore > midScore) return 'bad';
        return 'mid';
    };

    // 已改为“限定日记”流程：建议生成入口移动到 /limited-journal 页面

    const getPercentage = (count: number, total: number) => {
        if (!total || total === 0) return 0;
        return Math.round((count / total) * 100);
    };

    return (
        <ThemedView style={styles.container}>
            {/* 顶部淡渐变背景 - 参考 auth.tsx */}
            <LinearGradient
                colors={['rgba(247, 187, 56, 0.15)', 'transparent']}
                style={styles.backgroundGradient}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
            />

            {/* 装饰性背景球体 - 参考 index.tsx */}
            <View style={styles.decorativeCircle1} />
            <View style={styles.decorativeCircle2} />

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.contentContainer}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View entering={FadeInDown.delay(100).duration(800).springify()} style={styles.header}>
                    <View style={styles.headerIconWrapper}>
                        <LinearGradient
                            colors={['rgba(247, 187, 56, 0.3)', 'rgba(247, 187, 56, 0.05)']}
                            style={styles.iconGradient}
                        >
                            <Ionicons name="analytics" size={32} color={theme.tint} />
                        </LinearGradient>
                    </View>
                    <ThemedText style={styles.headerTitle}>会话总结</ThemedText>
                    <ThemedText style={styles.headerSubtitle}>Insights from your conversation</ThemedText>
                </Animated.View>

                {conversationHistory.map((record, index) => (
                    <Animated.View
                        key={index}
                        entering={FadeInUp.delay(300 + index * 100).duration(800)}
                        layout={Layout.springify()}
                        style={[styles.conversationBlock, { backgroundColor: isDark ? 'rgba(30,30,32,0.8)' : 'rgba(255,255,255,0.9)' }]}
                    >
                        <View style={styles.layerBadge}>
                            <LinearGradient
                                colors={['#4A90E2', '#357ABD']}
                                style={StyleSheet.absoluteFill}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                            />
                            <ThemedText style={styles.layerText}>第 {record.layer} 层</ThemedText>
                        </View>

                        <View style={styles.conversationContent}>
                            <View style={styles.conversationItem}>
                                <ThemedText style={styles.conversationLabel}>问题</ThemedText>
                                <ThemedText style={styles.conversationText}>{record.question}</ThemedText>
                            </View>
                            <View style={styles.conversationItem}>
                                <ThemedText style={styles.conversationLabel}>回答</ThemedText>
                                <ThemedText style={styles.conversationText}>{record.answer}</ThemedText>
                            </View>
                        </View>

                        <View style={styles.analysisSection}>
                            <View style={styles.divider} />

                            <View style={styles.voiceSection}>
                                <ThemedText style={styles.sectionTitle}>语音情绪</ThemedText>
                                <View style={[styles.voiceTag, { backgroundColor: isDark ? '#3A3A3C' : '#F0F0F0' }]}>
                                    <Ionicons name="mic-outline" size={16} color={theme.icon} style={{ marginRight: 6 }} />
                                    <ThemedText style={styles.voiceText}>{EMOTION_MAP[record.voiceEmotion] || record.voiceEmotion}</ThemedText>
                                </View>
                            </View>

                            <View style={styles.faceSection}>
                                <ThemedText style={styles.sectionTitle}>面部情绪统计</ThemedText>
                                <View style={styles.emotionList}>
                                    {(() => {
                                        // 兼容两种结构：
                                        // 1) 新接口 /video/process: faceEmotion = { overall_emotions, total_detections }
                                        // 2) 旧接口 /video/emotion: faceEmotion = { emotion_stats: { overall_emotions, total_detections } }
                                        const overall =
                                            record.faceEmotion?.overall_emotions ||
                                            record.faceEmotion?.emotion_stats?.overall_emotions ||
                                            null;
                                        const total =
                                            record.faceEmotion?.total_detections ??
                                            record.faceEmotion?.emotion_stats?.total_detections ??
                                            0;

                                        const entries = overall ? Object.entries(overall) : [];
                                        if (!entries.length || !total) {
                                            return (
                                                <ThemedText style={styles.emptyEmotionText}>
                                                    暂无面部情绪数据（可能未检测到人脸/光线不足/未正对镜头）。
                                                </ThemedText>
                                            );
                                        }

                                        return entries
                                            .sort(([, a], [, b]) => (b as number) - (a as number)) // Sort by count desc
                                            .map(([emotion, count]) => {
                                                const percentage = getPercentage(count as number, total);

                                                return (
                                                    <View key={emotion} style={styles.emotionRow}>
                                                        <View style={styles.emotionLabelContainer}>
                                                            <ThemedText style={styles.emotionName}>
                                                                {EMOTION_MAP[emotion] || emotion}
                                                            </ThemedText>
                                                            <ThemedText style={styles.emotionPercent}>{percentage}%</ThemedText>
                                                        </View>
                                                        <View style={[styles.progressBarTrack, { backgroundColor: isDark ? '#3A3A3C' : '#E5E5EA' }]}>
                                                            <View
                                                                style={[
                                                                    styles.progressBarFill,
                                                                    {
                                                                        width: `${percentage}%`,
                                                                        backgroundColor: EMOTION_COLORS[emotion] || theme.tint
                                                                    }
                                                                ]}
                                                            />
                                                        </View>
                                                    </View>
                                                );
                                            });
                                    })()}
                                </View>
                            </View>
                        </View>
                    </Animated.View>
                ))}
            </ScrollView>

            <View style={[styles.footer, { backgroundColor: isDark ? '#151718' : '#ffffff', borderTopColor: isDark ? '#2C2C2E' : '#f0f0f0' }]}>
                <TouchableOpacity
                    style={styles.completeButton}
                    onPress={handleGoToLimitedJournal}
                    activeOpacity={0.8}
                    disabled={generating}
                >
                    <LinearGradient
                        colors={['#000000', '#c89116']}
                        style={StyleSheet.absoluteFill}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        locations={[0, 0.75]}
                    />
                    {generating ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Ionicons name="book-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                            <ThemedText style={styles.completeButtonText}>限定日记</ThemedText>
                        </View>
                    )}
                </TouchableOpacity>
            </View>
        </ThemedView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    backgroundGradient: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '40%',
    },
    decorativeCircle1: {
        position: 'absolute',
        width: 300,
        height: 300,
        borderRadius: 150,
        backgroundColor: 'rgba(247, 187, 56, 0.08)',
        top: -100,
        right: -50,
    },
    decorativeCircle2: {
        position: 'absolute',
        width: 200,
        height: 200,
        borderRadius: 100,
        backgroundColor: 'rgba(247, 187, 56, 0.05)',
        top: 100,
        left: -80,
    },
    scrollView: {
        flex: 1,
    },
    contentContainer: {
        padding: 20,
        paddingTop: 60,
        paddingBottom: 40,
    },
    header: {
        alignItems: 'center',
        marginBottom: 32,
    },
    headerIconWrapper: {
        marginBottom: 16,
        shadowColor: '#F7B731',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
    },
    iconGradient: {
        width: 64,
        height: 64,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: '700',
        marginBottom: 4,
        letterSpacing: 0.5,
    },
    headerSubtitle: {
        fontSize: 14,
        opacity: 0.5,
        letterSpacing: 0.5,
    },
    conversationBlock: {
        marginBottom: 24,
        borderRadius: 24,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 2,
        overflow: 'hidden',
    },
    layerBadge: {
        position: 'absolute',
        top: 0,
        left: 0,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderBottomRightRadius: 16,
        overflow: 'hidden',
    },
    layerText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
    conversationContent: {
        marginTop: 20,
    },
    conversationItem: {
        marginBottom: 16,
    },
    conversationLabel: {
        fontSize: 12,
        fontWeight: '700',
        opacity: 0.5,
        marginBottom: 4,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    conversationText: {
        fontSize: 16,
        lineHeight: 24,
        fontWeight: '400',
    },
    analysisSection: {
        marginTop: 8,
    },
    divider: {
        height: 1,
        backgroundColor: 'rgba(0,0,0,0.05)',
        marginVertical: 16,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 12,
        opacity: 0.8,
    },
    voiceSection: {
        marginBottom: 20,
    },
    voiceTag: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
    },
    voiceText: {
        fontSize: 14,
        fontWeight: '500',
    },
    faceSection: {
        width: '100%',
    },
    faceMetaText: {
        fontSize: 12,
        opacity: 0.6,
        marginTop: -6,
        marginBottom: 10,
    },
    emotionList: {
        gap: 12,
    },
    emptyEmotionText: {
        fontSize: 13,
        opacity: 0.65,
        lineHeight: 18,
    },
    emotionRow: {
        marginBottom: 4,
    },
    emotionLabelContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    emotionName: {
        fontSize: 13,
        opacity: 0.7,
    },
    emotionPercent: {
        fontSize: 13,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    progressBarTrack: {
        height: 8,
        borderRadius: 4,
        width: '100%',
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 4,
    },
    footer: {
        padding: 20,
        paddingBottom: 40,
        borderTopWidth: 1,
    },
    completeButton: {
        height: 56,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 5,
    },
    suggestionButton: {
        height: 56,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        shadowColor: '#4A90E2',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 5,
    },
    completeButtonText: {
        color: '#fff',
        fontSize: 17,
        fontWeight: '600',
        letterSpacing: 1,
        zIndex: 1,
    },
});
