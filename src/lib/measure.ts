import type { MeasureFn, TextLayout } from "./layout";

type FontSpec = Pick<TextLayout, "fontFamily" | "fontWeight" | "fontStyle">;

export function cssFont(spec: FontSpec, sizePx: number): string {
  return `${spec.fontStyle} ${spec.fontWeight} ${sizePx}px "${spec.fontFamily}"`;
}

let ctx: CanvasRenderingContext2D | null = null;

/** Canvas-based width measurement in the layout's font. */
export function createMeasure(spec: FontSpec): MeasureFn {
  ctx ??= document.createElement("canvas").getContext("2d");
  return (text, sizePx) => {
    if (!ctx) return text.length * sizePx * 0.6; // no canvas: rough estimate
    ctx.font = cssFont(spec, sizePx);
    return ctx.measureText(text).width;
  };
}

/** Resolve once the web font is ready, so measurements aren't taken against a fallback font. */
export async function ensureFontLoaded(spec: FontSpec): Promise<void> {
  try {
    await document.fonts.load(cssFont(spec, 32));
  } catch {
    // Measuring with the fallback font is better than failing outright.
  }
}
