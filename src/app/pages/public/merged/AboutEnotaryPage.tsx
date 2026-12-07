// /enotary/about: what LAGDA eNotary may do, the road to accreditation and
// its FAQ, once three pages (components/public/MergedPage.tsx). The Notary
// Directory and the waitlist stay where they are.
import { MergedPage } from "../../../components/public/MergedPage";
import { FutureCapabilities } from "../enotary/FutureCapabilities";
import { AccreditationRoadmap } from "../enotary/AccreditationRoadmap";
import { EnotaryFaq } from "../enotary/EnotaryFaq";

export function AboutEnotaryPage() {
  return (
    <MergedPage
      label="About eNotary: on this page"
      lead={{
        eyebrow: "ENOTARY / ABOUT · COMING SOON",
        heading: "About LAGDA eNotary",
        sub: "LAGDA eNotary is a future regulated product: it requires Supreme Court accreditation and applicable regulatory approvals before it can operate. This page describes what it may do, the road to accreditation and common questions.",
      }}
      sections={[
        { id: "future-capabilities", label: "Future capabilities", element: <FutureCapabilities /> },
        {
          id: "accreditation-roadmap", label: "Accreditation roadmap", element: <AccreditationRoadmap />,
          header: { eyebrow: "eNotary / accreditation roadmap", heading: "Accreditation Roadmap", sub: "LAGDA eNotary requires Supreme Court accreditation and applicable regulatory approvals before it can operate. This section describes our progress and the stages ahead." },
        },
        {
          id: "faq", label: "FAQ", element: <EnotaryFaq />,
          header: { eyebrow: "eNotary / FAQ", heading: "eNotary Frequently Asked Questions", sub: "Common questions about LAGDA eNotary — a future regulated product, not a currently available service." },
        },
      ]}
    />
  );
}
