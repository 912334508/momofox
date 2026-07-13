# AI漫剧 Studio — Vue 3 前端

基于原型 `user-app.html` 一比一复原的模块化 Vue 3 应用。

## 技术栈

- Vue 3.5 + TypeScript
- Vite 6
- @vueuse/core（主题持久化、系统偏好）

## 环境要求

- **Node.js** >= 18（推荐 20 LTS 或更高）
- **npm** >= 9（随 Node.js 安装）

检查版本：

```bash
node -v
npm -v
```

## 首次启动

从 Gitee 克隆后，按以下步骤运行：

```bash
# 1. 进入项目目录
cd filmflow-client

# 2. 安装依赖（首次必须执行）
npm install

# 3. 启动开发服务器
npm run dev
```

启动成功后，在浏览器打开 **http://localhost:5173/** 即可访问。

> 首次启动无需配置 `.env`，项目会自动使用 `src/data/mock/` 下的 Mock 数据。

### 可选：配置后端 API

对接真实后端时，复制环境变量模板并修改：

```bash
# Windows
copy .env.example .env

# Linux / macOS
cp .env.example .env
```

在 `.env` 中设置：

```
VITE_API_BASE_URL=https://your-api.example.com
```

设置 `VITE_API_BASE_URL` 后，`api/client.ts` 自动切换为真实请求模式。

## 常用命令

| 命令 | 说明 |
|------|------|
| `npm install` | 安装依赖（首次克隆或 `package.json` 变更后执行） |
| `npm run dev` | 启动开发服务器，默认 http://localhost:5173 |
| `npm run build` | 类型检查并构建生产包到 `dist/` |
| `npm run preview` | 本地预览生产构建结果 |

## 项目结构

```
src/
├── api/              # API 层（mock ↔ 真实接口切换）
│   ├── client.ts     # HTTP 客户端配置
│   └── services/     # 按模块划分的数据服务
├── assets/styles/    # 全局样式（与原型 CSS 一致）
├── components/
│   ├── layout/       # 布局组件（侧边栏、粒子背景）
│   ├── panels/       # 各功能面板
│   └── shared/       # 通用组件
├── composables/      # 组合式逻辑（主题、导航、粒子）
├── constants/        # 常量（图标 SVG）
├── data/mock/        # JSON 模拟数据
├── types/            # TypeScript 类型定义
└── utils/            # 工具函数
```

## 上传到 Gitee

提交前请确认：

- 已配置 `.gitignore`，`node_modules/`、`dist/`、`.env` 不会被提交
- 可提交 `.env.example` 作为环境变量参考
- 协作者克隆后执行 `npm install` → `npm run dev` 即可启动

```bash
git init
git add .
git commit -m "init: filmflow-client"
git remote add origin <你的 Gitee 仓库地址>
git push -u origin master
```

## Mock 数据

所有模拟数据位于 `src/data/mock/*.json`，通过 `api/services/` 加载。
后期替换为 API 时，组件层无需改动。

## 常见问题

**`npm install` 报错或中断**

删除 `node_modules` 和 `package-lock.json` 后重试：

```bash
# Windows PowerShell
Remove-Item -Recurse -Force node_modules, package-lock.json
npm install
```

**端口 5173 被占用**

Vite 会自动尝试下一个可用端口，或手动指定：

```bash
npm run dev -- --port 3000
```

**需要局域网访问**

```bash
npm run dev -- --host
```
