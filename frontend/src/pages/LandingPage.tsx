/**
 * Trang Landing Page của AegisChat theo kiến trúc Cruip Simple Light kết hợp GSAP ScrollTrigger.
 */
import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import type { UserProfile } from "@/types/chat";
import { SimpleHeader } from "@/components/marketing/SimpleHeader";
import { SimpleHero } from "@/components/marketing/SimpleHero";
import { SimpleOrbitalHub } from "@/components/marketing/SimpleOrbitalHub";
import { SimpleFeaturesPlanet } from "@/components/marketing/SimpleFeaturesPlanet";
import { SimpleTestimonialAndCta } from "@/components/marketing/SimpleTestimonialAndCta";

gsap.registerPlugin(useGSAP, ScrollTrigger);

interface LandingPageProps {
  user: UserProfile | null;
}

export function LandingPage({ user }: LandingPageProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;

      gsap.utils.toArray<HTMLElement>(".sl-scroll-reveal").forEach((el) => {
        gsap.from(el, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            scroller,
            start: "top 86%",
            once: true,
          },
        });
      });
    },
    { scope: scrollContainerRef }
  );

  return (
    <div
      ref={scrollContainerRef}
      className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-gray-50 text-gray-900 antialiased selection:bg-blue-200 selection:text-gray-900"
    >
      <div className="flex min-h-screen flex-col overflow-hidden">
        <SimpleHeader user={user} />
        <main className="grow">
          <SimpleHero user={user} />
          <SimpleOrbitalHub />
          <SimpleFeaturesPlanet />
          <SimpleTestimonialAndCta user={user} />
        </main>
      </div>
    </div>
  );
}
