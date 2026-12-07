// /esignature/verification-and-audit: the topic page with the Audit Trail and
// Document Verification feature pages (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { EsigVerificationAudit } from "../esignature/EsigVerificationAudit";
import { AuditTrail } from "../features/AuditTrail";
import { DocVerification } from "../features/DocVerification";

export function VerificationAuditPage() {
  return (
    <MergedPage
      label="Verification and audit: on this page"
      sections={[
        { id: "overview", label: "Overview", element: <EsigVerificationAudit /> },
        { id: "audit-trail", label: "Audit trail", element: <AuditTrail /> },
        { id: "document-verification", label: "Document verification", element: <DocVerification /> },
      ]}
    />
  );
}
