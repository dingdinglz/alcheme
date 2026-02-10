FROM modelscope-registry.cn-beijing.cr.aliyuncs.com/modelscope-repo/python:3.10

# 设置环境变量
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

# 设置工作目录
WORKDIR /home/user/app

# 先复制 requirements.txt 以利用 Docker 缓存层
COPY backend/requirements.txt /home/user/app/backend/requirements.txt

# 安装 Python 依赖
WORKDIR /home/user/app/backend
RUN pip install --no-cache-dir -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple

# 复制后端代码
WORKDIR /home/user/app
COPY backend/ /home/user/app/backend/

# 设置工作目录为 backend
WORKDIR /home/user/app/backend

# 创建必要的目录
RUN mkdir -p /home/user/app/backend/temp /home/user/app/backend/memory

# 暴露端口（使用环境变量 PORT，默认 7860）
EXPOSE 7860

# 启动应用
CMD ["python", "-u", "main.py"]
