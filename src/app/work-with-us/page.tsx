import type { Metadata } from "next";
import PageShell, { Hero } from "@/components/pages/PageShell";
import BriefForm from "@/components/forms/BriefForm";
import { pageMeta, work as W } from "@/lib/content";

export const metadata: Metadata = { title: { absolute: pageMeta.work.title }, description: pageMeta.work.description, alternates: { canonical: "/work-with-us" } };

export default function WorkPage() {
  return (
    <PageShell>
      <Hero image="/world/hero-room.webp" kicker={W.kicker} title={W.title} sub={W.sub} actions={[{ href: "#brief", label: "Send Your Brief", primary: true }]}>
        {W.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Hero>
      <section className="mt-16">
        <BriefForm />
      </section>
    </PageShell>
  );
}
