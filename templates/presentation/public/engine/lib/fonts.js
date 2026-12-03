// 每个字体文件注册成独立 family（文件名去扩展名），用法：ctx.font = '96px "PuHui-Black"'
// 只注册 src/engine/runtime.ts 的 FAMILIES 白名单里用到的 13 族；woff2 体积小，
// 字形覆盖同时写在同目录 cmaps.json（util.js 的字形检查优先读它——woff2 的 cmap 浏览器里解不开）。
// 子集怎么再生成/补字：scripts/font_subset.py。
window.FONT_FACES = [
  // 中文黑体：family 名沿用 PuHui-*（代码里 97 处引用不用改），开源版文件是思源黑体 Noto Sans SC（OFL 1.1）500/700/800/900 四个字重的 GB2312 子集（font_subset.py --gb2312，单字重 woff2 约 1MB）。
  // 作者原用阿里巴巴普惠体 3.0，其许可不允许转换、拆分后再分发，所以不随仓库附带；
  // 你自己装了普惠体想换回去：按 font_subset.py 说明生成 PuHui-*.woff2，把下面四行的 url 改回去即可。
  {family:'PuHui-Medium', url:'lib/fonts/NotoSansSC-500.woff2'},
  {family:'PuHui-Bold', url:'lib/fonts/NotoSansSC-700.woff2'},
  {family:'PuHui-Heavy', url:'lib/fonts/NotoSansSC-800.woff2'},
  {family:'PuHui-Black', url:'lib/fonts/NotoSansSC-900.woff2'},
  // 中文楷体：霞鹜文楷 Medium 子集（OFL 1.1）。GB2312 全部汉字＋预置字＋skill 里用到的字，生僻字用 scripts/font_subset.py --text 补
  {family:'LXGWWenKai-500', url:'lib/fonts/LXGWWenKai-500.woff2'},
  // 3b1b 公式：CMU（LaTeX Computer Modern）正体/斜体
  {family:'CMU-rm', url:'lib/fonts/cmunrm.woff2'},
  {family:'CMU-it', url:'lib/fonts/cmunti.woff2'},
  // 发布会 Inter（SF Pro 最接近的开源字）、财经 Roboto Condensed：可变字重，用 '600 220px "Inter"' 选字重
  {family:'Inter', url:'lib/fonts/Inter-var.woff2', desc:{weight:'100 900'}},
  {family:'RobotoCondensed', url:'lib/fonts/RobotoCondensed-var.woff2', desc:{weight:'100 900'}},
  // 思源黑/宋（可变字重）：只含 3b1b/发布会/财经三支示范片用到的字（源文件未随仓库附带，换题目缺字时改用 PuHui-*，或下 Google Fonts 的 NotoSansSC[wght].ttf 重做子集）
  {family:'NotoSansSC', url:'lib/fonts/NotoSansSC-sub.woff2', desc:{weight:'100 900'}},
  {family:'NotoSerifSC', url:'lib/fonts/NotoSerifSC-sub.woff2', desc:{weight:'200 900'}},
  // 拼贴取证语法（y2）英文引文衬线
  {family:'EBGaramond-400', url:'lib/fonts/EBGaramond-400.woff2'},
  {family:'EBGaramond-400i', url:'lib/fonts/EBGaramond-400i.woff2'},
];
