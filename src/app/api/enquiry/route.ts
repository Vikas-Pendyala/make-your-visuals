import { NextResponse } from "next/server";

/**
 * Receives the profile / learning / project forms.
 * The guide says success may only be shown once a submission is stored or delivered. There is no database or mail service
 * in this project yet, so delivery goes to a webhook you configure: set ENQUIRY_WEBHOOK_URL (for example a Make/Zapier hook,
 * a Google Apps Script URL, or your CRM's intake URL). Without it this route answers 501, and the form says so honestly.
 */
export async function POST(req: Request) {
  let data: Record<string, unknown>;
  try {
    data = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (data.website) return NextResponse.json({ ok: true }); // honeypot: bots fill the hidden field, people do not
  const name = String(data.name ?? "").trim();
  const email = String(data.email ?? "").trim();
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || data.consent !== true) {
    return NextResponse.json({ error: "invalid", message: "Please add your name, a valid email and tick the consent box." }, { status: 422 });
  }
  const hook = process.env.ENQUIRY_WEBHOOK_URL;
  if (!hook) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  try {
    const r = await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...data, receivedAt: new Date().toISOString() }) });
    if (!r.ok) return NextResponse.json({ error: "delivery_failed" }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "delivery_failed" }, { status: 502 });
  }
}
