import type { Metadata } from "next";
import PageShell, { Actions, Block, Cards, Hero } from "@/components/pages/PageShell";
import { about as A, brand, pageMeta } from "@/lib/content";

export const metadata: Metadata = { title: { absolute: pageMeta.about.title }, description: pageMeta.about.description, alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <PageShell>
      <Hero image="/world/hero-plate.webp" kicker={`${brand.name} · ${brand.tagline}`} title={A.title} sub={A.sub} actions={[{ href: "/#worlds", label: "Explore Our Work", primary: true }, { href: "/work-with-us", label: "Work With Us" }]}>
        {A.intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Hero>
      <Block title={A.oneVision.title}>
        {A.oneVision.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Block>
      <Cards items={A.disciplines} />
      <Block title={A.vizag.title}>
        {A.vizag.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </Block>
      <Block title={A.grow.title}>
        {A.grow.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <p className="text-xl text-fg">{A.grow.line}</p>
        <Actions items={[{ href: "/careers", label: "Explore Creative Opportunities", primary: true }, { href: "/learn", label: "Explore Learning & Mentorship" }]} />
      </Block>
      <Block title={A.client.title}>
        <p>{A.client.body}</p>
        <Actions items={[{ href: "/work-with-us", label: "Start a Project", primary: true }]} />
      </Block>
    </PageShell>
  );
}
