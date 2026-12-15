"use client";
import Link from "next/link";
import { useState } from "react";
import { form as F } from "@/lib/content";
import { site } from "@/lib/site";
import { Field, inputCls } from "./fields";

const TOPICS = ["Make a film", "Join the team", "Learn & grow", "Something else"];

/** A short "say hello" form for the Contact section: a topic, a name, an email, a message. Bigger projects go to the full brief. */
export default function ContactForm() {
  const [topic, setTopic] = useState(TOPICS[0]);
  const [v, setV] = useState({ name: "", email: "", message: "", website: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error" | "unconfigured">("idle");
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      const r = await fetch("/api/enquiry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "contact", topic, ...v, consent, source: window.location.pathname }) });
      if (r.ok) setState("done");
      else if (r.status === 501) setState("unconfigured");
      else {
        const j = await r.json().catch(() => ({}));
        setMsg(j.message ?? "We could not deliver your message just now. Please try again.");
        setState("error");
      }
    } catch {
      setMsg("We could not reach the server. Please check your connection and try again.");
      setState("error");
    }
  };

  if (state === "done")
    return (
      <div role="status" className="holo grid content-center gap-3 rounded-sm p-8 md:p-10">
        <h3 className="text-4xl">Thank you</h3>
        <p className="max-w-md text-lg leading-relaxed text-fg/80">Your message has been received. If there is a suitable next step, our team may reply using the email you gave.</p>
        <button type="button" onClick={() => { setState("idle"); setV({ name: "", email: "", message: "", website: "" }); setConsent(false); }} className="mono mt-2 w-fit text-accent hover:underline">Send another message</button>
      </div>
    );

  return (
    <form onSubmit={submit} className="holo grid gap-5 rounded-sm p-6 md:p-8" aria-labelledby="contact-form-title">
      <h3 id="contact-form-title" className="text-3xl md:text-4xl">Say hello</h3>
      <fieldset className="grid gap-2">
        <legend className="mono mb-2 text-mute">What is this about?</legend>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => (
            <button key={t} type="button" onClick={() => setTopic(t)} aria-pressed={topic === t} className={`mono rounded-full border px-4 py-2 text-[0.72rem] tracking-wider transition-colors ${topic === t ? "border-accent bg-accent text-black" : "border-line text-fg/75 hover:border-accent hover:text-accent"}`}>
              {t}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name" required><input required value={v.name} onChange={set("name")} autoComplete="name" className={inputCls} /></Field>
        <Field label="Email" required><input required type="email" value={v.email} onChange={set("email")} autoComplete="email" className={inputCls} /></Field>
      </div>
      <Field label="Your message" required><textarea required rows={4} value={v.message} onChange={set("message")} placeholder="Tell us a little about what you have in mind." className={inputCls} /></Field>
      <input tabIndex={-1} autoComplete="off" aria-hidden value={v.website} onChange={set("website")} className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" />
      <label className="flex items-start gap-3 normal-case">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-[#4de1ff]" />
        <span className="text-sm leading-snug">{F.consent} <Link href="/privacy" className="text-accent underline underline-offset-4">Privacy Policy</Link>. <span className="text-accent">*</span></span>
      </label>
      <div className="grid gap-3">
        <button type="submit" disabled={state === "sending"} className="shine mono w-fit rounded-sm bg-accent px-8 py-4 font-bold text-black disabled:opacity-60">{state === "sending" ? "Sending…" : "Send message"}</button>
        <div aria-live="polite">
          {state === "error" && <p className="text-[#ff9a9a]">{msg}</p>}
          {state === "unconfigured" && <p className="max-w-md text-[#ffcf8a]">Our enquiry inbox is not switched on yet, so this was <strong>not</strong> sent. Please email us directly at <a className="underline" href={`mailto:${site.email}`}>{site.email}</a> instead.</p>}
        </div>
      </div>
    </form>
  );
}
