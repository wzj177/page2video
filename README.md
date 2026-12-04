# page2video

把在线课程页 / 讲义页转成带旁白与动画的解说视频（1080p mp4）。

一句话：**口播稿是唯一事实源**——每句话一个画面；分镜里的动画元素用「关键词 cue」挂在口播上（TTS 词级时间戳驱动），渲染器按音频网格逐帧出图，音画天然逐帧对齐。

## 特性

- 🎬 7 种解说动画语法（动态文字 / 白板手绘 / 星图节点 / 拼贴取证 / 公式推导 / 发布会界面 / 财经图表）+ 动画片头卡，全部 Canvas 确定性渲染
- 🗣 edge-tts 晓晓中文旁白，导出**词级时间戳**，动画出场点 = 念到那个词的那一帧
- 🎯 分镜即数据：`scenes.ts` 里写 `on: "关键词"`，不写死时间；改口播不用改动画时间轴
- 🖼 源码取证：课程里的代码块自动排成带行号的快照图，荧光笔 / 红圈坐标程序实测
- ⏱ 确定性渲染：音画逐帧对齐（不依赖实时录屏），可断点续渲
- 📦 一集 = 一个自包含 Vite 工程，`render-published` 一条命令出发布版

## 快速开始

```sh
# 依赖：Node 22、ffmpeg、jq、Python3（edge-tts 装在 ~/.local/bin 或 PATH）
bash scripts/new-episode.sh ~/videos/ep-1 1
cd ~/videos/ep-1 && npm install
npx vite --port 5174 --strictPort &      # 预览 http://localhost:5174
# 攥写 src/chapters/*/narrations.ts → 然后：
npm run extract-narrations && bash scripts/tts.sh
node scripts/render-video.mjs && node scripts/render-cover.mjs && node scripts/render-published.mjs
```

完整流程与验收标准见 [SKILL.md](SKILL.md) 与 [references/workflow.md](references/workflow.md)。

## 目录结构

```
page2video/
├── SKILL.md                  # 技能入口：流水线、红线、高频坑
├── references/               # 深入文档（工作流 / 分镜 / 渲染 / 封面片头）
├── scripts/new-episode.sh    # 脚手架
└── templates/presentation/   # 一集的完整 Vite 工程（含示例章）
    ├── ep.json               # 本集配置（期号 / 标题），所有脚本读它
    ├── src/chapters/         # 口播 narrations.ts + 分镜 scenes.ts + 组件
    ├── src/engine/           # 页面内引擎运行时（确定性逐帧 / 关键词对位）
    ├── public/engine/        # Canvas 动画引擎与字体（含 page2video 扩展 x_title）
    └── scripts/              # TTS / 审计 / 抽帧 / 渲染 / 发布
```

## 动画引擎

`public/engine/` 是 [huashu-art-motion](https://github.com/) skill 的参数化片段引擎拷贝（语法文件 `clips/*.js` 原样未改），`clips/x_title.js` 是本项目的片头扩展。字体均为开源授权（见 `public/engine/lib/fonts/LICENSES.md`，思源黑体/霞鹜文楷 OFL 1.1 等）。若你已安装 huashu-art-motion，可删除本目录改为引用，减小体积。

## 友情链接

[![LINUXDO](https://img.shields.io/badge/%E7%A4%BE%E5%8C%BA-LINUXDO-0086c9?style=for-the-badge&labelColor=555555)](https://linux.do)

[<img src="assets/napi-logo.png" width="28" valign="middle">](https://napi.wanzij.cn) [![丸子中转](https://img.shields.io/badge/%E4%B8%B8%E5%AD%90%E4%B8%AD%E8%BD%AC-0.06gpt%E3%80%810.09deepseek%E3%80%810.015gpt--image%E3%80%810.13%E7%A0%B4%E7%94%B2-ff7a4d?style=for-the-badge&labelColor=555555)](https://napi.wanzij.cn)

## License

MIT（见 LICENSE）。字体与引擎各自遵循其上游授权。
