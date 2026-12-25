import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import AboutContent from "@/components/pages/AboutContent";

export const metadata: Metadata = {
  title: "About",
  description:
    "Subway Therapy began in a New York City subway station in 2016. Learn about the original project by Matthew Chavez and this unofficial online tribute.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <PageShell>
      <AboutContent />
    </PageShell>
  );
}
