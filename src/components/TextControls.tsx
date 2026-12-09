import { useRef } from "react";
import { FONT_FAMILIES, LIMITS, type FontFamily, type TextAlign, type TextLayout } from "../lib/layout";
import { KNOWN_FIELDS } from "../lib/personalization";
import { useInvite } from "../state/InviteContext";

const label = "block text-sm font-medium text-gray-700 mb-1";
const input = "w-full border border-gray-300 rounded p-2 bg-white disabled:opacity-60";

function Range(props: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label htmlFor={props.id} className={label}>
        {props.label} <span className="font-normal text-gray-500">{props.display}</span>
      </label>
      <input
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

export default function TextControls() {
  const { state, dispatch } = useInvite();
  const { layout, imageSize, recipients, status } = state;
  const disabled = status === "generating";
  const templateRef = useRef<HTMLTextAreaElement>(null);
  const update = (patch: Partial<TextLayout>) => dispatch({ type: "UPDATE_LAYOUT", patch });

  const tokens = [...new Set([...KNOWN_FIELDS, ...recipients.columns])];
  const insertToken = (t: string) => {
    const el = templateRef.current;
    const token = `{{${t}}}`;
    const start = el?.selectionStart ?? layout.template.length;
    const end = el?.selectionEnd ?? start;
    update({ template: layout.template.slice(0, start) + token + layout.template.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const px = (ratio: number) => (imageSize ? `${Math.round(ratio * imageSize.width)}px` : `${Math.round(ratio * 100)}%`);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Customize text</h2>

      <div>
        <label htmlFor="template" className={label}>
          Text
        </label>
        <textarea
          id="template"
          ref={templateRef}
          rows={3}
          value={layout.template}
          disabled={disabled}
          onChange={(e) => update({ template: e.target.value })}
          className={`${input} font-mono text-sm`}
        />
        <div className="flex flex-wrap gap-1 mt-1" aria-label="Insert a personalisation field">
          {tokens.map((t) => (
            <button
              key={t}
              type="button"
              disabled={disabled}
              onClick={() => insertToken(t)}
              className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800 hover:bg-blue-200"
            >
              {`{{${t}}}`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
        <div>
          <label htmlFor="font" className={label}>
            Font
          </label>
          <select
            id="font"
            value={layout.fontFamily}
            disabled={disabled}
            onChange={(e) => update({ fontFamily: e.target.value as FontFamily })}
            className={input}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f} style={{ fontFamily: `"${f}"` }}>
                {f}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="color" className="sr-only">
            Color
          </label>
          <input
            id="color"
            type="color"
            value={layout.color}
            disabled={disabled}
            onChange={(e) => update({ color: e.target.value })}
            className="h-10 w-12 border border-gray-300 rounded bg-white"
            title="Text color"
          />
        </div>
      </div>

      <div className="flex gap-2">
        <div className="flex rounded border border-gray-300 overflow-hidden" role="group" aria-label="Style">
          <button
            type="button"
            aria-pressed={layout.fontWeight === "bold"}
            disabled={disabled}
            onClick={() => update({ fontWeight: layout.fontWeight === "bold" ? "normal" : "bold" })}
            className={`px-3 py-1 font-bold ${layout.fontWeight === "bold" ? "bg-blue-600 text-white" : "bg-white"}`}
          >
            B
          </button>
          <button
            type="button"
            aria-pressed={layout.fontStyle === "italic"}
            disabled={disabled}
            onClick={() => update({ fontStyle: layout.fontStyle === "italic" ? "normal" : "italic" })}
            className={`px-3 py-1 italic border-l border-gray-300 ${layout.fontStyle === "italic" ? "bg-blue-600 text-white" : "bg-white"}`}
          >
            I
          </button>
        </div>
        <div className="flex flex-1 rounded border border-gray-300 overflow-hidden" role="group" aria-label="Alignment">
          {(["left", "center", "right"] as TextAlign[]).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={layout.align === a}
              disabled={disabled}
              onClick={() => update({ align: a })}
              className={`flex-1 py-1 text-sm capitalize border-l first:border-l-0 border-gray-300 ${
                layout.align === a ? "bg-blue-600 text-white" : "bg-white"
              }`}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      <Range
        id="size"
        label="Font size"
        display={px(layout.fontSizeRatio)}
        value={layout.fontSizeRatio}
        min={LIMITS.fontSizeRatio.min}
        max={LIMITS.fontSizeRatio.max}
        step={0.0025}
        disabled={disabled}
        onChange={(v) => update({ fontSizeRatio: v })}
      />
      <Range
        id="box"
        label="Text box width"
        display={`${Math.round(layout.boxWidthRatio * 100)}%`}
        value={layout.boxWidthRatio}
        min={LIMITS.boxWidthRatio.min}
        max={LIMITS.boxWidthRatio.max}
        step={0.01}
        disabled={disabled}
        onChange={(v) => update({ boxWidthRatio: v })}
      />
      <Range
        id="lines"
        label="Max lines before shrinking"
        display={String(layout.maxLines)}
        value={layout.maxLines}
        min={LIMITS.maxLines.min}
        max={LIMITS.maxLines.max}
        step={1}
        disabled={disabled}
        onChange={(v) => update({ maxLines: v })}
      />
      <Range
        id="x"
        label="Horizontal position"
        display={`${Math.round(layout.anchorX * 100)}%`}
        value={layout.anchorX}
        min={0}
        max={1}
        step={0.005}
        disabled={disabled}
        onChange={(v) => update({ anchorX: v })}
      />
      <Range
        id="y"
        label="Vertical position"
        display={`${Math.round(layout.anchorY * 100)}%`}
        value={layout.anchorY}
        min={0}
        max={1}
        step={0.005}
        disabled={disabled}
        onChange={(v) => update({ anchorY: v })}
      />
    </section>
  );
}
