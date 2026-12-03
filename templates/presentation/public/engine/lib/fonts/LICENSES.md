# 字体许可 · Font licenses

本目录的字体都不属于本仓库的 MIT 授权，各自沿用原许可。全部是 SIL Open Font License 1.1（全文见同目录 `OFL.txt`），可以随软件再分发、可商用，但不能单独售卖字体文件。部分文件是按 GB2312 或按用字抽出的子集（`scripts/font_subset.py`），转成了 woff2；每个字体的字形覆盖同时写在 `cmaps.json`。

The fonts in this directory are NOT covered by the repository's MIT license. Each keeps its own license; all of them are SIL Open Font License 1.1 (full text in `OFL.txt`). Some files are subsets converted to WOFF2.

| 文件 | 字体 | 版权 | 来源 |
|---|---|---|---|
| `EBGaramond-400.woff2` `-400i` | EB Garamond | © 2017 The EB Garamond Project Authors | Google Fonts |
| `Inter-var.woff2` | Inter | © 2016 The Inter Project Authors | github.com/rsms/inter |
| `RobotoCondensed-var.woff2` | Roboto Condensed | © 2011 The Roboto Project Authors | Google Fonts |
| `cmunrm.woff2` `cmunti.woff2` | CMU Serif（Computer Modern Unicode） | Andrey V. Panov，部分字形来自 AMS Blue Sky fonts | CTAN cm-unicode |
| `LXGWWenKai-500.woff2` | 霞鹜文楷 LXGW WenKai（GB2312 子集） | © 2021-2025 LXGW；© 2020 The Klee Project Authors | github.com/lxgw/LxgwWenKai |
| `NotoSansSC-500/700/800/900.woff2` | 思源黑体 Noto Sans SC（按字重实例化后的 GB2312 子集；代码里 family 名叫 `PuHui-*`） | © 2014-2021 Adobe，Reserved Font Name "Source" | Google Fonts |
| `NotoSansSC-sub.woff2` | 思源黑体 Noto Sans SC（按用字子集） | © 2014-2021 Adobe，Reserved Font Name "Source" | Google Fonts |
| `NotoSerifSC-sub.woff2` | 思源宋体 Noto Serif SC（按用字子集） | © 2017-2024 Adobe | Google Fonts |

带 Reserved Font Name 的字体，改动过的版本不能沿用保留名。`PuHui-*` family 引用的思源黑体子集改过字形集合，所以代码里的 family 名不带 "Source"。如果你要对其余字体抽子集或改字形，请同时改掉 family 名。
