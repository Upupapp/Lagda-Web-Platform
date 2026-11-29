// What the Check fields panel lists: grouping by person and page, a field
// and its linked copies counted once, plain wording with one action each,
// what blocks and what is optional, and lines ticking off in place.

import { describe, it, expect } from "vitest";
import type {
  EditorDocument, FieldDefinition, FieldPlacementValidation, FieldValidationIssue,
} from "../../../models/field-editor";
import { FIELD_ISSUE_CODES } from "../../../models/field-editor";
import type { PrepParticipant } from "../../../models/prepare";
import { FIELD_ISSUE_GUIDE } from "../../../components/prepare/field-issue-guide";
import { fieldEditorService } from "../../mock/field-editor.service";
import {
  buildFieldCheck, mergeCheckDisplay, EMPTY_CHECK_DISPLAY,
  type FieldCheck, type FieldCheckInput,
} from "../field-check";

const DOC: EditorDocument = {
  id: "d1", prepFileId: "f1", displayName: "contract.pdf", pageCount: 3,
  pages: [1, 2, 3].map(n => ({ id: `p${n}`, documentId: "d1", pageNumber: n, aspectRatio: 595 / 842, label: `Page ${n}` })),
};

const PEOPLE: Pick<PrepParticipant, "id" | "name" | "role">[] = [
  { id: "rosa", name: "Rosa Villanueva", role: "signer" },
  { id: "mario", name: "Mario Dela Cruz", role: "signer" },
  { id: "vic", name: "Vic Reyes", role: "viewer" },
];

function field(over: Partial<FieldDefinition> = {}): FieldDefinition {
  return {
    id: "f1", type: "signature", documentId: "d1", pageId: "p1",
    rect: { x: 0.4, y: 0.4, width: 0.2, height: 0.05 }, participantId: "rosa",
    label: "Signature", required: true, layer: 1, demonstrationOnly: true, ...over,
  };
}

let n = 0;
function issue(over: Partial<FieldValidationIssue>): FieldValidationIssue {
  n += 1;
  return { id: `i${n}`, severity: "error", code: "X", message: "raw message, never shown", ...over };
}

function validation(errors: FieldValidationIssue[], warnings: FieldValidationIssue[] = []): FieldPlacementValidation {
  return {
    isValid: errors.length === 0, readyToContinue: errors.length === 0, errors, warnings,
    participantCoverage: [], totalFieldCount: 0, unassignedCount: 0, documentIds: ["d1"],
  };
}

function check(over: Partial<FieldCheckInput>): FieldCheck {
  return buildFieldCheck({
    validation: validation([]), backendIssues: [], fields: [], participants: PEOPLE, documents: [DOC], ...over,
  });
}

