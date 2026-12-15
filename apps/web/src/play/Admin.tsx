import { useState } from "react";

type Settings = { model: string; models: string[]; remaining: number; ceiling: number; reserve: number };
const endpoint = "/labs/api/v1/play/model";

async function settings(model?: string): Promise<Settings> {
  const response = await fetch(endpoint, model ? {
    method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ model })
  } : { cache: "no-store" });
  if (!response.ok) throw Error();
  return response.json();
}

export default function Admin() {
  const [current, setCurrent] = useState<Settings>();
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(model?: string) {
    setBusy(true);
    try {
      const result = await settings(model);
      setCurrent(result);
      setSelected(result.model);
      setMessage(model ? "The model is saved for future turns." : "");
    } catch {
      setMessage(model ? "The model change was not saved." : "Paid model generation is off or the local preview server is unavailable.");
    } finally { setBusy(false); }
  }
  return <details onToggle={event => { if (event.currentTarget.open && !busy) void update(); }}>
    <summary>Model administration for the local preview</summary>
    {current && <>
      <p>Remaining at the last check: ${current.remaining.toFixed(6)} of ${current.ceiling}.
        Each turn with the saved model requires at least ${current.reserve} remaining.</p>
      <label>Story model
        <select dir="ltr" value={selected} disabled={busy} onChange={event => setSelected(event.target.value)}>
          {current.models.map(model => <option key={model}>{model}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy || selected === current.model}
        onClick={() => void update(selected)}>Save model</button>
    </>}
    <p role="status">{busy ? "Checking…" : message}</p>
  </details>;
}
