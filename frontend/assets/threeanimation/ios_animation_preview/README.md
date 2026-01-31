# 🪨 石头转化绿芽动画 - iOS 完整素材包

## 🌐 在线预览

**动画预览网页**: https://3xropknwcfhvw.ok.kimi.link

在网页上点击"播放完整动画"按钮即可预览整个动画流程。

---

## 📦 素材清单

### 核心瓶子素材（风格一致）

| 文件名 | 说明 | 用途 |
|--------|------|------|
| `bottle_closed.png` | 带盖子的瓶子 | 初始状态 |
| `bottle_lid.png` | 单独的瓶盖 | 盖子打开动画 |
| `bottle_open_empty.png` | 打开的瓶子（空）| 盖子移除后 |
| `bottle_open_with_ash.png` | 有灰烬的瓶子 | 灰烬倒入后 |
| `ash_pile.png` | 灰烬堆 | 倒入瓶子的灰烬 |

### 绿芽生长序列帧

| 文件名 | 说明 |
|--------|------|
| `sprout_01.png` | 刚发芽（最小）|
| `sprout_02.png` | 小苗 |
| `sprout_03.png` | 成长中 |
| `sprout_04.png` | 较大 |
| `sprout_05.png` | 完全长成（最大）|

### 其他动画素材

| 文件名 | 说明 |
|--------|------|
| `hammer.png` | 水晶锤子 |
| `stone_fragments.png` | 石头碎片 |
| `furnace.png` | 石头熔炉 |
| `cabinet.png` | 石头柜子 |
| `hands_holding.png` | 双手捧碎片 |

### 音效素材

| 文件名 | 说明 | 触发时机 |
|--------|------|----------|
| `hammer_hit.mp3` | 锤击音效 | 锤子击中石头 |
| `stone_break.mp3` | 破碎音效 | 石头碎片掉落 |

---

## 🎬 动画流程

```
步骤1: 锤击石头
    ↓ 锤子挥下 + 震动 + 锤击音效
    
步骤2: 碎片掉落
    ↓ 碎片从石头掉落 + 破碎音效
    
步骤3: 熔炉焚烧
    ↓ 双手捧碎片放入熔炉
    
步骤4: 灰烬入瓶
    ↓ 盖子打开 → 灰烬倒入 → 盖子关闭
    
步骤5: 绿芽生长
    ↓ 从 sprout_01 → sprout_05 逐步生长 + 魔法粒子效果
```

---

## 📱 iOS 实现代码

完整的 Swift 实现代码见 `iOS_Implementation.swift` 文件。

### 核心动画方法

```swift
// 步骤1: 锤击石头
animateHammerStrike { 
    // 步骤2: 碎片掉落
    animateFragmentsFalling {
        // 步骤3: 熔炉焚烧
        animateFurnace {
            // 步骤4: 灰烬入瓶
            animateBottle {
                // 步骤5: 绿芽生长
                animateSproutGrowth {
                    // 动画完成
                }
            }
        }
    }
}
```

### 震动效果（iOS）

```swift
import AudioToolbox

// 强烈震动 - 锤击时
AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)

// 或使用 Haptic Feedback
let impactFeedback = UIImpactFeedbackGenerator(style: .heavy)
impactFeedback.impactOccurred()
```

### 粒子效果（灰烬/魔法）

```swift
let emitterLayer = CAEmitterLayer()
emitterLayer.emitterPosition = CGPoint(x: 190, y: 280)
// ... 配置粒子参数
view.layer.addSublayer(emitterLayer)
```

---

## 🎨 设计风格

- **主色调**: 淡紫色水晶 + 金色装饰
- **风格**: 手绘插画 + 3D渲染混合
- **氛围**: 梦幻魔法感
- **透明背景**: 所有素材均为 PNG 透明背景

---

## 📂 文件结构

```
ios_animation_preview/
├── index.html              # 动画预览网页
├── iOS_Implementation.swift # iOS Swift 代码
├── README.md               # 本说明文档
│
├── bottle_closed.png       # 瓶子-带盖
├── bottle_lid.png          # 瓶盖
├── bottle_open_empty.png   # 瓶子-空
├── bottle_open_with_ash.png # 瓶子-有灰烬
├── ash_pile.png            # 灰烬堆
│
├── sprout_01.png           # 绿芽-阶段1
├── sprout_02.png           # 绿芽-阶段2
├── sprout_03.png           # 绿芽-阶段3
├── sprout_04.png           # 绿芽-阶段4
├── sprout_05.png           # 绿芽-阶段5
│
├── hammer.png              # 锤子
├── stone_fragments.png     # 石头碎片
├── furnace.png             # 熔炉
├── cabinet.png             # 柜子
├── hands_holding.png       # 双手
│
├── hammer_hit.mp3          # 锤击音效
└── stone_break.mp3         # 破碎音效
```

---

## 🚀 快速开始

### 1. 预览动画
打开 https://3xropknwcfhvw.ok.kimi.link 在线预览

### 2. 集成到 iOS 项目
1. 将所有 PNG 素材拖入 Xcode 项目的 Assets.xcassets
2. 将 MP3 音效文件拖入项目
3. 复制 `iOS_Implementation.swift` 中的代码到你的 ViewController

### 3. 自定义动画
修改动画时长、缓动函数、粒子效果等参数以适应你的需求。

---

## 📝 注意事项

1. 所有素材均为透明背景 PNG，适合各种背景色
2. 音效文件需要添加到 Xcode 项目的 Bundle 中
3. 绿芽生长建议使用序列帧动画（5个阶段）
4. 瓶子动画流程：盖子打开 → 倒灰烬 → 盖子关闭 → 绿芽生长
5. 建议使用 CAEmitterLayer 实现灰烬和魔法粒子效果

---

## 🎯 动画时长建议

| 步骤 | 建议时长 |
|------|----------|
| 锤击 | 0.5s |
| 碎片掉落 | 1.0s |
| 熔炉 | 1.5s |
| 灰烬入瓶 | 2.0s |
| 绿芽生长 | 3.0s |
| **总计** | **~8s** |

---

**祝你开发顺利！** 🌱✨
