// /solutions/business: Business Teams, HR & Recruitment, Finance and
// Procurement (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { BusinessTeams } from "../solutions/BusinessTeams";
import { HRRecruitment } from "../solutions/HRRecruitment";
import { Finance } from "../solutions/Finance";
import { Procurement } from "../solutions/Procurement";

export function BusinessPage() {
  return (
    <MergedPage
      label="Business: on this page"
      lead={{
        eyebrow: "Solutions · Business",
        heading: "eSignature for business teams.",
        sub: "Internal approvals and contracts, employment documents, finance approvals and supplier agreements: prepared, routed, signed and tracked in one workspace.",
      }}
      sections={[
        { id: "business-teams", label: "Business teams", element: <BusinessTeams /> },
        { id: "hr-and-recruitment", label: "HR & recruitment", element: <HRRecruitment /> },
        { id: "finance", label: "Finance", element: <Finance /> },
        { id: "procurement", label: "Procurement", element: <Procurement /> },
      ]}
    />
  );
}
