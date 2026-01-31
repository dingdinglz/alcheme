import { ThemedText } from '@/components/themed-text';
import { useApp } from '@/context/AppContext';
import { videoService } from '@/services/video';
import { BlurView } from 'expo-blur';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Platform, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';

interface ConversationRecord {
    question: string;
    answer: string;
    layer: number;
    voiceEmotion: string;
    faceEmotion: {
        overall_emotions?: Record<string, number>;
        total_detections?: number;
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

export default function VideoSessionScreen() {
    const [cameraPermission, requestCameraPermission] = useCameraPermissions();
    const [microphonePermission, requestMicrophonePermission] = useMicrophonePermissions();

    const [currentQuestion, setCurrentQuestion] = useState<string>('');
    const [currentLayer, setCurrentLayer] = useState<number>(0);
    const [isRecording, setIsRecording] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [cameraReady, setCameraReady] = useState(false);
    const [cameraRefReady, setCameraRefReady] = useState(false);
    const [conversationHistory, setConversationHistory] = useState<ConversationRecord[]>([]);
    const [showSkipModal, setShowSkipModal] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [warning, setWarning] = useState<string | null>(null); // 新增：用于显示警告而不卸载摄像头

    const scaleAnim = useRef(new Animated.Value(1)).current;
    const overlayOpacity = useRef(new Animated.Value(0)).current;
    const modalOpacity = useRef(new Animated.Value(0)).current;
    const modalScale = useRef(new Animated.Value(0.9)).current;
    const bounceAnim = useRef(new Animated.Value(0)).current;
    const cameraRef = useRef<CameraView | null>(null);
    const recordingRef = useRef<any>(null);
    const isInitialized = useRef(false);
    const recordingStartTime = useRef<number>(0);
    const startRecordingRetryCount = useRef(0);
    const isStoppingRef = useRef(false);
    const MAX_START_RETRIES = 120; // 最长约 24 秒（200ms * 120），冷启动/模拟器更稳

    const { completeDailySession, token } = useApp();
    const router = useRouter();

    const setCameraRefSafe = useCallback((ref: CameraView | null) => {
        cameraRef.current = ref;
        setCameraRefReady(!!ref);
    }, []);

    // 请求权限
    useEffect(() => {
        const requestPermissions = async () => {
            if (!cameraPermission?.granted) {
                await requestCameraPermission();
            }
            if (!microphonePermission?.granted) {
                await requestMicrophonePermission();
            }
        };
        requestPermissions();
    }, []);

    // 初始化：获取第一个问题
    useEffect(() => {
        console.log('🔍 [DEBUG] 初始化 useEffect 触发:', {
            cameraGranted: cameraPermission?.granted,
            micGranted: microphonePermission?.granted,
            hasQuestion: !!currentQuestion,
            token: !!token
        });

        if (cameraPermission?.granted && microphonePermission?.granted && !currentQuestion) {
            console.log('🔍 [DEBUG] 条件满足，调用 initializeSession');
            initializeSession();
        } else {
            console.log('🔍 [DEBUG] 条件不满足，不调用 initializeSession');
        }
    }, [cameraPermission, microphonePermission]);

    // 有题目且未在录制/处理时自动开始录制（首次进入 + 从 tabs 再进入都靠这里或 useFocusEffect）
    useEffect(() => {
        console.log('🔍 [DEBUG] useEffect 触发 - 自动录制检查:', {
            cameraGranted: cameraPermission?.granted,
            micGranted: microphonePermission?.granted,
            hasQuestion: !!currentQuestion,
            isRecording,
            isProcessing,
            currentLayer
        });

        if (
            cameraPermission?.granted &&
            microphonePermission?.granted &&
            cameraReady &&
            cameraRefReady &&
            currentQuestion &&
            !isRecording &&
            !isProcessing
        ) {
            console.log('🔍 [DEBUG] 条件满足，准备开始录制...');
            startRecording();
        } else {
            console.log('🔍 [DEBUG] 条件不满足，不开始录制');
        }
    }, [cameraPermission?.granted, microphonePermission?.granted, cameraReady, cameraRefReady, currentQuestion, isRecording, isProcessing]);

    // 每次进入此页（含从 tabs 点拍摄进入）：若已有题目且未在录制/处理，再触发一次开始录制
    useFocusEffect(
        useCallback(() => {
            if (
                cameraPermission?.granted &&
                microphonePermission?.granted &&
                cameraReady &&
                cameraRefReady &&
                currentQuestion &&
                !isRecording &&
                !isProcessing
            ) {
                startRecordingRetryCount.current = 0;
                const t = setTimeout(() => startRecording(), 100);
                return () => clearTimeout(t);
            }
        }, [cameraPermission?.granted, microphonePermission?.granted, cameraReady, cameraRefReady, currentQuestion, isRecording, isProcessing])
    );

    // 跳动动画
    useEffect(() => {
        const bounceAnimation = Animated.loop(
            Animated.sequence([
                Animated.timing(bounceAnim, {
                    toValue: -10,
                    duration: 600,
                    useNativeDriver: true,
                }),
                Animated.timing(bounceAnim, {
                    toValue: 0,
                    duration: 600,
                    useNativeDriver: true,
                }),
            ])
        );
        bounceAnimation.start();

        return () => bounceAnimation.stop();
    }, []);

    const initializeSession = async () => {
        console.log('🔍 [DEBUG] initializeSession 被调用');
        // 防止重复初始化
        if (isInitialized.current) {
            console.log('🔍 [DEBUG] 已经初始化过，跳过');
            return;
        }
        isInitialized.current = true;

        try {
            if (!token) {
                console.log('❌ [DEBUG] 未找到认证令牌');
                setError('未找到认证令牌');
                return;
            }

            console.log('🔍 [DEBUG] 开始获取初始问题，token:', token ? '存在' : '不存在');
            const response = await videoService.getInitialQuestion('晴天', token);
            console.log('🔍 [DEBUG] 初始问题响应:', JSON.stringify(response, null, 2));

            if (response.success && response.data) {
                console.log('🔍 [DEBUG] 设置初始问题:', response.data.question);
                setCurrentQuestion(response.data.question);
                setCurrentLayer(response.data.layer);
                // 由 useEffect（currentQuestion 变化）触发 startRecording，避免 cameraRef 未就绪
            } else {
                console.log('❌ [DEBUG] 获取初始问题失败，响应:', response);
            }
        } catch (err) {
            console.error('获取初始问题失败:', err);
            setError(err instanceof Error ? err.message : '获取问题失败');
            isInitialized.current = false; // 失败时重置，允许重试
        }
    };

    const startRecording = async () => {
        console.log('🔍 [DEBUG] startRecording 被调用, cameraRef.current:', !!cameraRef.current);
        console.log('🔍 [DEBUG] 当前平台:', Platform.OS);
        console.log('🔍 [DEBUG] 当前状态 - isRecording:', isRecording, 'recordingRef:', !!recordingRef.current);

        // 防止重复调用
        if (isRecording || recordingRef.current) {
            console.log('⚠️ [DEBUG] 已经在录制中，跳过此次调用');
            return;
        }

        if (!cameraReady || !cameraRefReady) {
            console.log('🔍 [DEBUG] camera 还未 ready（cameraReady/cameraRefReady）:', { cameraReady, cameraRefReady });
            return;
        }

        // Web 平台警告
        if (Platform.OS === 'web') {
            console.warn('⚠️ 当前在 Web 平台，视频录制功能可能不稳定');
            setWarning('Web 平台录制功能有限，建议使用真机测试');
            setTimeout(() => setWarning(null), 5000);
        }

        try {
            if (!cameraRef.current) {
                console.log('🔍 [DEBUG] cameraRef 未就绪，重试次数:', startRecordingRetryCount.current);
                if (startRecordingRetryCount.current < MAX_START_RETRIES) {
                    startRecordingRetryCount.current += 1;
                    setTimeout(() => startRecording(), 200);
                } else {
                    console.error('❌ [DEBUG] cameraRef 重试次数已达上限，继续等待用户重试/重新进入页面');
                    // 不要 setError（会卸载 CameraView，cameraRef 永远不会变成非空）
                    setWarning('摄像头仍在初始化中，请稍等片刻或重新进入此页面');
                    setTimeout(() => setWarning(null), 4000);
                }
                return;
            }
            startRecordingRetryCount.current = 0;

            console.log('🔍 [DEBUG] 开始新的录制...');

            // 先设置状态，防止重复调用
            setIsRecording(true);
            recordingStartTime.current = Date.now();

            // 然后开始录制
            recordingRef.current = cameraRef.current.recordAsync({
                maxDuration: 120,
            });

            console.log('✅ 录制已开始');
        } catch (err) {
            console.error('开始录制失败:', err);
            setError('录制失败，请重试');
            setIsRecording(false);
            recordingRef.current = null;
        }
    };

    const stopRecording = async () => {
        if (isStoppingRef.current) {
            console.log('🔍 [DEBUG] 已经在停止录制中，跳过');
            return;
        }
        if (!cameraRef.current) {
            console.log('🔍 [DEBUG] cameraRef 不存在，无法停止录制');
            return;
        }
        if (!recordingRef.current) {
            console.log('🔍 [DEBUG] recordingRef 不存在，无法停止录制');
            return;
        }

        isStoppingRef.current = true;
        setIsProcessing(true);
        setIsRecording(false);

        console.log('🔍 [DEBUG] 开始停止录制...');

        try {
            const recordPromise = recordingRef.current;

            // 调用停止录制 - 这会让 recordAsync 的 Promise resolve
            console.log('🔍 [DEBUG] 调用 cameraRef.current.stopRecording()');
            cameraRef.current.stopRecording();

            // 直接等待 Promise resolve，不要额外的延迟
            console.log('🔍 [DEBUG] 等待录制 Promise resolve...');

            const video = await recordPromise;

            // 清空录制引用
            recordingRef.current = null;

            console.log('🔍 [DEBUG] 录制 Promise resolved:', {
                hasVideo: !!video,
                hasUri: !!(video?.uri),
                uri: video?.uri
            });

            if (video && video.uri) {
                console.log('✅ [DEBUG] 成功获取视频，开始处理');
                await processVideo(video.uri);
            } else {
                console.error('⚠️ 无法上传：无视频或 uri');
                setWarning('录制失败，请重新录制');
                setIsProcessing(false);
                setTimeout(() => setWarning(null), 3000);
            }
        } catch (err) {
            console.error('停止录制失败:', err);
            console.log('⚠️ 录制失败，但保持摄像头可用');
            recordingRef.current = null;
            setWarning('录制处理失败，请重新录制');
            setIsProcessing(false);
            setTimeout(() => setWarning(null), 3000);
        } finally {
            isStoppingRef.current = false;
            console.log('🔍 [DEBUG] stopRecording 完成');
        }
    };

    const processVideo = async (videoUri: string) => {
        console.log('processVideo 开始，URI:', videoUri);
        if (!token) {
            setError('未找到认证令牌');
            setIsProcessing(false);
            return;
        }

        console.log('开始处理视频，URI:', videoUri);

        try {
            // 确保 URI 格式正确
            // React Native 中视频 URI 通常是 file:// 格式
            const normalizedUri = videoUri.startsWith('file://') ? videoUri : `file://${videoUri}`;
            console.log('标准化后的 URI:', normalizedUri);

            console.log('正在上传视频并处理（一次上传：转录+面部情绪）...');
            const processResult = await videoService.processVideo(normalizedUri, token);
            console.log('视频处理完成:', processResult.success);

            if (!processResult.success) {
                throw new Error('视频处理失败');
            }

            // 保存对话记录
            const record: ConversationRecord = {
                question: currentQuestion,
                answer: processResult.data.transcription,
                layer: currentLayer,
                voiceEmotion: processResult.data.voice_emotion,
                faceEmotion: processResult.data.face_emotion,
                faceEmotionMeta: processResult.data.face_emotion_meta ?? null,
            };

            const updatedHistory = [...conversationHistory, record];
            setConversationHistory(updatedHistory);

            // 如果还没有完成3个问题，获取下一个问题（传入本段面部与语音情绪）
            if (currentLayer < 3) {
                await getNextQuestion(
                    processResult.data.transcription,
                    updatedHistory,
                    record.faceEmotion ?? undefined,
                    record.voiceEmotion ?? undefined
                );
            } else {
                console.log('Conversation finished (loop), navigating to result. History:', updatedHistory);
                // 完成所有问题，显示结果
                setIsProcessing(false);
                router.replace({
                    pathname: '/video-result',
                    params: { history: JSON.stringify(updatedHistory) }
                });
            }
        } catch (err) {
            console.error('处理视频失败:', err);
            const msg = err instanceof Error ? err.message : String(err);
            setError(msg || '处理失败');
            setIsProcessing(false);
            // 错误时直接结束会话
            setTimeout(() => {
                completeDailySession();
                router.replace('/(tabs)');
            }, 2000);
        }
    };

    const getNextQuestion = async (
        userResponse: string,
        currentHistory: ConversationRecord[],
        faceEmotion?: ConversationRecord['faceEmotion'],
        voiceEmotion?: string | null
    ) => {
        try {
            if (!token) return;

            console.log('🔍 [DEBUG] 请求下一个问题, currentLayer:', currentLayer);

            const response = await videoService.getFollowUpQuestion(
                currentQuestion,
                userResponse,
                currentLayer,
                token,
                faceEmotion ?? undefined,
                voiceEmotion ?? undefined
            );

            console.log('🔍 [DEBUG] 收到响应:', JSON.stringify(response, null, 2));

            if (response.success && response.data) {
                if (response.data.finished || !response.data.question) {
                    // 对话结束
                    console.log('Conversation finished (api), navigating to result. History:', currentHistory);
                    setIsProcessing(false);
                    router.replace({
                        pathname: '/video-result',
                        params: { history: JSON.stringify(currentHistory) }
                    });
                } else {
                    // 设置下一个问题
                    console.log('🔍 [DEBUG] 设置新问题:', response.data.question);
                    console.log('🔍 [DEBUG] 当前层级:', currentLayer, '-> 新层级:', response.data.layer);

                    // 确保层级递增，防止死循环
                    const nextLayer = response.data.layer && response.data.layer > currentLayer
                        ? response.data.layer
                        : currentLayer + 1;

                    // 批量更新状态，确保同步
                    setCurrentLayer(nextLayer);
                    setIsProcessing(false);

                    // 延迟设置问题，确保其他状态先更新完成
                    setTimeout(() => {
                        setCurrentQuestion(response.data.question);
                        console.log('🔍 [DEBUG] 状态已更新, 等待自动录制触发...');
                    }, 100);
                    // 由 useEffect（currentQuestion / isProcessing 变化）自动开始录制
                }
            } else {
                console.error('获取问题失败: 响应异常', response);
                setError('获取问题异常');
                setIsProcessing(false);
            }
        } catch (err) {
            console.error('获取下一个问题失败:', err);
            setError(err instanceof Error ? err.message : '获取问题失败');
            setIsProcessing(false);
        }
    };

    const handlePress = async () => {
        if (isProcessing || !isRecording) return;

        // 确保录制引用存在
        if (!recordingRef.current) {
            console.log('录制还未就绪，请稍候');
            return;
        }

        // 检查最小录制时长（至少2秒）
        const recordingDuration = Date.now() - recordingStartTime.current;
        const MIN_RECORDING_DURATION = 2000; // 2秒

        if (recordingDuration < MIN_RECORDING_DURATION) {
            console.log(`录制时间太短（${recordingDuration}ms），至少需要2秒`);
            // 提示用户需要至少录制2秒
            // 这里可以加一个Toast提示，暂时只在console输出
            return;
        }

        console.log('停止录制，录制时长:', recordingDuration, 'ms');
        // 停止录制并开始处理
        await stopRecording();
    };

    const handleSkip = () => {
        setShowSkipModal(true);
        Animated.parallel([
            Animated.timing(modalOpacity, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }),
            Animated.spring(modalScale, {
                toValue: 1,
                friction: 8,
                tension: 40,
                useNativeDriver: true,
            })
        ]).start();
    };

    const confirmSkip = () => {
        closeSkipModal(() => {
            completeDailySession();
            router.replace('/(tabs)');
        });
    };

    const closeSkipModal = (callback?: () => void) => {
        Animated.parallel([
            Animated.timing(modalOpacity, {
                toValue: 0,
                duration: 150,
                useNativeDriver: true,
            }),
            Animated.timing(modalScale, {
                toValue: 0.9,
                duration: 150,
                useNativeDriver: true,
            })
        ]).start(() => {
            setShowSkipModal(false);
            if (callback) callback();
        });
    };

    const getDominantEmotion = (emotions: any) => {
        const entries = Object.entries(emotions) as [string, number][];
        const sorted = entries.sort((a, b) => b[1] - a[1]);
        return sorted[0]?.[0] || 'neutral';
    };

    const getEmotionLabel = (emotion: string) => {
        const labels: { [key: string]: string } = {
            angry: '愤怒',
            sad: '悲伤',
            neutral: '平静',
            happy: '快乐',
            disgust: '厌恶',
            fear: '恐惧',
            surprise: '惊讶',
        };
        return labels[emotion] || emotion;
    };

    if (!cameraPermission || !microphonePermission) {
        return <View />;
    }

    if (!cameraPermission.granted || !microphonePermission.granted) {
        return (
            <View style={styles.container}>
                <Text style={{ textAlign: 'center', marginTop: 100, color: '#333' }}>
                    需要摄像头和麦克风权限来体验完整功能
                </Text>
                <TouchableWithoutFeedback onPress={() => {
                    requestCameraPermission();
                    requestMicrophonePermission();
                }}>
                    <View style={{ padding: 20, backgroundColor: '#4A90E2', marginTop: 20, alignSelf: 'center', borderRadius: 10 }}>
                        <Text style={{ color: '#fff' }}>授权权限</Text>
                    </View>
                </TouchableWithoutFeedback>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.container}>
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                    <Text style={{ color: '#E74C3C', fontSize: 18, textAlign: 'center', marginBottom: 20 }}>
                        {error}
                    </Text>
                    <TouchableOpacity
                        onPress={() => {
                            completeDailySession();
                            router.replace('/(tabs)');
                        }}
                        style={{ backgroundColor: '#4A90E2', padding: 15, borderRadius: 10 }}
                    >
                        <Text style={{ color: '#fff' }}>返回首页</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <CameraView
                ref={setCameraRefSafe}
                style={styles.camera}
                facing="front"
                mode="video"
                onCameraReady={() => {
                    console.log('✅ [DEBUG] CameraView onCameraReady');
                    setCameraReady(true);
                }}
                onMountError={(e) => {
                    console.error('❌ [DEBUG] CameraView onMountError:', e);
                    setError('摄像头加载失败，请检查模拟器/真机是否支持摄像头权限后重试');
                }}
            />
            {/* 叠加层用绝对定位盖在相机上，避免 CameraView 不支持 children 的警告 */}
            <View style={styles.overlay} pointerEvents="box-none">
                <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
                    <ThemedText style={styles.skipText}>跳过</ThemedText>
                </TouchableOpacity>

                {currentQuestion && (
                    <View style={styles.toastContainer}>
                        <View style={styles.toast}>
                            <ThemedText style={styles.toastText}>
                                {currentQuestion}
                            </ThemedText>
                            <ThemedText style={styles.progressText}>
                                {currentLayer}/3
                            </ThemedText>
                        </View>
                    </View>
                )}

                {isProcessing && (
                    <View style={styles.processingContainer}>
                        <ActivityIndicator size="large" color="#fff" />
                        <ThemedText style={styles.processingText}>正在上传并处理视频...</ThemedText>
                    </View>
                )}

                {warning && (
                    <View style={styles.warningContainer}>
                        <ThemedText style={styles.warningText}>{warning}</ThemedText>
                    </View>
                )}

                {!isProcessing && (
                    <View style={styles.bottomContainer}>
                        <TouchableOpacity
                            onPress={handlePress}
                            activeOpacity={0.85}
                            style={styles.crystalBallTouchable}
                        >
                            <View style={styles.crystalBallContainer}>
                                <Animated.View
                                    style={[
                                        styles.crystalBall,
                                        {
                                            transform: [{ scale: scaleAnim }],
                                        },
                                    ]}
                                >
                                    <LinearGradient
                                        colors={['rgba(255,255,255,0.8)', 'rgba(200,230,255,0.4)']}
                                        style={styles.gradientBall}
                                    />
                                </Animated.View>
                                {isRecording && <ThemedText style={styles.hintText}>点击结束回答</ThemedText>}
                            </View>
                        </TouchableOpacity>

                        {isRecording && (
                            <Animated.View
                                style={[
                                    styles.listeningContainer,
                                    {
                                        transform: [{ translateY: bounceAnim }],
                                    },
                                ]}
                            >
                                <ThemedText style={styles.listeningText}>正在聆听...</ThemedText>
                            </Animated.View>
                        )}
                    </View>
                )}
            </View>

            {/* Full screen white overlay for transition */}
            <Animated.View
                style={[
                    styles.fullScreenOverlay,
                    { opacity: overlayOpacity }
                ]}
                pointerEvents="none"
            >
                <LinearGradient
                    colors={['#fff', '#e6f0ff']}
                    style={styles.fullScreenGradient}
                />
            </Animated.View>

            {/* Skip Modal */}
            <Modal
                transparent
                visible={showSkipModal}
                animationType="none"
                onRequestClose={() => closeSkipModal()}
            >
                <View style={styles.modalOverlay}>
                    <TouchableWithoutFeedback onPress={() => closeSkipModal()}>
                        <View style={styles.modalBackdrop} />
                    </TouchableWithoutFeedback>
                    <Animated.View
                        style={[
                            styles.modalContent,
                            {
                                opacity: modalOpacity,
                                transform: [{ scale: modalScale }]
                            }
                        ]}
                    >
                        <BlurView intensity={20} tint="light" style={StyleSheet.absoluteFill} />
                        <View style={styles.modalInner}>
                            <ThemedText style={styles.modalTitle}>跳过本次练习</ThemedText>
                            <ThemedText style={styles.modalMessage}>确定要跳过本次练习吗？这将直接结束当前的视频环节。</ThemedText>

                            <View style={styles.modalButtons}>
                                <TouchableOpacity
                                    style={[styles.modalButton, styles.cancelButton]}
                                    onPress={() => closeSkipModal()}
                                >
                                    <Text style={styles.cancelButtonText}>取消</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.modalButton, styles.confirmButton]}
                                    onPress={confirmSkip}
                                >
                                    <LinearGradient
                                        colors={['#FF6B6B', '#EE5253']}
                                        style={StyleSheet.absoluteFill}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                    />
                                    <Text style={styles.confirmButtonText}>确定跳过</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </Animated.View>
                </View>
            </Modal>

        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        borderWidth: 0,
        borderColor: '#fff',
    },
    camera: {
        flex: 1,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'space-between',
        paddingVertical: 60,
    },
    toastContainer: {
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    toast: {
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingVertical: 15,
        paddingHorizontal: 25,
        borderRadius: 30,
        alignItems: 'center',
    },
    toastText: {
        color: '#fff',
        fontSize: 16,
        textAlign: 'center',
        marginBottom: 5,
    },
    progressText: {
        color: 'rgba(255,255,255,0.6)',
        fontSize: 12,
    },
    processingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    processingText: {
        color: '#fff',
        fontSize: 16,
        marginTop: 15,
    },
    warningContainer: {
        position: 'absolute',
        top: '50%',
        left: 20,
        right: 20,
        backgroundColor: 'rgba(255, 152, 0, 0.9)',
        paddingVertical: 15,
        paddingHorizontal: 20,
        borderRadius: 12,
        alignItems: 'center',
        zIndex: 50,
    },
    warningText: {
        color: '#fff',
        fontSize: 16,
        textAlign: 'center',
        fontWeight: '600',
    },
    bottomContainer: {
        alignItems: 'center',
        marginBottom: 40,
    },
    crystalBallTouchable: {
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 160,
        minHeight: 130,
        paddingVertical: 15,
        paddingHorizontal: 30,
    },
    crystalBallContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 100,
        height: 100,
    },
    crystalBall: {
        width: 80,
        height: 80,
        borderRadius: 40,
        overflow: 'hidden',
    },
    gradientBall: {
        flex: 1,
    },
    hintText: {
        position: 'absolute',
        bottom: -30,
        color: 'white',
        fontSize: 14,
        fontWeight: '600',
        textShadowColor: 'rgba(0,0,0,0.5)',
        textShadowOffset: { width: 1, height: 1 },
        textShadowRadius: 3,
    },
    fullScreenOverlay: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 100,
    },
    fullScreenGradient: {
        flex: 1,
    },
    skipButton: {
        position: 'absolute',
        bottom: 60,
        right: 20,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 25,
        zIndex: 100,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.3)',
    },
    skipText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalBackdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    modalContent: {
        width: '80%',
        maxWidth: 320,
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.9)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 10,
    },
    modalInner: {
        padding: 24,
        alignItems: 'center',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 12,
        color: '#333',
    },
    modalMessage: {
        fontSize: 16,
        color: '#666',
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 22,
    },
    modalButtons: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
    },
    modalButton: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    cancelButton: {
        backgroundColor: '#f0f0f0',
    },
    cancelButtonText: {
        color: '#666',
        fontSize: 16,
        fontWeight: '600',
    },
    confirmButton: {
        // Gradient background handles styling
    },
    confirmButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        zIndex: 1,
    },
    listeningContainer: {
        marginTop: 60,
        alignItems: 'center',
    },
    listeningText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'center',
        textShadowColor: 'rgba(0,0,0,0.5)',
        textShadowOffset: { width: 1, height: 1 },
        textShadowRadius: 3,
    },
});
