// /solutions/legal: Lawyers and Law Firms (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { Lawyers } from "../solutions/Lawyers";
import { LawFirms } from "../solutions/LawFirms";

export function LegalPage() {
  return (
    <MergedPage
      label="Legal: on this page"
      lead={{
        eyebrow: "Solutions · Legal",
        heading: "eSignature for lawyers and law firms.",
        sub: "For solo attorneys and individual practitioners, and for multi-lawyer practices and full-service firms: prepare, send, sign and verify client documents in one place.",
      }}
      sections={[
        { id: "lawyers", label: "Lawyers", element: <Lawyers /> },
        { id: "law-firms", label: "Law firms", element: <LawFirms /> },
      ]}
    />
  );
}
