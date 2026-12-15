import Link from "next/link";
import { site } from "@/lib/site";

export default function Footer() {
  return (
    <footer className="mono relative z-10 flex flex-col justify-between gap-2 bg-bg px-6 py-8 text-mute md:flex-row md:px-10">
      <span>© {new Date().getFullYear()} {site.name} · {site.slogan}</span>
      <span className="flex flex-wrap gap-x-6 gap-y-2">
        <Link href="/privacy" className="hover:text-accent">Privacy Policy</Link>
        <Link href="/#welcome" className="hover:text-accent">Back to the control room ↑</Link>
      </span>
    </footer>
  );
}
