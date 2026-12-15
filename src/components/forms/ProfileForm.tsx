"use client";
import Link from "next/link";
import { useState } from "react";
import { form as F } from "@/lib/content";
import { site } from "@/lib/site";
import { Field, LinkList, MultiSelect, inputCls } from "./fields";

type State = "idle" | "sending" | "done" | "error" | "unconfigured";

/**
 * "Share your profile": a short first screen whose fields expand to match the visitor's choice (guide pages 8–9).
 * `fixedPurpose` pins the form to one purpose (the Learn page), keeping learning enquiries apart from work applications.
 */
export default function ProfileForm({ id = "profile", fixedPurpose, defaultPurpose }: { id?: string; fixedPurpose?: string; defaultPurpose?: string }) {
  const [purpose, setPurpose] = useState(fixedPurpose ?? defaultPurpose ?? "");
  const [v, setV] = useState({ name: "", email: "", phone: "", location: "", craft: "", experience: "", contribution: "", availability: "", message: "", languages: "", ageRange: "", intro: "", learnGoal: "", learnLevel: "", learnFormat: "", cameraModel: "", aiTools: "", aiExamples: "", website: "" });
  const [others, setOthers] = useState<string[]>([]);
  const [otherText, setOtherText] = useState({ interests: "", camera: "", editing: "", vfx: "" });
  const [cameras, setCameras] = useState<string[]>([]);
  const [editing, setEditing] = useState<string[]>([]);
  const [vfx, setVfx] = useState<string[]>([]);
  const [links, setLinks] = useState<string[]>([""]);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<State>("idle");
  const [msg, setMsg] = useState("");

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const learning = purpose === "Learning & mentorship";
  const craft = v.craft;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purpose) {
      setState("error");
      setMsg("Please choose what brings you here.");
      return;
    }
    setState("sending");
    setMsg("");
    const payload = { type: learning ? "learning" : "profile", purpose, ...v, otherInterests: others, otherInterestsText: otherText.interests, cameras, cameraOther: otherText.camera, editingTools: editing, editingOther: otherText.editing, vfxTools: vfx, vfxOther: otherText.vfx, links: links.filter(Boolean), consent, source: typeof window !== "undefined" ? window.location.pathname : "" };
    try {
      const r = await fetch("/api/enquiry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (r.ok) setState("done");
      else if (r.status === 501) setState("unconfigured");
      else {
        const j = await r.json().catch(() => ({}));
        setMsg(j.message ?? "We could not deliver your submission just now. Please try again.");
        setState("error");
      }
    } catch {
      setMsg("We could not reach the server. Please check your connection and try again.");
      setState("error");
    }
  };

  if (state === "done")
    return (
      <div id={id} role="status" className="holo rounded-sm p-8">
        <h3 className="text-4xl">{F.title}</h3>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-fg/80">{F.success}</p>
      </div>
    );

  const sectionTitle = "mono border-t border-line pt-6 text-accent";
  return (
    <form id={id} onSubmit={submit} noValidate={false} className="holo grid gap-6 rounded-sm p-6 md:p-10" aria-labelledby={`${id}-title`}>
      <div>
        <h3 id={`${id}-title`} className="text-4xl md:text-5xl">{learning && fixedPurpose ? "Register your learning interest" : F.title}</h3>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-fg/75">{F.intro}</p>
      </div>

      {!fixedPurpose && (
        <fieldset className="grid gap-3">
          <legend className="mono mb-2 text-mute">{F.purposeQuestion} <span className="text-accent">*</span></legend>
          <div className="flex flex-wrap gap-3">
            {F.purposes.map((p) => (
              <label key={p} className={`mono cursor-pointer rounded-sm border px-5 py-3 transition-colors ${purpose === p ? "border-accent bg-accent/15 text-accent" : "border-line hover:border-accent/60"}`}>
                <input type="radio" name={`${id}-purpose`} value={p} checked={purpose === p} onChange={() => setPurpose(p)} className="sr-only" />
                {p}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {purpose && (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" required><input required value={v.name} onChange={set("name")} autoComplete="name" className={inputCls} /></Field>
            <Field label="Email" required><input required type="email" value={v.email} onChange={set("email")} autoComplete="email" className={inputCls} /></Field>
            <Field label="Phone (optional)"><input type="tel" value={v.phone} onChange={set("phone")} autoComplete="tel" className={inputCls} /></Field>
            <Field label="Current location"><input value={v.location} onChange={set("location")} autoComplete="address-level2" placeholder="City" className={inputCls} /></Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={learning ? "Preferred craft" : "Primary interest"}>
              <select value={v.craft} onChange={set("craft")} className={inputCls}>
                <option value="">Choose a craft</option>
                {F.crafts.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            {!learning && (
              <Field label="Experience">
                <select value={v.experience} onChange={set("experience")} className={inputCls}>
                  <option value="">Choose one</option>
                  {F.experience.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
            )}
          </div>

          <MultiSelect label="Other interests" options={F.crafts.filter((c) => c !== craft).concat("Other")} value={others} onChange={setOthers} other={otherText.interests} onOther={(t) => setOtherText((p) => ({ ...p, interests: t }))} hint="Choose as many as you like." />

          {/* conditional fields for the chosen craft, or for learning */}
          {learning ? (
            <div className="grid gap-5">
              <p className={sectionTitle}>About your learning</p>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Current level"><select value={v.learnLevel} onChange={set("learnLevel")} className={inputCls}><option value="">Choose one</option>{F.learnLevels.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <Field label="Preferred format"><select value={v.learnFormat} onChange={set("learnFormat")} className={inputCls}><option value="">Choose one</option>{F.learnFormats.map((c) => <option key={c}>{c}</option>)}</select></Field>
              </div>
              <Field label="Learning goal"><textarea rows={3} value={v.learnGoal} onChange={set("learnGoal")} placeholder="What would you like to learn or improve?" className={inputCls} /></Field>
              <p className="text-sm normal-case text-mute">Available formats, schedules, fees and any project involvement will be discussed before enrolment or participation.</p>
            </div>
          ) : (
            craft && (
              <div className="grid gap-5">
                <p className={sectionTitle}>{craft}</p>
                {craft === "Acting" && (
                  <>
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="Languages"><input value={v.languages} onChange={set("languages")} placeholder="e.g. Telugu, English, Hindi" className={inputCls} /></Field>
                      <Field label="Age range"><input value={v.ageRange} onChange={set("ageRange")} placeholder="e.g. 20–25" className={inputCls} /></Field>
                    </div>
                    <Field label="Introduction" hint="Add links to headshots and to an introduction video or showreel below."><textarea rows={3} value={v.intro} onChange={set("intro")} className={inputCls} /></Field>
                  </>
                )}
                {craft === "Writing and Direction" && <Field label="Languages you write in"><input value={v.languages} onChange={set("languages")} className={inputCls} /></Field>}
                {craft === "Cinematography and Camera" && (
                  <>
                    <MultiSelect label="Camera experience" options={F.cameras} value={cameras} onChange={setCameras} other={otherText.camera} onOther={(t) => setOtherText((p) => ({ ...p, camera: t }))} />
                    <Field label="Exact camera models and lighting or other equipment"><input value={v.cameraModel} onChange={set("cameraModel")} placeholder="e.g. Sony A7S III, Aputure 300d" className={inputCls} /></Field>
                  </>
                )}
                {craft === "Editing and Post production" && <MultiSelect label="Editing tools" options={F.editingTools} value={editing} onChange={setEditing} other={otherText.editing} onOther={(t) => setOtherText((p) => ({ ...p, editing: t }))} />}
                {craft === "VFX and Animation" && <MultiSelect label="VFX and animation tools" options={F.vfxTools} value={vfx} onChange={setVfx} other={otherText.vfx} onOther={(t) => setOtherText((p) => ({ ...p, vfx: t }))} />}
                {craft === "AI assisted Filmmaking" && (
                  <>
                    <Field label="Tool names"><input value={v.aiTools} onChange={set("aiTools")} className={inputCls} /></Field>
                    <Field label="Example work and your creative contribution"><textarea rows={3} value={v.aiExamples} onChange={set("aiExamples")} className={inputCls} /></Field>
                  </>
                )}
              </div>
            )
          )}

          <div className="grid gap-5">
            <p className={sectionTitle}>{learning ? "Your work (optional)" : "Your work"}</p>
            <LinkList label="Portfolio or work links" value={links} onChange={setLinks} hint={`${F.portfolioHelp} ${F.noPortfolio}`} />
            {!learning && <Field label="Your contribution"><textarea rows={3} value={v.contribution} onChange={set("contribution")} placeholder="What did you create in the work you shared?" className={inputCls} /></Field>}
            <Field label="Availability"><input value={v.availability} onChange={set("availability")} placeholder="Start date and availability" className={inputCls} /></Field>
            <Field label="Your message"><textarea rows={4} value={v.message} onChange={set("message")} placeholder="What would you like to create, contribute or learn?" className={inputCls} /></Field>
          </div>

          {/* honeypot: hidden from people, filled by bots */}
          <input tabIndex={-1} autoComplete="off" aria-hidden value={v.website} onChange={set("website")} className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" />

          <label className="flex items-start gap-3 normal-case">
            <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 accent-[#4de1ff]" />
            <span className="leading-snug">
              {F.consent} <Link href="/privacy" className="text-accent underline underline-offset-4">Privacy Policy</Link>. <span className="text-accent">*</span>
            </span>
          </label>

          <div className="grid gap-3">
            <button type="submit" disabled={state === "sending"} className="shine mono w-fit rounded-sm bg-accent px-8 py-4 font-bold text-black disabled:opacity-60">
              {state === "sending" ? "Sending…" : learning ? F.submitLearn : F.submitWork}
            </button>
            <div aria-live="polite">
              {state === "error" && <p className="text-[#ff9a9a]">{msg}</p>}
              {state === "unconfigured" && (
                <p className="max-w-xl text-[#ffcf8a]">
                  Our enquiry inbox is not switched on yet, so this was <strong>not</strong> sent. Please email us directly at{" "}
                  <a className="underline" href={`mailto:${site.email}`}>{site.email}</a> instead.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </form>
  );
}
