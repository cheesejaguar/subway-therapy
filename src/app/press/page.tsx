import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import PressContent from "@/components/pages/PressContent";

export const metadata: Metadata = {
  title: "Press",
  description:
    "Press information, founder background, and visual assets for Subway Therapy, the virtual continuation of Matthew Chavez’s original project.",
  alternates: { canonical: "/press" },
};

export default function PressPage() {
  return (
    <PageShell>
      <PressContent />
    </PageShell>
  );
}
