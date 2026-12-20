import { FormEvent, useState } from "react";
import { api } from "../api";
import { parsePlainEnglish, parsedViewFromApi, viewSourceLabel, type ParsedView } from "../plainEnglish";
import { Button, MicroLabel, TextInput } from "./ui";

export function PlainEnglishBar({
  onApply,
}: {
  onApply: (parsed: ParsedView) => void;
}) {
  const [value, setValue] = useState("");
  const [note, setNote] = useState(
    "Phrases such as “show CTQ flags on nist”, “approved plans”, “cal overdue gages”, “low confidence”, or “sheet 2” run locally unless an LLM key is configured.",
  );
  const [busy, setBusy] = useState(false);

  async function apply(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const remote = await api.interpretView(value);
      const parsed = parsedViewFromApi(remote);
      setNote(`${viewSourceLabel(parsed.source)}. ${parsed.note}`);
      onApply(parsed);
    } catch {
      const parsed = parsePlainEnglish(value);
      setNote(`${viewSourceLabel(parsed.source)}. ${parsed.note}`);
      onApply(parsed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void apply(event)} className="rounded-card border border-line bg-surface px-4 py-4 shadow-raise">
      <MicroLabel>Edit this view in plain English</MicroLabel>
      <div className="mt-3 flex flex-wrap gap-2">
        <TextInput
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder='Try "show CTQ flags on nist", "approved plans", or "sheet 2"'
          aria-label="Edit this view in plain English"
        />
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy ? "Applying" : "Apply view"}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">{note}</p>
    </form>
  );
}
