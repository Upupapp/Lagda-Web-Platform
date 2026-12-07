// /help: the Help Center with the FAQ and the templates guide. It also stands
// in for /resources and /resources/guides, which only listed links
// (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { HelpCenter } from "../resources/HelpCenter";
import { ResourcesFaq } from "../resources/ResourcesFaq";
import { TemplatesGuide } from "../resources/TemplatesGuide";

export function HelpPage() {
  return (
    <MergedPage
      label="Help Center: on this page"
      sections={[
        { id: "topics", label: "Help topics", element: <HelpCenter /> },
        {
          id: "faq", label: "FAQ", element: <ResourcesFaq />,
          header: { eyebrow: "Frequently asked questions", heading: "LAGDA FAQ", sub: "Common questions about LAGDA eSignature, Document Verification, security, plans, and legal considerations." },
        },
        { id: "templates-guide", label: "Templates guide", element: <TemplatesGuide /> },
      ]}
    />
  );
}
