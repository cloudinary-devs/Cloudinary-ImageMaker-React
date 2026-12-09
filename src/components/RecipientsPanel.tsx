import { useRef, useState, type ChangeEvent } from "react";
import Papa from "papaparse";
import { recipientsFromRows } from "../lib/personalization";
import { useInvite } from "../state/InviteContext";
import { useRowChecks } from "../state/usePreview";

const MAX_ROWS = 1000;

export default function RecipientsPanel() {
  const { state, dispatch } = useInvite();
  const checks = useRowChecks();
  const fileRef = useRef<HTMLInputElement>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const disabled = state.status === "generating";
  const invalid = checks.filter((c) => c.problems.length > 0).length;

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    setParseError(null);
    Papa.parse<string[]>(file, {
      skipEmptyLines: "greedy",
      complete: (result) => {
        const list = recipientsFromRows(result.data);
        if (list.recipients.length === 0) {
          setParseError("No rows found in that CSV.");
        } else if (list.recipients.length > MAX_ROWS) {
          setParseError(`CSV has ${list.recipients.length} rows; the limit is ${MAX_ROWS}.`);
        } else {
          dispatch({ type: "LOAD_RECIPIENTS", list });
        }
      },
      error: (err) => setParseError(err.message),
    });
  };

  return (
    <section className="flex flex-col gap-2 min-h-0">
      <h2 className="text-lg font-semibold">Recipients</h2>
      <p className="text-xs text-gray-600">
        CSV with a header row such as <code>name,date,location</code>. A single unlabelled column is treated as
        names. ISO dates (2026-06-06) are written out in full.
      </p>
      <input type="file" accept=".csv,text/csv" onChange={onFile} ref={fileRef} className="hidden" />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileRef.current?.click()}
          className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-50"
        >
          {checks.length ? "Replace list" : "Upload name list"}
        </button>
        {checks.length > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => dispatch({ type: "CLEAR_RECIPIENTS" })}
            className="px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50"
          >
            Clear
          </button>
        )}
      </div>
      {parseError && <p className="text-sm text-red-600">{parseError}</p>}

      {checks.length > 0 && (
        <>
          <p className="text-sm">
            {checks.length - invalid} ready
            {invalid > 0 && <span className="text-amber-700"> · {invalid} will be skipped</span>}
          </p>
          <div className="overflow-y-auto max-h-56 bg-white rounded-lg shadow">
            <table className="w-full text-sm">
              <tbody>
                {checks.map(({ recipient, text, problems }) => {
                  const selected = state.previewId === recipient.id;
                  return (
                    <tr
                      key={recipient.id}
                      onClick={() => dispatch({ type: "SET_PREVIEW", recipientId: recipient.id })}
                      className={`border-b border-gray-200 cursor-pointer ${selected ? "bg-blue-50" : "hover:bg-gray-50"}`}
                      aria-selected={selected}
                    >
                      <td className="p-2">
                        <div className="truncate max-w-52" title={text}>
                          {text || <em className="text-gray-400">empty</em>}
                        </div>
                        {problems.length > 0 && <div className="text-xs text-amber-700">{problems.join("; ")}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
