# 星河来信 · A Letter Across the Stars

纯前端互动式跨年祝福网页：一封从星空寄来的信，陪你倒计时、拆信、看烟花、许愿，直到 2027。

## 体验流程（7 场景）

序幕（星河来信）→ 新年倒计时 → 金色信封（点击蜡封拆信）→ 祝福信件 → 星空烟花 → 点击星星许愿 → 结束寄语（可分享、可重播）

## 技术栈

- Vite + React 18 + TypeScript
- Three.js：自定义着色器三层星空 + Canvas 星云（鼠标视差、自适应、后台暂停）
- GSAP：场景入场 / 转场 / 拆信仪式
- Canvas 2D：烟花引擎（对象池、零临时对象）+ 金色鼠标星尘
- 无外部字体、图片、API；性能三档自适应（high / mid / low + 减弱动效）

## 本地开发

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 输出 dist/
```

## 个性化参数

- `?to=收件人&from=发送人`：自定义信件称呼与落款（各限 16 字符）
- `?reset=1`：忽略个性化参数，使用默认「朋友 / 一位朋友」
- 结束页「分享这份祝福」会生成带参数的专属链接（保留子路径，兼容 Pages）

## 背景音乐

将 `background.mp3` 放入 `public/audio/` 即自动启用；缺失时音乐控件优雅降级（禁用状态）。

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库并推送：

   ```bash
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```

2. 仓库 Settings → Pages → Source 选择 **GitHub Actions**。
3. 之后每次推送到 `main`，`.github/workflows/deploy.yml` 会自动构建并部署。
