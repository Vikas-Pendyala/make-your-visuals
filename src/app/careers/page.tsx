import type { Metadata } from "next";
import PageShell, { Block, Cards, Hero } from "@/components/pages/PageShell";
import ProfileForm from "@/components/forms/ProfileForm";
import { careers as C, pageMeta } from "@/lib/content";

export const metadata: Metadata = { title: { absolute: pageMeta.careers.title }, description: pageMeta.careers.description, alternates: { canonical: "/careers" } };

export default function CareersPage() {
  return (
    <PageShell>
      <Hero image="/world/bay-hd.webp" kicker={C.kicker} title={C.title} sub={C.sub} actions={[{ href: "#profile", label: "Share Your Profile", primary: true }, { href: "/learn", label: "Explore Learning Opportunities" }]}>
        {C.intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Hero>
      <Cards items={C.crafts} />
      <Block title={C.process.title}>
        {C.process.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Block>
      <Block title={C.process.stepsTitle}>
        <ol className="grid gap-4 md:grid-cols-2">
          {C.process.steps.map((s, i) => (
            <li key={s.t} className="holo rounded-sm p-6">
              <span className="mono text-accent">0{i + 1}</span>
              <h3 className="mt-2 text-2xl">{s.t}</h3>
              <p className="mt-2 text-base text-fg/75">{s.d}</p>
            </li>
          ))}
        </ol>
        <p className="text-xl text-fg">{C.process.line}</p>
      </Block>
      <Block title={C.network.title}>
        <p>{C.network.body}</p>
      </Block>
      <section className="mt-16">
        <ProfileForm id="profile" />
        <p className="mt-6 max-w-3xl text-sm normal-case leading-relaxed text-mute">{C.process.note}</p>
      </section>
    </PageShell>
  );
}
