# 🎭 三种情绪动画 - iOS App 完整素材包

## 📱 在线预览

**主页面**: https://3xropknwcfhvw.ok.kimi.link

**三个动画页面**:
- 🔥 愤怒动画: `anger_animation.html`
- 🌊 平和动画: `calm_animation.html`  
- ⭐ 积极动画: `positive_animation.html`

---

## 🎬 动画流程

### 🔥 愤怒情绪动画

```
步骤1: 锤击石头（3次）
    - 锤子触碰石头（不是悬空）
    - 每次锤击有音效
    - 石头状态变化: 完整 → 轻微裂纹 → 更多裂纹 → 严重破碎
    
步骤2: 碎片掉落
    - 碎片逐渐堆积: 小堆 → 中堆 → 大堆
    
步骤3: 空手收集碎片
    - 空手移动到碎片位置
    - 手变成盛满碎片
    - 拖到熔炉
    
步骤4: 熔炉焚烧
    - 熔炉玻璃门打开
    - 放入碎片
    - 碎片从小堆变平坦
    
步骤5: 灰烬入瓶
    - 熔炉打开
    - 灰烬倒入玻璃瓶
    
步骤6: 绿芽生长
    - 瓶中出现种子
    - 种子发芽
    - 芽长大（5个阶段）
```

### 🌊 平和情绪动画

```
步骤1: 风吹石头（2次）
    - 风效果动画
    - 每次风吹音效
    
步骤2: 石头变化
    - 大石头 → 几个圆润石头
    - 几个圆润石头 → 很多圆润小石头
    
步骤3: 空手收集
    - 空手移动到石头位置
    - 手变成盛满圆润石头
    
步骤4: 放入瓶中
    - 瓶子盖子打开
    - 石头倒入瓶中
    - 盖子关闭
```

### ⭐ 积极情绪动画

```
步骤1: 锤击石头（3次）
    - 锤子触碰石头
    - 每次锤击有音效
    - 金色光芒效果
    - 石头状态变化: 完整 → 金光透出 → 更多金光 → 大量金色矿石显露
    
步骤2: 金色矿石显现
    - 金色矿石碎片出现
    - 闪闪发光效果
    
步骤3: 空手收集
    - 空手移动到金矿石位置
    - 手变成盛满金矿石
    
步骤4: 放入瓶中
    - 瓶子盖子打开
    - 金矿石倒入瓶中
    - 盖子关闭
    - 金光闪闪效果
```

---

## 📦 素材清单

### 愤怒动画素材

| 文件名 | 说明 |
|--------|------|
| `anger_stone_whole.png` | 完整石头 |
| `anger_stone_crack1.png` | 轻微裂纹 |
| `anger_stone_crack2.png` | 更多裂纹 |
| `anger_stone_crack3.png` | 严重破碎 |
| `anger_fragments_small.png` | 小堆碎片 |
| `anger_fragments_medium.png` | 中堆碎片 |
| `anger_fragments_large.png` | 大堆碎片 |
| `anger_fragments_flat.png` | 平坦碎片（熔炉中）|
| `anger_ash.png` | 灰烬 |
| `anger_furnace.png` | 熔炉 |
| `anger_hand_empty.png` | 空手 |
| `anger_hand_full.png` | 满手碎片 |
| `anger_bottle_empty.png` | 空瓶 |
| `anger_bottle_ash.png` | 有灰烬的瓶子 |
| `anger_bottle_seed.png` | 有种子的瓶子 |
| `anger_bottle_sprout.png` | 有绿芽的瓶子 |

### 平和动画素材

| 文件名 | 说明 |
|--------|------|
| `calm_stone_few.png` | 几个圆润石头 |
| `calm_stones_many.png` | 很多圆润石头 |
| `calm_hand_stones.png` | 手捧圆润石头 |
| `calm_bottle_full.png` | 装满圆润石头的瓶子 |
| `wind_effect.png` | 风效果 |

### 积极动画素材

| 文件名 | 说明 |
|--------|------|
| `positive_stone_glow1.png` | 轻微金光 |
| `positive_stone_glow2.png` | 更多金光 |
| `positive_stone_glow3.png` | 大量金色矿石 |
| `positive_gold_fragments.png` | 金色矿石碎片 |
| `positive_hand_gold.png` | 手捧金矿石 |
| `positive_bottle_full.png` | 装满金矿石的瓶子 |

### 通用素材

