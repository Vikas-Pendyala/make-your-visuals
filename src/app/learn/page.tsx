import type { Metadata } from "next";
import PageShell, { Actions, Block, Hero } from "@/components/pages/PageShell";
import ProfileForm from "@/components/forms/ProfileForm";
import { learn as L, pageMeta } from "@/lib/content";

export const metadata: Metadata = { title: { absolute: pageMeta.learn.title }, description: pageMeta.learn.description, alternates: { canonical: "/learn" } };

export default function LearnPage() {
  return (
    <PageShell>
      <Hero image="/world/window-hd.webp" kicker={L.kicker} title={L.title} sub={L.sub} actions={[{ href: "#enquiry", label: "Register Your Learning Interest", primary: true }]}>
        {L.intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Hero>
      <Block title={L.together.title}>
        <p>{L.together.body}</p>
        <p className="text-fg">{L.together.listTitle}</p>
        <ul className="list-disc space-y-2 pl-6">
          {L.together.list.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Block>
      <Block title={L.grow.title}>
        {L.grow.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Block>
      <Block title={L.separate.title}>
        <p>{L.separate.body}</p>
        <p className="text-xl text-fg">{L.line}</p>
        <Actions items={[{ href: "#enquiry", label: "Register Your Interest", primary: true }, { href: "/careers", label: "Explore Creative Opportunities" }]} />
      </Block>
      <section className="mt-16">
        <ProfileForm id="enquiry" fixedPurpose="Learning & mentorship" />
      </section>
    </PageShell>
  );
}
