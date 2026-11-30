// That each Check fields button does what it says, through the editor: place
// for a person, choose who fills it in, move onto the page or inside the
// margin, make optional, show both overlapping fields, delete, go to the
// document or the Documents step, save now — and that clicking a line shows
// its field. What is listed, and the wording, is field-check.test.ts.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  EditorDocument, FieldDefinition, FieldPlacementValidation, FieldValidationIssue,
} from "../../../models/field-editor";

const mockNavigate = vi.fn();
vi.mock("react-router", async (orig) => ({
  ...(await orig<typeof import("react-router")>()),
  useNavigate: () => mockNavigate,
}));

const DOC: EditorDocument = {
  id: "d1", prepFileId: "f1", displayName: "contract.pdf", pageCount: 2,
  pages: [
    { id: "p1", documentId: "d1", pageNumber: 1, aspectRatio: 595 / 842, label: "Page 1" },
    { id: "p2", documentId: "d1", pageNumber: 2, aspectRatio: 595 / 842, label: "Page 2" },
  ],
};

const editor = {
  fields: [] as FieldDefinition[],
  currentPageId: "p1" as string | null,
  startPlacingFor: vi.fn(),
  updateField: vi.fn(),
  moveField: vi.fn(),
  deleteFields: vi.fn(),
  setDocument: vi.fn(),
  setPage: vi.fn(),
  selectFields: vi.fn(),
};
vi.mock("../../../context/FieldEditorContext", () => ({
  useFieldEditor: () => editor,
}));

import { FieldCheckPanel } from "../FieldCheckPanel";
import { buildFieldCheck, mergeCheckDisplay, EMPTY_CHECK_DISPLAY, type FieldCheck } from "../../../services/prepare/field-check";

const PEOPLE = [
  { id: "rosa", name: "Rosa Villanueva", role: "signer" as const },
  { id: "mario", name: "Mario Dela Cruz", role: "signer" as const },
  { id: "vic", name: "Vic Reyes", role: "viewer" as const },
];

function field(over: Partial<FieldDefinition> = {}): FieldDefinition {
  return {
    id: "f1", type: "signature", documentId: "d1", pageId: "p1",
    rect: { x: 0.4, y: 0.4, width: 0.2, height: 0.05 }, participantId: "rosa",
    label: "Signature", required: true, layer: 1, demonstrationOnly: true, ...over,
  };
}

let n = 0;
const issue = (over: Partial<FieldValidationIssue>): FieldValidationIssue =>
  ({ id: `i${++n}`, severity: "error", code: "X", message: "m", ...over });

function validation(errors: FieldValidationIssue[], warnings: FieldValidationIssue[] = []): FieldPlacementValidation {
  return {
    isValid: errors.length === 0, readyToContinue: errors.length === 0, errors, warnings,
    participantCoverage: [], totalFieldCount: 0, unassignedCount: 0, documentIds: ["d1"],
  };
}

function renderPanel(check: FieldCheck, opts: { onSaveNow?: () => Promise<boolean>; saving?: boolean } = {}) {
  return render(
    <FieldCheckPanel
      check={check}
      display={mergeCheckDisplay(EMPTY_CHECK_DISPLAY, check)}
      onSaveNow={opts.onSaveNow ?? vi.fn().mockResolvedValue(true)}
      saving={opts.saving ?? false}
    />,
  );
}

function checkOf(fields: FieldDefinition[], errors: FieldValidationIssue[], warnings: FieldValidationIssue[] = [], backend: FieldValidationIssue[] = []): FieldCheck {
  editor.fields = fields;
  return buildFieldCheck({ validation: validation(errors, warnings), backendIssues: backend, fields, participants: PEOPLE, documents: [DOC] });
}

beforeEach(() => {
  vi.clearAllMocks();
  editor.currentPageId = "p1";
});

