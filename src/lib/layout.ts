/**
 * Resolution-independent text layout model.
 *
 * Everything the user edits is stored as ratios of the template's original
 * dimensions, so a layout survives switching templates, window resizes and the
 * preview/original size mismatch that used to cause drift. `resolveText` turns
 * a layout + concrete text into pixel geometry in ORIGINAL image space. The
 * live preview scales that geometry down; the Cloudinary URL builder uses it
 * as-is — both read the same numbers, so what you see is what gets rendered.
 */

export type TextAlign = "left" | "center" | "right";
export type FontWeight = "normal" | "bold";
export type FontStyle = "normal" | "italic";
export type CompassGravity = "north_west" | "north" | "north_east";

/**
 * Fonts that render both in the browser preview and in Cloudinary text layers.
 * The first five are universally available; the Google Fonts are loaded in
 * index.html for the preview and resolved by name on Cloudinary's side.
 */
export const FONT_FAMILIES = [
  "Arial",
  "Verdana",
  "Georgia",
  "Times New Roman",
  "Courier New",
  "Montserrat",
  "Playfair Display",
] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export interface TextLayout {
  /** Text with {{tokens}}, e.g. "You're invited, {{name}}!" */
  template: string;
  /** #rrggbb */
  color: string;
  fontFamily: FontFamily;
  fontWeight: FontWeight;
  fontStyle: FontStyle;
  /** Font size as a fraction of the image width. */
  fontSizeRatio: number;
  align: TextAlign;
  /** X of the alignment anchor (left edge, centre or right edge of the text box), 0–1 of width. */
  anchorX: number;
  /** Y of the top of the text block, 0–1 of height. */
  anchorY: number;
  /** Maximum text box width, 0–1 of image width. Long text wraps inside it. */
  boxWidthRatio: number;
  /** Wrap to at most this many lines before shrinking the font. */
  maxLines: number;
}

export interface Size {
  width: number;
  height: number;
}

export const LIMITS = {
  fontSizeRatio: { min: 0.01, max: 0.2 },
  boxWidthRatio: { min: 0.1, max: 1 },
  maxLines: { min: 1, max: 6 },
  /** Never shrink below this fraction of the requested font size. */
  minShrink: 0.4,
  /** Smallest font Cloudinary should be asked to render, in px. */
  minFontPx: 8,
} as const;

/** Preview line height. Cloudinary's text renderer uses a similar natural line height. */
export const LINE_HEIGHT = 1.2;
/** Leave headroom for small metric differences between browser and server fonts. */
const FIT_SAFETY = 0.96;

export const DEFAULT_LAYOUT: TextLayout = {
  template: "You're invited, {{name}}!",
  color: "#1f2937",
  fontFamily: "Georgia",
  fontWeight: "bold",
  fontStyle: "normal",
  fontSizeRatio: 0.05,
  align: "center",
  anchorX: 0.5,
  anchorY: 0.4,
  boxWidthRatio: 0.8,
  maxLines: 3,
};

const clamp = (n: number, min: number, max: number) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Clamp/validate every field so no UI path can produce an unrenderable layout. */
export function sanitizeLayout(l: TextLayout): TextLayout {
  return {
    template: l.template,
    color: HEX_COLOR.test(l.color) ? l.color.toLowerCase() : DEFAULT_LAYOUT.color,
    fontFamily: (FONT_FAMILIES as readonly string[]).includes(l.fontFamily)
      ? l.fontFamily
      : DEFAULT_LAYOUT.fontFamily,
    fontWeight: l.fontWeight === "bold" ? "bold" : "normal",
    fontStyle: l.fontStyle === "italic" ? "italic" : "normal",
    fontSizeRatio: clamp(l.fontSizeRatio, LIMITS.fontSizeRatio.min, LIMITS.fontSizeRatio.max),
    align: l.align === "left" || l.align === "right" ? l.align : "center",
    anchorX: clamp(l.anchorX, 0, 1),
    anchorY: clamp(l.anchorY, 0, 1),
    boxWidthRatio: clamp(l.boxWidthRatio, LIMITS.boxWidthRatio.min, LIMITS.boxWidthRatio.max),
    maxLines: Math.round(clamp(l.maxLines, LIMITS.maxLines.min, LIMITS.maxLines.max)),
  };
}

/** Width of `text` rendered at `fontSizePx` in the layout's font. */
export type MeasureFn = (text: string, fontSizePx: number) => number;

