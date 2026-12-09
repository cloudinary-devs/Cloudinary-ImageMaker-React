import { useEffect, useMemo, useState } from "react";
import { resolveText, type ResolvedText } from "../lib/layout";
import { createMeasure, cssFont, ensureFontLoaded } from "../lib/measure";
import { checkRecipients, previewText, type RowCheck } from "../lib/personalization";
import { useInvite } from "./InviteContext";

/**
 * Re-render once the selected web font has loaded, so wrapping is measured
 * with the real glyphs rather than the fallback font.
 */
function useFontReady(fontFamily: string, fontWeight: string, fontStyle: string): void {
  const [, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const spec = { fontFamily, fontWeight, fontStyle } as Parameters<typeof ensureFontLoaded>[0];
    ensureFontLoaded(spec).then(() => {
      if (live) setLoaded(cssFont(spec, 32));
    });
    return () => {
      live = false;
    };
  }, [fontFamily, fontWeight, fontStyle]);
}

export interface Preview {
  text: string;
  resolved: ResolvedText;
}

/** Geometry for the preview row, in original-image pixels. Null until the template is measured. */
export function usePreview(): Preview | null {
  const { state } = useInvite();
  const { layout, imageSize, recipients, previewId } = state;
  useFontReady(layout.fontFamily, layout.fontWeight, layout.fontStyle);
  if (!imageSize) return null;
  const recipient = recipients.recipients.find((r) => r.id === previewId);
  const text = previewText(layout.template, recipient);
  return { text, resolved: resolveText(text, layout, imageSize, createMeasure(layout)) };
}

export function useRowChecks(): RowCheck[] {
  const { state } = useInvite();
  const { layout, recipients } = state;
  return useMemo(() => checkRecipients(layout.template, recipients), [layout.template, recipients]);
}
