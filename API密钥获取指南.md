# API 密钥获取详细指南

## 1. OpenAI API Key 获取步骤

### 步骤 1：注册/登录 OpenAI 账号
1. 访问 OpenAI 官网：https://platform.openai.com/
2. 点击右上角的 "Sign up"（注册）或 "Log in"（登录）
3. 使用邮箱注册或登录你的账号

### 步骤 2：验证邮箱和手机
1. 检查邮箱，点击验证链接验证邮箱
2. 登录后可能需要验证手机号（接收验证码）
3. 完成身份验证

### 步骤 3：添加支付方式（重要！）
1. 进入账号设置：点击右上角头像 → "Settings"（设置）
2. 选择 "Billing"（账单）标签
3. 点击 "Add payment method"（添加支付方式）
4. 添加信用卡或充值余额（OpenAI 是付费服务，按使用量计费）
5. 设置消费限额（可选，建议设置以避免超支）

### 步骤 4：创建 API Key
1. 访问 API Keys 页面：https://platform.openai.com/api-keys
2. 点击 "Create new secret key"（创建新的密钥）按钮
3. 输入密钥名称（可选，如：alcheme-project）
4. 点击 "Create secret key"
5. **重要**：立即复制密钥并保存（只显示一次，无法再次查看！）
   - 格式类似：`sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

### 步骤 5：使用密钥
- 将复制的密钥填入 `backend/config.yml` 文件的第 3 行：
  ```yaml
  api_key: "sk-proj-你刚才复制的密钥"
  ```

---

## 2. 阿里云 DashScope API Key 获取步骤

### 步骤 1：注册/登录阿里云账号
1. 访问阿里云官网：https://www.aliyun.com/
2. 点击右上角 "注册" 或 "登录"
3. 如果没有账号，使用手机号注册并完成实名认证

### 步骤 2：开通 DashScope 服务
1. 访问 DashScope 控制台：https://dashscope.console.aliyun.com/
2. 如果首次使用，可能需要：
   - 阅读并同意服务协议
   - 开通 DashScope 服务
   - 可能需要支付宝或银行卡实名认证

### 步骤 3：创建 API Key
1. 在 DashScope 控制台左侧菜单找到 "API-KEY 管理"
2. 点击 "创建新的 API-KEY"
3. 输入 API-KEY 名称（如：alcheme-asr）
4. 点击 "确定"
5. **重要**：复制并保存 API Key（格式类似：`sk-xxxxxxxxxxxxxxxxxxxxx`）

### 步骤 4：充值（如果需要）
1. 在 DashScope 控制台查看余额
2. 如果需要，点击 "充值" 进行预付费
3. 查看计费说明（ASR 语音识别按调用次数计费）

### 步骤 5：使用密钥
- 将复制的密钥填入 `backend/config.yml` 文件的第 11 行：
  ```yaml
  api_key: "sk-你刚才复制的密钥"
  ```

---

## 3. MySQL 数据库配置步骤

### 选项 A：使用本地已安装的 MySQL

#### 步骤 1：确认 MySQL 已安装
1. 打开命令提示符（CMD）或 PowerShell
2. 输入命令检查 MySQL：
   ```bash
   mysql --version
   ```
   如果显示版本号，说明已安装；如果没有，需要先安装 MySQL

#### 步骤 2：启动 MySQL 服务
1. 打开 Windows 服务管理器：
   - 按 `Win + R`，输入 `services.msc`，回车
   - 或者：右键"此电脑" → "管理" → "服务和应用程序" → "服务"
2. 找到 "MySQL" 或 "MySQL80" 服务
3. 右键点击，选择 "启动"（如果未运行）

#### 步骤 3：登录 MySQL
```bash
mysql -u root -p
```
输入你的 root 密码（如果设置了）

#### 步骤 4：创建数据库
在 MySQL 命令行中执行：
```sql
CREATE DATABASE alcheme CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

#### 步骤 5：配置密码
如果还没有设置 root 密码，或者要修改密码：
```sql
ALTER USER 'root'@'localhost' IDENTIFIED BY '你的新密码';
FLUSH PRIVILEGES;
```

#### 步骤 6：使用配置
- 将密码填入 `backend/config.yml` 文件的第 29 行：
  ```yaml
  password: "你的MySQL密码"
  ```

---

### 选项 B：使用 XAMPP/WAMP（本地开发环境）

#### 步骤 1：下载安装
1. 访问 XAMPP：https://www.apachefriends.org/
2. 下载 Windows 版本并安装
3. 启动 XAMPP Control Panel

#### 步骤 2：启动 MySQL
1. 在 XAMPP Control Panel 中点击 MySQL 的 "Start" 按钮
2. 等待 MySQL 状态变为绿色（运行中）

#### 步骤 3：访问 phpMyAdmin（图形界面）
1. 打开浏览器，访问：http://localhost/phpmyadmin
2. 默认用户名：`root`，密码：留空（如果没设置）

#### 步骤 4：创建数据库
1. 点击左侧 "新建"（New）
2. 数据库名称输入：`alcheme`
3. 排序规则选择：`utf8mb4_unicode_ci`
4. 点击 "创建"

#### 步骤 5：设置 root 密码（可选但推荐）
1. 点击顶部 "用户账户"（User accounts）
2. 找到 root 用户，点击 "编辑权限"
3. 点击 "修改密码" 设置新密码

#### 步骤 6：使用配置
- 将密码填入 `backend/config.yml`：
  ```yaml
  password: "你设置的密码"  # 如果没设置密码，留空 ""
  ```

---

### 选项 C：使用云数据库（阿里云 RDS）

#### 步骤 1：购买 RDS 实例
1. 登录阿里云控制台
2. 找到 "云数据库 RDS MySQL 版"
3. 购买或创建实例（选择最低配置用于开发）

#### 步骤 2：配置数据库
1. 在 RDS 控制台创建数据库：名称 `alcheme`
2. 创建数据库账号和密码

#### 步骤 3：配置白名单
1. 将你的本地 IP 地址添加到 RDS 白名单
2. 或者添加 `0.0.0.0/0`（开发环境，不推荐生产环境）

#### 步骤 4：获取连接信息
1. 在 RDS 控制台找到实例的 "连接地址"
2. 获取端口号（默认 3306）

#### 步骤 5：修改配置文件
- 在 `backend/config.yml` 中修改数据库配置：
  ```yaml
  database:
    host: "你的RDS连接地址"
    port: 3306
    database: "alcheme"
    user: "你创建的数据库账号"
    password: "你创建的数据库密码"
  ```

---

## 📝 配置完成后验证

配置完成后，可以测试配置是否正确：

```bash
cd backend
uv run python -c "from config import get_config; print('配置加载成功！')"
```

如果没有报错，说明配置文件格式正确。

---

## ⚠️ 安全提醒

1. **不要将 config.yml 提交到 Git**（已在 .gitignore 中）
2. **不要在公开场合分享你的 API 密钥**
3. **定期检查 API 使用量，避免超支**
4. **生产环境使用更强的密钥和密码**
