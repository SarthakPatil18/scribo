import { DEFAULT_THEME, type Editor } from "tldraw";

/** Titles use blue (#2563eb) and the answer uses green (#16a34a). */
export function applyNovaTheme(editor: Editor) {
  const theme = structuredClone(DEFAULT_THEME);
  theme.colors.light.background = "#ffffff";
  theme.colors.light.blue.solid = "#2563eb";
  theme.colors.light.green.solid = "#16a34a";
  theme.colors.dark.blue.solid = "#2563eb";
  theme.colors.dark.green.solid = "#16a34a";
  editor.updateTheme(theme);
}
