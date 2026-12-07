// /solutions: the overview with the industries that have no menu item of
// their own (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { SolutionsOverview } from "../solutions/SolutionsOverview";
import { RealEstate } from "../solutions/RealEstate";
import { Education } from "../solutions/Education";
import { HealthcareWellness } from "../solutions/HealthcareWellness";

export function SolutionsPage() {
  return (
    <MergedPage
      label="Solutions: on this page"
      sections={[
        { id: "overview", label: "Overview", element: <SolutionsOverview /> },
        { id: "real-estate", label: "Real estate", element: <RealEstate /> },
        { id: "education", label: "Education", element: <Education /> },
        { id: "healthcare-and-wellness", label: "Healthcare & wellness", element: <HealthcareWellness /> },
      ]}
    />
  );
}
