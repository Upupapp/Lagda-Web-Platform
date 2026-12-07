// /features: every eSignature capability on one page — the features overview,
// the feature pages and the eSignature topic pages that repeated them
// (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { FeaturesOverview } from "../features/FeaturesOverview";
import { SignerAuth } from "../features/SignerAuth";
import { IdentityAwareSigning } from "../features/IdentityAwareSigning";
import { EsigTemplatesBranding } from "../esignature/EsigTemplatesBranding";
import { Templates } from "../features/Templates";
import { CompanyBranding } from "../features/CompanyBranding";
import { Contacts } from "../features/Contacts";
import { Notifications } from "../features/Notifications";
import { EsigTeamEnterprise } from "../esignature/EsigTeamEnterprise";
import { TeamWorkspaces } from "../features/TeamWorkspaces";
import { EsigAdvancedCapabilities } from "../esignature/EsigAdvancedCapabilities";
import { StoragePlanLimits } from "../features/StoragePlanLimits";
import { ApiIntegrations } from "../features/ApiIntegrations";

export function AllFeaturesPage() {
  return (
    <MergedPage
      label="All features: on this page"
      sections={[
        { id: "overview", label: "Overview", element: <FeaturesOverview /> },
        { id: "signer-authentication", label: "Signer authentication", element: <SignerAuth /> },
        { id: "identity-aware-signing", label: "Identity-aware signing", element: <IdentityAwareSigning /> },
        { id: "templates-and-branding", label: "Templates & branding", element: <EsigTemplatesBranding /> },
        { id: "templates", label: "Templates", element: <Templates /> },
        { id: "company-branding", label: "Company branding", element: <CompanyBranding /> },
        { id: "contacts", label: "Contacts", element: <Contacts /> },
        { id: "notifications", label: "Notifications", element: <Notifications /> },
        { id: "team-and-enterprise", label: "Team & enterprise", element: <EsigTeamEnterprise /> },
        { id: "team-workspaces", label: "Team workspaces", element: <TeamWorkspaces /> },
        { id: "advanced-capabilities", label: "Advanced capabilities", element: <EsigAdvancedCapabilities /> },
        { id: "storage-and-plan-limits", label: "Storage & plan limits", element: <StoragePlanLimits /> },
        { id: "api-and-integrations", label: "API & integrations", element: <ApiIntegrations /> },
      ]}
    />
  );
}