describe("buildFieldCheck — grouping and counting", () => {
  it("puts a missing signature under the person, and field problems under their page", () => {
    const loose = field({ id: "t1", type: "text", label: "Address", participantId: null, pageId: "p2" });
    const c = check({
      fields: [loose],
      validation: validation([
        issue({ code: "UNASSIGNED_FIELD", fieldId: "t1" }),
        issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "mario" }),
      ]),
    });
    expect(c.groups.map(g => g.title)).toEqual(["Mario Dela Cruz · Signer", "Page 2"]);
    expect(c.groups[0]!.items[0]).toMatchObject({ text: "No signature yet.", action: "place-for", actionLabel: "Place a signature", participantId: "mario" });
    expect(c.groups[1]!.items[0]).toMatchObject({ text: "“Address” has nobody to fill it in.", action: "choose-person", fieldIds: ["t1"] });
    expect(c.mustFixCount).toBe(2);
    expect(c.firstProblem?.code).toBe("SIGNER_MISSING_SIGNATURE");
  });

  it("counts a field and its linked copies on other pages once", () => {
    const copies = ["p1", "p2", "p3"].map((pageId, i) =>
      field({ id: `c${i}`, pageId, copyGroup: "cg1", participantId: null, label: "Initial here", type: "initials" }));
    const c = check({
      fields: copies,
      validation: validation(copies.map(f => issue({ code: "UNASSIGNED_FIELD", fieldId: f.id }))),
    });
    expect(c.mustFixCount).toBe(1);
    const item = c.groups[0]!.items[0]!;
    expect(item.text).toBe("“Initial here” (on 3 pages) has nobody to fill it in.");
    expect(item.fieldIds).toEqual(["c0", "c1", "c2"]);
    // Both signers can fill initials; the viewer can't.
    expect(item.candidates?.map(p => p.id)).toEqual(["rosa", "mario"]);
  });

  it("counts an overlap repeated on every page by two copied fields once, and names both", () => {
    const sig = ["p1", "p2", "p3"].map((pageId, i) => field({ id: `s${i}`, pageId, copyGroup: "sig", label: "Signature" }));
    const name = ["p1", "p2", "p3"].map((pageId, i) => field({ id: `n${i}`, pageId, copyGroup: "name", type: "full-name", label: "Name" }));
    const c = check({
      fields: [...sig, ...name],
      validation: validation([], sig.map((s, i) =>
        issue({ severity: "warning", code: "FIELD_OVERLAP", fieldId: s.id, relatedFieldId: name[i]!.id }))),
    });
    expect(c.mustFixCount).toBe(0);
    expect(c.optionalCount).toBe(1);
    const item = c.optional[0]!.items[0]!;
    expect(item.text).toBe("“Signature” and “Name” overlap on 3 pages.");
    expect(item.action).toBe("show-both");
    // The pair to show: both fields, on the first page it happens.
    expect(item.fieldIds).toEqual(["s0", "n0"]);
  });

  it("puts warnings under Optional and never counts them as blocking", () => {
    const c = check({
      fields: [field({ id: "e1" })],
      validation: validation([], [issue({ severity: "warning", code: "NEAR_PAGE_EDGE", fieldId: "e1" })]),
    });
    expect(c.groups).toEqual([]);
    expect(c.mustFixCount).toBe(0);
    expect(c.optional[0]!.items[0]).toMatchObject({ action: "move-inside-margin", actionLabel: "Move inside the margin" });
    expect(c.firstProblem).toBeNull();
  });

  it("treats unsaved changes as a note, not a problem", () => {
    const c = check({
      fields: [field({ id: "local_1" })],
      backendIssues: [issue({ code: "UNSAVED_EDITS" })],
    });
    expect(c.unsaved).toBe(true);
    expect(c.mustFixCount).toBe(0);
    expect(c.groups).toEqual([]);
  });

  it("orders people as they were added, then pages in page order, with the document list first", () => {
    const c = check({
      fields: [field({ id: "a", pageId: "p3", participantId: null }), field({ id: "b", pageId: "p1", participantId: null })],
      validation: validation([
        issue({ code: "UNASSIGNED_FIELD", fieldId: "a" }),
        issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "mario" }),
        issue({ code: "UNASSIGNED_FIELD", fieldId: "b" }),
        issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "rosa" }),
        issue({ code: "NO_DOCUMENTS" }),
      ]),
    });
    expect(c.groups.map(g => g.title)).toEqual([
      "Documents", "Rosa Villanueva · Signer", "Mario Dela Cruz · Signer", "Page 1", "Page 3",
    ]);
  });
});

