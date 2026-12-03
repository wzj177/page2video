// 片段 · 片头标题卡（x_title）—— page2video skill 对引擎的扩展（非 huashu-art-motion 原文件）。
// 一张会动的标题卡，两种主题（默认夜空，与 x_cover 封面同体系）：
//   默认（夜空）：深靛渐变夜空 + 奶油色星点与文字——「封面是夜，片头也是夜」。
//   light: true（米色纸面逃生舱）：纸面点阵 → 巨型期号 → 刊头 → 徽章盖章 → 标题逐行砸入
//                     （强调词橙+刷痕）→ 文楷副题 → 话题票根 → 慢漂。
//
// spec.data = {
//   kicker: "看洛小山AI课堂学AI · 第五季 ②",   // 顶部刊头（左上）
//   badge:  "EP.29",                            // 右上徽章（盖章动画）
//   title:  "工具系统与审批沙箱",               // 主标题（过长自动缩字号/折两行）
//   accent: "审批沙箱",                          // title 里的子串：橙色 + 刷痕（可不填）
//   sub:    "一切皆插件的 Agent 底座 · 第二期",  // 副题（文楷）
//   chips:  ["工具系统", "审批与沙箱", "代码模式", "子 Agent 编排"], // 话题票根（可空）
//   ghost:  "29",                               // 背景巨型数字（默认取 badge 里的数字）
//   light:  true,                               // 逃生舱：米色纸面（默认 = 夜空主题）
// }
// 时间轴固定：0.50 刊头 · 0.95 徽章 · 1.30–2.00 标题逐行 · +0.35 刷痕 · 2.55 副题 · 3.00 起票根每 0.24s。
CLIPS.x_title = (() => {
  const { clamp, lerp } = U;
  const INK = '#1a1714', PAPER = '#efe7d6', MUTE = '#6b685e', ACCENT = '#ff4a2b', FAINT = '#d4ccba';
  const NIGHT = '#2a315f', CREAM = '#f2ead8';
  // 两套配色：light = 纸面，dark = 夜空（与 x_cover 同体系）
  const THEMES = {
    light: {
      bg1: PAPER, bg2: PAPER, ink: INK, mute: MUTE, faint: FAINT,
      chipFill: 'rgba(255,255,255,0.45)', chipBorder: INK, punch: PAPER,
      ghost: INK, dot: INK, dotA: 0.045, marker: 'rgba(255,74,43,0.28)', stars: false,
    },
    dark: {
      bg1: '#141a38', bg2: NIGHT, ink: CREAM, mute: 'rgba(242,234,216,.6)', faint: 'rgba(242,234,216,.4)',
      chipFill: 'rgba(255,255,255,0.08)', chipBorder: 'rgba(242,234,216,.65)', punch: NIGHT,
      ghost: CREAM, dot: CREAM, dotA: 0.07, marker: 'rgba(255,122,77,0.4)', stars: true,
    },
  };
  let L; // 预排版结果
  return {
    fonts: ['PuHui-Black', 'PuHui-Bold', 'PuHui-Medium', 'LXGWWenKai-500'],
    safe: true,
    init(ctx) {
      const { W, u, data } = ctx, g = document.createElement('canvas').getContext('2d');
      const d = data || {};
      const lines = String(d.title || '').split('\n').filter(Boolean);
      let size = (ctx.portrait ? 130 : 150) * u;
      let tl = lines.map(t => ({ t, f: TY.fit(g, t, W * 0.84, size, 'PuHui-Black', { maxLines: 1, min: 0.4, soft: true }) }));
      if (tl.some(x => !x.f.ok)) {   // 有单行放不下：两行折行重排（等长）
        size *= 0.72;
        tl = lines.map(t => ({ t, f: TY.fit(g, t, W * 0.84, size, 'PuHui-Black', { maxLines: 2, min: 0.3, balance: true }) }));
      }
      const titleH = tl.reduce((a, x) => a + x.f.lines.length * x.f.size * 1.16, 0);
      const chips = d.chips || [];
      const cw = chips.map(t => TY.width(g, t, 36 * u, 'PuHui-Bold') + 64 * u);
      const gap = 22 * u, maxW = W * 0.86;
      // 票根自动换行成最多两行
      const rows = [[]]; let x = 0;
      chips.forEach((_, i) => { const w = cw[i]; if (x > 0 && x + w > maxW) { rows.push([]); x = 0; } rows[rows.length - 1].push(i); x += w + gap; });
      const chipH = 84 * u, chipRowsH = rows.length * chipH + (rows.length - 1) * 20 * u;
      L = {
        d, tl, size, titleH, chips, cw, rows, chipH, chipRowsH,
        ghost: String(d.ghost || (String(d.badge || '').match(/\d+/) || [''])[0] || ''),
        at: { kicker: 0.5, badge: 0.95, title0: 1.3, markerPad: 0.35, sub: 2.55, chips: 3.0, chipStep: 0.24 },
        th: THEMES[d.light ? 'light' : 'dark'],   // 默认夜空；data.light = true 才是米色纸面
      };
    },
    draw(c, t, ctx) {
      const { W, H, u, safe, data } = ctx, d = data || {}, lt0 = ctx.lt(t, 0), th = L.th;
      // ── 背景（夜空渐变或纸面）+ 点阵（慢漂）+ 巨型期号 ──
      if (th.bg1 === th.bg2) { c.fillStyle = th.bg1; c.fillRect(0, 0, W, H); }
      else {
        const gr = c.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, th.bg1); gr.addColorStop(1, th.bg2);
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
      }
      dots(c, t, th.dot, th.dotA, u, W, H);
      if (L.ghost) {
        const k = MO.springHz(clamp(lt0 / 0.9), 1.6, 6), sc = lerp(1.18, 1, k);
        const size = (ctx.portrait ? 900 : 1250) * u, gx = W - 70 * u + t * 5 * u, gy = H - safe.bottom + (ctx.portrait ? -140 : 90) * u - t * 6 * u;
        TY.text(c, L.ghost, gx, gy, { size, fam: 'PuHui-Black', align: 'right', color: th.ghost, alpha: 0.055 * clamp(lt0 / 0.6), scale: sc, ox: gx - size * 0.3, oy: gy - size * 0.36 });
      }
      // ── 相机：落位后进入慢漂（永远在轻轻动） ──
      const [dx, dy] = CAM.drift(t * 0.8, 5 * u, 3);
      CAM.with(c, { x: W / 2 + dx, y: (safe.top + H - safe.bottom) / 2 + dy, z: 1 + 0.006 * Math.sin(t * 0.7), r: 0.006 * Math.sin(t * 0.5) }, cc => drawAll(cc, t, ctx, th));
    },
  };

  function drawAll(c, t, ctx, th) {
    const { W, H, u, safe, data } = ctx, d = data || {}, A = L.at;
    const top = safe.top, bot = H - safe.bottom;
    // ── 刊头（左上）：字距拉开的小字 ──
    if (d.kicker) TY.rise(c, d.kicker, 110 * u, top + 130 * u, MO.at(ctx.lt(t, A.kicker), 0, 0.5), { size: 30 * u, fam: 'PuHui-Medium', color: th.mute, track: 10 * u });
    // ── 徽章（右上）：盖章 ──
    if (d.badge) {
      const p = MO.springHz(ctx.lt(t, A.badge), 2.2, 7), a = clamp(ctx.lt(t, A.badge) / 0.12);
      if (a > 0) {
        const bw = TY.width(c, d.badge, 40 * u, 'PuHui-Bold') + 76 * u, bh = 92 * u;
        const bx = W - 110 * u - bw / 2, by = top + 150 * u;
        c.save(); c.translate(bx, by); c.rotate(-0.07 + 0.07 * (1 - p)); c.scale(lerp(1.5, 1, p), lerp(1.5, 1, p)); c.globalAlpha = a;
        c.strokeStyle = ACCENT; c.lineWidth = 5 * u; roundRect(c, -bw / 2, -bh / 2, bw, bh, 10 * u); c.stroke();
        c.fillStyle = ACCENT; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `${40 * u}px "PuHui-Bold"`; c.fillText(d.badge, 0, 2 * u);
        c.restore();
      }
    }
    // ── 主标题（垂直居中带）+ 强调词 + 刷痕 ──
    const subH = d.sub ? 74 * u : 0;
    const blockTop = (top + bot) / 2 - (L.titleH + subH) / 2 + 26 * u;
    let y = blockTop;
    L.tl.forEach((x, i) => {
      x.f.lines.forEach((ln, j) => {
        const ly = y + x.f.size * 0.82;
        const lt = ctx.lt(t, A.title0 + i * 0.14);
        drawTitleLine(c, ln, ly, x.f.size, lt, d.accent, A, ctx, th);
        y += x.f.size * 1.16;
      });
    });
    // ── 副题（文楷，安静地升起） ──
    if (d.sub) {
      const p = MO.at(ctx.lt(t, A.sub), 0, 0.55);
      TY.rise(c, d.sub, W / 2 - TY.width(c, d.sub, 46 * u, 'LXGWWenKai-500') / 2, y + 46 * u + 26 * u, p, { size: 46 * u, fam: 'LXGWWenKai-500', color: th.mute });
    }
    // ── 话题票根 ──
    if (L.chips.length) {
      const by = bot - L.chipRowsH - 60 * u;
      L.rows.forEach((row, ri) => {
        const total = row.reduce((a, i) => a + L.cw[i], 0) + (row.length - 1) * 22 * u;
        let cx = W / 2 - total / 2;
        row.forEach(i => {
          const at = A.chips + i * A.chipStep, lt = ctx.lt(t, at);
          const w = L.cw[i];
          if (lt > 0) {
            const p = MO.springHz(lt, 2.4, 8), a = clamp(lt / 0.1);
            const h = L.chipH, x = cx, yC = by + ri * (L.chipH + 20 * u);
            c.save(); c.globalAlpha = a; c.translate(x + w / 2, yC + h / 2); c.scale(lerp(0.7, 1, p), lerp(0.7, 1, p));
            c.fillStyle = th.chipFill; roundRect(c, -w / 2, -h / 2, w, h, 12 * u); c.fill();
            c.strokeStyle = th.chipBorder; c.lineWidth = 2.5 * u; roundRect(c, -w / 2, -h / 2, w, h, 12 * u); c.stroke();
            // 票根打孔
            c.fillStyle = th.punch; [-1, 1].forEach(s => { c.beginPath(); c.arc(s * (w / 2), 0, 7 * u, 0, Math.PI * 2); c.fill(); c.strokeStyle = th.chipBorder; c.lineWidth = 2 * u; c.stroke(); });
            c.fillStyle = th.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.font = `${36 * u}px "PuHui-Bold"`; c.fillText(L.chips[i], 0, 2 * u);
            c.restore();
          }
          cx += w + 22 * u;
        });
      });
    }
    // ── 角落对位标 ──
    const a = 0.5 * clamp(ctx.lt(t, 0.2) / 0.4);
    c.save(); c.globalAlpha = a; c.strokeStyle = th.faint; c.lineWidth = 2 * u;
    [[70, 70, 1, 1], [W - 70, 70, -1, 1]].forEach(([x, y, sx, sy]) => {
      c.beginPath(); c.moveTo(x, y + 34 * u * sy); c.lineTo(x, y); c.lineTo(x + 34 * u * sx, y); c.stroke();
    });
    c.restore();
  }

  /** 一行主标题：整行 slam；accent 子串单独上色；落位后刷痕扫过 */
  function drawTitleLine(c, ln, y, size, lt, accent, A, ctx, th) {
    const { W, u } = ctx;
    const w = TY.width(c, ln, size), x0 = W / 2 - w / 2, oy = y - size * 0.36;
    const at = ln.indexOf(accent || '');
    const seg = (s, x, col) => TY.slam(c, s, x, y, lt, { size, color: col, ox: x, oy });
    if (!accent || at < 0) { seg(ln, x0, th.ink); return; }
    const pre = ln.slice(0, at), word = accent, post = ln.slice(at + word.length);
    const wp = TY.width(c, pre, size), ww = TY.width(c, word, size);
    if (pre) seg(pre, x0, th.ink);
    seg(word, x0 + wp, ACCENT);
    if (post) seg(post, x0 + wp + ww, th.ink);
    // 刷痕：词落位后 0.35s 开始扫
    TY.marker(c, x0 + wp - 14 * u, y - size * 0.88, ww + 28 * u, size * 1.02, MO.at(lt, A.markerPad, 0.4), th.marker);
  }

  function dots(c, t, col, a, u, W, H) {
    const g = 64 * u, ox = (t * 14 * u) % g, oy = (t * 8 * u) % g;
    c.save(); c.globalAlpha = a; c.fillStyle = col;
    for (let y = -g; y < H + g; y += g) for (let x = -g; x < W + g; x += g) { c.beginPath(); c.arc(x + ox, y + oy, 3.4 * u, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
})();
