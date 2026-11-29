// What every Place Fields check means and what its button does. Read by the
// editor's Help panel (the "Check fields" section) and keyed on
// FIELD_ISSUE_CODES, so a check with no explanation is a type error. The
// Check fields panel's own button labels come from
// services/prepare/field-check; field-check.test.ts holds the two to the same
// words, so the help never describes a button the panel does not show.

import type { FieldIssueCode } from "../../models/field-editor";

export interface IssueGuideEntry {
  /** Short name for the check. */
  readonly title: string;
  /**
   * error: must be fixed before the document can go on. warning: listed
   * under Optional, never blocking. info: a note, never a problem.
   */
  readonly severity: "error" | "warning" | "info";
  /** What it means, in one sentence. */
  readonly meaning: string;
  /** The panel's button text, or null when there is no button. */
  readonly fixLabel: string | null;
  /** What pressing it actually does. */
  readonly fixDoes: string | null;
}

export const FIELD_ISSUE_GUIDE: Record<FieldIssueCode, IssueGuideEntry> = {
  NO_DOCUMENTS: {
    title: "No documents", severity: "error",
    meaning: "There is no document to place fields on.",
    fixLabel: "Go to Documents", fixDoes: "Opens the Documents step so you can add a file.",
  },
  UNASSIGNED_FIELD: {
    title: "Nobody fills it in", severity: "error",
    meaning: "A field has nobody to complete it.",
    fixLabel: "Who fills this in?",
    fixDoes: "Lists the people who can fill that field type; choose one and the field, with its copies on other pages, is theirs. Delete field removes it instead.",
  },
  FIELD_OUT_OF_BOUNDS: {
    title: "Outside the page", severity: "error",
    meaning: "Part of a field extends past the edge of the page.",
    fixLabel: "Move onto the page", fixDoes: "Moves the field, and its copies, fully back onto the page, keeping its size.",
  },
  UNKNOWN_PARTICIPANT: {
    title: "Removed participant", severity: "error",
    meaning: "A field is for someone who is no longer on this document.",
    fixLabel: "Who fills this in?",
    fixDoes: "Lists the people still on the document who can fill it; choose one, or delete the field.",
  },
  INCOMPATIBLE_ROLE: {
    title: "Wrong role for the field", severity: "error",
    meaning: "The person it is for cannot complete this field type (for example, a Reviewed over Name for a signer).",
    fixLabel: "Who fills this in?",
    fixDoes: "Lists the people whose role can fill it; choose one, or delete the field.",
  },
  BLOCKING_FIELD_ON_NON_BLOCKING_ROLE: {
    title: "Required field for a viewer", severity: "error",
    meaning: "Viewers and copy recipients never act, so a required field for them could never be completed.",
    fixLabel: "Make optional", fixDoes: "Makes that field optional.",
  },
  SIGNER_MISSING_SIGNATURE: {
    title: "Signer without a signature", severity: "error",
    meaning: "A signer has no Signature or Signature over Name field.",
    fixLabel: "Place a signature",
    fixDoes: "Opens the field list for that signer, with Signature over Name and Signature suggested. Pick one and click the page: the field is theirs.",
  },
  REVIEWER_MISSING_REVIEW_BLOCK: {
    title: "Reviewer without a review stamp", severity: "warning",
    meaning: "A reviewer has no Reviewed over Name field, so their review leaves no mark on the document.",
    fixLabel: "Place a review stamp",
    fixDoes: "Opens the field list for that reviewer, with Reviewed over Name suggested. Pick it and click the page: the field is theirs.",
  },
  ACK_RECIPIENT_MISSING_ACK_FIELD: {
    title: "Acknowledgment without a checkbox", severity: "warning",
    meaning: "An acknowledgment recipient has nothing to tick to confirm receipt.",
    fixLabel: "Place a checkbox",
    fixDoes: "Opens the field list for them, with Checkbox suggested. Pick it and click the page: the field is theirs.",
  },
  FIELD_OVERLAP: {
    title: "Overlapping fields", severity: "warning",
    meaning: "Two fields on the same page cover each other substantially.",
    fixLabel: "Show me", fixDoes: "Opens the page and selects both fields, so you can decide which one to move.",
  },
  NEAR_PAGE_EDGE: {
    title: "Too close to the edge", severity: "warning",
    meaning: "A field sits within 3% of the page edge, where some viewers and printers clip. A field turned on its side is meant for the margin and is never flagged.",
    fixLabel: "Move inside the margin", fixDoes: "Moves it, and its copies, just inside the safe margin.",
  },
  DOCUMENT_NO_PARTICIPANT_FIELDS: {
    title: "Document with no fields", severity: "warning",
    meaning: "One of the documents has nothing for any participant to complete.",
    fixLabel: "Go to document", fixDoes: "Opens that document so you can add fields to it.",
  },
  UNSUPPORTED_BACKEND_TYPE: {
    title: "Field type that cannot be sent", severity: "error",
    meaning: "This field type is not supported for a real send and would never reach the server.",
    fixLabel: "Delete field", fixDoes: "Deletes that field, with its copies on other pages.",
  },
  UNSAVED_EDITS: {
    title: "Unsaved changes", severity: "info",
    meaning: "Your latest placement exists only in this browser. It is a note, not a problem: Continue saves it.",
    fixLabel: "Save now", fixDoes: "Saves every field to the server — the same save Continue performs.",
  },
};