describe("buildFieldCheck — what each problem says and offers", () => {
  it("offers to delete a field nobody on the document can fill", () => {
    const c = check({
      participants: [{ id: "vic", name: "Vic Reyes", role: "viewer" }],
      fields: [field({ id: "s", participantId: null })],
      validation: validation([issue({ code: "UNASSIGNED_FIELD", fieldId: "s" })]),
    });
    expect(c.groups[0]!.items[0]).toMatchObject({
      text: "“Signature”: nobody on this document can fill a Signature.",
      action: "remove-field", actionLabel: "Delete field",
    });
  });

  it("groups a wrong-role field under the person it was given to, with who CAN fill it", () => {
    const c = check({
      participants: [...PEOPLE, { id: "rev", name: "Rey Santos", role: "reviewer" }],
      fields: [field({ id: "r", type: "review-block", label: "Reviewed", participantId: "rosa" })],
      validation: validation([issue({ code: "INCOMPATIBLE_ROLE", fieldId: "r", participantId: "rosa" })]),
    });
    expect(c.groups[0]!.title).toBe("Rosa Villanueva · Signer");
    expect(c.groups[0]!.items[0]).toMatchObject({
      text: "“Reviewed” on page 1 can't be filled by a signer.",
      action: "choose-person",
      candidates: [{ id: "rev", name: "Rey Santos", role: "reviewer" }],
    });
  });

  it("offers to make a viewer's required field optional", () => {
    const c = check({
      fields: [field({ id: "v", type: "text", label: "Note", participantId: "vic" })],
      validation: validation([issue({ code: "BLOCKING_FIELD_ON_NON_BLOCKING_ROLE", fieldId: "v", participantId: "vic" })]),
    });
    expect(c.groups[0]!.title).toBe("Vic Reyes · Viewer");
    expect(c.groups[0]!.items[0]).toMatchObject({ action: "make-optional", actionLabel: "Make optional" });
  });

  it("uses the field type's name when the sender cleared the label", () => {
    const c = check({
      fields: [field({ id: "o", label: "  " })],
      validation: validation([issue({ code: "FIELD_OUT_OF_BOUNDS", fieldId: "o" })]),
    });
    expect(c.groups[0]!.items[0]).toMatchObject({ text: "“Signature” goes past the edge of the page.", action: "move-onto-page" });
  });

  it("names the document as well as the page when there are several documents", () => {
    const second: EditorDocument = { ...DOC, id: "d2", displayName: "annex.pdf", pages: [{ ...DOC.pages[0]!, id: "q1", documentId: "d2" }] };
    const c = check({
      documents: [DOC, second],
      fields: [field({ id: "x", documentId: "d2", pageId: "q1", participantId: null })],
      validation: validation([issue({ code: "UNASSIGNED_FIELD", fieldId: "x" })]),
    });
    expect(c.groups[0]!.title).toBe("annex.pdf · Page 1");
  });

  it("uses the same button names the Help panel explains", () => {
    // One case per issue code, each on its usual path.
    const fields = [
      field({ id: "u", participantId: null }), field({ id: "o" }), field({ id: "k", participantId: "gone" }),
      field({ id: "w", type: "signature-block", participantId: "vic" }), field({ id: "b", type: "text", participantId: "vic" }),
      field({ id: "a1" }), field({ id: "a2" }), field({ id: "e" }), field({ id: "m", type: "multiline-text" }),
    ];
    const c = check({
      participants: [...PEOPLE, { id: "rev", name: "Rey", role: "reviewer" }, { id: "ack", name: "Ana", role: "acknowledgment-recipient" }],
      fields,
      validation: validation([
        issue({ code: "NO_DOCUMENTS" }),
        issue({ code: "UNASSIGNED_FIELD", fieldId: "u" }),
        issue({ code: "FIELD_OUT_OF_BOUNDS", fieldId: "o" }),
        issue({ code: "UNKNOWN_PARTICIPANT", fieldId: "k", participantId: "gone" }),
        issue({ code: "INCOMPATIBLE_ROLE", fieldId: "w", participantId: "vic" }),
        issue({ code: "BLOCKING_FIELD_ON_NON_BLOCKING_ROLE", fieldId: "b", participantId: "vic" }),
        issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "rosa" }),
      ], [
        issue({ severity: "warning", code: "REVIEWER_MISSING_REVIEW_BLOCK", participantId: "rev" }),
        issue({ severity: "warning", code: "ACK_RECIPIENT_MISSING_ACK_FIELD", participantId: "ack" }),
        issue({ severity: "warning", code: "FIELD_OVERLAP", fieldId: "a1", relatedFieldId: "a2" }),
        issue({ severity: "warning", code: "NEAR_PAGE_EDGE", fieldId: "e" }),
        issue({ severity: "warning", code: "DOCUMENT_NO_PARTICIPANT_FIELDS", documentId: "d1" }),
      ]),
      backendIssues: [issue({ code: "UNSUPPORTED_BACKEND_TYPE", fieldId: "m" })],
    });
    const items = [...c.groups, ...c.optional].flatMap(g => g.items);
    for (const code of FIELD_ISSUE_CODES) {
      if (code === "UNSAVED_EDITS") continue; // a note with Save now, not a line
      const item = items.find(i => i.code === code);
      expect(item, code).toBeDefined();
      expect(item!.actionLabel, code).toBe(FIELD_ISSUE_GUIDE[code].fixLabel);
    }
  });
});

