import { useMemo } from "react";
import { saveAs } from "file-saver";
import { inviteImage, OUTPUT_SIZES, toSafeUrl, type DownloadFormat } from "../lib/cloudinary";
import { downloadInvites, linksCsv, planInvites } from "../lib/generate";
import { createMeasure, ensureFontLoaded } from "../lib/measure";
import { useInvite } from "../state/InviteContext";
import { usePreview, useRowChecks } from "../state/usePreview";

const FORMAT_HELP: Record<DownloadFormat, string> = {
  jpg: "JPG — smallest, opens everywhere",
  webp: "WebP — smaller still, modern apps",
  png: "PNG — lossless, larger files",
};

export default function OutputPanel() {
  const { state, dispatch } = useInvite();
  const { status, templateId, imageSize, layout, output, progress, results, error } = state;
  const checks = useRowChecks();
  const preview = usePreview();
  const valid = useMemo(() => checks.filter((c) => c.problems.length === 0), [checks]);
  const busy = status === "generating";
  const canGenerate = (status === "ready" || status === "done") && valid.length > 0;

  const previewUrl =
    templateId && preview?.text
      ? toSafeUrl(inviteImage(templateId, layout, preview.resolved, { format: "auto", maxEdge: output.maxEdge }))
      : null;

  const generate = async () => {
    if (!canGenerate || !templateId || !imageSize) return;
    dispatch({ type: "GENERATE_START", total: valid.length });
    try {
      await ensureFontLoaded(layout);
      const planned = planInvites({
        templateId,
        layout,
        imageSize,
        rows: valid,
        output,
        measure: createMeasure(layout),
      });
      const done = await downloadInvites(planned, (n) => dispatch({ type: "GENERATE_PROGRESS", done: n }));
      dispatch({ type: "GENERATE_FINISHED", results: done });
    } catch (e) {
      dispatch({ type: "GENERATE_FAILED", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const failed = results.filter((r) => r.error);

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Output</h2>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label="Download format"
          value={output.format}
          disabled={busy}
          onChange={(e) => dispatch({ type: "SET_OUTPUT", patch: { format: e.target.value as DownloadFormat } })}
          className="border border-gray-300 rounded p-2 bg-white text-sm"
        >
          {(Object.keys(FORMAT_HELP) as DownloadFormat[]).map((f) => (
            <option key={f} value={f}>
              {FORMAT_HELP[f]}
            </option>
          ))}
        </select>
        <select
          aria-label="Output size (longest edge)"
          value={output.maxEdge ?? "original"}
          disabled={busy}
          onChange={(e) =>
            dispatch({
              type: "SET_OUTPUT",
              patch: { maxEdge: e.target.value === "original" ? null : Number(e.target.value) },
            })
          }
          className="border border-gray-300 rounded p-2 bg-white text-sm"
        >
          {OUTPUT_SIZES.map((s) => (
            <option key={s.label} value={s.value ?? "original"}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {previewUrl && (
        <a href={previewUrl} target="_blank" rel="noreferrer" className="text-sm text-blue-700 underline">
          Open the Cloudinary render of this preview
        </a>
      )}

      <button
        type="button"
        disabled={!canGenerate}
        onClick={generate}
        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy
          ? `Generating ${progress.done}/${progress.total}…`
          : valid.length > 1
            ? `Generate ${valid.length} invites (.zip)`
            : "Generate invite"}
      </button>
      {!canGenerate && !busy && (
        <p className="text-xs text-gray-600">
          {!templateId
            ? "Pick a template first."
            : status === "loadingTemplate"
              ? "Waiting for the template to load…"
              : "Upload a CSV with at least one valid row."}
        </p>
      )}

      {status === "error" && error && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2 flex justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => dispatch({ type: "DISMISS_ERROR" })} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {status === "done" && (
        <div className="text-sm bg-green-50 border border-green-200 rounded p-2 flex flex-col gap-1">
          <span>
            {results.length - failed.length} invite{results.length - failed.length === 1 ? "" : "s"} downloaded.
            {failed.length > 0 && <span className="text-red-700"> {failed.length} failed.</span>}
          </span>
          <button
            type="button"
            className="text-left text-blue-700 underline"
            onClick={() => saveAs(new Blob([linksCsv(results)], { type: "text/csv;charset=utf-8" }), "invite-links.csv")}
          >
            Download share links (CSV)
          </button>
          {failed.map((f) => (
            <span key={f.recipientId} className="text-xs text-red-700">
              {f.label}: {f.error}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
