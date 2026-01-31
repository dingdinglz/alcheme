import { ThemedText } from '@/components/themed-text';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Audio } from 'expo-av';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// 让炉子/瓶子在不同屏幕上自适应放大，但不溢出屏幕
const ANGER_FURNACE_W = Math.min(Math.round(SCREEN_WIDTH * 0.44), 182);
const ANGER_FURNACE_H = Math.round(ANGER_FURNACE_W * 1.25);
// 炉内碎片/灰烬再小一点，避免“溢出炉口”
const ANGER_FURNACE_CONTENT_W = Math.round(ANGER_FURNACE_W * 0.36);
const ANGER_FURNACE_CONTENT_H = Math.round(ANGER_FURNACE_H * 0.26);

// 瓶子再大一圈（不改渲染层级），让瓶身轮廓明显大于绿芽
// 额外用 SCREEN_WIDTH - 56 做兜底，避免在小屏上左右溢出（content 有水平 padding）
// 为了让“小草位置不变”，用“当前这一圈瓶子尺寸”作为定位参考，做居中补偿（见样式 angerSproutOverlayImg）
const ANGER_BOTTLE_POS_REF_W = Math.min(Math.round(SCREEN_WIDTH * 0.90), 400, SCREEN_WIDTH - 56);
const ANGER_BOTTLE_POS_REF_H = Math.round(ANGER_BOTTLE_POS_REF_W * 1.45);

// 再放大一圈
const ANGER_BOTTLE_W = Math.min(Math.round(SCREEN_WIDTH * 1.00), 460, SCREEN_WIDTH - 56);
const ANGER_BOTTLE_H = Math.round(ANGER_BOTTLE_W * 1.45);
// 绿芽大小保持不动：用旧的瓶子比例计算（与瓶子放大解耦）
const ANGER_SPROUT_BASE_W = Math.min(Math.round(SCREEN_WIDTH * 0.52), 210);
const ANGER_SPROUT_BASE_H = Math.round(ANGER_SPROUT_BASE_W * 1.45);
const ANGER_SPROUT_W = Math.round(ANGER_SPROUT_BASE_W * 0.58);
const ANGER_SPROUT_H = Math.round(ANGER_SPROUT_BASE_H * 0.62);

const ANGER_BOTTLE_DELTA_W = ANGER_BOTTLE_W - ANGER_BOTTLE_POS_REF_W;
const ANGER_BOTTLE_DELTA_H = ANGER_BOTTLE_H - ANGER_BOTTLE_POS_REF_H;
// 小草微调：额外向下偏移一点（不改变大小/层级）
const ANGER_SPROUT_EXTRA_DOWN = Math.round(ANGER_BOTTLE_POS_REF_H * 0.08);
// 小草微调：额外向右偏移一点（不改变大小/层级）
const ANGER_SPROUT_EXTRA_RIGHT = Math.round(ANGER_BOTTLE_POS_REF_W * 0.03);

// 愤怒动画素材
const ANGER_ASSETS = {
  hammer: require('@/assets/threeanimation_v2/three_animations/hammer.png'),
  stoneWhole: require('@/assets/threeanimation_v2/three_animations/anger_stone_whole.png'),
  stoneCrack1: require('@/assets/threeanimation_v2/three_animations/anger_stone_crack1.png'),
  stoneCrack2: require('@/assets/threeanimation_v2/three_animations/anger_stone_crack2.png'),
  stoneCrack3: require('@/assets/threeanimation_v2/three_animations/anger_stone_crack3.png'),
  fragmentsSmall: require('@/assets/threeanimation_v2/three_animations/anger_fragments_small.png'),
  fragmentsMedium: require('@/assets/threeanimation_v2/three_animations/anger_fragments_medium.png'),
  fragmentsFlat: require('@/assets/threeanimation_v2/three_animations/anger_fragments_flat.png'),
  ash: require('@/assets/threeanimation_v2/three_animations/anger_ash.png'),
  furnace: require('@/assets/threeanimation_v2/three_animations/anger_furnace.png'),
  handEmpty: require('@/assets/threeanimation_v2/three_animations/anger_hand_empty.png'),
  handFull: require('@/assets/threeanimation_v2/three_animations/anger_hand_full.png'),
  bottleAsh: require('@/assets/threeanimation_v2/three_animations/anger_bottle_ash.png'),
  sprout1: require('@/assets/threeanimation_v2/three_animations/sprout_01.png'),
  sprout2: require('@/assets/threeanimation_v2/three_animations/sprout_02.png'),
  sprout3: require('@/assets/threeanimation_v2/three_animations/sprout_03.png'),
  sprout4: require('@/assets/threeanimation_v2/three_animations/sprout_04.png'),
  // 注意：资源文件名为 sprout_5.png（不是 sprout_05.png）
  sprout5: require('@/assets/threeanimation_v2/three_animations/sprout_5.png'),
};

