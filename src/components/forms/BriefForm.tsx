"use client";
import Link from "next/link";
import { useState } from "react";
import { form as F } from "@/lib/content";
import { site } from "@/lib/site";
import { Field, LinkList, inputCls } from "./fields";

/** "Send your brief": the client enquiry (guide page 4 and the Work With Us page). */
export default function BriefForm() {
  const [v, setV] = useState({ name: "", email: "", phone: "", company: "", projectType: "", goals: "", audience: "", timeline: "", platforms: "", message: "", website: "" });
  const [links, setLinks] = useState([""]);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error" | "unconfigured">("idle");
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      const r = await fetch("/api/enquiry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "brief", ...v, links: links.filter(Boolean), consent, source: window.location.pathname }) });
      if (r.ok) setState("done");
      else if (r.status === 501) setState("unconfigured");
      else {
        const j = await r.json().catch(() => ({}));
        setMsg(j.message ?? "We could not deliver your brief just now. Please try again.");
        setState("error");
      }
    } catch {
      setMsg("We could not reach the server. Please check your connection and try again.");
      setState("error");
    }
  };

  if (state === "done")
    return (
      <div role="status" className="holo rounded-sm p-8">
        <h3 className="text-4xl">Thank you</h3>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-fg/80">Your brief has been received. If there is a suitable next step, our team may contact you using the details provided.</p>
      </div>
    );

  return (
    <form id="brief" onSubmit={submit} className="holo grid gap-6 rounded-sm p-6 md:p-10" aria-labelledby="brief-title">
      <h3 id="brief-title" className="text-4xl md:text-5xl">Send your brief</h3>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" required><input required value={v.name} onChange={set("name")} autoComplete="name" className={inputCls} /></Field>
        <Field label="Email" required><input required type="email" value={v.email} onChange={set("email")} autoComplete="email" className={inputCls} /></Field>
        <Field label="Phone (optional)"><input type="tel" value={v.phone} onChange={set("phone")} autoComplete="tel" className={inputCls} /></Field>
        <Field label="Brand or company"><input value={v.company} onChange={set("company")} autoComplete="organization" className={inputCls} /></Field>
        <Field label="What kind of film?">
          <select value={v.projectType} onChange={set("projectType")} className={inputCls}>
            <option value="">Choose one</option>
            {["Product advertisement", "Brand film", "Short film", "Music video", "Film or series project", "Not sure yet"].map((o) => <option key={o}>{o}</option>)}
          </select>
        </Field>
        <Field label="Preferred timeline"><input value={v.timeline} onChange={set("timeline")} placeholder="e.g. within 6 weeks" className={inputCls} /></Field>
      </div>
      <Field label="Project goals and audience"><textarea rows={3} value={v.goals} onChange={set("goals")} placeholder="What do you want to communicate, and who do you want to reach?" className={inputCls} /></Field>
      <Field label="Intended platforms"><input value={v.platforms} onChange={set("platforms")} placeholder="e.g. Instagram, YouTube, TV, cinema" className={inputCls} /></Field>
      <LinkList label="Reference links" value={links} onChange={setLinks} />
      <Field label="Anything else"><textarea rows={3} value={v.message} onChange={set("message")} className={inputCls} /></Field>
      <input tabIndex={-1} autoComplete="off" aria-hidden value={v.website} onChange={set("website")} className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" />
      <label className="flex items-start gap-3 normal-case">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-[#4de1ff]" />
        <span className="leading-snug">{F.consent} <Link href="/privacy" className="text-accent underline underline-offset-4">Privacy Policy</Link>. <span className="text-accent">*</span></span>
      </label>
      <div className="grid gap-3">
        <button type="submit" disabled={state === "sending"} className="shine mono w-fit rounded-sm bg-accent px-8 py-4 font-bold text-black disabled:opacity-60">{state === "sending" ? "Sending…" : "Send Your Brief"}</button>
        <div aria-live="polite">
          {state === "error" && <p className="text-[#ff9a9a]">{msg}</p>}
          {state === "unconfigured" && <p className="max-w-xl text-[#ffcf8a]">Our enquiry inbox is not switched on yet, so this was <strong>not</strong> sent. Please email us directly at <a className="underline" href={`mailto:${site.email}`}>{site.email}</a> instead.</p>}
        </div>
      </div>
    </form>
  );
}
