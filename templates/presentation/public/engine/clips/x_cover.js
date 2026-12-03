// 片段 · 封面插画（x_cover）—— page2video skill 对引擎的扩展（非 huashu-art-motion 原文件）。
// 深靛夜空的全幅插画封面：渐变夜空 + 双层星野 + 发光星球与三条轨道，卫星是工具图标
// （终端窗口 / 齿轮 / 沙箱立方 / 芯片 / 插头），左侧大字排版（强调词橙色+辉光），右上盖章徽章，
// 底部话题票根。与 x_title（默认夜空标题卡）同体系：封面是夜，片头也是夜。
//
// spec.data 与 x_title 同构：
//   { kicker, badge, title, accent, sub, chips, footer? }
// 时长无关紧要（封面取定格帧，建议 capture 在 t=5.5s，元素 2.5s 内全部落位）。
CLIPS.x_cover = (() => {
  const { clamp, lerp } = U;
  let L;   // 预排版结果（init 写入；必须声明在 IIFE 顶部——放在 return 之后会因 TDZ 永远不可用）
  const BG1 = '#141a38', BG2 = '#2a315f', CREAM = '#f2ead8', ACC = '#ff7a4d', MUTE = 'rgba(242,234,216,.6)';
  return {
    fonts: ['PuHui-Black', 'PuHui-Bold', 'PuHui-Medium', 'LXGWWenKai-500'],
    safe: true,
    init(ctx) {
      const { W, u, data } = ctx, g = document.createElement('canvas').getContext('2d');
      const d = data || {};
      const lines = String(d.title || '').split('\n').filter(Boolean);
      let size = (ctx.portrait ? 120 : 138) * u;
      let tl = lines.map(t => ({ t, f: TY.fit(g, t, W * 0.5, size, 'PuHui-Black', { maxLines: 1, min: 0.4, soft: true }) }));
      if (tl.some(x => !x.f.ok)) {
        size *= 0.72;
        tl = lines.map(t => ({ t, f: TY.fit(g, t, W * 0.5, size, 'PuHui-Black', { maxLines: 2, min: 0.3, balance: true }) }));
      }
      // 种子星野
      const r = U.rng(11);
      const stars = Array.from({ length: 90 }, () => ({
        x: r() * W, y: r() * ctx.H,
        s: (1 + r() * 1.8) * u, ph: r() * Math.PI * 2, big: r() > 0.82,
      }));
      // 卫星轨道参数：{cx, cy, rx, ry, rot, t0(相位), kind}
      const px = W * 0.72, py = ctx.H * 0.58, pr = 190 * u;
      const sats = [
        { kind: 'window', a: -2.2, r: 1.55, k: 300 * u, sc: 1 },
        { kind: 'gear',   a: -0.9, r: 1.25, k: 240 * u, sc: 1 },
        { kind: 'cube',   a:  0.4, r: 1.6,  k: 280 * u, sc: 1 },
        { kind: 'chip',   a:  1.6, r: 1.3,  k: 230 * u, sc: 1 },
        { kind: 'plug',   a:  2.7, r: 1.75, k: 310 * u, sc: 1 },
      ].map(s => ({ ...s, x: px + Math.cos(s.a) * s.k, y: py + Math.sin(s.a) * s.k * 0.62 }));
      L = { d, tl, size, titleH: tl.reduce((a, x) => a + x.f.lines.length * x.f.size * 1.18, 0), stars, px, py, pr, sats };
    },
    draw(c, t, ctx) {
      const { W, H } = ctx;
      // 夜空渐变
      const gr = c.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, BG1); gr.addColorStop(1, BG2);
      c.fillStyle = gr; c.fillRect(0, 0, W, H);
      drawStars(c, t, ctx);
      drawIllustration(c, t, ctx);
      drawType(c, t, ctx);
      drawChrome(c, t, ctx);
    },
  };

  // ── 星野：两层，大星闪烁 ──
  function drawStars(c, t, ctx) {
    const { W, H, u } = ctx;
    c.save();
    for (const s of L.stars) {
      const tw = s.big ? 0.55 + 0.45 * Math.sin(t * 1.6 + s.ph) : 0.35 + 0.2 * Math.sin(t * 0.9 + s.ph);
      c.globalAlpha = tw * (s.big ? 0.9 : 0.55);
      c.fillStyle = CREAM;
      c.beginPath(); c.arc(s.x % (W + 20), s.y, s.s, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // ── 插画：发光星球 + 三条轨道 + 五个工具卫星 + 连线 ──
  function drawIllustration(c, t, ctx) {
    const { u } = ctx;
    const { px, py, pr, sats } = L;
    const born = MO.springHz(clamp(ctx.lt(t, 0.2) / 1.1), 1.4, 6);
    // 轨道（椭圆，倾斜）
    c.save();
    c.globalAlpha = 0.5 * clamp(ctx.lt(t, 0.5) / 0.8);
    for (const [k, w] of [[1.2, 2 * u], [1.45, 1.5 * u], [1.78, 1 * u]]) {
      c.strokeStyle = 'rgba(242,234,216,' + (w === 2 * u ? 0.35 : 0.22) + ')';
      c.lineWidth = w;
      c.beginPath(); c.ellipse(px, py, pr * k, pr * k * 0.62, -0.18, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
    // 连线：星球 → 各卫星（流动的虚线感用两点线段+低透明即可）
    c.save();
    c.globalAlpha = 0.3;
    c.strokeStyle = CREAM; c.lineWidth = 1.5 * u;
    for (const s of sats) { c.beginPath(); c.moveTo(px, py); c.lineTo(s.x, s.y); c.stroke(); }
    c.restore();
    // 星球：辉光 + 主体 + 环
    c.save();
    c.translate(px, py); c.scale(born, born);
    const glow = c.createRadialGradient(0, 0, pr * 0.4, 0, 0, pr * 2.2);
    glow.addColorStop(0, 'rgba(255,122,77,.4)'); glow.addColorStop(1, 'rgba(255,122,77,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(0, 0, pr * 2.2, 0, Math.PI * 2); c.fill();
    const body = c.createRadialGradient(-pr * 0.35, -pr * 0.35, pr * 0.2, 0, 0, pr);
    body.addColorStop(0, '#ffa070'); body.addColorStop(1, '#e8481f');
    c.fillStyle = body; c.beginPath(); c.arc(0, 0, pr, 0, Math.PI * 2); c.fill();
    // 星球表面：两道弧形暗带
    c.strokeStyle = 'rgba(20,26,56,.25)'; c.lineWidth = pr * 0.16;
    c.beginPath(); c.arc(-pr * 0.2, -pr * 0.1, pr * 0.72, 0.4, 1.8); c.stroke();
    c.beginPath(); c.arc(pr * 0.15, pr * 0.25, pr * 0.6, 3.4, 4.6); c.stroke();
    // 环
    c.strokeStyle = 'rgba(242,234,216,.5)'; c.lineWidth = 6 * u;
    c.beginPath(); c.ellipse(0, 0, pr * 1.45, pr * 0.4, -0.22, 0, Math.PI * 2); c.stroke();
    c.restore();
    // 卫星图标
    sats.forEach((s, i) => {
      const lt = ctx.lt(t, 0.9 + i * 0.18);
      if (lt <= 0) return;
      const p = MO.springHz(lt, 2.2, 7), a = clamp(lt / 0.12);
      c.save(); c.translate(s.x, s.y); c.scale(lerp(0.6, 1, p), lerp(0.6, 1, p)); c.globalAlpha = a;
      const S = 150 * u * s.sc;
      c.fillStyle = 'rgba(20,26,56,.85)'; c.strokeStyle = CREAM; c.lineWidth = 3 * u;
      if (s.kind === 'window') drawWindow(c, S, u);
      else if (s.kind === 'gear') drawGear(c, S, u);
      else if (s.kind === 'cube') drawCube(c, S, u);
      else if (s.kind === 'chip') drawChip(c, S, u);
      else drawPlug(c, S, u);
      c.restore();
    });
  }

  // ── 工具图标（线框风格， Cream 描边） ──
  function drawWindow(c, S, u) {
    const w = S * 1.5, h = S;
    roundRect(c, -w / 2, -h / 2, w, h, 12 * u); c.fill(); c.stroke();
    [-1, 0, 1].forEach((k, i) => { c.beginPath(); c.arc(k * 16 * u - 18 * u, -h / 2 + 16 * u, 5 * u, 0, Math.PI * 2); i === 0 ? c.fillStyle = ACC : c.fillStyle = CREAM; c.fill(); c.fillStyle = 'rgba(20,26,56,.85)'; });
    c.strokeStyle = CREAM; c.lineWidth = 2.5 * u;
    [[-w / 2 + 20, 14], [-w / 2 + 20, 38], [-w / 2 + 44, 62]].forEach(([x, y], i) => {
      c.beginPath(); c.moveTo(x * u, y * u - h * 0.18 + h * 0.18); c.lineTo((x + (i === 2 ? 30 : 52)) * u, (y + 4) * u - h * 0.18); c.stroke();
    });
  }
  function drawGear(c, S, u) {
    const R = S * 0.62, teeth = 8;
    c.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const r = i % 2 === 0 ? R * 1.22 : R;
      const a = (i / (teeth * 2)) * Math.PI * 2 + 0.2;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#141a38'; c.beginPath(); c.arc(0, 0, R * 0.42, 0, Math.PI * 2); c.fill();
    c.strokeStyle = CREAM; c.beginPath(); c.arc(0, 0, R * 0.42, 0, Math.PI * 2); c.stroke();
  }
  function drawCube(c, S, u) {
    const s = S * 0.62;
    c.beginPath(); c.moveTo(0, -s); c.lineTo(s, -s / 2); c.lineTo(s, s / 2); c.lineTo(0, s); c.lineTo(-s, s / 2); c.lineTo(-s, -s / 2); c.closePath();
    c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-s, -s / 2); c.lineTo(0, 0); c.lineTo(s, -s / 2); c.moveTo(0, 0); c.lineTo(0, s); c.stroke();
  }
  function drawChip(c, S, u) {
    const w = S * 1.1, h = S * 0.9;
    roundRect(c, -w / 2, -h / 2, w, h, 8 * u); c.fill(); c.stroke();
    for (let i = 0; i < 4; i++) {
      const y = -h / 2 + (h / 5) * (i + 1);
      c.beginPath(); c.moveTo(-w / 2 - 12 * u, y); c.lineTo(-w / 2, y); c.moveTo(w / 2, y); c.lineTo(w / 2 + 12 * u, y); c.stroke();
    }
    c.beginPath(); c.arc(0, 0, h * 0.22, 0, Math.PI * 2); c.stroke();
  }
  function drawPlug(c, S, u) {
    const w = S * 0.9;
    roundRect(c, -w / 2, -w * 0.2, w, w * 0.9, 10 * u); c.fill(); c.stroke();
    [[-w * 0.22, -w * 0.5], [w * 0.22, -w * 0.5]].forEach(([x, y]) => {
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - w * 0.3); c.lineWidth = 5 * u; c.stroke();
    });
    c.beginPath(); c.moveTo(0, w * 0.7); c.lineTo(0, w * 1.1); c.lineWidth = 5 * u; c.stroke();
  }

  // ── 排版：左侧大字 + 副题 + 票根 ──
  function drawType(c, t, ctx) {
    const { W, H, u, safe, data } = ctx, d = data || {};
    const left = 130 * u, right = W * 0.52, top = safe.top, bot = H - safe.bottom;
    // 刊头
    if (d.kicker) TY.rise(c, d.kicker, left, top + 120 * u, MO.at(ctx.lt(t, 0.35), 0, 0.5), { size: 28 * u, fam: 'PuHui-Medium', color: MUTE, track: 10 * u });
    // 徽章（右上，盖章）
    if (d.badge) {
      const p = MO.springHz(ctx.lt(t, 0.7), 2.2, 7), a = clamp(ctx.lt(t, 0.7) / 0.12);
      if (a > 0) {
        const bw = TY.width(c, d.badge, 38 * u, 'PuHui-Bold') + 72 * u, bh = 88 * u;
        c.save(); c.translate(W - 120 * u - bw / 2, top + 140 * u); c.rotate(-0.06 + 0.06 * (1 - p)); c.scale(lerp(1.5, 1, p), lerp(1.5, 1, p)); c.globalAlpha = a;
        c.shadowColor = 'rgba(255,122,77,.5)'; c.shadowBlur = 26 * u;
        c.strokeStyle = ACC; c.lineWidth = 5 * u; roundRect(c, -bw / 2, -bh / 2, bw, bh, 10 * u); c.stroke();
        c.shadowBlur = 0;
        c.fillStyle = ACC; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `${38 * u}px "PuHui-Bold"`; c.fillText(d.badge, 0, 2 * u);
        c.restore();
      }
    }
    // 主标题（左块，垂直居中）
    const cy = (top + bot) / 2 - 40 * u;
    let y = cy - L.titleH / 2 + L.size * 0.82;
    L.tl.forEach((x, i) => {
      x.f.lines.forEach((ln, j) => {
        const lt = ctx.lt(t, 0.95 + i * 0.14);
        drawTitleLine(c, ln, y + j * x.f.size * 1.18, x.f.size, lt, d.accent, ctx);
        y += x.f.size * 1.18;
      });
    });
    // 副题（文楷）
    if (d.sub) {
      const p = MO.at(ctx.lt(t, 2.1), 0, 0.55);
      const sw = TY.width(c, d.sub, 44 * u, 'LXGWWenKai-500');
      TY.rise(c, d.sub, left + 0, cy + L.titleH / 2 + 56 * u, p, { size: 44 * u, fam: 'LXGWWenKai-500', color: 'rgba(242,234,216,.78)' });
    }
    // 话题票根（左下，横排，可换行）
    const chips = d.chips || [];
    if (chips.length) {
      const gap = 20 * u, chipH = 76 * u, maxW = right - left;
      const widths = chips.map(t2 => TY.width(c, t2, 32 * u, 'PuHui-Bold') + 56 * u);
      const rows = [[]]; let x = 0;
      chips.forEach((_, i) => { if (x > 0 && x + widths[i] > maxW) { rows.push([]); x = 0; } rows[rows.length - 1].push(i); x += widths[i] + gap; });
      const by = bot - rows.length * chipH + (rows.length - 1) * 18 * u - 60 * u;
      let k = 0;
      rows.forEach((row, ri) => {
        let cx = left;
        row.forEach(ci => {
          const lt = ctx.lt(t, 2.5 + k * 0.16); k++;
          const w = widths[ci];
          if (lt > 0) {
            const p = MO.springHz(lt, 2.4, 8), a = clamp(lt / 0.1);
            const x0 = cx, y0 = by + ri * (chipH + 18 * u);
            c.save(); c.globalAlpha = a; c.translate(x0 + w / 2, y0 + chipH / 2); c.scale(lerp(0.7, 1, p), lerp(0.7, 1, p));
            c.strokeStyle = 'rgba(242,234,216,.65)'; c.lineWidth = 2.5 * u; roundRect(c, -w / 2, -chipH / 2, w, chipH, chipH / 2); c.stroke();
            c.fillStyle = CREAM; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.font = `${32 * u}px "PuHui-Bold"`; c.fillText(chips[ci], 0, 2 * u);
            c.restore();
          }
          cx += w + gap;
        });
      });
    }
    // 底部来源行
    if (d.footer) TY.text(c, d.footer, W - 120 * u, H - safe.bottom - 46 * u, { size: 20 * u, fam: 'PuHui-Medium', align: 'right', color: 'rgba(242,234,216,.45)', track: 6 * u });
  }

  /** 一行主标题：整行 slam；accent 子串橙色 + 辉光刷痕 */
  function drawTitleLine(c, ln, y, size, lt, accent, ctx) {
    const { W, u } = ctx;
    const w = TY.width(c, ln, size), x0 = W * 0.065, oy = y - size * 0.36;
    const at = ln.indexOf(accent || '');
    const seg = (s, x, col) => TY.slam(c, s, x, y, lt, { size, color: col, ox: x, oy });
    if (!accent || at < 0) { seg(ln, x0, CREAM); return; }
    const pre = ln.slice(0, at), word = accent, post = ln.slice(at + word.length);
    const wp = TY.width(c, pre, size), ww = TY.width(c, word, size);
    if (pre) seg(pre, x0, CREAM);
    c.save(); c.shadowColor = 'rgba(255,122,77,.45)'; c.shadowBlur = 18 * u;
    seg(word, x0 + wp, ACC);
    c.restore();
    if (post) seg(post, x0 + wp + ww, CREAM);
    TY.marker(c, x0 + wp - 12 * u, y - size * 0.86, ww + 24 * u, size * 1.0, MO.at(lt, 0.35, 0.4), 'rgba(255,122,77,.3)');
  }

  // ── 顶部/底部铬件：对位标 ──
  function drawChrome(c, t, ctx) {
    const { W, H, u } = ctx;
    const a = 0.5 * clamp(ctx.lt(t, 0.2) / 0.4);
    c.save(); c.globalAlpha = a; c.strokeStyle = 'rgba(242,234,216,.4)'; c.lineWidth = 2 * u;
    [[70, 70, 1, 1], [W - 70, H - 70, -1, -1]].forEach(([x, y, sx, sy]) => {
      c.beginPath(); c.moveTo(x, y + 34 * u * sy); c.lineTo(x, y); c.lineTo(x + 34 * u * sx, y); c.stroke();
    });
    c.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

})();