// 愤怒动画音效
const ANGER_SOUNDS = {
  hammerHit: require('@/assets/threeanimation_v2/three_animations/sfx_hammer_hit.mp3'),
  stoneCrack: require('@/assets/threeanimation_v2/three_animations/sfx_stone_crack.mp3'),
  fragmentsFall: require('@/assets/threeanimation_v2/three_animations/sfx_fragments_fall.mp3'),
  handCollect: require('@/assets/threeanimation_v2/three_animations/sfx_hand_collect.mp3'),
  furnaceOpen: require('@/assets/threeanimation_v2/three_animations/sfx_furnace_open.mp3'),
  furnaceBurn: require('@/assets/threeanimation_v2/three_animations/sfx_furnace_burn.mp3'),
  bottleOpen: require('@/assets/threeanimation_v2/three_animations/sfx_bottle_open.mp3'),
  ashPour: require('@/assets/threeanimation_v2/three_animations/sfx_ash_pour.mp3'),
  sproutGrow: require('@/assets/threeanimation_v2/three_animations/sfx_sprout_grow.mp3'),
  // 动画结束音效：使用你新增的 bingo
  // 注意：这里用小写扩展名，避免 Metro 因大小写导致无法解析资源
  complete: require('@/assets/threeanimation_v2/three_animations/bingo.mp3'),
};

// 平和动画素材
const CALM_ASSETS = {
  stoneWhole: require('@/assets/threeanimation/three_animations/anger_stone_whole.png'),
  stoneFew: require('@/assets/threeanimation/three_animations/calm_stone_few.png'),
  stonesMany: require('@/assets/threeanimation/three_animations/calm_stones_many.png'),
  handStones: require('@/assets/threeanimation/three_animations/calm_hand_stones.png'),
  bottleFull: require('@/assets/threeanimation/three_animations/calm_bottle_full.png'),
  windEffect: require('@/assets/threeanimation/three_animations/wind_effect.png'),
  handEmpty: require('@/assets/threeanimation/three_animations/anger_hand_empty.png'),
  bottleEmpty: require('@/assets/threeanimation/three_animations/anger_bottle_empty.png'),
  bottleLid: require('@/assets/threeanimation/three_animations/bottle_lid.png'),
};

// 积极动画素材
const POSITIVE_ASSETS = {
  hammer: require('@/assets/threeanimation/three_animations/hammer.png'),
  stoneWhole: require('@/assets/threeanimation/three_animations/anger_stone_whole.png'),
  stoneGlow1: require('@/assets/threeanimation/three_animations/positive_stone_glow1.png'),
  stoneGlow2: require('@/assets/threeanimation/three_animations/positive_stone_glow2.png'),
  stoneGlow3: require('@/assets/threeanimation/three_animations/positive_stone_glow3.png'),
  goldFragments: require('@/assets/threeanimation/three_animations/positive_gold_fragments.png'),
  handGold: require('@/assets/threeanimation/three_animations/positive_hand_gold.png'),
  bottleFull: require('@/assets/threeanimation/three_animations/positive_bottle_full.png'),
  handEmpty: require('@/assets/threeanimation/three_animations/anger_hand_empty.png'),
  bottleEmpty: require('@/assets/threeanimation/three_animations/anger_bottle_empty.png'),
  bottleLid: require('@/assets/threeanimation/three_animations/bottle_lid.png'),
};

type EmotionType = 'anger' | 'calm' | 'positive';

export default function RitualInteractiveScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const emotionType = (params.emotion as EmotionType) || 'anger';

  // 根据情绪类型选择对应的组件
  if (emotionType === 'anger') {
    return <AngerAnimation />;
  } else if (emotionType === 'calm') {
    return <CalmAnimation />;
  } else {
    return <PositiveAnimation />;
  }
}

