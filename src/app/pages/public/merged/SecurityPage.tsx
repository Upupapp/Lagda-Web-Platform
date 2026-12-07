// /security: the security overview with each security topic page and the two
// security guides (components/public/MergedPage.tsx). Trust Center and
// Privacy & Data Protection stay pages of their own.
import { MergedPage } from "../../../components/public/MergedPage";
import { SecurityOverview } from "../security/SecurityOverview";
import { AccountSecurity } from "../security/AccountSecurity";
import { SecuritySignerAuth } from "../security/SecuritySignerAuth";
import { IdentityVerification } from "../security/IdentityVerification";
import { SecurityAuditTrail } from "../security/SecurityAuditTrail";
import { SecurityDocVerification } from "../security/SecurityDocVerification";
import { DeviceLocationEvidence } from "../security/DeviceLocationEvidence";
import { SecureStorage } from "../security/SecureStorage";
import { AuthGuide } from "../resources/AuthGuide";
import { SecurityGuide } from "../resources/SecurityGuide";

export function SecurityPage() {
  return (
    <MergedPage
      label="Security: on this page"
      sections={[
        { id: "overview", label: "Overview", element: <SecurityOverview /> },
        { id: "account-security", label: "Account security", element: <AccountSecurity /> },
        { id: "signer-authentication", label: "Signer authentication", element: <SecuritySignerAuth /> },
        { id: "identity-verification", label: "Identity verification", element: <IdentityVerification /> },
        { id: "audit-trail", label: "Audit trail", element: <SecurityAuditTrail /> },
        { id: "document-verification", label: "Document verification", element: <SecurityDocVerification /> },
        { id: "device-and-location-evidence", label: "Device & location evidence", element: <DeviceLocationEvidence /> },
        { id: "secure-storage", label: "Secure storage", element: <SecureStorage /> },
        { id: "authentication-guide", label: "Authentication guide", element: <AuthGuide /> },
        { id: "security-guide", label: "Security guide", element: <SecurityGuide /> },
      ]}
    />
  );
}
