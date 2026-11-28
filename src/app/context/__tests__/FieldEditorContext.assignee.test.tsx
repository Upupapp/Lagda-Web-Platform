// A new field goes to the one person who can fill it — however it comes into
// being (placed, pasted, duplicated, added in bulk) — and placing a field
// "for" someone starts and ends cleanly.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { FieldEditorProvider, useFieldEditor } from "../FieldEditorContext";
import type { FieldDefinition } from "../../models/field-editor";
import type { PreparationDraft } from "../../models/prepare";

vi.mock("../../services/backend-flag", () => ({ USE_REAL_BACKEND: true }));

type Person = { id: string; name: string; role: "signer" | "approver" | "viewer" };
const ONE_SIGNER: Person[] = [{ id: "rosa", name: "Rosa Villanueva", role: "signer" }];
const TWO_SIGNERS: Person[] = [...ONE_SIGNER, { id: "mario", name: "Mario Dela Cruz", role: "signer" }];

function draftWith(participants: Person[]): PreparationDraft {
  return {
    id: "d1",
    details: { title: "Contract", description: "", folderId: null, tagIds: [] },
    files: [{ id: "f1", fileName: "contract.pdf", fileSizeBytes: 1000, mimeType: "application/pdf", fileState: "ready", order: 0, backendDocumentId: "doc_1" }],
    participants,
    routing: { mode: "sequential", groups: [] },
    auth: { defaultMethod: "none", perParticipant: {} },
    settings: {},
  } as unknown as PreparationDraft;
}

function setup(participants: Person[]) {
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    <FieldEditorProvider participants={participants}>{children}</FieldEditorProvider>;
  const { result } = renderHook(() => useFieldEditor(), { wrapper });
  act(() => { result.current.initialize("d1", draftWith(participants)); });
  const documentId = result.current.documents[0]!.id;
  const pageId = result.current.documents[0]!.pages[0]!.id;
  const editor = () => result.current;
  const add = (over: Partial<Omit<FieldDefinition, "id" | "layer">> = {}): FieldDefinition => {
    let made: FieldDefinition | undefined;
    act(() => {
      made = editor().addField({
        type: "signature", documentId, pageId, rect: { x: 0.3, y: 0.4, width: 0.3, height: 0.06 },
        participantId: null, label: "Signature", required: true, demonstrationOnly: true, ...over,
      });
    });
    return made!;
  };
  return { editor, add, documentId, pageId };
}

describe("a new field goes to the one person who can fill it", () => {
  it("on the page or from the Add Field window", () => {
    const { add } = setup(ONE_SIGNER);
    expect(add().participantId).toBe("rosa");
  });

  it("not when several people could — the sender chooses", () => {
    const { add } = setup(TWO_SIGNERS);
    expect(add({ type: "initials", label: "Initials" }).participantId).toBeNull();
  });

  it("never overrides a person already chosen", () => {
    const { add } = setup(TWO_SIGNERS);
    expect(add({ participantId: "mario" }).participantId).toBe("mario");
  });

  it("leaves a sender's note and a value the sender already filled in to nobody", () => {
    const { add } = setup(ONE_SIGNER);
    expect(add({ type: "sender-text", label: "Note" }).participantId).toBeNull();
    expect(add({ type: "text", label: "Rate", staticValue: "PHP 5,000" }).participantId).toBeNull();
  });

  it("leaves a template value alone even when it is empty — it is sent as a value, never to a person", () => {
    const { add } = setup(ONE_SIGNER);
    expect(add({ type: "text", label: "Rate", staticValue: "" }).participantId).toBeNull();
  });

  it("when pasted", () => {
    const { editor, add } = setup(TWO_SIGNERS);
    const loose = add({ type: "initials", label: "Initials" });
    expect(loose.participantId).toBeNull();
    act(() => { editor().selectFields([loose.id]); });
    act(() => { editor().copySelected(); });
    act(() => { editor().paste(); });
    // Several signers: still the sender's choice, pasted as it was.
    expect(editor().fields.filter(f => f.participantId === null)).toHaveLength(2);
  });

  it("when pasted with only one person who can fill it", () => {
    // A field copied unassigned (from a document where it was ambiguous)
    // lands assigned where the answer is obvious.
    const { editor, add } = setup(ONE_SIGNER);
    const original = add({ type: "signature" });
    act(() => { editor().updateField(original.id, { participantId: null }); });
    act(() => { editor().selectFields([original.id]); });
    act(() => { editor().copySelected(); });
    act(() => { editor().paste(); });
    const pasted = editor().fields.find(f => f.id !== original.id)!;
    expect(pasted.participantId).toBe("rosa");
  });

  it("when duplicated", () => {
    const { editor, add } = setup(ONE_SIGNER);
    const original = add();
    act(() => { editor().updateField(original.id, { participantId: null }); });
    let dup: FieldDefinition | null = null;
    act(() => { dup = editor().duplicateField(original.id); });
    expect(dup!.participantId).toBe("rosa");
  });

  it("when added in bulk (a template)", () => {
    const { editor, documentId, pageId } = setup(ONE_SIGNER);
    let made: FieldDefinition[] = [];
    act(() => {
      made = editor().addFields([{
        type: "date-signed", documentId, pageId, rect: { x: 0.1, y: 0.1, width: 0.2, height: 0.04 },
        participantId: null, label: "Date", required: true, demonstrationOnly: true,
      }]);
    });
    expect(made[0]!.participantId).toBe("rosa");
  });
});

describe("placing a field for someone", () => {
  it("starts with nothing armed and nothing selected, and ends cleanly", () => {
    const { editor, add } = setup(TWO_SIGNERS);
    const f = add({ participantId: "rosa" });
    act(() => { editor().selectFields([f.id]); editor().setPendingField("initials"); });

    act(() => { editor().startPlacingFor("mario"); });
    expect(editor().placingFor).toBe("mario");
    expect(editor().pendingFieldType).toBeNull();
    expect(editor().selectedFieldIds).toEqual([]);

    act(() => { editor().setPendingField("signature"); });
    expect(editor().placingFor).toBe("mario");
    expect(editor().mode).toBe("place-field");

    act(() => { editor().stopPlacingFor(); });
    expect(editor().placingFor).toBeNull();
    expect(editor().pendingFieldType).toBeNull();
    expect(editor().mode).toBe("select");
  });
});
