# iOS 动画素材包 - 石头转化绿芽动画

## 动画流程概述

```
石头 → 锤子锤击 → 碎片掉落 → 锤子放柜子 → 双手捧碎片 → 熔炉焚烧 → 灰烬 → 玻璃瓶 → 绿芽生长
```

---

## 素材清单

### 1. 锤子 (hammer.png)
- **用途**: 锤击石头的主要工具
- **动画建议**: 
  - 从上方挥下，击中石头时触发震动效果
  - 配合 hammer_hit.mp3 音效
  - 使用 UIView 动画或 Core Animation 实现挥动轨迹

### 2. 石头碎片 (stone_fragments.png)
- **用途**: 锤击后掉落的碎片
- **动画建议**:
  - 每锤击一次，生成1-3个碎片
  - 碎片从石头位置掉落，使用重力动画
  - 配合 stone_break.mp3 音效
  - 落地后可添加轻微的弹跳效果

### 3. 熔炉 (furnace.png)
- **用途**: 焚烧石头碎片
- **动画建议**:
  - 内部火焰可添加闪烁动画
  - 碎片放入时火焰变大
  - 可添加烟雾粒子效果

### 4. 柜子 (cabinet.png)
- **用途**: 放置锤子的地方
- **动画建议**:
  - 锤子锤击完成后，移动到柜子上方
  - 使用淡入或滑动动画放置

### 5. 双手捧碎片 (hands_holding.png)
- **用途**: 将碎片放入熔炉的动作
- **动画建议**:
  - 从地面收集碎片后，移动到熔炉开口上方
  - 碎片掉落后双手收回

### 6. 玻璃瓶系列

#### 6.1 空瓶 (glass_bottle_empty.png)
- **用途**: 初始状态的空玻璃瓶

#### 6.2 有灰瓶 (glass_bottle_with_ash.png)
- **用途**: 熔炉灰烬倒入后的状态
- **动画建议**:
  - 灰烬从上方倒入瓶中的动画
  - 可使用粒子效果模拟灰烬飘落

#### 6.3 有绿芽瓶 (glass_bottle_with_sprout.png)
- **用途**: 最终完成状态
- **动画建议**:
  - 绿芽生长完成后切换到此图
  - 可添加发光特效表示生命诞生

### 7. 绿芽生长动画 (sprout_stage1/2/3.png)
- **用途**: 展示绿芽从灰烬中生长的过程
- **动画建议**:
  - Stage 1: 刚发芽，小芽尖
  - Stage 2: 生长中，叶子展开
  - Stage 3: 完全长成，充满生机
  - 每阶段持续0.5-1秒，使用淡入淡出过渡
  - 配合瓶身发光效果

---

## 音效清单

| 文件名 | 用途 | 触发时机 |
|--------|------|----------|
| hammer_hit.mp3 | 锤击音效 | 锤子击中石头时 |
| stone_break.mp3 | 破碎音效 | 石头碎片掉落时 |

---

## iOS 实现建议

### 震动效果
```swift
import UIKit

// 锤击震动
let impactFeedback = UIImpactFeedbackGenerator(style: .heavy)
impactFeedback.impactOccurred()

// 或使用更强烈的震动
AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
```

### 动画序列示例
```swift
// 锤子挥动动画
UIView.animate(withDuration: 0.3, animations: {
    hammer.transform = CGAffineTransform(rotationAngle: .pi/4)
        .translatedBy(x: 0, y: 100)
}) { _ in
    // 触发震动和音效
    impactFeedback.impactOccurred()
    playSound("hammer_hit.mp3")
    
    // 碎片掉落动画
    animateFragmentsFalling()
}
```

### 粒子效果建议
- 碎片掉落: 使用 CAEmitterLayer
- 火焰效果: 熔炉内部可添加闪烁动画
- 绿芽生长: 添加魔法光点粒子

---

## 文件结构

```
ios_animation_assets/
├── hammer.png              # 锤子
├── stone_fragments.png     # 石头碎片
├── furnace.png             # 熔炉
├── cabinet.png             # 柜子
├── hands_holding.png       # 双手捧碎片
├── glass_bottle_empty.png  # 空玻璃瓶
├── glass_bottle_with_ash.png      # 有灰玻璃瓶
├── glass_bottle_with_sprout.png   # 有绿芽玻璃瓶
├── sprout_stage1.png       # 绿芽阶段1
├── sprout_stage2.png       # 绿芽阶段2
├── sprout_stage3.png       # 绿芽阶段3
├── hammer_hit.mp3          # 锤击音效
├── stone_break.mp3         # 破碎音效
└── README.md               # 本说明文档
```

---

## 风格说明

所有素材采用统一的视觉风格：
- **主色调**: 蓝灰色石头材质
- **装饰色**: 金色符文/线条
- **风格**: 手绘插画 + 3D渲染混合
- **氛围**: 梦幻魔法感

建议背景使用深色或渐变色，以突出素材的视觉效果。
