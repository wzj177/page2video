import { ClipStep, useCues } from "../../components/Clip";
import { R } from "../../components/Reveal";
import type { ChapterStepProps } from "../../registry/types";
import "../../styles/scenes.css";

/** 示例章：0 = 引擎片段（scenes.ts），1 = 手写 React 卡片（useCues 关键词开关） */
export default function Example({ step }: ChapterStepProps) {
  return step === 0 ? <ClipStep /> : <ExampleCard />;
}

function ExampleCard() {
  const [go] = useCues(["现在开始"]);
  return (
    <div className="sc" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <R on={go} kind="pop" className="sc-card sans" style={{ padding: "28px 64px", fontSize: 56 }}>
        手写场景：念到「现在开始」弹出
      </R>
    </div>
  );
}
