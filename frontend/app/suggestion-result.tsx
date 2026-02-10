import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Dimensions, ScrollView, StyleSheet, TouchableOpacity, useColorScheme, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, Layout, ZoomIn } from 'react-native-reanimated';

// Define the data structure locally as well
interface SuggestionData {
    main_content: string;
    actionable_suggestions: string[];
    video_keywords: string[];
}

const SCREEN_WIDTH = Dimensions.get('window').width;

const MOOD_TEXT = {
    good: '不错',
    mid: '平静',
    bad: '低落',
};

export default function SuggestionResultScreen() {
    const router = useRouter();
    const { completeDailySession, saveMoodRecord } = useApp();
    const params = useLocalSearchParams();
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = Colors[colorScheme ?? 'light'];

    let suggestionData: SuggestionData | null = null;
    try {
        if (params.data) {
            suggestionData = JSON.parse(params.data as string);
        }
    } catch (e) {
        console.error('Failed to parse suggestion data:', e);
    }

    const moodType = (params.moodType as 'good' | 'mid' | 'bad') || 'good';

    const handleBackToHome = async () => {
        if (suggestionData) {
            // 使用本地时间获取 YYYY-MM-DD
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;

            await saveMoodRecord({
                date: dateStr,
                moodType: moodType,
                suggestion: suggestionData
            });
        }
        completeDailySession();
        router.replace('/(tabs)');
    };

    if (!suggestionData) {
        return (
            <ThemedView style={styles.container}>
                <LinearGradient
                    colors={['rgba(247, 187, 56, 0.15)', 'transparent']}
                    style={styles.backgroundGradient}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                />
                <View style={styles.errorContainer}>
                    <ThemedText>无法加载建议数据</ThemedText>
                    <TouchableOpacity onPress={handleBackToHome} style={styles.errorButton}>
                        <ThemedText style={{ color: theme.tint }}>返回首页</ThemedText>
                    </TouchableOpacity>
                </View>
            </ThemedView>
        );
    }

    return (
        <ThemedView style={styles.container}>
            {/* 顶部淡渐变背景 */}
            <LinearGradient
                colors={['rgba(247, 187, 56, 0.15)', 'transparent']}
                style={styles.backgroundGradient}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
            />

            {/* 装饰性背景球体 */}
            <View style={styles.decorativeCircle1} />
            <View style={styles.decorativeCircle2} />

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* 头部 */}
                <Animated.View entering={FadeInDown.duration(800).springify()} style={styles.header}>
                    <View style={styles.headerIconWrapper}>
                        <LinearGradient
                            colors={['rgba(247, 187, 56, 0.3)', 'rgba(247, 187, 56, 0.05)']}
                            style={styles.iconGradient}
                        >
                            <Ionicons name="bulb" size={32} color={theme.tint} />
                        </LinearGradient>
                    </View>
                    <ThemedText style={styles.headerTitle}>专属建议</ThemedText>
                    <ThemedText style={styles.headerSubtitle}>Suggestions for you</ThemedText>
                </Animated.View>

                {/* 主要建议内容 */}
                <Animated.View
                    entering={FadeInUp.delay(200).duration(800)}
                    layout={Layout.springify()}
                    style={[styles.card, { backgroundColor: isDark ? 'rgba(30,30,32,0.8)' : 'rgba(255,255,255,0.9)' }]}
                >
                    <ThemedText style={styles.cardTitle}>分析与建议</ThemedText>
                    <ThemedText style={styles.mainContentText}>{suggestionData.main_content}</ThemedText>
                </Animated.View>

                {/* 可尝试的小事 */}
                <Animated.View
                    entering={FadeInUp.delay(400).duration(800)}
                    layout={Layout.springify()}
                    style={styles.sectionContainer}
                >
                    <ThemedText style={styles.sectionHeader}>可尝试的小事</ThemedText>
                    {suggestionData.actionable_suggestions.map((item, index) => (
                        <View
                            key={index}
                            style={[styles.actionItem, { backgroundColor: isDark ? 'rgba(30,30,32,0.6)' : 'rgba(255,255,255,0.7)' }]}
                        >
                            <View style={styles.checkIcon}>
                                <Ionicons name="checkmark-circle-outline" size={24} color={theme.tint} />
                            </View>
                            <ThemedText style={styles.actionText}>{item.replaceAll("**", "")}</ThemedText>
                        </View>
                    ))}
                </Animated.View>

                {/* 炼金仪式 */}
                <Animated.View
                    entering={FadeInUp.delay(500).duration(800)}
                    layout={Layout.springify()}
                    style={styles.sectionContainer}
                >
                    <ThemedText style={styles.sectionHeader}>炼金仪式</ThemedText>
                    <ThemedText style={styles.ritualDescription}>
                        今天的情绪是{MOOD_TEXT[moodType]}，让我们一起击碎情绪原石的外壳吧！
                    </ThemedText>
                    <TouchableOpacity
                        activeOpacity={0.8}
                        style={[styles.ritualInteractiveEntry, { backgroundColor: isDark ? 'rgba(40,40,42,0.9)' : 'rgba(0,0,0,0.06)' }]}
                        onPress={() => router.push('/ritual-interactive')}
                    >
                        <View style={styles.ritualInteractiveIconWrap}>
                            <Ionicons name="hammer-outline" size={28} color={theme.tint} />
                        </View>
                        <ThemedText style={styles.ritualInteractiveTitle}>击碎情绪原石</ThemedText>
                        <ThemedText style={styles.ritualInteractiveSub}>拖动锤子敲击原石，再焚烧释放</ThemedText>
                        <Ionicons name="chevron-forward" size={20} color={theme.icon} style={{ opacity: 0.5 }} />
                    </TouchableOpacity>
                </Animated.View>

                {/* 推荐视频关键词 */}
                <Animated.View
                    entering={FadeInUp.delay(500).duration(800)}
                    layout={Layout.springify()}
                    style={styles.sectionContainer}
                >
                    <ThemedText style={styles.sectionHeader}>推荐视频关键词 - 点击跳转抖音搜索</ThemedText>
                    <View style={styles.keywordContainer}>
                        {suggestionData.video_keywords.map((keyword, index) => (
                            <Animated.View
                                key={index}
                                entering={ZoomIn.delay(800 + index * 100)}
                                style={[styles.keywordTag, { backgroundColor: isDark ? '#3A3A3C' : '#FFF' }]}
                            >
                                <Ionicons name="search" size={14} color={theme.icon} style={{ marginRight: 6, opacity: 0.6 }} />
                                <ThemedText style={styles.keywordText}>{keyword}</ThemedText>
                            </Animated.View>
                        ))}
                    </View>
                </Animated.View>

            </ScrollView>

            <View style={[styles.footer, { backgroundColor: isDark ? '#151718' : '#ffffff', borderTopColor: isDark ? '#2C2C2E' : '#f0f0f0' }]}>
                <TouchableOpacity
                    style={styles.completeButton}
                    onPress={handleBackToHome}
                    activeOpacity={0.8}
                >
                    <LinearGradient
                        colors={['#000000', '#c89116']}
                        style={StyleSheet.absoluteFill}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        locations={[0, 0.75]}
                    />
                    <ThemedText style={styles.completeButtonText}>返回首页</ThemedText>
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
        top: -50,
        left: -100,
    },
    decorativeCircle2: {
        position: 'absolute',
        width: 200,
        height: 200,
        borderRadius: 100,
        backgroundColor: 'rgba(247, 187, 56, 0.05)',
        top: 150,
        right: -60,
    },
    scrollContent: {
        padding: 20,
        paddingTop: 60,
        paddingBottom: 40,
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorButton: {
        marginTop: 20,
        padding: 10,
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
    card: {
        borderRadius: 24,
        padding: 24,
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 12,
        opacity: 0.9,
    },
    mainContentText: {
        fontSize: 16,
        lineHeight: 26,
        opacity: 0.8,
    },
    sectionContainer: {
        marginBottom: 24,
    },
    sectionHeader: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 16,
        marginLeft: 4,
        opacity: 0.9,
    },
    ritualDescription: {
        fontSize: 15,
        marginBottom: 16,
        marginLeft: 4,
        opacity: 0.8,
        lineHeight: 22,
    },
    ritualInteractiveEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: 'rgba(247, 187, 56, 0.2)',
    },
    ritualInteractiveIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: 'rgba(247, 187, 56, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    ritualInteractiveTitle: {
        fontSize: 16,
        fontWeight: '600',
        flex: 1,
    },
    ritualInteractiveSub: {
        fontSize: 12,
        opacity: 0.6,
        marginRight: 8,
    },
    actionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        marginBottom: 12,
    },
    checkIcon: {
        marginRight: 12,
    },
    actionText: {
        fontSize: 15,
        flex: 1,
        lineHeight: 22,
    },
    keywordContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    keywordTag: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.03,
        shadowRadius: 4,
        elevation: 1,
    },
    keywordText: {
        fontSize: 14,
        fontWeight: '500',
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
    completeButtonText: {
        color: '#fff',
        fontSize: 17,
        fontWeight: '600',
        letterSpacing: 1,
        zIndex: 1,
    },
});
