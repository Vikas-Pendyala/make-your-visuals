import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, Cormorant_Garamond, Cormorant_Infant, JetBrains_Mono, Montserrat } from "next/font/google";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore Next.js processes this stylesheet import at build time.
import "./globals.css";
import ScrollTop from "@/components/ui/ScrollTop";
import PageTransition from "@/components/ui/PageTransition";

const display = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--f-display", display: "swap" });
const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--f-body", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--f-mono", display: "swap" });
// the Movies scene is set in the client's picture style: an old-style serif for the title and buttons, a light sans for the text
const serif = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600", "700"], style: ["normal", "italic"], variable: "--f-serif", display: "swap" });
// the same drawing as the serif but with lining figures (01 02 03 stand level, as in the client's pills)
const figures = Cormorant_Infant({ subsets: ["latin"], weight: ["500", "600"], variable: "--f-num", display: "swap" });
const sans = Montserrat({ subsets: ["latin"], weight: ["300", "400", "500"], variable: "--f-sans", display: "swap" });

export const metadata: Metadata = {
  title: "MAKE YOUR VISUALS | We fix your vision.",
  description:
    "MAKE YOUR VISUALS is a Vizag-based filmmaking and creative studio. Explore our work, creative opportunities, learning enquiries and client projects.",
};

export const viewport: Viewport = { themeColor: "#05080d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable} ${serif.variable} ${sans.variable} ${figures.variable}`}>
      <head>
        {/* every page opens at the top after a refresh: switch off the browser's scroll restoring before anything is drawn */}
        <script
          dangerouslySetInnerHTML={{
            __html: "(function(){try{history.scrollRestoration='manual';var n=performance.getEntriesByType('navigation')[0];if(n&&(n.type==='reload'||n.type==='back_forward')){if(location.hash&&n.type==='reload')history.replaceState(null,'',location.pathname+location.search);window.scrollTo(0,0);}}catch(e){}})();",
          }}
        />
      </head>
      <body className="grain">
        <ScrollTop />
        {/* the shutter between pages lives here so it survives the change of page */}
        <PageTransition />
        {children}
      </body>
    </html>
  );
}
