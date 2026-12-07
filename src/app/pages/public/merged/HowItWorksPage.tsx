// /esignature/core-workflow: Core Workflow with the four feature pages about
// preparing and routing a document (components/public/MergedPage.tsx).
import { MergedPage } from "../../../components/public/MergedPage";
import { EsigCoreWorkflow } from "../esignature/EsigCoreWorkflow";
import { DocPrep } from "../features/DocPrep";
import { ParticipantRoles } from "../features/ParticipantRoles";
import { ParallelSigning } from "../features/ParallelSigning";
import { SequentialSigning } from "../features/SequentialSigning";

export function HowItWorksPage() {
  return (
    <MergedPage
      label="How it works: on this page"
      sections={[
        { id: "core-workflow", label: "How it works", element: <EsigCoreWorkflow /> },
        { id: "document-preparation", label: "Document preparation", element: <DocPrep /> },
        { id: "participant-roles", label: "Participant roles", element: <ParticipantRoles /> },
        { id: "parallel-signing", label: "Parallel signing", element: <ParallelSigning /> },
        { id: "sequential-signing", label: "Sequential signing", element: <SequentialSigning /> },
      ]}
    />
  );
}
