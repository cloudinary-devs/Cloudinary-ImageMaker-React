import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { editorImage, toSafeUrl } from "./lib/cloudinary";
import { useInvite } from "./state/InviteContext";
import { usePreview } from "./state/usePreview";

/** Observe an element's content box. Callback ref so it works when the element mounts late. */
function useElementSize<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, size] as const;
}

interface Drag {
  pointerId: number;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
}

export default function PlayGround() {
  const { state, dispatch } = useInvite();
  const { templateId, imageSize, layout, status } = state;
  const preview = usePreview();
  const [containerRef, container] = useElementSize<HTMLDivElement>();
  const drag = useRef<Drag | null>(null);

  if (!templateId) {
    return (
      <main className="flex-1 flex items-center justify-center bg-gray-200">
        <p className="text-gray-600">Select a template to start.</p>
      </main>
    );
  }

  const scale =
    imageSize && container.width > 0
      ? Math.min(container.width / imageSize.width, container.height / imageSize.height, 1)
      : 0;
  const r = preview?.resolved;
  const locked = status === "generating";

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, anchorX: layout.anchorX, anchorY: layout.anchorY };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || !imageSize || scale === 0) return;
    dispatch({
      type: "UPDATE_LAYOUT",
      patch: {
        anchorX: d.anchorX + (e.clientX - d.x) / (imageSize.width * scale),
        anchorY: d.anchorY + (e.clientY - d.y) / (imageSize.height * scale),
      },
    });
  };
  const endDrag = () => {
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = moves[e.key];
    if (!m || locked) return;
    e.preventDefault();
    dispatch({ type: "UPDATE_LAYOUT", patch: { anchorX: layout.anchorX + m[0], anchorY: layout.anchorY + m[1] } });
  };

  return (
    <main className="flex-1 min-w-0 flex flex-col bg-gray-200 p-6 gap-3">
      <div ref={containerRef} className="flex-1 min-h-0 flex items-center justify-center">
        <div
          className="relative shadow-xl"
          style={scale ? { width: imageSize!.width * scale, height: imageSize!.height * scale } : undefined}
        >
          <img
            key={templateId}
            src={toSafeUrl(editorImage(templateId))}
            alt="Selected template"
            className={scale ? "w-full h-full" : "max-w-full max-h-[80vh] opacity-0"}
            onLoad={(e) =>
              dispatch({
                type: "TEMPLATE_LOADED",
                templateId,
                size: { width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight },
              })
            }
            onError={() => dispatch({ type: "TEMPLATE_FAILED", templateId, message: "Could not load this template from Cloudinary." })}
          />

          {r && scale > 0 && preview.text && (
            <div
              role="slider"
              aria-label="Text position — drag or use arrow keys to move"
              aria-valuetext={`${Math.round(layout.anchorX * 100)}% across, ${Math.round(layout.anchorY * 100)}% down`}
              tabIndex={0}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onKeyDown}
              className={`absolute select-none touch-none outline-dashed outline-1 ${
                r.overflow ? "outline-red-500" : "outline-blue-400/60"
              } ${locked ? "cursor-not-allowed" : "cursor-move"}`}
              style={{
                left: r.boxLeft * scale,
                top: r.top * scale,
                width: r.boxWidth * scale,
                color: layout.color,
                fontFamily: `"${layout.fontFamily}"`,
                fontWeight: layout.fontWeight,
                fontStyle: layout.fontStyle,
                fontSize: r.fontSizePx * scale,
                lineHeight: `${r.lineHeightPx * scale}px`,
                textAlign: layout.align,
                whiteSpace: "pre",
              }}
            >
              {r.lines.join("\n")}
            </div>
          )}
        </div>
      </div>
      {status === "loadingTemplate" && <p className="text-center text-sm text-gray-600">Loading template…</p>}
      {r && (
        <p className="text-center text-xs text-gray-600">
          {imageSize!.width}×{imageSize!.height}px · text {r.fontSizePx}px
          {r.fontSizePx < Math.round(layout.fontSizeRatio * imageSize!.width) && " (shrunk to fit)"}
          {r.overflow && <span className="text-red-600"> · text doesn't fit — widen the box or allow more lines</span>}
        </p>
      )}
    </main>
  );
}
