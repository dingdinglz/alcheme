import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { journalService } from '@/services/journal';
import { suggestionService } from '@/services/suggestion';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as MediaLibrary from 'expo-media-library';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, ScrollView, StyleSheet, TouchableOpacity, useColorScheme, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, Layout, ZoomIn } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';

interface ConversationRecord {
  question: string;
  answer: string;
  layer: number;
  voiceEmotion?: string;
  faceEmotion?: {
    overall_emotions?: Record<string, number>;
    total_detections?: number;
    emotion_stats?: {
      overall_emotions?: Record<string, number>;
      total_detections?: number;
    };
    [key: string]: unknown;
  } | null;
}

interface SuggestionData {
  main_content: string;
  actionable_suggestions: string[];
  video_keywords: string[];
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
  surprised: '惊讶',
};

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_RATIO = 76 / 50; // height / width
const CARD_W = Math.min(Math.round(SCREEN_WIDTH * 0.70), 320);
const CARD_H = Math.round(CARD_W * CARD_RATIO);

const formatRecordDate = (d: Date) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
};

export default function LimitedJournalScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { token } = useApp();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const theme = Colors[colorScheme ?? 'light'];

  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [poemText, setPoemText] = useState<string>('');
  const [summaryText, setSummaryText] = useState<string>('');
  const [taskId, setTaskId] = useState<string>('');
  const [taskStatus, setTaskStatus] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imagePrompt, setImagePrompt] = useState<string | undefined>(undefined);

  const [generatingSuggestion, setGeneratingSuggestion] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedRef = useRef(false);
  const cardCaptureRef = useRef<View | null>(null);

  const recordDateText = useMemo(() => {
    const now = new Date();
    return `记录日期 ${formatRecordDate(now)}`;
  }, []);

  const conversationHistory: ConversationRecord[] = useMemo(() => {
    try {
      if (params.history) return JSON.parse(params.history as string);
    } catch (e) {
      console.warn('Failed to parse history:', e);
    }
    return [];
  }, [params.history]);

  const turns = useMemo(
    () =>
      conversationHistory.map((r) => ({
        question: r.question,
        answer: r.answer,
        layer: r.layer,
      })),
    [conversationHistory]
  );

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, []);

  const calculateOverallMood = (history: ConversationRecord[]): 'good' | 'mid' | 'bad' => {
    let goodScore = 0;
    let midScore = 0;
    let badScore = 0;

    history.forEach((record) => {
      const stats =
        record.faceEmotion?.overall_emotions ||
        record.faceEmotion?.emotion_stats?.overall_emotions;
      if (stats) {
        goodScore += (stats.happy || 0) + (stats.surprise || 0);
        midScore += stats.neutral || 0;
        badScore += (stats.angry || 0) + (stats.disgust || 0) + (stats.fear || 0) + (stats.sad || 0);
      }
    });

    if (goodScore >= midScore && goodScore >= badScore) return 'good';
    if (badScore > goodScore && badScore > midScore) return 'bad';
    return 'mid';
  };

  const buildEmotionTags = (history: ConversationRecord[]) => {
    const emotionSet = new Set<string>();
    history.forEach((r) => {
      if (r.voiceEmotion && EMOTION_MAP[r.voiceEmotion]) {
        emotionSet.add(EMOTION_MAP[r.voiceEmotion]);
      }
      const emotions =
        r.faceEmotion?.overall_emotions ||
        r.faceEmotion?.emotion_stats?.overall_emotions;
      if (emotions) {
        let maxEmotion = '';
        let maxCount = -1;
        Object.entries(emotions).forEach(([emo, count]) => {
          if ((count as number) > maxCount) {
            maxCount = count as number;
            maxEmotion = emo;
          }
        });
        if (maxEmotion && EMOTION_MAP[maxEmotion]) {
          emotionSet.add(EMOTION_MAP[maxEmotion]);
        }
      }
    });
    return Array.from(emotionSet);
  };

  const buildTranscription = (history: ConversationRecord[]) => {
    return history.map((r) => `问题：${r.question}\n回答:${r.answer}`).join('\n');
  };

  const pollTask = async (id: string) => {
    if (!token) return;
    setPolling(true);

    try {
      const res = await journalService.getLimitedJournalTask(id, token);
      if (!res?.success) {
        throw new Error(res?.message || '获取手账任务失败');
      }

      const status = (res.data?.task_status || '').toString();
      setTaskStatus(status);

      if (status === 'SUCCEED') {
        setImageLoaded(false);
        setImageUrl((res.data?.image_url as string) || null);
        setPolling(false);
        return;
      }
      if (status === 'FAILED') {
        setPolling(false);
        setError('手账卡片生成失败，请稍后再试');
        return;
      }

      pollTimerRef.current = setTimeout(() => pollTask(id), 2500);
    } catch (e) {
      console.warn('pollTask error:', e);
      pollTimerRef.current = setTimeout(() => pollTask(id), 3000);
    }
  };

  useEffect(() => {
    if (startedRef.current) return;
    if (!token) return;
    if (!turns.length) return;

    startedRef.current = true;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const res = await journalService.createLimitedJournal(turns, token);
        if (!res?.success) {
          throw new Error(res?.message || '生成限定日记失败');
        }
        setPoemText(res.data?.poem_text || '');
        setSummaryText(res.data?.summary_text || '');
        setTaskId(res.data?.task_id || '');
        setTaskStatus(res.data?.task_status || '');
        setImagePrompt(res.data?.image_prompt);

        if (res.data?.task_id) {
          pollTask(res.data.task_id);
        }
      } catch (e) {
        console.error('createLimitedJournal error:', e);
        setError(e instanceof Error ? e.message : '生成限定日记失败');
      } finally {
        setLoading(false);
      }
    })();
  }, [token, turns.length]);

  const handleGetSuggestion = async () => {
    if (generatingSuggestion) return;
    if (!token) return;

    try {
      setGeneratingSuggestion(true);
      const transcription = buildTranscription(conversationHistory);
      const emotionTags = buildEmotionTags(conversationHistory);

      const response = await suggestionService.generateSuggestion(transcription, emotionTags, token);
      if (!response.success) {
        throw new Error(response.message || '生成建议失败');
      }

      const moodType = calculateOverallMood(conversationHistory);

      router.push({
        pathname: '/suggestion-result',
        params: {
          data: JSON.stringify(response.data as SuggestionData),
          moodType,
        },
      });
    } catch (e) {
      console.warn('handleGetSuggestion error:', e);
      setError(e instanceof Error ? e.message : '生成建议失败');
    } finally {
      setGeneratingSuggestion(false);
    }
  };

  const handleDownloadCard = async () => {
    if (!imageUrl) return;
    if (downloading) return;
    try {
      setDownloading(true);

      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('需要权限', '请允许保存到相册权限后再试');
        return;
      }

      if (!cardCaptureRef.current) {
        throw new Error('未找到卡片视图');
      }
      if (!imageLoaded) {
        Alert.alert('稍等一下', '卡片还在加载中，加载完成后再保存');
        return;
      }

      // 保存“带日期水印”的合成图
      const uri = await captureRef(cardCaptureRef.current, {
        format: 'jpg',
        quality: 0.98,
        result: 'tmpfile',
      });
      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert('已保存', '手账卡片已保存到相册');
    } catch (e) {
      console.warn('handleDownloadCard error:', e);
      Alert.alert('保存失败', e instanceof Error ? e.message : '保存失败');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <LinearGradient
        colors={['rgba(247, 187, 56, 0.15)', 'transparent']}
        style={styles.backgroundGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />

      <View style={styles.decorativeCircle1} />
      <View style={styles.decorativeCircle2} />

      <ScrollView contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(800).springify()} style={styles.header}>
          <View style={styles.headerIconWrapper}>
            <LinearGradient
              colors={['rgba(247, 187, 56, 0.3)', 'rgba(247, 187, 56, 0.05)']}
              style={styles.iconGradient}
            >
              <Ionicons name="book" size={32} color={theme.tint} />
            </LinearGradient>
          </View>
          <ThemedText style={styles.headerTitle}>限定日记</ThemedText>
          <ThemedText style={styles.headerSubtitle}>A small card for today</ThemedText>
        </Animated.View>

        {!!error && (
          <Animated.View
            entering={FadeInUp.duration(600)}
            layout={Layout.springify()}
            style={[styles.errorCard, { backgroundColor: isDark ? 'rgba(30,30,32,0.8)' : 'rgba(255,255,255,0.9)' }]}
          >
            <ThemedText style={styles.errorText}>{error}</ThemedText>
          </Animated.View>
        )}

        <Animated.View
          entering={FadeInUp.delay(150).duration(800)}
          layout={Layout.springify()}
          style={[styles.summaryCard, { backgroundColor: isDark ? 'rgba(30,30,32,0.8)' : 'rgba(255,255,255,0.9)' }]}
        >
          <ThemedText style={styles.sectionTitle}>今日一句</ThemedText>
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={theme.tint} />
              <ThemedText style={styles.loadingText}>正在寻找一句诗…</ThemedText>
            </View>
          ) : (
            <ThemedText style={styles.summaryText}>
              {poemText || summaryText || '这是值得关爱的一天。'}
            </ThemedText>
          )}
        </Animated.View>

        <Animated.View
          entering={FadeInUp.delay(250).duration(800)}
          layout={Layout.springify()}
          style={styles.cardSection}
        >
          <ThemedText style={styles.sectionTitle}>手账卡片</ThemedText>

          <View ref={cardCaptureRef} collapsable={false} style={styles.cardFrame}>
            <LinearGradient
              colors={isDark ? ['rgba(0,0,0,0.55)', 'rgba(200,145,22,0.15)'] : ['rgba(255,255,255,0.9)', 'rgba(247,187,56,0.20)']}
              style={StyleSheet.absoluteFill}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            />

            {imageUrl ? (
              <Animated.View entering={ZoomIn.duration(450)} style={styles.cardImageWrap}>
                <Image
                  source={{ uri: imageUrl }}
                  style={styles.cardImage}
                  resizeMode="cover"
                  onLoadEnd={() => setImageLoaded(true)}
                />
              </Animated.View>
            ) : (
              <View style={styles.cardPlaceholder}>
                <Ionicons name="sparkles" size={26} color={theme.tint} style={{ opacity: 0.9, marginBottom: 10 }} />
                <ThemedText style={styles.placeholderText}>
                  {polling ? '正在生成卡片…' : '等待生成卡片…'}
                </ThemedText>
              </View>
            )}

            <View pointerEvents="none" style={styles.dateWatermark}>
              <ThemedText style={styles.dateWatermarkText}>{recordDateText}</ThemedText>
            </View>
          </View>

          {imageUrl && (
            <TouchableOpacity
              style={[styles.downloadBtn, { backgroundColor: isDark ? 'rgba(30,30,32,0.7)' : 'rgba(255,255,255,0.85)' }]}
              activeOpacity={0.8}
              onPress={handleDownloadCard}
              disabled={downloading}
            >
              <View style={styles.downloadBtnInner}>
                {downloading ? (
                  <ActivityIndicator color={theme.tint} />
                ) : (
                  <Ionicons name="download-outline" size={18} color={theme.icon} />
                )}
                <ThemedText style={styles.downloadBtnText}>
                  {downloading ? '正在保存…' : '下载到相册'}
                </ThemedText>
              </View>
            </TouchableOpacity>
          )}
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: isDark ? '#151718' : '#ffffff', borderTopColor: isDark ? '#2C2C2E' : '#f0f0f0' }]}>
        <TouchableOpacity
          style={styles.ctaButton}
          onPress={handleGetSuggestion}
          activeOpacity={0.8}
          disabled={generatingSuggestion}
        >
          <LinearGradient
            colors={['#4A90E2', '#357ABD']}
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
          />
          {generatingSuggestion ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="bulb-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
              <ThemedText style={styles.ctaText}>获取建议</ThemedText>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  contentContainer: {
    padding: 20,
    paddingTop: 60,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  headerIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginBottom: 12,
    overflow: 'hidden',
  },
  iconGradient: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 26, fontWeight: '700', marginBottom: 4 },
  headerSubtitle: { fontSize: 14, opacity: 0.6 },
  errorCard: { borderRadius: 16, padding: 14, marginBottom: 16 },
  errorText: { fontSize: 13, opacity: 0.85 },
  summaryCard: { borderRadius: 18, padding: 18, marginBottom: 18 },
  sectionTitle: { fontSize: 14, fontWeight: '600', marginBottom: 10, opacity: 0.8 },
  summaryText: { fontSize: 16, lineHeight: 24 },
  loadingRow: { flexDirection: 'row', alignItems: 'center' },
  loadingText: { marginLeft: 10, opacity: 0.7 },
  cardSection: { marginBottom: 24 },
  cardFrame: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 18,
    overflow: 'hidden',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(247, 187, 56, 0.18)',
  },
  cardImageWrap: { flex: 1 },
  cardImage: { width: '100%', height: '100%' },
  cardPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  placeholderText: { fontSize: 14, opacity: 0.85, marginBottom: 6 },
  placeholderSubText: { fontSize: 12, opacity: 0.55, textAlign: 'center' },
  downloadBtn: {
    marginTop: 12,
    alignSelf: 'center',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(247, 187, 56, 0.18)',
  },
  downloadBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  downloadBtnText: {
    fontSize: 14,
    opacity: 0.85,
  },
  dateWatermark: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  dateWatermarkText: {
    fontSize: 12,
    opacity: 0.92,
    color: 'rgba(255,255,255,0.88)',
    letterSpacing: 0.2,
  },
  footer: {
    padding: 20,
    paddingBottom: 40,
    borderTopWidth: 1,
  },
  ctaButton: {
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
  ctaText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 1,
    zIndex: 1,
  },
});

