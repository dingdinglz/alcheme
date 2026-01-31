import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { authService } from '@/services/auth';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    StyleSheet,
    TouchableOpacity,
    useColorScheme,
    View
} from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';

const STEPS = [
    {
        id: 'mood',
        question: '现在的你，最强烈的情绪是什么？',
        options: ['平静', '开心', '焦虑', '疲惫', '悲伤', '愤怒'],
        type: 'single',
    },
    {
        id: 'recent',
        question: '过去一周整体情绪波动模式如何？',
        options: ['几乎平稳', '偶尔波动','频繁波动', '持续低落', '持续焦虑'],
        type: 'single',
    },
    {
        id: 'issues',
        question: '当前最困扰你的1-2个问题是？',
        options: ['工作/学习压力', '人际冲突', '睡眠障碍', '自我否定', '未来迷茫', '社交回避'],
        type: 'multiple',
    },
    {
        id: 'goal',
        question: '希望在这里获得什么？',
        options: ['缓解当下情绪', '减少思维内耗', '改善人际关系', '提升行动力', '探索自我方向'],
        type: 'multiple',
    },
];

export default function OnboardingScreen() {
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [answers, setAnswers] = useState<Record<string, any>>({});
    const { completeOnboarding, token } = useApp();
    const router = useRouter();
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const theme = Colors[colorScheme ?? 'light'];

    const inputBgColor = isDark ? '#2C2C2E' : '#F7F8FA';

    const currentStep = STEPS[currentStepIndex];

    const handleOptionSelect = (option: string) => {
        if (currentStep.type === 'single') {
            setAnswers({ ...answers, [currentStep.id]: option });
            setTimeout(goNext, 300);
        } else {
            const currentSelection = answers[currentStep.id] || [];
            const newSelection = currentSelection.includes(option)
                ? currentSelection.filter((item: string) => item !== option)
                : [...currentSelection, option];
            setAnswers({ ...answers, [currentStep.id]: newSelection });
        }
    };

    const goNext = async () => {
        if (currentStepIndex < STEPS.length - 1) {
            setCurrentStepIndex(currentStepIndex + 1);
        } else {
            // 将首次档案写入用户 memory
            const mood = answers['mood'];
            const recent = answers['recent'];
            const issues = answers['issues'];
            const goal = answers['goal'];
            const parts: string[] = ['【首次档案】'];
            if (mood) parts.push(`当前情绪：${Array.isArray(mood) ? mood.join('、') : mood}`);
            if (recent) parts.push(`最近心情：${Array.isArray(recent) ? recent.join('、') : recent}`);
            if (issues?.length) parts.push(`正在影响的问题：${Array.isArray(issues) ? issues.join('、') : issues}`);
            if (goal?.length) parts.push(`希望获得：${Array.isArray(goal) ? goal.join('、') : goal}`);
            const memoryText = parts.join('；');
            if (token && memoryText.length > 2) {
                try {
                    await authService.updateProfile(token, { memory: memoryText });
                } catch (_) {
                    // 忽略失败，不影响进入引导
                }
            }
            await completeOnboarding();
            router.replace('/guide');
        }
    };

    const goBack = () => {
        if (currentStepIndex > 0) {
            setCurrentStepIndex(currentStepIndex - 1);
        }
    };

    const renderOption = ({ item }: { item: string }) => {
        const isSelected = currentStep.type === 'single'
            ? answers[currentStep.id] === item
            : (answers[currentStep.id] || []).includes(item);

        return (
            <TouchableOpacity
                style={[
                    styles.optionButton,
                    { backgroundColor: inputBgColor },
                    isSelected && { backgroundColor: '#F2BCB8' + '20', borderColor: '#F2BCB8', borderWidth: 1 }
                ]}
                activeOpacity={0.7}
                onPress={() => handleOptionSelect(item)}
            >
                <ThemedText style={[styles.optionText, isSelected && { fontWeight: '600' }]}>
                    {item}
                </ThemedText>
                {isSelected && (
                    <Ionicons name="checkmark-circle" size={20} color='#F2BCB8' />
                )}
            </TouchableOpacity>
        );
    };

    return (
        <ThemedView style={styles.container}>
            {/* 顶部淡渐变背景 */}
            <LinearGradient
                colors={[theme.tint, 'transparent']}
                style={styles.backgroundGradient}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
            />

            <View style={styles.header}>
                <TouchableOpacity
                    onPress={goBack}
                    disabled={currentStepIndex === 0}
                    style={[styles.backButton, currentStepIndex === 0 && { opacity: 0 }]}
                >
                    <Ionicons name="chevron-back" size={28} color={theme.icon} />
                </TouchableOpacity>
                <ThemedText style={styles.progress}>
                    {currentStepIndex + 1} / {STEPS.length}
                </ThemedText>
                <View style={{ width: 40 }} />
            </View>

            <Animated.View
                key={currentStepIndex}
                entering={FadeInDown.springify()}
                exiting={FadeOutUp.duration(200)}
                style={styles.content}
            >
                <ThemedText type="title" style={styles.question}>
                    {currentStep.question}
                </ThemedText>

                <View style={styles.optionsList}>
                    {currentStep.options.map((item) => (
                        <View key={item}>
                            {renderOption({ item })}
                        </View>
                    ))}
                </View>

                {currentStep.type === 'multiple' && (
                    <TouchableOpacity
                        onPress={goNext}
                        activeOpacity={0.8}
                        style={styles.buttonContainer}
                    >
                        <LinearGradient
                            colors={['#000000', '#c89116']}
                            start={{ x: 0, y: 0.5 }}
                            end={{ x: 1, y: 0.5 }}
                            locations={[0, 0.75]}
                            style={styles.gradientButton}
                        >
                            <ThemedText style={styles.buttonText}>下一步</ThemedText>
                        </LinearGradient>
                    </TouchableOpacity>
                )}
            </Animated.View>
        </ThemedView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingHorizontal: 32,
    },
    backgroundGradient: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '40%',
        opacity: 0.15,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 60,
        marginBottom: 20,
    },
    backButton: {
        height: 40,
        width: 40,
        justifyContent: 'center',
        alignItems: 'flex-start',
    },
    progress: {
        fontSize: 16,
        fontWeight: '600',
        opacity: 0.5,
    },
    content: {
        flex: 1,
    },
    question: {
        fontSize: 28,
        marginBottom: 24,
        lineHeight: 36,
        textAlign: 'center',
    },
    optionsList: {
        gap: 12,
    },
    optionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        height: 56,
        borderRadius: 16,
        paddingHorizontal: 20,
    },
    optionText: {
        fontSize: 16,
        fontWeight: '400',
    },
    buttonContainer: {
        width: '100%',
        marginTop: 'auto',
        marginBottom: 40,
    },
    gradientButton: {
        width: '100%',
        height: 56,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    buttonText: {
        color: '#fff',
        fontSize: 17,
        fontWeight: '600',
        letterSpacing: 1,
    },
});
