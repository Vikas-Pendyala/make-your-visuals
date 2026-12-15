import type { Metadata } from "next";
import PageShell, { Hero } from "@/components/pages/PageShell";
import { pageMeta } from "@/lib/content";

export const metadata: Metadata = { title: { absolute: pageMeta.privacy.title }, description: pageMeta.privacy.description, robots: { index: false } };

// TODO(legal): replace with the studio's approved Privacy Policy. The guide asks for the actual policy to be linked from every form.
export default function PrivacyPage() {
  return (
    <PageShell>
      <Hero kicker="Privacy" title="Privacy Policy">
        <p>The studio&apos;s Privacy Policy is being prepared and will be published here before the forms go live.</p>
        <p>Until then, the details you share through our forms are used only to respond to your enquiry.</p>
      </Hero>
    </PageShell>
  );
}
