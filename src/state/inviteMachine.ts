/**
 * Editor state machine.
 *
 *   noTemplate ──SELECT_TEMPLATE──▶ loadingTemplate ──TEMPLATE_LOADED──▶ ready
 *                                         │                               │  ▲
 *                                   TEMPLATE_FAILED              GENERATE_START │ any edit
 *                                         ▼                               ▼  │
 *                                       error ◀──GENERATE_FAILED── generating ──GENERATE_FINISHED──▶ done
 *
 * Invariants this enforces (each was a real bug in the previous version):
 * - Nothing is generated until the template's real pixel size is known, so
 *   offsets are never computed against a placeholder 500×500.
 * - A late `load` event from a previously selected template is ignored.
 * - Layout, recipients and output settings are frozen while a batch is
 *   generating, so one ZIP never mixes two layouts.
 * - Any edit after a batch invalidates its links (`done` → `ready`).
 * - Personalised values live in `recipients`, never spliced into the layout
 *   text, so loading a CSV can't corrupt the template.
 */
import { DEFAULT_LAYOUT, sanitizeLayout, type Size, type TextLayout } from "../lib/layout";
import { DEFAULT_OUTPUT, type OutputSettings } from "../lib/cloudinary";
import type { RecipientList } from "../lib/personalization";
import type { InviteResult } from "../lib/generate";

export type Status = "noTemplate" | "loadingTemplate" | "ready" | "generating" | "done" | "error";

export interface InviteState {
  status: Status;
  templateId: string | null;
  imageSize: Size | null;
  layout: TextLayout;
  recipients: RecipientList;
  /** Recipient shown in the preview; null = sample values. */
  previewId: number | null;
  output: OutputSettings;
  progress: { done: number; total: number };
  results: InviteResult[];
  error: string | null;
}

export type InviteAction =
  | { type: "SELECT_TEMPLATE"; templateId: string }
  | { type: "TEMPLATE_LOADED"; templateId: string; size: Size }
  | { type: "TEMPLATE_FAILED"; templateId: string; message: string }
  | { type: "UPDATE_LAYOUT"; patch: Partial<TextLayout> }
  | { type: "LOAD_RECIPIENTS"; list: RecipientList }
  | { type: "CLEAR_RECIPIENTS" }
  | { type: "SET_PREVIEW"; recipientId: number | null }
  | { type: "SET_OUTPUT"; patch: Partial<OutputSettings> }
  | { type: "GENERATE_START"; total: number }
  | { type: "GENERATE_PROGRESS"; done: number }
  | { type: "GENERATE_FINISHED"; results: InviteResult[] }
  | { type: "GENERATE_FAILED"; message: string }
  | { type: "DISMISS_ERROR" };

export const initialState: InviteState = {
  status: "noTemplate",
  templateId: null,
  imageSize: null,
  layout: DEFAULT_LAYOUT,
  recipients: { columns: [], recipients: [] },
  previewId: null,
  output: DEFAULT_OUTPUT,
  progress: { done: 0, total: 0 },
  results: [],
  error: null,
};

/** The resting status implied by what's loaded. */
function settled(s: InviteState): Status {
  if (!s.templateId) return "noTemplate";
  return s.imageSize ? "ready" : "loadingTemplate";
}

/** Apply an edit: refused mid-generation, invalidates finished results. */
function edit(s: InviteState, next: Partial<InviteState>): InviteState {
  if (s.status === "generating") return s;
  const merged = { ...s, ...next, results: [], error: null };
  return { ...merged, status: settled(merged) };
}

export function inviteReducer(s: InviteState, a: InviteAction): InviteState {
  switch (a.type) {
    case "SELECT_TEMPLATE":
      if (s.status === "generating" || a.templateId === s.templateId) return s;
      return { ...s, status: "loadingTemplate", templateId: a.templateId, imageSize: null, results: [], error: null };

    case "TEMPLATE_LOADED":
      if (a.templateId !== s.templateId || s.status !== "loadingTemplate") return s;
      if (!(a.size.width > 0 && a.size.height > 0)) {
        return { ...s, status: "error", error: "Template has no measurable size" };
      }
      return { ...s, status: "ready", imageSize: a.size };

    case "TEMPLATE_FAILED":
      if (a.templateId !== s.templateId) return s;
      return { ...s, status: "error", imageSize: null, error: a.message };

    case "UPDATE_LAYOUT":
      return edit(s, { layout: sanitizeLayout({ ...s.layout, ...a.patch }) });

    case "LOAD_RECIPIENTS":
      return edit(s, { recipients: a.list, previewId: a.list.recipients[0]?.id ?? null });

    case "CLEAR_RECIPIENTS":
      return edit(s, { recipients: initialState.recipients, previewId: null });

    case "SET_PREVIEW":
      return { ...s, previewId: a.recipientId };

    case "SET_OUTPUT":
      return edit(s, { output: { ...s.output, ...a.patch } });

    case "GENERATE_START":
      if ((s.status !== "ready" && s.status !== "done") || a.total === 0) return s;
      return { ...s, status: "generating", progress: { done: 0, total: a.total }, results: [], error: null };

    case "GENERATE_PROGRESS":
      if (s.status !== "generating") return s;
      return { ...s, progress: { ...s.progress, done: a.done } };

    case "GENERATE_FINISHED":
      if (s.status !== "generating") return s;
      return { ...s, status: "done", results: a.results };

    case "GENERATE_FAILED":
      if (s.status !== "generating") return s;
      return { ...s, status: "error", error: a.message };

    case "DISMISS_ERROR":
      if (s.status !== "error") return s;
      return { ...s, status: settled(s), error: null };
  }
}