describe("FieldCheckPanel — what it says", () => {
  it("says how many things to fix, grouped by person and page", () => {
    renderPanel(checkOf(
      [field({ id: "t", type: "text", label: "Address", participantId: null, pageId: "p2" })],
      [issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "mario" }), issue({ code: "UNASSIGNED_FIELD", fieldId: "t" })],
    ));
    expect(screen.getByRole("status")).toHaveTextContent("2 things to fix before sending");
    expect(within(screen.getByRole("region", { name: "Mario Dela Cruz · Signer" })).getByText("No signature yet.")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Page 2" })).getByText("“Address” has nobody to fill it in.")).toBeInTheDocument();
  });

  it("says the fields are ready, with warnings in a quieter Optional list", () => {
    renderPanel(checkOf([field({ id: "e" })], [], [issue({ severity: "warning", code: "NEAR_PAGE_EDGE", fieldId: "e" })]));
    expect(screen.getByRole("status")).toHaveTextContent("Fields are ready");
    const optional = screen.getByRole("region", { name: "Optional" });
    expect(within(optional).getByText("Optional · 1")).toBeInTheDocument();
    expect(within(optional).getByRole("button", { name: "Move inside the margin" })).toBeInTheDocument();
  });

  it("shows unsaved changes as a note with Save now, not as a problem", async () => {
    const onSaveNow = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    renderPanel(checkOf([field({ id: "local_1" })], [], [], [issue({ code: "UNSAVED_EDITS" })]), { onSaveNow });
    expect(screen.getByRole("status")).toHaveTextContent("Fields are ready");
    expect(screen.getByText(/only in this browser/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save now" }));
    expect(onSaveNow).toHaveBeenCalledTimes(1);
  });

  it("shows a line fixed while the panel is open as ticked, with no button", () => {
    const before = checkOf([field({ id: "o", rect: { x: 0.9, y: 0.4, width: 0.2, height: 0.05 } })], [issue({ code: "FIELD_OUT_OF_BOUNDS", fieldId: "o" })]);
    const after = checkOf([field({ id: "o" })], []);
    render(
      <FieldCheckPanel
        check={after}
        display={mergeCheckDisplay(mergeCheckDisplay(EMPTY_CHECK_DISPLAY, before), after)}
        onSaveNow={vi.fn()}
        saving={false}
      />,
    );
    const page = screen.getByRole("region", { name: "Page 1" });
    expect(within(page).getByText(/fixed:/i)).toBeInTheDocument();
    expect(within(page).queryByRole("button", { name: "Move onto the page" })).toBeNull();
  });
});

describe("FieldCheckPanel — what each button does", () => {
  it("Place a signature starts placing a field for that person", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf([], [issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "mario" })]));
    await user.click(screen.getByRole("button", { name: "Place a signature" }));
    expect(editor.startPlacingFor).toHaveBeenCalledWith("mario");
  });

  it("Who fills this in? gives the field to the person chosen, and shows it", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf([field({ id: "u", participantId: null, pageId: "p2" })], [issue({ code: "UNASSIGNED_FIELD", fieldId: "u" })]));
    const picker = screen.getByRole("combobox", { name: "Who fills this in?" });
    // Only the people who can sign — not the viewer.
    expect(within(picker).getAllByRole("option").map(o => o.textContent)).toEqual([
      "Choose…", "Rosa Villanueva (Signer)", "Mario Dela Cruz (Signer)",
    ]);
    await user.selectOptions(picker, "mario");
    expect(editor.updateField).toHaveBeenCalledWith("u", { participantId: "mario" });
    expect(editor.setPage).toHaveBeenCalledWith("p2");
    expect(editor.selectFields).toHaveBeenCalledWith(["u"]);
  });

  it("Who fills this in? on an empty template value makes it that person's field", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf(
      [field({ id: "tv", type: "text", label: "Rate", participantId: null, staticValue: "" })],
      [issue({ code: "UNASSIGNED_FIELD", fieldId: "tv" })],
    ));
    await user.selectOptions(screen.getByRole("combobox", { name: "Who fills this in?" }), "rosa");
    expect(editor.updateField).toHaveBeenCalledWith("tv", { participantId: "rosa", staticValue: null });
  });

  it("Delete deletes the field with its copies on other pages", async () => {
    const user = userEvent.setup();
    const copies = [field({ id: "c1", copyGroup: "g", participantId: null }), field({ id: "c2", pageId: "p2", copyGroup: "g", participantId: null })];
    renderPanel(checkOf(copies, copies.map(f => issue({ code: "UNASSIGNED_FIELD", fieldId: f.id }))));
    await user.click(screen.getByRole("button", { name: "Delete all 2 copies" }));
    expect(editor.deleteFields).toHaveBeenCalledWith(["c1", "c2"], { withCopies: true });
  });

  it("Move onto the page moves the field fully back onto the page", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf(
      [field({ id: "o", rect: { x: 0.9, y: 0.4, width: 0.2, height: 0.05 } })],
      [issue({ code: "FIELD_OUT_OF_BOUNDS", fieldId: "o" })],
    ));
    await user.click(screen.getByRole("button", { name: "Move onto the page" }));
    expect(editor.moveField).toHaveBeenCalledWith("o", { x: 0.8, y: 0.4, width: 0.2, height: 0.05 });
  });

  it("Move inside the margin moves it inside the safe margin", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf(
      [field({ id: "e", rect: { x: 0.01, y: 0.4, width: 0.2, height: 0.05 } })],
      [], [issue({ severity: "warning", code: "NEAR_PAGE_EDGE", fieldId: "e" })],
    ));
    await user.click(screen.getByRole("button", { name: "Move inside the margin" }));
    expect(editor.moveField).toHaveBeenCalledWith("e", { x: 0.03, y: 0.4, width: 0.2, height: 0.05 });
  });

  it("Make optional makes a viewer's required field optional", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf(
      [field({ id: "v", type: "text", label: "Note", participantId: "vic" })],
      [issue({ code: "BLOCKING_FIELD_ON_NON_BLOCKING_ROLE", fieldId: "v", participantId: "vic" })],
    ));
    await user.click(screen.getByRole("button", { name: "Make optional" }));
    expect(editor.updateField).toHaveBeenCalledWith("v", { required: false });
  });

  it("Show me selects both overlapping fields and moves nothing", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf(
      [field({ id: "a" }), field({ id: "b", type: "full-name", label: "Name" })],
      [], [issue({ severity: "warning", code: "FIELD_OVERLAP", fieldId: "a", relatedFieldId: "b" })],
    ));
    await user.click(screen.getByRole("button", { name: "Show me" }));
    expect(editor.selectFields).toHaveBeenCalledWith(["a", "b"]);
    expect(editor.moveField).not.toHaveBeenCalled();
  });

  it("Delete field removes a field type that can't be sent", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf([field({ id: "m", type: "multiline-text", label: "Notes" })], [], [], [issue({ code: "UNSUPPORTED_BACKEND_TYPE", fieldId: "m" })]));
    await user.click(screen.getByRole("button", { name: "Delete field" }));
    expect(editor.deleteFields).toHaveBeenCalledWith(["m"], { withCopies: true });
  });

  it("Go to document opens the document; Go to Documents opens the Documents step", async () => {
    const user = userEvent.setup();
    renderPanel(checkOf([], [issue({ code: "NO_DOCUMENTS" })], [issue({ severity: "warning", code: "DOCUMENT_NO_PARTICIPANT_FIELDS", documentId: "d1" })]));
    await user.click(screen.getByRole("button", { name: "Go to Documents" }));
    expect(mockNavigate).toHaveBeenCalledWith("/app/prepare/upload");
    await user.click(screen.getByRole("button", { name: "Go to document" }));
    expect(editor.setDocument).toHaveBeenCalledWith("d1");
  });

  it("clicking a line shows its field — the copy on the page already open", async () => {
    editor.currentPageId = "p2";
    const user = userEvent.setup();
    const copies = [field({ id: "c1", copyGroup: "g", participantId: null }), field({ id: "c2", pageId: "p2", copyGroup: "g", participantId: null })];
    renderPanel(checkOf(copies, copies.map(f => issue({ code: "UNASSIGNED_FIELD", fieldId: f.id }))));
    await user.click(screen.getByRole("button", { name: /“Signature” \(on 2 pages\) has nobody to fill it in\./ }));
    expect(editor.setDocument).toHaveBeenCalledWith("d1");
    expect(editor.setPage).toHaveBeenCalledWith("p2");
    expect(editor.selectFields).toHaveBeenCalledWith(["c2"]);
  });
});
