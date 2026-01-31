//
//  StoneToSproutAnimation.swift
//  iOS 石头转化绿芽动画实现
//

import UIKit
import AVFoundation
import AudioToolbox

class StoneToSproutViewController: UIViewController {
    
    // MARK: - UI Elements
    private var stoneImageView: UIImageView!
    private var hammerImageView: UIImageView!
    private var cabinetImageView: UIImageView!
    private var furnaceImageView: UIImageView!
    private var handsImageView: UIImageView!
    private var bottleImageView: UIImageView!
    private var bottleLidImageView: UIImageView!
    private var sproutImageView: UIImageView!
    private var fragmentImageViews: [UIImageView] = []
    
    // MARK: - Audio Players
    private var hammerSoundPlayer: AVAudioPlayer?
    private var breakSoundPlayer: AVAudioPlayer?
    
    // MARK: - Haptic Feedback
    private let impactFeedback = UIImpactFeedbackGenerator(style: .heavy)
    private let notificationFeedback = UINotificationFeedbackGenerator()
    
    // MARK: - Animation State
    private var isAnimating = false
    
    override func viewDidLoad() {
        super.viewDidLoad()
        setupUI()
        setupAudio()
    }
    
    // MARK: - Setup UI
    private func setupUI() {
        view.backgroundColor = UIColor(red: 0.04, green: 0.07, blue: 0.12, alpha: 1.0)
        
        // 石头
        stoneImageView = UIImageView(image: UIImage(named: "stone_egg"))
        stoneImageView.contentMode = .scaleAspectFit
        stoneImageView.frame = CGRect(x: 120, y: 200, width: 140, height: 180)
        stoneImageView.isHidden = true
        view.addSubview(stoneImageView)
        
        // 锤子
        hammerImageView = UIImageView(image: UIImage(named: "hammer"))
        hammerImageView.contentMode = .scaleAspectFit
        hammerImageView.frame = CGRect(x: 150, y: 50, width: 80, height: 120)
        hammerImageView.isHidden = true
        view.addSubview(hammerImageView)
        
        // 柜子
        cabinetImageView = UIImageView(image: UIImage(named: "cabinet"))
        cabinetImageView.contentMode = .scaleAspectFit
        cabinetImageView.frame = CGRect(x: 250, y: 500, width: 130, height: 110)
        cabinetImageView.isHidden = true
        view.addSubview(cabinetImageView)
        
        // 熔炉
        furnaceImageView = UIImageView(image: UIImage(named: "furnace"))
        furnaceImageView.contentMode = .scaleAspectFit
        furnaceImageView.frame = CGRect(x: 100, y: 450, width: 160, height: 140)
        furnaceImageView.isHidden = true
        view.addSubview(furnaceImageView)
        
        // 双手
        handsImageView = UIImageView(image: UIImage(named: "hands_holding"))
        handsImageView.contentMode = .scaleAspectFit
        handsImageView.frame = CGRect(x: 50, y: 400, width: 120, height: 100)
        handsImageView.isHidden = true
        view.addSubview(handsImageView)
        
        // 瓶子
        bottleImageView = UIImageView(image: UIImage(named: "bottle_closed"))
        bottleImageView.contentMode = .scaleAspectFit
        bottleImageView.frame = CGRect(x: 110, y: 300, width: 160, height: 240)
        bottleImageView.isHidden = true
        view.addSubview(bottleImageView)
        
        // 瓶盖
        bottleLidImageView = UIImageView(image: UIImage(named: "bottle_lid"))
        bottleLidImageView.contentMode = .scaleAspectFit
        bottleLidImageView.frame = CGRect(x: 200, y: 260, width: 60, height: 50)
        bottleLidImageView.isHidden = true
        view.addSubview(bottleLidImageView)
        
        // 绿芽
        sproutImageView = UIImageView(image: UIImage(named: "sprout_01"))
        sproutImageView.contentMode = .scaleAspectFit
        sproutImageView.frame = CGRect(x: 140, y: 420, width: 100, height: 80)
        sproutImageView.isHidden = true
        sproutImageView.alpha = 0
        view.addSubview(sproutImageView)
        
        // 播放按钮
        let playButton = UIButton(type: .system)
        playButton.setTitle("▶ 播放动画", for: .normal)
        playButton.setTitleColor(.white, for: .normal)
        playButton.backgroundColor = UIColor(red: 0.4, green: 0.48, blue: 0.92, alpha: 1.0)
        playButton.layer.cornerRadius = 12
        playButton.frame = CGRect(x: 50, y: 700, width: 120, height: 44)
        playButton.addTarget(self, action: #selector(playFullAnimation), for: .touchUpInside)
        view.addSubview(playButton)
        
        // 重置按钮
        let resetButton = UIButton(type: .system)
        resetButton.setTitle("↺ 重置", for: .normal)
        resetButton.setTitleColor(.white, for: .normal)
        resetButton.backgroundColor = UIColor(white: 0.2, alpha: 0.5)
        resetButton.layer.cornerRadius = 12
        resetButton.frame = CGRect(x: 190, y: 700, width: 80, height: 44)
        resetButton.addTarget(self, action: #selector(resetAnimation), for: .touchUpInside)
        view.addSubview(resetButton)
    }
    
    // MARK: - Setup Audio
    private func setupAudio() {
        // 加载音效文件
        if let hammerURL = Bundle.main.url(forResource: "hammer_hit", withExtension: "mp3") {
            hammerSoundPlayer = try? AVAudioPlayer(contentsOf: hammerURL)
            hammerSoundPlayer?.prepareToPlay()
        }
        
        if let breakURL = Bundle.main.url(forResource: "stone_break", withExtension: "mp3") {
            breakSoundPlayer = try? AVAudioPlayer(contentsOf: breakURL)
            breakSoundPlayer?.prepareToPlay()
        }
        
        impactFeedback.prepare()
        notificationFeedback.prepare()
    }
    
    // MARK: - Animation Steps
    
    /// 步骤1: 锤击石头
    private func animateHammerStrike(completion: @escaping () -> Void) {
        stoneImageView.isHidden = false
        hammerImageView.isHidden = false
        
        // 锤子挥下动画
        UIView.animate(withDuration: 0.2, delay: 0, options: .curveEaseIn, animations: {
            self.hammerImageView.transform = CGAffineTransform(rotationAngle: 0).translatedBy(x: 0, y: 120)
        }) { _ in
            // 触发震动和音效
            self.impactFeedback.impactOccurred()
            self.hammerSoundPlayer?.play()
            
            // 石头震动效果
            self.animateStoneCrack()
            
            // 屏幕震动
            AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
            
            // 锤子抬起
            UIView.animate(withDuration: 0.3, delay: 0.1, options: .curveEaseOut, animations: {
                self.hammerImageView.transform = CGAffineTransform(rotationAngle: -.pi/6)
            }) { _ in
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                    completion()
                }
            }
        }
    }
    
    /// 石头裂纹动画
    private func animateStoneCrack() {
        let originalTransform = stoneImageView.transform
        
        UIView.animateKeyframes(withDuration: 0.4, delay: 0, options: [], animations: {
            UIView.addKeyframe(withRelativeStartTime: 0, relativeDuration: 0.25) {
                self.stoneImageView.transform = originalTransform.scaledBy(x: 0.98, y: 0.98)
                self.stoneImageView.alpha = 0.8
            }
            UIView.addKeyframe(withRelativeStartTime: 0.25, relativeDuration: 0.25) {
                self.stoneImageView.transform = originalTransform.scaledBy(x: 0.95, y: 0.95)
                self.stoneImageView.alpha = 1.0
            }
            UIView.addKeyframe(withRelativeStartTime: 0.5, relativeDuration: 0.25) {
                self.stoneImageView.transform = originalTransform.scaledBy(x: 0.98, y: 0.98)
            }
            UIView.addKeyframe(withRelativeStartTime: 0.75, relativeDuration: 0.25) {
                self.stoneImageView.transform = originalTransform
            }
        })
    }
    
    /// 步骤2: 碎片掉落
    private func animateFragmentsFalling(completion: @escaping () -> Void) {
        breakSoundPlayer?.play()
        
        // 创建碎片
        for i in 0..<8 {
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(i) * 0.08) {
                let fragment = UIImageView(image: UIImage(named: "stone_fragments"))
                fragment.contentMode = .scaleAspectFit
                let size = CGFloat(15 + Int.random(in: 0...15))
                fragment.frame = CGRect(
                    x: CGFloat(120 + Int.random(in: 0...80)),
                    y: 250,
                    width: size,
                    height: size
                )
                fragment.alpha = 0
                self.view.addSubview(fragment)
                self.fragmentImageViews.append(fragment)
                
                // 掉落动画
                UIView.animate(withDuration: 0.8, delay: 0, options: .curveEaseIn, animations: {
                    fragment.alpha = 1
                    fragment.frame.origin.y = 450 + CGFloat(Int.random(in: 0...50))
                    fragment.transform = CGAffineTransform(rotationAngle: CGFloat.random(in: 0...(.pi * 4)))
                })
            }
        }
        
        // 显示柜子
        cabinetImageView.isHidden = false
        cabinetImageView.alpha = 0
        UIView.animate(withDuration: 0.5) {
            self.cabinetImageView.alpha = 1
        }
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            completion()
        }
    }
    
    /// 步骤3: 熔炉焚烧
    private func animateFurnace(completion: @escaping () -> Void) {
        // 隐藏碎片
        fragmentImageViews.forEach { $0.isHidden = true }
        stoneImageView.isHidden = true
        hammerImageView.isHidden = true
        
        // 显示熔炉
        furnaceImageView.isHidden = false
        furnaceImageView.alpha = 0
        UIView.animate(withDuration: 0.5) {
            self.furnaceImageView.alpha = 1
        }
        
        // 双手移动动画
        handsImageView.isHidden = false
        handsImageView.frame.origin.x = -50
        
        UIView.animate(withDuration: 1.0, delay: 0.3, options: .curveEaseInOut, animations: {
            self.handsImageView.frame.origin.x = 120
        }) { _ in
            UIView.animate(withDuration: 0.5, delay: 0.5, options: .curveEaseInOut, animations: {
                self.handsImageView.alpha = 0
            }) { _ in
                completion()
            }
        }
    }
    
    /// 步骤4: 灰烬入瓶
    private func animateBottle(completion: @escaping () -> Void) {
        furnaceImageView.isHidden = true
        handsImageView.isHidden = true
        cabinetImageView.isHidden = true
        
        // 显示瓶子
        bottleImageView.isHidden = false
        bottleLidImageView.isHidden = false
        
        // 打开盖子
        UIView.animate(withDuration: 0.5, delay: 0.3, options: .curveEaseInOut, animations: {
            self.bottleLidImageView.transform = CGAffineTransform(rotationAngle: .pi/4)
                .translatedBy(x: 50, y: -30)
        }) { _ in
            // 更换瓶子图片
            self.bottleImageView.image = UIImage(named: "bottle_open_empty")
            
            // 倒入灰烬动画（使用粒子效果）
            self.animateAshPouring()
            
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                // 更换为有灰烬的瓶子
                self.bottleImageView.image = UIImage(named: "bottle_open_with_ash")
                
                // 关闭盖子
                UIView.animate(withDuration: 0.5, animations: {
                    self.bottleLidImageView.transform = .identity
                }) { _ in
                    self.bottleLidImageView.isHidden = true
                    completion()
                }
            }
        }
    }
    
    /// 灰烬倒入粒子效果
    private func animateAshPouring() {
        let emitterLayer = CAEmitterLayer()
        emitterLayer.emitterPosition = CGPoint(x: 190, y: 280)
        emitterLayer.emitterSize = CGSize(width: 40, height: 10)
        emitterLayer.emitterMode = .outline
        emitterLayer.emitterShape = .line
        
        let cell = CAEmitterCell()
        cell.contents = createAshParticle()?.cgImage
        cell.birthRate = 50
        cell.lifetime = 1.5
        cell.velocity = 100
        cell.velocityRange = 50
        cell.yAcceleration = 200
        cell.scale = 0.1
        cell.scaleRange = 0.05
        cell.scaleSpeed = -0.02
        cell.alphaSpeed = -0.5
        cell.color = UIColor.darkGray.cgColor
        
        emitterLayer.emitterCells = [cell]
        view.layer.addSublayer(emitterLayer)
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            emitterLayer.birthRate = 0
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
                emitterLayer.removeFromSuperlayer()
            }
        }
    }
    
    private func createAshParticle() -> UIImage? {
        let size = CGSize(width: 10, height: 10)
        UIGraphicsBeginImageContextWithOptions(size, false, 0)
        defer { UIGraphicsEndImageContext() }
        
        let context = UIGraphicsGetCurrentContext()!
        context.setFillColor(UIColor.darkGray.cgColor)
        context.fillEllipse(in: CGRect(origin: .zero, size: size))
        
        return UIGraphicsGetImageFromCurrentImageContext()
    }
    
    /// 步骤5: 绿芽生长
    private func animateSproutGrowth(completion: @escaping () -> Void) {
        sproutImageView.isHidden = false
        
        let sproutStages = ["sprout_01", "sprout_02", "sprout_03", "sprout_04", "sprout_05"]
        
        // 添加发光效果
        let glowAnimation = CABasicAnimation(keyPath: "shadowOpacity")
        glowAnimation.fromValue = 0.3
        glowAnimation.toValue = 0.8
        glowAnimation.duration = 1.0
        glowAnimation.autoreverses = true
        glowAnimation.repeatCount = .infinity
        bottleImageView.layer.shadowColor = UIColor.green.cgColor
        bottleImageView.layer.shadowOffset = .zero
        bottleImageView.layer.shadowRadius = 20
        bottleImageView.layer.add(glowAnimation, forKey: "glow")
        
        // 逐步生长
        for (index, stageName) in sproutStages.enumerated() {
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(index) * 0.5) {
                self.sproutImageView.image = UIImage(named: stageName)
                
                UIView.animate(withDuration: 0.4) {
                    self.sproutImageView.alpha = 1
                    let scale = 0.5 + CGFloat(index) * 0.15
                    self.sproutImageView.transform = CGAffineTransform(scaleX: scale, y: scale)
                }
                
                // 播放魔法音效
                self.playMagicSound()
            }
        }
        
        // 添加魔法粒子
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            self.addMagicParticles()
        }
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 4.0) {
            completion()
        }
    }
    
    /// 播放魔法音效
    private func playMagicSound() {
        // 使用系统音效或自定义音效
        AudioServicesPlaySystemSound(1407) // 系统魔法音效
    }
    
    /// 添加魔法粒子效果
    private func addMagicParticles() {
        let emitterLayer = CAEmitterLayer()
        emitterLayer.emitterPosition = CGPoint(x: 190, y: 400)
        emitterLayer.emitterSize = CGSize(width: 100, height: 100)
        
        let cell = CAEmitterCell()
        cell.contents = createStarParticle()?.cgImage
        cell.birthRate = 20
        cell.lifetime = 2.0
        cell.velocity = 50
        cell.velocityRange = 30
        cell.yAcceleration = -50
        cell.scale = 0.3
        cell.scaleRange = 0.2
        cell.alphaSpeed = -0.3
        cell.color = UIColor.yellow.cgColor
        
        emitterLayer.emitterCells = [cell]
        view.layer.addSublayer(emitterLayer)
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            emitterLayer.birthRate = 0
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.0) {
                emitterLayer.removeFromSuperlayer()
            }
        }
    }
    
    private func createStarParticle() -> UIImage? {
        let size = CGSize(width: 20, height: 20)
        UIGraphicsBeginImageContextWithOptions(size, false, 0)
        defer { UIGraphicsEndImageContext() }
        
        let context = UIGraphicsGetCurrentContext()!
        context.setFillColor(UIColor.yellow.cgColor)
        
        // 绘制星星
        let path = UIBezierPath()
        let center = CGPoint(x: 10, y: 10)
        let radius: CGFloat = 8
        for i in 0..<5 {
            let angle = CGFloat(i) * .pi * 2 / 5 - .pi / 2
            let point = CGPoint(
                x: center.x + cos(angle) * radius,
                y: center.y + sin(angle) * radius
            )
            if i == 0 {
                path.move(to: point)
            } else {
                path.addLine(to: point)
            }
            
            let innerAngle = CGFloat(i) * .pi * 2 / 5 + .pi / 5 - .pi / 2
            let innerPoint = CGPoint(
                x: center.x + cos(innerAngle) * (radius * 0.4),
                y: center.y + sin(innerAngle) * (radius * 0.4)
            )
            path.addLine(to: innerPoint)
        }
        path.close()
        path.fill()
        
        return UIGraphicsGetImageFromCurrentImageContext()
    }
    
    // MARK: - Actions
    
    @objc private func playFullAnimation() {
        guard !isAnimating else { return }
        isAnimating = true
        
        resetAnimation()
        
        animateHammerStrike { [weak self] in
            self?.animateFragmentsFalling { [weak self] in
                self?.animateFurnace { [weak self] in
                    self?.animateBottle { [weak self] in
                        self?.animateSproutGrowth { [weak self] in
                            self?.isAnimating = false
                        }
                    }
                }
            }
        }
    }
    
    @objc private func resetAnimation() {
        isAnimating = false
        
        // 重置所有视图
        stoneImageView.isHidden = true
        hammerImageView.isHidden = true
        cabinetImageView.isHidden = true
        furnaceImageView.isHidden = true
        handsImageView.isHidden = true
        bottleImageView.isHidden = true
        bottleLidImageView.isHidden = true
        sproutImageView.isHidden = true
        
        // 移除碎片
        fragmentImageViews.forEach { $0.removeFromSuperview() }
        fragmentImageViews.removeAll()
        
        // 重置变换
        hammerImageView.transform = CGAffineTransform(rotationAngle: -.pi/6)
        bottleLidImageView.transform = .identity
        sproutImageView.transform = .identity
        sproutImageView.alpha = 0
        
        // 重置瓶子图片
        bottleImageView.image = UIImage(named: "bottle_closed")
        sproutImageView.image = UIImage(named: "sprout_01")
        
        // 移除发光动画
        bottleImageView.layer.removeAnimation(forKey: "glow")
    }
}

// MARK: - Usage Example
/*
 // 在 AppDelegate 或 SceneDelegate 中使用:
 let animationVC = StoneToSproutViewController()
 window?.rootViewController = animationVC
 
 // 或者作为模态展示:
 let animationVC = StoneToSproutViewController()
 present(animationVC, animated: true)
*/
