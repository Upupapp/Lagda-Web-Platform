// /verify: the verification form with the guide to reading its result
// (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { VerifyDocument } from "../verify/VerifyDocument";
import { VerificationGuide } from "../resources/VerificationGuide";

export function VerifyPage() {
  return (
    <MergedPage
      label="Verify: on this page"
      sections={[
        { id: "verify", label: "Verify a document", element: <VerifyDocument /> },
        { id: "verification-guide", label: "Verification guide", element: <VerificationGuide /> },
      ]}
    />
  );
}