| 文件名 | 说明 |
|--------|------|
| `hammer.png` | 锤子 |
| `bottle_lid.png` | 瓶盖 |
| `sprout_01.png` - `sprout_05.png` | 绿芽生长5个阶段 |

---

## 🎨 设计特点

### 愤怒动画
- 深紫色/暗红色背景
- 震动效果
- 破碎音效
- 碎片堆积动画

### 平和动画
- 浅蓝色/浅绿色背景
- 柔和过渡
- 风声音效
- 粒子漂浮效果

### 积极动画
- 金黄色/暖色调背景
- 金光闪闪效果
- 金色音效
- 星星闪烁效果

---

## 📱 iOS 实现建议

### 震动效果
```swift
import AudioToolbox

// 锤击震动
AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)

// 或使用 Haptic Feedback
let impactFeedback = UIImpactFeedbackGenerator(style: .heavy)
impactFeedback.impactOccurred()
```

### 音效播放
```swift
import AVFoundation

let player = try? AVAudioPlayer(contentsOf: url)
player?.play()
```

### 动画实现
```swift
// 锤子挥动
UIView.animate(withDuration: 0.3) {
    hammer.transform = CGAffineTransform(rotationAngle: 0)
        .translatedBy(x: 0, y: 120)
}

// 石头状态切换
stoneImageView.image = UIImage(named: "anger_stone_crack1")

// 碎片掉落
UIView.animate(withDuration: 1.0, delay: 0, options: .curveEaseIn) {
    fragment.frame.origin.y += 200
    fragment.transform = CGAffineTransform(rotationAngle: .pi * 4)
}
```

### 粒子效果
```swift
let emitterLayer = CAEmitterLayer()
emitterLayer.emitterPosition = CGPoint(x: 190, y: 280)
// ... 配置粒子参数
view.layer.addSublayer(emitterLayer)
```

---

## 📂 文件结构

```
three_animations/
├── index.html                  # 主页面
├── anger_animation.html        # 愤怒动画
├── calm_animation.html         # 平和动画
├── positive_animation.html     # 积极动画
├── README.md                   # 本说明文档
│
├── anger_stone_whole.png       # 愤怒-完整石头
├── anger_stone_crack1.png      # 愤怒-轻微裂纹
├── anger_stone_crack2.png      # 愤怒-更多裂纹
├── anger_stone_crack3.png      # 愤怒-严重破碎
├── anger_fragments_small.png   # 愤怒-小堆碎片
├── anger_fragments_medium.png  # 愤怒-中堆碎片
├── anger_fragments_large.png   # 愤怒-大堆碎片
├── anger_fragments_flat.png    # 愤怒-平坦碎片
├── anger_ash.png               # 愤怒-灰烬
├── anger_furnace.png           # 愤怒-熔炉
├── anger_hand_empty.png        # 愤怒-空手
├── anger_hand_full.png         # 愤怒-满手碎片
├── anger_bottle_empty.png      # 愤怒-空瓶
├── anger_bottle_ash.png        # 愤怒-有灰烬
├── anger_bottle_seed.png       # 愤怒-有种子
├── anger_bottle_sprout.png     # 愤怒-有绿芽
│
├── calm_stone_few.png          # 平和-几个圆润石头
├── calm_stones_many.png        # 平和-很多圆润石头
├── calm_hand_stones.png        # 平和-手捧石头
├── calm_bottle_full.png        # 平和-满瓶
├── wind_effect.png             # 平和-风效果
│
├── positive_stone_glow1.png    # 积极-轻微金光
├── positive_stone_glow2.png    # 积极-更多金光
├── positive_stone_glow3.png    # 积极-大量金色
├── positive_gold_fragments.png # 积极-金矿石碎片
├── positive_hand_gold.png      # 积极-手捧金矿石
├── positive_bottle_full.png    # 积极-满瓶金矿石
│
├── hammer.png                  # 通用-锤子
├── bottle_lid.png              # 通用-瓶盖
├── sprout_01.png ~ sprout_05.png # 通用-绿芽5阶段
```

---

## 🚀 快速开始

### 1. 在线预览
打开主页面查看三个动画效果

### 2. 集成到 iOS 项目
1. 将所有 PNG 素材拖入 Xcode 项目的 Assets.xcassets
2. 参考 HTML 中的动画逻辑编写 Swift 代码
3. 使用 UIView.animate 或 Core Animation 实现动画

### 3. 自定义动画
修改动画时长、缓动函数、粒子效果等参数

---

**祝你开发顺利！** 🎉
