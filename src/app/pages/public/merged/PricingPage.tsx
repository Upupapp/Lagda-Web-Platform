// /pricing: the plans with everything that used to be a Pricing sub-page —
// the comparison, the limits and the FAQ (components/public/MergedPage.tsx).
// The sub-pages' heroes are written inline, so each gets a header here,
// worded as its hero was.
import { MergedPage } from "../../../components/public/MergedPage";
import { PricingOverview } from "../pricing/PricingOverview";
import { ComparePlans } from "../pricing/ComparePlans";
import { SigningRequests } from "../pricing/SigningRequests";
import { StorageLimits } from "../pricing/StorageLimits";
import { TemplatesByPlan } from "../pricing/TemplatesByPlan";
import { AuthByPlan } from "../pricing/AuthByPlan";
import { PricingFaq } from "../pricing/PricingFaq";

export function PricingPage() {
  return (
    <MergedPage
      label="Pricing: on this page"
      sections={[
        { id: "plans", label: "Plans", element: <PricingOverview /> },
        {
          id: "compare", label: "Compare plans", element: <ComparePlans />,
          header: { eyebrow: "Plan comparison", heading: "Compare LAGDA eSignature plans.", sub: "What each plan includes today, feature by feature." },
        },
        {
          id: "signing-requests", label: "Signing requests", element: <SigningRequests />,
          header: { eyebrow: "Signing requests", heading: "How signing requests are counted.", sub: "Understanding what counts toward your plan allowance helps you manage your LAGDA workspace effectively." },
        },
        {
          id: "storage-limits", label: "Storage", element: <StorageLimits />,
          header: { eyebrow: "Storage", heading: "Document storage in your LAGDA workspace.", sub: "Storage covers the documents, records, templates, and workspace assets associated with your account. Free has 500 MB, Personal 5 GB and Business 50 GB shared by the team." },
        },
        {
          id: "templates-by-plan", label: "Templates by plan", element: <TemplatesByPlan />,
          header: { eyebrow: "Templates by plan", heading: "Template access by plan.", sub: "A LAGDA template is a reusable document workflow that may retain document files, fields, participant roles, routing, authentication rules, and branding." },
        },
        {
          id: "authentication-by-plan", label: "Authentication by plan", element: <AuthByPlan />,
          header: { eyebrow: "Authentication by plan", heading: "Signer authentication methods and plan availability.", sub: "Authentication helps increase confidence that the intended participant is acting. Every plan, Free included, has the same methods today." },
        },
        {
          id: "faq", label: "FAQ", element: <PricingFaq />,
          header: { eyebrow: "FAQ", heading: "Pricing frequently asked questions.", sub: "Common questions about plans, usage, features, and billing. Answers reflect available information and will be updated as plan terms are confirmed." },
        },
      ]}
    />
  );
}
