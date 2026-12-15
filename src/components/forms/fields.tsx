"use client";
import { useId, useState } from "react";

export const inputCls = "w-full rounded-sm border border-line bg-bg2/60 px-4 py-3 text-fg outline-none transition-colors placeholder:text-mute/70 focus:border-accent";

export function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="grid gap-2">
      <span className="mono text-mute">
        {label}
        {required && <span className="text-accent"> *</span>}
      </span>
      {children}
      {hint && <span className="text-sm normal-case leading-snug text-mute">{hint}</span>}
    </label>
  );
}

/**
 * A searchable list of choices where any number can be ticked (ticking one never blocks another), with an "Other" box.
 */
export function MultiSelect({ label, options, value, onChange, other, onOther, hint }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void; other: string; onOther: (v: string) => void; hint?: string }) {
  const [q, setQ] = useState("");
  const id = useId();
  const shown = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()) || o === "Other");
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <fieldset className="grid gap-2">
      <legend className="mono mb-2 text-mute">{label}</legend>
      {options.length > 6 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}`} aria-label={`Search ${label}`} className={inputCls} />}
      <div className="grid max-h-56 gap-1 overflow-auto rounded-sm border border-line bg-bg2/40 p-2 sm:grid-cols-2" role="group" aria-labelledby={id}>
        {shown.map((o) => (
          <label key={o} className="flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2 normal-case transition-colors hover:bg-white/5">
            <input type="checkbox" checked={value.includes(o)} onChange={() => toggle(o)} className="h-4 w-4 accent-[#4de1ff]" />
            <span>{o}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="px-3 py-2 text-mute">No match. Choose Other and type it in.</p>}
      </div>
      {value.includes("Other") && <input value={other} onChange={(e) => onOther(e.target.value)} placeholder="Other (please type it in)" aria-label={`${label}: other`} className={inputCls} />}
      {hint && <span className="text-sm normal-case text-mute">{hint}</span>}
      <span id={id} className="sr-only">
        {label}
      </span>
    </fieldset>
  );
}

/** a list of links the visitor can add to, one box at a time */
export function LinkList({ label, value, onChange, hint }: { label: string; value: string[]; onChange: (v: string[]) => void; hint?: string }) {
  const set = (i: number, v: string) => onChange(value.map((x, k) => (k === i ? v : x)));
  return (
    <div className="grid gap-2">
      <span className="mono text-mute">{label}</span>
      {value.map((v, i) => (
        <div key={i} className="flex gap-2">
          <input type="url" inputMode="url" value={v} onChange={(e) => set(i, e.target.value)} placeholder="https://" aria-label={`${label} ${i + 1}`} className={inputCls} />
          {value.length > 1 && (
            <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label={`Remove link ${i + 1}`} className="mono rounded-sm border border-line px-4 text-mute hover:text-accent">
              ×
            </button>
          )}
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, ""])} className="mono w-fit text-accent hover:underline">
        + Add another link
      </button>
      {hint && <span className="text-sm normal-case leading-snug text-mute">{hint}</span>}
    </div>
  );
}
