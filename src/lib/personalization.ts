/**
 * Personalised input: CSV → recipients, {{token}} templates, and the
 * normalisation/validation that keeps arbitrary names, dates and locations
 * from breaking the layout or the Cloudinary URL.
 */

export const KNOWN_FIELDS = ["name", "date", "location"] as const;

/** Values used for the live preview before a CSV is loaded. */
export const SAMPLE_VALUES: Record<string, string> = {
  name: "Alex Johnson",
  date: "Saturday, June 6, 2026",
  location: "The Garden Pavilion",
};

/** Per-field cap; prevents one runaway cell from shrinking text to nothing. */
export const MAX_FIELD_LENGTH = 80;
/** Cap on the fully rendered overlay text. */
export const MAX_TEXT_LENGTH = 300;

export interface Recipient {
  id: number;
  fields: Record<string, string>;
}

export interface RecipientList {
  columns: string[];
  recipients: Recipient[];
}

const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function tokensIn(template: string): string[] {
  return [...new Set([...template.matchAll(TOKEN_RE)].map((m) => m[1].toLowerCase()))];
}

/** "First Name " → "first_name" */
export function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Make a cell safe to typeset: Unicode NFC, no control characters, single
 * spaces, trimmed, length-capped with an ellipsis.
 */
export function normalizeValue(value: unknown, maxLength = MAX_FIELD_LENGTH): string {
  const s = String(value ?? "")
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > maxLength ? `${s.slice(0, maxLength - 1).trimEnd()}…` : s;
}

/**
 * ISO dates (2026-06-06) become "Saturday, June 6, 2026". Parsed as a local
 * calendar date: `new Date("2026-06-06")` is UTC midnight and shows as the
 * previous day west of Greenwich.
 */
export function formatDateValue(value: string, locale?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getMonth() !== Number(m[2]) - 1) return value; // e.g. 2026-02-31
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

/**
 * Turn parsed CSV rows into recipients.
 *
 * - With a header row (any cell named name/date/location), columns come from
 *   the header: `{{first_name}}` works for a "First Name" column.
 * - Without one, column 1 is `name` and the rest are `column_2`, `column_3`…
 * Blank rows and rows with no values are dropped.
 */
export function recipientsFromRows(rows: string[][]): RecipientList {
  const nonEmpty = rows.filter((r) => r.some((c) => normalizeValue(c) !== ""));
  if (nonEmpty.length === 0) return { columns: [], recipients: [] };

  const firstRow = nonEmpty[0].map(normalizeHeader);
  const hasHeader = firstRow.some((h) => (KNOWN_FIELDS as readonly string[]).includes(h));
  const width = Math.max(...nonEmpty.map((r) => r.length));

  const columns = Array.from({ length: width }, (_, i) => {
    const fromHeader = hasHeader ? firstRow[i] : "";
    if (fromHeader) return fromHeader;
    return i === 0 ? "name" : `column_${i + 1}`;
  });
  // De-duplicate header names ("name", "name" → "name", "name_2").
  const seen = new Map<string, number>();
  const unique = columns.map((c) => {
    const n = (seen.get(c) ?? 0) + 1;
    seen.set(c, n);
    return n === 1 ? c : `${c}_${n}`;
  });

  const body = hasHeader ? nonEmpty.slice(1) : nonEmpty;
  const recipients = body.map((row, id) => {
    const fields: Record<string, string> = {};
    unique.forEach((col, i) => {
      const v = normalizeValue(row[i]);
      fields[col] = col === "date" || col.endsWith("_date") ? formatDateValue(v) : v;
    });
    return { id, fields };
  });

  return { columns: unique, recipients };
}

export interface RenderResult {
  text: string;
  missing: string[];
}

/**
 * Substitute tokens. The template's own line breaks are kept; values are
 * already single-line. Missing values are reported rather than silently
 * leaving "Join us on  at" with a gap.
 */
export function renderTemplate(template: string, fields: Record<string, string>): RenderResult {
  const missing: string[] = [];
  const text = template
    .replace(TOKEN_RE, (_, raw: string) => {
      const key = raw.toLowerCase();
      const v = fields[key];
      if (!v) {
        missing.push(key);
        return "";
      }
      return v;
    })
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .trim();
  return { text, missing: [...new Set(missing)] };
}

/** Text for the preview: real row if one is selected, otherwise sample values. */
export function previewText(template: string, recipient: Recipient | undefined): string {
  if (recipient) return renderTemplate(template, recipient.fields).text;
  const sample: Record<string, string> = { ...SAMPLE_VALUES };
  for (const t of tokensIn(template)) sample[t] ??= `[${t}]`;
  return renderTemplate(template, sample).text;
}

export interface RowCheck {
  recipient: Recipient;
  text: string;
  problems: string[];
}

/** Validate every recipient against the template. Rows with problems are not generated. */
export function checkRecipients(template: string, list: RecipientList): RowCheck[] {
  const tokens = tokensIn(template);
  const unknown = tokens.filter((t) => !list.columns.includes(t));
  return list.recipients.map((recipient) => {
    const { text, missing } = renderTemplate(template, recipient.fields);
    const problems: string[] = [];
    for (const t of unknown) problems.push(`No "${t}" column in the CSV`);
    for (const t of missing) if (!unknown.includes(t)) problems.push(`Empty ${t}`);
    if (!text) problems.push("Rendered text is empty");
    if (text.length > MAX_TEXT_LENGTH) problems.push(`Text longer than ${MAX_TEXT_LENGTH} characters`);
    return { recipient, text, problems };
  });
}

/** A label for file names and the links CSV. */
export function recipientLabel(r: Recipient): string {
  return r.fields.name || Object.values(r.fields).find(Boolean) || `Recipient ${r.id + 1}`;
}

/** "José O'Brien, Jr." → "jose-obrien-jr" */
export function slugify(s: string): string {
  const slug = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug || "invite";
}

/** Neutralise spreadsheet formula injection in exported CSVs. */
export function csvSafe(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
