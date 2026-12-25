import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import GuidelinesContent from "@/components/pages/GuidelinesContent";

export const metadata: Metadata = {
  title: "Community guidelines",
  description:
    "How Subway Therapy keeps a public wall safe: what belongs here, what does not, how moderation works, and where to find support.",
  alternates: { canonical: "/guidelines" },
};

export default function GuidelinesPage() {
  return (
    <PageShell>
      <GuidelinesContent />
    </PageShell>
  );
}
