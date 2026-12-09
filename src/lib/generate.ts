import JSZip from "jszip";
import Papa from "papaparse";
import { saveAs } from "file-saver";
import { inviteImage, toSafeUrl, type OutputSettings } from "./cloudinary";
import { resolveText, type MeasureFn, type Size, type TextLayout } from "./layout";
import { csvSafe, recipientLabel, slugify, type RowCheck } from "./personalization";

export interface InviteResult {
  recipientId: number;
  label: string;
  fileName: string;
  /** f_auto/q_auto link: the best format for whoever opens it. Use this for sharing. */
  shareUrl: string;
  /** Fixed-format link matching the downloaded file. */
  downloadUrl: string;
  error?: string;
}

export interface GenerateJob {
  templateId: string;
  layout: TextLayout;
  imageSize: Size;
  rows: RowCheck[];
  output: OutputSettings;
  measure: MeasureFn;
}

/** Build every URL up front (pure, synchronous). */
export function planInvites(job: GenerateJob): InviteResult[] {
  const pad = String(job.rows.length).length;
  return job.rows.map((row, i) => {
    const resolved = resolveText(row.text, job.layout, job.imageSize, job.measure);
    const label = recipientLabel(row.recipient);
    return {
      recipientId: row.recipient.id,
      label,
      fileName: `${String(i + 1).padStart(pad, "0")}-${slugify(label)}.${job.output.format}`,
      shareUrl: toSafeUrl(
        inviteImage(job.templateId, job.layout, resolved, { format: "auto", maxEdge: job.output.maxEdge }),
      ),
      downloadUrl: toSafeUrl(inviteImage(job.templateId, job.layout, resolved, job.output)),
    };
  });
}

async function fetchImage(url: string, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    const reason = res.headers.get("x-cld-error");
    throw new Error(reason ? `Cloudinary: ${reason}` : `HTTP ${res.status}`);
  }
  return res.blob();
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function linksCsv(results: InviteResult[]): string {
  return Papa.unparse(
    results
      .filter((r) => !r.error)
      .map((r) => ({ name: csvSafe(r.label), file: r.fileName, share_url: r.shareUrl })),
  );
}

/**
 * Render (Cloudinary does this on first request) and download every invite.
 * One invite → a single file; more → a ZIP containing the images plus
 * links.csv for mail-merge / messaging tools. Individual failures don't sink
 * the batch; they're reported per row.
 */
export async function downloadInvites(
  planned: InviteResult[],
  onProgress: (done: number) => void,
  signal?: AbortSignal,
): Promise<InviteResult[]> {
  let done = 0;
  const blobs = new Map<number, Blob>();

  const results = await mapLimit(planned, 4, async (invite) => {
    try {
      blobs.set(invite.recipientId, await fetchImage(invite.downloadUrl, signal));
      return invite;
    } catch (e) {
      if (signal?.aborted) throw e;
      return { ...invite, error: e instanceof Error ? e.message : String(e) };
    } finally {
      onProgress(++done);
    }
  });

  const ok = results.filter((r) => !r.error);
  if (ok.length === 0) throw new Error(results[0]?.error ?? "No invites were generated");

  if (planned.length === 1) {
    saveAs(blobs.get(ok[0].recipientId)!, ok[0].fileName);
  } else {
    const zip = new JSZip();
    for (const r of ok) zip.file(`invites/${r.fileName}`, blobs.get(r.recipientId)!);
    zip.file("links.csv", linksCsv(results));
    saveAs(await zip.generateAsync({ type: "blob" }), "invites.zip");
  }
  return results;
}