/**
 * Greedy word wrap. Explicit "\n" in the text are honoured. A single word wider
 * than `maxWidth` stays on its own line; the caller shrinks the font for that.
 */
export function wrapText(text: string, maxWidth: number, width: (s: string) => number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(" ").filter(Boolean);
    if (words.length === 0) {
      out.push("");
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (width(candidate) <= maxWidth) {
        line = candidate;
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  // Drop leading/trailing blank lines; they only push the block around.
  while (out.length > 1 && out[0] === "") out.shift();
  while (out.length > 1 && out[out.length - 1] === "") out.pop();
  return out;
}

export interface ResolvedText {
  lines: string[];
  fontSizePx: number;
  lineHeightPx: number;
  /** Text box, in original-image pixels. */
  boxLeft: number;
  boxWidth: number;
  top: number;
  blockHeight: number;
  /** Cloudinary placement for the text layer. */
  gravity: CompassGravity;
  offsetX: number;
  offsetY: number;
  /** True when the text still exceeds maxLines/box at the minimum shrink size. */
  overflow: boolean;
}

/**
 * Compute concrete geometry for `text` on an image of `image` size.
 *
 * Guarantees: the text box lies fully inside the image horizontally; the text
 * block lies inside it vertically (unless it is taller than the image); long
 * personalised values first wrap, then shrink, rather than spill off the card.
 */
export function resolveText(
  text: string,
  rawLayout: TextLayout,
  image: Size,
  measure: MeasureFn,
): ResolvedText {
  const layout = sanitizeLayout(rawLayout);
  const W = Math.max(1, image.width);
  const H = Math.max(1, image.height);
  const minBox = LIMITS.boxWidthRatio.min * W;

  // Keep the anchor far enough from the edge that a minimum-width box fits.
  let anchor = layout.anchorX * W;
  if (layout.align === "left") anchor = Math.min(anchor, W - minBox);
  else if (layout.align === "right") anchor = Math.max(anchor, minBox);
  else anchor = clamp(anchor, minBox / 2, W - minBox / 2);

  const roomAvailable =
    layout.align === "left" ? W - anchor : layout.align === "right" ? anchor : 2 * Math.min(anchor, W - anchor);
  const boxWidth = Math.max(minBox, Math.min(layout.boxWidthRatio * W, roomAvailable));
  const usable = boxWidth * FIT_SAFETY;

  const requested = Math.max(LIMITS.minFontPx, Math.round(layout.fontSizeRatio * W));
  const floor = Math.max(LIMITS.minFontPx, Math.round(requested * LIMITS.minShrink));

  // Wrap first; if it still needs too many lines (or one word is wider than
  // the box), step the font down until it fits or hits the floor.
  const layoutAt = (size: number) => {
    const w = (s: string) => measure(s, size);
    const lines = wrapText(text, usable, w);
    const fits = lines.length <= layout.maxLines && Math.max(0, ...lines.map(w)) <= usable;
    return { lines, fits };
  };
  let fontSizePx = requested;
  let attempt = layoutAt(fontSizePx);
  while (!attempt.fits && fontSizePx > floor) {
    fontSizePx = Math.max(floor, Math.floor(fontSizePx * 0.92));
    attempt = layoutAt(fontSizePx);
  }
  const { lines } = attempt;
  let overflow = !attempt.fits;

  const lineHeightPx = Math.round(fontSizePx * LINE_HEIGHT);
  const blockHeight = lines.length * lineHeightPx;
  const top = Math.round(clamp(layout.anchorY * H, 0, Math.max(0, H - blockHeight)));
  if (blockHeight > H) overflow = true;

  const boxLeft =
    layout.align === "left" ? anchor : layout.align === "right" ? anchor - boxWidth : anchor - boxWidth / 2;

  // Cloudinary offsets are relative to the gravity point: x from the left edge
  // for north_west, from the centre for north, and from the right edge
  // (positive = inwards) for north_east.
  const gravity: CompassGravity =
    layout.align === "left" ? "north_west" : layout.align === "right" ? "north_east" : "north";
  const offsetX = Math.round(
    layout.align === "left" ? anchor : layout.align === "right" ? W - anchor : anchor - W / 2,
  );

  return {
    lines,
    fontSizePx,
    lineHeightPx,
    boxLeft,
    boxWidth,
    top,
    blockHeight,
    gravity,
    offsetX,
    offsetY: top,
    overflow,
  };
}