describe("the placement check itself", () => {
  it("leaves a field turned on its side alone at the page edge, and still flags an upright one", () => {
    const draft = { id: "no-session", participants: [{ id: "rosa", name: "Rosa", role: "signer" }] } as never;
    const edge = { x: 0.005, y: 0.3, width: 0.05, height: 0.3 };
    const result = fieldEditorService.validateFieldPlacement("no-session", draft, [
      field({ id: "turned", rect: edge, rotation: 90 }),
      field({ id: "upright", rect: { ...edge, y: 0.65 } }),
    ]);
    const edgeWarnings = result.warnings.filter(w => w.code === "NEAR_PAGE_EDGE").map(w => w.fieldId);
    expect(edgeWarnings).toEqual(["upright"]);
  });

  it("says which field an overlap is with", () => {
    const draft = { id: "no-session", participants: [{ id: "rosa", name: "Rosa", role: "signer" }] } as never;
    const result = fieldEditorService.validateFieldPlacement("no-session", draft, [field({ id: "a" }), field({ id: "b" })]);
    const overlap = result.warnings.find(w => w.code === "FIELD_OVERLAP");
    expect(overlap).toMatchObject({ fieldId: "a", relatedFieldId: "b" });
  });
});

describe("mergeCheckDisplay — lines tick off where they are", () => {
  const unassigned = (id: string, pageId = "p1") => field({ id, pageId, participantId: null, label: id });
  const checkOf = (fields: FieldDefinition[], extra: FieldValidationIssue[] = []) => check({
    fields,
    validation: validation([...fields.map(f => issue({ code: "UNASSIGNED_FIELD", fieldId: f.id })), ...extra]),
  });

  it("shows the check as it is when the panel opens", () => {
    const display = mergeCheckDisplay(EMPTY_CHECK_DISPLAY, checkOf([unassigned("a"), unassigned("b")]));
    expect(display.groups[0]!.items.map(l => [l.item.fieldIds[0], l.fixed])).toEqual([["a", false], ["b", false]]);
  });

  it("keeps a fixed line in its place, ticked, and brings it back to life on undo", () => {
    const opened = mergeCheckDisplay(EMPTY_CHECK_DISPLAY, checkOf([unassigned("a"), unassigned("b")]));
    const fixed = mergeCheckDisplay(opened, checkOf([unassigned("b")]));
    expect(fixed.groups[0]!.items.map(l => [l.item.fieldIds[0], l.fixed])).toEqual([["a", true], ["b", false]]);

    const undone = mergeCheckDisplay(fixed, checkOf([unassigned("a"), unassigned("b")]));
    expect(undone.groups[0]!.items.map(l => [l.item.fieldIds[0], l.fixed])).toEqual([["a", false], ["b", false]]);
  });

  it("keeps a group whose every line is fixed, and adds a new problem's group where the check puts it", () => {
    const opened = mergeCheckDisplay(EMPTY_CHECK_DISPLAY, checkOf([unassigned("x", "p3")]));
    const later = mergeCheckDisplay(opened, check({
      fields: [unassigned("y", "p1")],
      validation: validation([
        issue({ code: "UNASSIGNED_FIELD", fieldId: "y" }),
        issue({ code: "SIGNER_MISSING_SIGNATURE", participantId: "rosa" }),
      ]),
    }));
    expect(later.groups.map(g => [g.title, g.items.map(l => l.fixed)])).toEqual([
      ["Rosa Villanueva · Signer", [false]],
      ["Page 1", [false]],
      ["Page 3", [true]],
    ]);
  });

  it("moves a line to its new page when its field moves there", () => {
    const opened = mergeCheckDisplay(EMPTY_CHECK_DISPLAY, checkOf([unassigned("a", "p1")]));
    const moved = mergeCheckDisplay(opened, checkOf([unassigned("a", "p2")]));
    expect(moved.groups.map(g => [g.title, g.items.map(l => l.fixed)])).toEqual([["Page 2", [false]]]);
  });
});
