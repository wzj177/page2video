import type { ChapterDef } from "./types";
import Example from "../chapters/01-example/Example";
import { narrations as exampleNarrations } from "../chapters/01-example/narrations";
import { scenes as exampleScenes } from "../chapters/01-example/scenes";

export const CHAPTERS: ChapterDef[] = [
  { id: "example", title: "示例章", narrations: exampleNarrations, scenes: exampleScenes, Component: Example },
];
