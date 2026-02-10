import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
    Dimensions,
    LayoutChangeEvent,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    useColorScheme,
    View
} from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

const { width } = Dimensions.get('window');

const TIMELINE_DATA = [
    {
        time: '21 天后',
        title: '整合应用​',
        desc: '​将习得的方法融入日常生活，灵活地与各种情绪共处。',
        icon: 'happy', // 使用笑脸代表全新的自己
        color: '#F7BB38',
        align: 'right'
    },
    {
        time: '14 天后',
        title: '能力构建​',
        desc: '练习更具体的情绪调节策略，构建自主管理情绪的能力。',
        icon: 'lock-open', // 使用打开的锁代表突破
        color: '#F7BB38',
        align: 'left'
    },
    {
        time: '第 7 天',
        title: '模式觉察',
        desc: '回顾情绪波动，识别自己的情绪触发场景与惯性反应模式。',
        icon: 'heart', // 使用心形代表爱自己
        color: '#F7BB38',
        align: 'right'
    },
    {
        time: '第 1 天',
        title: '初步认知​',
        desc: '学习觉察并为当下的情绪命名。',
        icon: 'location', // 起点
        color: '#F7BB38',
        align: 'left'
    }
];

// 闪烁星星组件
const Sparkle = ({ style, delay = 0, size = 16 }: { style?: any, delay?: number, size?: number }) => {
    const opacity = useSharedValue(0.4);
    const scale = useSharedValue(0.8);

    React.useEffect(() => {
        opacity.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 1500 }), withTiming(0.4, { duration: 1500 })), -1, true));
        scale.value = withDelay(delay, withRepeat(withSequence(withTiming(1.2, { duration: 1500 }), withTiming(0.8, { duration: 1500 })), -1, true));
    }, []);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: opacity.value,
        transform: [{ scale: scale.value }]
    }));

    return (
        <Animated.View style={[style, animatedStyle]}>
            <Ionicons name="star" size={size} color="#FFD700" />
        </Animated.View>
    );
};