// ==================== 愤怒动画组件 ====================
function AngerAnimation() {
  const router = useRouter();
  const [phase, setPhase] = useState<'hitting' | 'collecting' | 'furnace' | 'burning' | 'bottle' | 'complete'>('hitting');
  const [hitCount, setHitCount] = useState(0);
  const [stoneState, setStoneState] = useState<'whole' | 'crack1' | 'crack2' | 'crack3' | 'small' | 'medium' | 'flat' | 'ash'>('whole');
  const [handState, setHandState] = useState<'hidden' | 'empty' | 'full'>('hidden');
  const [furnaceState, setFurnaceState] = useState<'hidden' | 'closed' | 'open' | 'burning'>('hidden');
  const [bottleState, setBottleState] = useState<'hidden' | 'ash'>('hidden');
  const [sproutStage, setSproutStage] = useState(0);

  const hammerAnim = useRef(new Animated.Value(0)).current;
  const handPan = useRef(new Animated.ValueXY({ x: SCREEN_WIDTH / 2 - 40, y: SCREEN_HEIGHT * 0.4 })).current;
  const furnaceOpacity = useRef(new Animated.Value(0)).current;
  const bottleOpacity = useRef(new Animated.Value(0)).current;
  const furnaceContentOpacity = useRef(new Animated.Value(0)).current;
  const phaseRef = useRef(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // 音效播放函数
  const playSound = async (soundSource: any) => {
    try {
      const { sound } = await Audio.Sound.createAsync(soundSource);
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch (error) {
      console.log('Sound play error:', error);
    }
  };

  // 锤击动画 - 修正石头变化顺序，添加音效
  const runHitAnimation = useCallback(() => {
    if (phase !== 'hitting') return;
    if (hitCount >= 5) return;

    // 播放锤击音效
    playSound(ANGER_SOUNDS.hammerHit);

    Animated.sequence([
      Animated.timing(hammerAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(hammerAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      const next = hitCount + 1;
      setHitCount(next);

      // 敲击阶段不再使用 fragments_large：whole -> crack1 -> crack2 -> crack3 -> small -> medium -> collecting
      if (next === 1) {
        setStoneState('crack1');
        playSound(ANGER_SOUNDS.stoneCrack);
      } else if (next === 2) {
        setStoneState('crack2');
        playSound(ANGER_SOUNDS.stoneCrack);
      } else if (next === 3) {
        setStoneState('crack3');
        playSound(ANGER_SOUNDS.stoneCrack);
      } else if (next === 4) {
        setStoneState('small');
        playSound(ANGER_SOUNDS.fragmentsFall);
      } else if (next === 5) {
        setStoneState('medium');
        playSound(ANGER_SOUNDS.fragmentsFall);
        setTimeout(() => {
          setPhase('collecting');
          setHandState('empty');
        }, 500);
      }
    });
  }, [phase, hitCount, hammerAnim]);

  // 手部拖拽处理
  const panResponder = useRef(
    PanResponder.create({
      // 注意：PanResponder 只创建一次，不能直接闭包捕获 phase，否则会永远拿到初始值
      onStartShouldSetPanResponder: () => phaseRef.current === 'collecting' || phaseRef.current === 'furnace',
      onMoveShouldSetPanResponder: () => phaseRef.current === 'collecting' || phaseRef.current === 'furnace',
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        handPan.setOffset({
          x: handPan.x._value,
          y: handPan.y._value,
        });
        // 避免 offset + value 双重叠加导致手跳飞/看起来不动
        handPan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: handPan.x, dy: handPan.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: (_, gestureState) => {
        handPan.flattenOffset();
        const handX = handPan.x._value + SCREEN_WIDTH / 2 - 40;
        const handY = handPan.y._value + SCREEN_HEIGHT * 0.4;

        if (phaseRef.current === 'collecting') {
          // 检测是否接触碎片区域（石头区域）
          if (handY > SCREEN_HEIGHT * 0.3 && handY < SCREEN_HEIGHT * 0.5) {
            playSound(ANGER_SOUNDS.handCollect);
            setHandState('full');
            setFurnaceState('closed');
            Animated.timing(furnaceOpacity, {
              toValue: 1,
              duration: 300,
              useNativeDriver: true,
            }).start();
            setPhase('furnace');
          }
        } else if (phaseRef.current === 'furnace') {
          // 检测是否接触熔炉区域
          if (handX > SCREEN_WIDTH * 0.6 && handY < SCREEN_HEIGHT * 0.35) {
            playSound(ANGER_SOUNDS.furnaceOpen);
            setFurnaceState('open');
            setHandState('empty');

            setTimeout(() => {
              // 碎片进入熔炉，开始燃烧
              playSound(ANGER_SOUNDS.furnaceBurn);
              setFurnaceState('burning');
              setPhase('burning');
              // 显示熔炉内内容（先扁平碎片，再灰烬）
              Animated.timing(furnaceContentOpacity, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
              }).start();

              // 先显示扁平碎片
              setStoneState('flat');
              setTimeout(() => {
                // 再变为灰烬
                setStoneState('ash');
                setTimeout(() => {
                  // 炉内内容消失
                  Animated.timing(furnaceContentOpacity, {
                    toValue: 0,
                    duration: 500,
                    useNativeDriver: true,
                  }).start();

                  setTimeout(() => {
                    setStoneState('whole'); // 隐藏炉内内容
                    setFurnaceState('hidden');
                    setPhase('bottle');

                    // 直接进入 bottle_ash（不再显示 empty/seed/sprout 瓶身）
                    setBottleState('ash');
                    Animated.timing(bottleOpacity, {
                      toValue: 1,
                      duration: 300,
                      useNativeDriver: true,
                    }).start();

                    // 瓶子出现 + 倒灰音效
                    playSound(ANGER_SOUNDS.bottleOpen);
                    setTimeout(() => playSound(ANGER_SOUNDS.ashPour), 300);

                    // 开始芽生长：sprout_01 -> ... -> sprout_05
                    setTimeout(() => {
                      setSproutStage(0);
                      animateSproutGrowth();
                    }, 600);
                  }, 500);
                }, 900);
              }, 900);
            }, 500);
          }
        }
      },
    })
  ).current;

  // 绿芽生长动画
  const animateSproutGrowth = () => {
    let stage = 0;
    const interval = setInterval(() => {
      stage += 1;
      setSproutStage(stage);
      // 每一阶段都播放一次生长音效（先用同一个音效，后续如有多段音频可在此替换）
      playSound(ANGER_SOUNDS.sproutGrow);
      if (stage >= 5) {
        clearInterval(interval);
        playSound(ANGER_SOUNDS.complete);
        setTimeout(() => setPhase('complete'), 500);
      }
    }, 650);
  };

  // 锤子动画插值 - 让锤子真正接触到石头
  const hammerRotate = hammerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['20deg', '-10deg'],
  });
  const hammerTranslateY = hammerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-60, 40],
  });

  // 获取当前石头图片
  const getStoneImage = () => {
    switch (stoneState) {
      case 'whole': return ANGER_ASSETS.stoneWhole;
      case 'crack1': return ANGER_ASSETS.stoneCrack1;
      case 'crack2': return ANGER_ASSETS.stoneCrack2;
      case 'crack3': return ANGER_ASSETS.stoneCrack3;
      case 'small': return ANGER_ASSETS.fragmentsSmall;
      case 'medium': return ANGER_ASSETS.fragmentsMedium;
      case 'flat': return ANGER_ASSETS.fragmentsFlat;
      case 'ash': return ANGER_ASSETS.ash;
    }
  };

  // 获取绿芽图片
  const getSproutImage = () => {
    const sprouts = [
      ANGER_ASSETS.sprout1,
      ANGER_ASSETS.sprout2,
      ANGER_ASSETS.sprout3,
      ANGER_ASSETS.sprout4,
      ANGER_ASSETS.sprout5,
    ];
    return sprouts[sproutStage - 1] || sprouts[0];
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar} pointerEvents="box-none">
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <ThemedText style={styles.title}>击碎愤怒原石</ThemedText>

        {phase === 'hitting' && (
          <>
            <TouchableOpacity
              style={styles.hammerTouchArea}
              onPress={runHitAnimation}
            >
              <Animated.View
                style={[
                  styles.hammerWrap,
                  {
                    transform: [{ rotate: hammerRotate }, { translateY: hammerTranslateY }],
                  },
                ]}
              >
                <Image source={ANGER_ASSETS.hammer} style={styles.hammerImg} resizeMode="contain" />
              </Animated.View>
            </TouchableOpacity>

            <View style={styles.stoneArea}>
              <Image
                source={getStoneImage()}
                style={[styles.stoneImg, stoneState === 'crack1' ? styles.stoneImgCrack1 : null]}
                resizeMode="contain"
              />
            </View>

            <ThemedText style={styles.hint}>
              {hitCount === 0 ? '点击锤子敲击石头' : `再敲 ${5 - hitCount} 次`}
            </ThemedText>
          </>
        )}

        {(phase === 'collecting' || phase === 'furnace' || phase === 'burning') && (
          <>
            {phase === 'collecting' && (
              <View style={styles.stoneArea}>
                <Image
                  source={ANGER_ASSETS.fragmentsMedium}
                  style={styles.stoneImg}
                  resizeMode="contain"
                />
              </View>
            )}

            {(phase === 'furnace' || phase === 'burning') && (
              <>
                {phase === 'furnace' && (
                  <View style={styles.stoneArea}>
                    <Image
                      source={ANGER_ASSETS.fragmentsMedium}
                      style={styles.stoneImg}
                      resizeMode="contain"
                    />
                  </View>
                )}

                {furnaceState !== 'hidden' && (
                  <Animated.View style={[styles.furnaceArea, { opacity: furnaceOpacity }]}>
                    <Image
                      source={ANGER_ASSETS.furnace}
                      style={styles.furnaceImg}
                      resizeMode="contain"
                    />
                    {phase === 'burning' && (stoneState === 'flat' || stoneState === 'ash') && (
                      <Animated.View style={[styles.furnaceContent, { opacity: furnaceContentOpacity }]}>
                        <Image
                          source={stoneState === 'ash' ? ANGER_ASSETS.ash : ANGER_ASSETS.fragmentsFlat}
                          style={styles.furnaceContentImg}
                          resizeMode="contain"
                        />
                      </Animated.View>
                    )}
                  </Animated.View>
                )}
              </>
            )}

            {handState !== 'hidden' && (phase === 'collecting' || phase === 'furnace') && (
              <Animated.View
                {...panResponder.panHandlers}
                style={[
                  styles.handArea,
                  {
                    transform: [
                      { translateX: handPan.x },
                      { translateY: handPan.y },
                    ],
                  },
                ]}
              >
                <Image
                  source={handState === 'empty' ? ANGER_ASSETS.handEmpty : ANGER_ASSETS.handFull}
                  style={styles.handImg}
                  resizeMode="contain"
                />
              </Animated.View>
            )}

            <ThemedText style={styles.hint}>
              {phase === 'collecting' ? '拖动空手收集碎片' : phase === 'furnace' ? '拖动手到熔炉' : '熔炉焚烧中...'}
            </ThemedText>
          </>
        )}

        {(phase === 'bottle' || phase === 'complete') && bottleState !== 'hidden' && (
          <Animated.View style={[styles.angerBottleArea, { opacity: bottleOpacity }]}>
            <Image
              source={ANGER_ASSETS.bottleAsh}
              style={styles.angerBottleImg}
              resizeMode="contain"
            />
            {sproutStage > 0 && (
              <Image
                source={getSproutImage()}
                style={styles.angerSproutOverlayImg}
                resizeMode="contain"
              />
            )}
          </Animated.View>
        )}

        {phase === 'complete' && (
          <>
            <ThemedText style={styles.completeText}>炼金完成，绿芽已生</ThemedText>
            <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
              <ThemedText style={styles.doneButtonText}>完成</ThemedText>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

// ==================== 平和动画组件 ====================
function CalmAnimation() {
  const router = useRouter();
  const [phase, setPhase] = useState<'blowing' | 'collecting' | 'bottling' | 'complete'>('blowing');
  const [blowCount, setBlowCount] = useState(0);
  const [stoneState, setStoneState] = useState<'whole' | 'few' | 'many'>('whole');
  const [handState, setHandState] = useState<'hidden' | 'empty' | 'full'>('hidden');
  const [bottleState, setBottleState] = useState<'hidden' | 'empty' | 'full'>('hidden');
  const [showWind, setShowWind] = useState(false);

  const windOpacity = useRef(new Animated.Value(0)).current;
  const handPan = useRef(new Animated.ValueXY({ x: SCREEN_WIDTH / 2 - 40, y: SCREEN_HEIGHT * 0.6 })).current;
  const bottleOpacity = useRef(new Animated.Value(0)).current;
  const phaseRef = useRef(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // 风吹动画
  const runBlowAnimation = useCallback(() => {
    if (phase !== 'blowing') return;

    setShowWind(true);
    Animated.sequence([
      Animated.timing(windOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(windOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowWind(false);
      const next = blowCount + 1;
      setBlowCount(next);

      if (next === 1) {
        setStoneState('few');
      } else if (next === 2) {
        setStoneState('many');
        setTimeout(() => {
          setPhase('collecting');
          setHandState('empty');
          setBottleState('empty');
          Animated.timing(bottleOpacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }).start();
        }, 500);
      }
    });
  }, [phase, blowCount, windOpacity, bottleOpacity]);

  // 手部拖拽处理
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => phaseRef.current === 'collecting' || phaseRef.current === 'bottling',
      onMoveShouldSetPanResponder: () => phaseRef.current === 'collecting' || phaseRef.current === 'bottling',
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        handPan.setOffset({
          x: handPan.x._value,
          y: handPan.y._value,
        });
        handPan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: handPan.x, dy: handPan.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: (_, gestureState) => {
        handPan.flattenOffset();
        const handX = handPan.x._value + SCREEN_WIDTH / 2;
        const handY = handPan.y._value + SCREEN_HEIGHT * 0.6;

        if (phaseRef.current === 'collecting') {
          // 检测是否接触石头区域
          if (handY > SCREEN_HEIGHT * 0.35 && handY < SCREEN_HEIGHT * 0.55) {
            setHandState('full');
            setPhase('bottling');
          }
        } else if (phaseRef.current === 'bottling') {
          // 检测是否接触瓶子区域
          if (handX > SCREEN_WIDTH * 0.65 && handY < SCREEN_HEIGHT * 0.4) {
            setHandState('hidden');
            setBottleState('full');
            setTimeout(() => {
              setPhase('complete');
            }, 800);
          }
        }
      },
    })
  ).current;

  const getStoneImage = () => {
    switch (stoneState) {
      case 'whole': return CALM_ASSETS.stoneWhole;
      case 'few': return CALM_ASSETS.stoneFew;
      case 'many': return CALM_ASSETS.stonesMany;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar} pointerEvents="box-none">
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <ThemedText style={styles.title}>平和之风</ThemedText>

        {phase === 'blowing' && (
          <>
            <View style={styles.stoneArea}>
              <Image
                source={getStoneImage()}
                style={styles.stoneImg}
                resizeMode="contain"
              />
              {showWind && (
                <Animated.Image
                  source={CALM_ASSETS.windEffect}
                  style={[styles.windEffect, { opacity: windOpacity }]}
                  resizeMode="contain"
                />
              )}
            </View>

            <TouchableOpacity
              style={styles.windButton}
              onPress={runBlowAnimation}
            >
              <ThemedText style={styles.windButtonText}>吹风</ThemedText>
            </TouchableOpacity>

            <ThemedText style={styles.hint}>
              {blowCount === 0 ? '点击吹风' : '再吹一次'}
            </ThemedText>
          </>
        )}

        {(phase === 'collecting' || phase === 'bottling') && (
          <>
            <View style={styles.stoneArea}>
              <Image
                source={CALM_ASSETS.stonesMany}
                style={styles.stoneImg}
                resizeMode="contain"
              />
            </View>

            {bottleState !== 'hidden' && (
              <Animated.View style={[styles.bottleAreaPositioned, { opacity: bottleOpacity }]}>
                <Image
                  source={bottleState === 'full' ? CALM_ASSETS.bottleFull : CALM_ASSETS.bottleEmpty}
                  style={styles.bottleImg}
                  resizeMode="contain"
                />
              </Animated.View>
            )}

            {handState !== 'hidden' && (
              <Animated.View
                {...panResponder.panHandlers}
                style={[
                  styles.handArea,
                  {
                    transform: [
                      { translateX: handPan.x },
                      { translateY: handPan.y },
                    ],
                  },
                ]}
              >
                <Image
                  source={handState === 'empty' ? CALM_ASSETS.handEmpty : CALM_ASSETS.handStones}
                  style={styles.handImg}
                  resizeMode="contain"
                />
              </Animated.View>
            )}

            <ThemedText style={styles.hint}>
              {phase === 'collecting' ? '拖动空手收集石头' : '拖动手到瓶子'}
            </ThemedText>
          </>
        )}

        {phase === 'complete' && (
          <>
            <Animated.View style={[styles.bottleArea, { opacity: bottleOpacity }]}>
              <Image
                source={CALM_ASSETS.bottleFull}
                style={styles.bottleImg}
                resizeMode="contain"
              />
            </Animated.View>
            <ThemedText style={styles.completeText}>平和完成</ThemedText>
            <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
              <ThemedText style={styles.doneButtonText}>完成</ThemedText>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

// ==================== 积极动画组件 ====================
function PositiveAnimation() {
  const router = useRouter();
  const [phase, setPhase] = useState<'hitting' | 'collecting' | 'bottling' | 'complete'>('hitting');
  const [hitCount, setHitCount] = useState(0);
  const [stoneState, setStoneState] = useState<'whole' | 'glow1' | 'glow2' | 'glow3' | 'gold'>('whole');
  const [handState, setHandState] = useState<'hidden' | 'empty' | 'full'>('hidden');
  const [bottleState, setBottleState] = useState<'hidden' | 'empty' | 'full'>('hidden');

  const hammerAnim = useRef(new Animated.Value(0)).current;
  const handPan = useRef(new Animated.ValueXY({ x: SCREEN_WIDTH / 2 - 40, y: SCREEN_HEIGHT * 0.6 })).current;
  const bottleOpacity = useRef(new Animated.Value(0)).current;
  const phaseRef = useRef(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // 锤击动画
  const runHitAnimation = useCallback(() => {
    if (phase !== 'hitting') return;

    Animated.sequence([
      Animated.timing(hammerAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(hammerAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start(() => {
      const next = hitCount + 1;
      setHitCount(next);

      if (next === 1) {
        setStoneState('glow1');
      } else if (next === 2) {
        setStoneState('glow2');
      } else if (next === 3) {
        setStoneState('glow3');
        setTimeout(() => {
          setStoneState('gold');
          setTimeout(() => {
            setPhase('collecting');
            setHandState('empty');
            setBottleState('empty');
            Animated.timing(bottleOpacity, {
              toValue: 1,
              duration: 300,
              useNativeDriver: true,
            }).start();
          }, 500);
        }, 300);
      }
    });
  }, [phase, hitCount, hammerAnim, bottleOpacity]);

  // 手部拖拽处理
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => phaseRef.current === 'collecting' || phaseRef.current === 'bottling',
      onMoveShouldSetPanResponder: () => phaseRef.current === 'collecting' || phaseRef.current === 'bottling',
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        handPan.setOffset({
          x: handPan.x._value,
          y: handPan.y._value,
        });
        handPan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: handPan.x, dy: handPan.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: (_, gestureState) => {
        handPan.flattenOffset();
        const handX = handPan.x._value + SCREEN_WIDTH / 2;
        const handY = handPan.y._value + SCREEN_HEIGHT * 0.6;

        if (phaseRef.current === 'collecting') {
          // 检测是否接触金矿石区域
          if (handY > SCREEN_HEIGHT * 0.35 && handY < SCREEN_HEIGHT * 0.55) {
            setHandState('full');
            setPhase('bottling');
          }
        } else if (phaseRef.current === 'bottling') {
          // 检测是否接触瓶子区域
          if (handX > SCREEN_WIDTH * 0.65 && handY < SCREEN_HEIGHT * 0.4) {
            setHandState('hidden');
            setBottleState('full');
            setTimeout(() => {
              setPhase('complete');
            }, 800);
          }
        }
      },
    })
  ).current;

  const hammerRotate = hammerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['20deg', '-30deg'],
  });
  const hammerTranslateY = hammerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-80, 20],
  });

  const getStoneImage = () => {
    switch (stoneState) {
      case 'whole': return POSITIVE_ASSETS.stoneWhole;
      case 'glow1': return POSITIVE_ASSETS.stoneGlow1;
      case 'glow2': return POSITIVE_ASSETS.stoneGlow2;
      case 'glow3': return POSITIVE_ASSETS.stoneGlow3;
      case 'gold': return POSITIVE_ASSETS.goldFragments;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar} pointerEvents="box-none">
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <ThemedText style={styles.title}>积极金光</ThemedText>

        {phase === 'hitting' && (
          <>
            <TouchableOpacity
              style={styles.hammerTouchArea}
              onPress={runHitAnimation}
            >
              <Animated.View
                style={[
                  styles.hammerWrap,
                  {
                    transform: [{ rotate: hammerRotate }, { translateY: hammerTranslateY }],
                  },
                ]}
              >
                <Image source={POSITIVE_ASSETS.hammer} style={styles.hammerImg} resizeMode="contain" />
              </Animated.View>
            </TouchableOpacity>

            <View style={styles.stoneArea}>
              <Image
                source={getStoneImage()}
                style={styles.stoneImg}
                resizeMode="contain"
              />
            </View>

            <ThemedText style={styles.hint}>
              {hitCount === 0 ? '点击锤子敲击石头' : `再敲 ${3 - hitCount} 次`}
            </ThemedText>
          </>
        )}

        {(phase === 'collecting' || phase === 'bottling') && (
          <>
            <View style={styles.stoneArea}>
              <Image
                source={POSITIVE_ASSETS.goldFragments}
                style={styles.stoneImg}
                resizeMode="contain"
              />
            </View>

            {bottleState !== 'hidden' && (
              <Animated.View style={[styles.bottleAreaPositioned, { opacity: bottleOpacity }]}>
                <Image
                  source={bottleState === 'full' ? POSITIVE_ASSETS.bottleFull : POSITIVE_ASSETS.bottleEmpty}
                  style={styles.bottleImg}
                  resizeMode="contain"
                />
              </Animated.View>
            )}

            {handState !== 'hidden' && (
              <Animated.View
                {...panResponder.panHandlers}
                style={[
                  styles.handArea,
                  {
                    transform: [
                      { translateX: handPan.x },
                      { translateY: handPan.y },
                    ],
                  },
                ]}
              >
                <Image
                  source={handState === 'empty' ? POSITIVE_ASSETS.handEmpty : POSITIVE_ASSETS.handGold}
                  style={styles.handImg}
                  resizeMode="contain"
                />
              </Animated.View>
            )}

            <ThemedText style={styles.hint}>
              {phase === 'collecting' ? '拖动空手收集金矿石' : '拖动手到瓶子'}
            </ThemedText>
          </>
        )}

        {phase === 'complete' && (
          <>
            <Animated.View style={[styles.bottleArea, { opacity: bottleOpacity }]}>
              <Image
                source={POSITIVE_ASSETS.bottleFull}
                style={styles.bottleImg}
                resizeMode="contain"
              />
            </Animated.View>
            <ThemedText style={styles.completeText}>积极完成，金光闪闪</ThemedText>
            <TouchableOpacity style={styles.doneButton} onPress={() => router.back()}>
              <ThemedText style={styles.doneButtonText}>完成</ThemedText>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 56 : 48,
    paddingHorizontal: 16,
    zIndex: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  title: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 100 : 80,
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffd700',
  },
  stoneArea: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -20,
  },
  stoneImg: {
    width: 180,
    height: 180,
  },
  // crack1 这张素材本身视觉上偏小，单独放大一点保持连贯
  stoneImgCrack1: {
    transform: [{ scale: 1.08 }],
  },
  hammerTouchArea: {
    padding: 20,
    marginBottom: -40,
  },
  hammerWrap: {
    width: 100,
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hammerImg: {
    width: 100,
    height: 140,
  },
  hint: {
    marginTop: 16,
    fontSize: 16,
    color: 'rgba(255,255,255,0.9)',
  },
  handArea: {
    position: 'absolute',
    width: 80,
    height: 80,
  },
  handImg: {
    width: 80,
    height: 80,
  },
  furnaceArea: {
    position: 'absolute',
    top: 90,
    right: 24,
    width: ANGER_FURNACE_W,
    height: ANGER_FURNACE_H,
  },
  furnaceImg: {
    width: ANGER_FURNACE_W,
    height: ANGER_FURNACE_H,
  },
  furnaceContent: {
    position: 'absolute',
    // 炉子内部内容区域（碎片/灰烬），随炉子放大但保持略小，避免“灰溢出”
    top: Math.round(ANGER_FURNACE_H * 0.42),
    // 炉内第一个图稍微往左一点
    left: Math.round(ANGER_FURNACE_W * 0.30),
    width: ANGER_FURNACE_CONTENT_W,
    height: ANGER_FURNACE_CONTENT_H,
    justifyContent: 'center',
    alignItems: 'center',
  },
  furnaceContentImg: {
    width: ANGER_FURNACE_CONTENT_W,
    height: ANGER_FURNACE_CONTENT_H,
  },
  // 默认瓶子样式（平和/积极用）
  bottleArea: {
    width: 140,
    height: 200,
    marginBottom: 24,
    position: 'relative',
  },
  bottleAreaPositioned: {
    position: 'absolute',
    top: 120,
    right: 50,
    width: 140,
    height: 200,
  },
  bottleImg: {
    width: 140,
    height: 200,
  },
  // 愤怒仪式：瓶子更大两圈 + 芽不溢出
  angerBottleArea: {
    width: ANGER_BOTTLE_W,
    height: ANGER_BOTTLE_H,
    marginBottom: 24,
    position: 'relative',
  },
  angerBottleImg: {
    width: ANGER_BOTTLE_W,
    height: ANGER_BOTTLE_H,
  },
  angerSproutOverlayImg: {
    position: 'absolute',
    // 绿芽位置略往下，保证最高点落在瓶子“空腔”内
    // 瓶子放大后，绿芽相对位置需要往右下校正一点
    // 小草位置不变：父容器居中时，瓶子变大导致容器左上角往外扩张（-Δ/2），这里 +Δ/2 抵消
    left: Math.round(ANGER_BOTTLE_POS_REF_W * 0.30 + ANGER_BOTTLE_DELTA_W / 2 + ANGER_SPROUT_EXTRA_RIGHT),
    top: Math.round(ANGER_BOTTLE_POS_REF_H * 0.41 + ANGER_BOTTLE_DELTA_H / 2 + ANGER_SPROUT_EXTRA_DOWN),
    width: ANGER_SPROUT_W,
    height: ANGER_SPROUT_H,
  },
  windEffect: {
    position: 'absolute',
    width: 200,
    height: 200,
  },
  windButton: {
    paddingVertical: 14,
    paddingHorizontal: 40,
    backgroundColor: 'rgba(74,222,200,0.3)',
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#4adec8',
    marginBottom: 16,
  },
  windButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  completeText: {
    fontSize: 18,
    color: '#4ade80',
    marginBottom: 32,
  },
  doneButton: {
    paddingVertical: 14,
    paddingHorizontal: 40,
    backgroundColor: 'rgba(74,222,128,0.3)',
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#4ade80',
  },
  doneButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});

