import Intro from "@/components/ui/Intro";
import SmoothScroll from "@/components/ui/SmoothScroll";
import WorldBackground from "@/components/ui/WorldBackground";
import Navbar from "@/components/sections/Navbar";
import Welcome from "@/components/sections/Welcome";
import Worlds from "@/components/sections/Worlds";
import Series from "@/components/sections/Series";
import Characters from "@/components/sections/Characters";
import ScrollMarquee from "@/components/ui/ScrollMarquee";
import About from "@/components/sections/About";
import Casting from "@/components/sections/Casting";
import Contact from "@/components/sections/Contact";
// import SoundToggle from "@/components/ui/SoundToggle";
import SparkyGuide from "@/components/ui/SparkyGuide";
// AERIAL MAP, switched off for now (remove later, along with the "Aerial" switch in Series.tsx):
// import SeriesPhotosLayer from "@/components/ui/SeriesPhotosLayer";
import SeriesCity from "@/components/ui/SeriesCity";
import SectionRail from "@/components/ui/SectionRail";
import CursorGlow from "@/components/ui/CursorGlow";
import Playground from "@/components/sections/Playground";
import Footer from "@/components/sections/Footer";

export default function Home() {
  return (
    <SmoothScroll>
      <Intro />
      <CursorGlow />
      {/* AERIAL MAP (the aerial photographs of Vizag, lifted into 3D), switched off for now. Remove later. */}
      {/* <SeriesPhotosLayer /> */}
      <SectionRail />
      <WorldBackground />
      <SeriesCity />
      <Navbar />
      <main className="relative z-10">
        <Welcome />
        <Worlds />
        <Series />
        <Characters />
        <ScrollMarquee />
        <About />
        <Casting />
        <Playground />
        <Contact />
      </main>
      <Footer />
      <SparkyGuide />
      {/* <SoundToggle /> */}
    </SmoothScroll>
  );
}
