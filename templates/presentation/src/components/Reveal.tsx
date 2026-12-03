import type { CSSProperties, ReactNode } from "react";

interface Props {
  /** 出场条件。默认 true（挂载即出场），配合 delay 做错落；也可接 useCues 的关键词开关 */
  on?: boolean;
  /** rv 上浮 · pop 弹出 · drop 落下 */
  kind?: "rv" | "pop" | "drop";
  /** 出场延迟（毫秒） */
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/**
 * 出场包装：挂上 .rv/.pop/.drop，on 为真时加 .on 触发过渡。
 * CSS 见 styles/scenes.css。
 */
export function R({ on = true, kind = "rv", delay = 0, className = "", style, children }: Props) {
  const cls = [kind, on ? "on" : "", className].filter(Boolean).join(" ");
  return (
    <div className={cls} style={{ "--d": `${delay}ms`, ...style } as CSSProperties}>
      {children}
    </div>
  );
}