export default function GuideScreen() {
    const router = useRouter();
    const { markGuideSeen } = useApp();
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const isDark = colorScheme === 'dark';

    const [itemsLayout, setItemsLayout] = useState<Record<number, { y: number }>>({});

    const handleStart = async () => {
        await markGuideSeen();
        router.replace('/video-session');
    };

    const handleItemLayout = (index: number, event: LayoutChangeEvent) => {
        const { y } = event.nativeEvent.layout;
        setItemsLayout(prev => {
            // 只有当y值改变很大时才更新，避免微小抖动导致的重绘
            if (prev[index] && Math.abs(prev[index].y - y) < 1) return prev;
            return { ...prev, [index]: { y } };
        });
    };

    // 计算SVG路径
    const curvePath = useMemo(() => {
        // 需要确保所有item的位置都已测量
        const indices = Object.keys(itemsLayout).map(Number).sort((a, b) => a - b);
        if (indices.length < TIMELINE_DATA.length) return '';

        let path = '';

        // 图标中心点参数
        const iconSize = 48;
        const iconMargin = 12; // marginHorizontal
        const iconCenterOffset = iconMargin + iconSize / 2;

        // 计算每个节点的中心坐标
        const points = indices.map(i => {
            const isRight = i % 2 === 0; // 偶数项 (图在左)
            // Left Item (Odd): Flex-Reverse -> Icon is at Right edge
            // Right Item (Even): Flex-Row -> Icon is at Left edge

            // 注意：width是屏幕宽度，timelineContainer可能有padding? 
            // 当前styles.timelineContainer没有paddingHorizontal，但styles.scrollContent有paddingHorizontal: 24
            // 所以timelineContainer的宽度是 width - 48
            // 实际上我们是在timelineContainer内部画SVG

            const containerWidth = width - 48; // screen padding 24*2

            const x = isRight
                ? iconCenterOffset // 左侧图标中心
                : containerWidth - iconCenterOffset; // 右侧图标中心

            const y = itemsLayout[i].y + iconSize / 2; // 图标垂直居中于Item顶部 (alignItems: flex-start)

            return { x, y };
        });

        if (points.length === 0) return '';

        // 构建贝塞尔曲线路径
        path = `M ${points[0].x} ${points[0].y}`;

        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];

            // 控制点计算 - 垂直方向的平滑过渡 (S型)
            // CP1 在 P1 下方，CP2 在 P2 上方
            const distY = p2.y - p1.y;
            const controlY = distY * 0.5; // 控制点张力

            const cp1x = p1.x;
            const cp1y = p1.y + controlY;

            const cp2x = p2.x;
            const cp2y = p2.y - controlY;

            path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
        }

        return path;
    }, [itemsLayout]);

    return (
        <ThemedView style={styles.container}>
            <LinearGradient
                colors={isDark ? ['#1a2e2e', '#000000'] : ['#FEE6CE', '#FEE6CE']}
                style={styles.backgroundGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
            />

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View entering={FadeInDown.delay(200).duration(800).springify()} style={styles.header}>
                    <ThemedText type="title" style={styles.titleLine1}>21天后，我们一起</ThemedText>
                    <View style={styles.titleRow}>
                        <Sparkle style={{ marginRight: 8, marginTop: -10 }} delay={0} size={20} />
                        <ThemedText type="title" style={styles.titleLine2}>成为更好的自己</ThemedText>
                        <Sparkle style={{ marginLeft: 8, marginTop: 10 }} delay={500} size={16} />
                        <Sparkle style={{ position: 'absolute', right: -20, top: -15 }} delay={1000} size={12} />
                    </View>
                </Animated.View>

                <View style={styles.timelineContainer}>
                    {/* SVG 背景曲线 */}
                    <View style={StyleSheet.absoluteFill} pointerEvents="none">
                        <Svg width="100%" height="100%">
                            <Path
                                d={curvePath}
                                stroke={theme.tint}
                                strokeWidth="2"
                                strokeDasharray="6, 6"
                                fill="none"
                                opacity={0.6}
                            />
                        </Svg>
                    </View>

                    {TIMELINE_DATA.map((item, index) => (
                        <Animated.View
                            key={index}
                            onLayout={(e) => handleItemLayout(index, e)}
                            entering={FadeInDown.delay(300 + index * 200).springify()}
                            style={[
                                styles.timelineItem,
                                index % 2 === 0 ? styles.timelineItemRight : styles.timelineItemLeft
                            ]}
                        >
                            {/* 图标节点 */}
                            <View style={[styles.nodeContainer, { backgroundColor: theme.background }]}>
                                <Ionicons name={item.icon as any} size={24} color={item.color} />
                            </View>

                            {/* 文本内容 */}
                            <View style={[
                                styles.textContainer,
                                index % 2 === 0 ? styles.textContainerRight : styles.textContainerLeft
                            ]}>
                                <ThemedText style={[styles.timeText, { color: item.color }]}>{item.time}</ThemedText>
                                <ThemedText style={styles.itemTitle}>{item.title}</ThemedText>
                                <ThemedText style={styles.itemDesc}>{item.desc}</ThemedText>
                            </View>
                        </Animated.View>
                    ))}
                </View>

                <Animated.View entering={FadeInDown.delay(1200)} style={styles.buttonWrapper}>
                    <TouchableOpacity
                        onPress={handleStart}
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
                            <ThemedText style={styles.buttonText}>Let's Go ！</ThemedText>
                        </LinearGradient>
                    </TouchableOpacity>
                </Animated.View>

            </ScrollView>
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
        bottom: 0,
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 60,
        paddingBottom: 40,
    },
    header: {
        alignItems: 'center',
        marginBottom: 40,
    },
    titleLine1: {
        fontSize: 20,
        fontWeight: '600',
        textAlign: 'center',
        color: '#2C3E50',
        marginBottom: 8,
        opacity: 0.8,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    titleLine2: {
        fontSize: 28,
        fontWeight: 'bold',
        textAlign: 'center',
        color: '#2C3E50',
        // 增加一点阴影让文字更突出
        textShadowColor: 'rgba(247, 187, 56, 0.3)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 4,
    },
    timelineContainer: {
        position: 'relative',
        paddingVertical: 10,
        marginBottom: 40,
    },
    timelineItem: {
        width: '100%',
        alignItems: 'flex-start', // 垂直方向顶部对齐
        marginBottom: 50, // 增加间距给曲线更多空间
        position: 'relative',
    },
    timelineItemLeft: {
        // 奇数项 (Index 1, 3): 图标在右
        flexDirection: 'row-reverse',
    },
    timelineItemRight: {
        // 偶数项 (Index 0, 2): 图标在左
        flexDirection: 'row',
    },
    nodeContainer: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        marginHorizontal: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
        zIndex: 2, // 确保图标在曲线上方
    },
    textContainer: {
        flex: 1,
        paddingVertical: 0, // 紧凑一点
        marginTop: 2, // 微调与图标的对齐
    },
    textContainerLeft: {
        alignItems: 'flex-end',
        textAlign: 'right',
        marginRight: 8, // 增加文字与图标间距
    },
    textContainerRight: {
        alignItems: 'flex-start',
        textAlign: 'left',
        marginLeft: 8,
    },
    timeText: {
        fontSize: 14,
        fontWeight: 'bold',
        marginBottom: 4,
        opacity: 0.9,
    },
    itemTitle: {
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 6,
        color: '#2C3E50',
    },
    itemDesc: {
        fontSize: 13,
        color: '#666',
        lineHeight: 20,
    },
    buttonWrapper: {
        width: '100%',
        marginTop: 'auto',
    },
    buttonContainer: {
        width: '100%',
    },
    gradientButton: {
        width: '100%',
        height: 56,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 5,
    },
    buttonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
        letterSpacing: 1,
    },
});
