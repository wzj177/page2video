# huashu-art-motion 引擎（vendor 副本）

本目录是 `huashu-art-motion` skill 的参数化片段引擎的原样拷贝，供本工程在页面内直接驱动动画：

- `lib/*.js`、`lib/fonts/` —— 来自 `<skill>/scripts/engine/lib/`
- `clips/*.js` —— 来自 `<skill>/scripts/engine/clips/`（未收 y4_storytime）

**不要手改这里的文件**；需要新能力时改 `src/engine/`（页面内的运行时）。
升级：从 skill 目录重新拷贝对应文件即可。字体许可见 `lib/fonts/LICENSES.md`。
