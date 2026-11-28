// 135: turning a field on its side, and the same field on other pages.
//
// The editor's own state, through its public hook: what a sender's clicks
// actually call. Every change below is ONE undo step, and the copies of a
// field stay linked until the sender unlinks or deletes them.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { FieldEditorProvider, useFieldEditor } from "../FieldEditorContext";
import type { FieldDefinition } from "../../models/field-editor";
import { A4_ASPECT_RATIO } from "../../models/field-editor";
import type { PreparationDraft } from "../../models/prepare";

vi.mock("../../services/backend-flag", () => ({ USE_REAL_BACKEND: true }));

const PARTICIPANTS = [{ id: "pax_1", name: "Signer One", role: "signer" }];

const DRAFT = {
  id: "d1",
  details: { title: "Contract", description: "", folderId: null, tagIds: [] },
  files: [{
    id: "f1", fileName: "contract.pdf", fileSizeBytes: 1000,
    mimeType: "application/pdf", fileState: "ready", order: 0,
    backendDocumentId: "doc_1",
  }],
  participants: PARTICIPANTS,
  routing: { mode: "sequential", groups: [] },
  auth: { defaultMethod: "none", perParticipant: {} },
  settings: {},
} as unknown as PreparationDraft;

const UPRIGHT = { x: 0.3, y: 0.4, width: 0.302, height: 0.059 };

function wrapper({ children }: { children: React.ReactNode }) {
  return <FieldEditorProvider participants={PARTICIPANTS}>{children}</FieldEditorProvider>;
}

/** A four-page A4 document with one signature on page 1. */
function setup() {
  const { result } = renderHook(() => useFieldEditor(), { wrapper });
  act(() => { result.current.initialize("d1", DRAFT); });
  const docId = result.current.documents[0]!.id;
  act(() => { result.current.syncRealPages(docId, 4, [A4_ASPECT_RATIO, A4_ASPECT_RATIO, A4_ASPECT_RATIO, A4_ASPECT_RATIO]); });
  const pages = result.current.documents[0]!.pages.map(p => p.id);
  let source: FieldDefinition | undefined;
  act(() => {
    source = result.current.addField({
      type: "signature", documentId: docId, pageId: pages[0]!, rect: UPRIGHT,
      participantId: "pax_1", label: "Signature", required: true, demonstrationOnly: true,
    });
  });
  const editor = () => result.current;
  const byId = (id: string) => editor().fields.find(f => f.id === id);
  const signatures = () => editor().fields.filter(f => f.type === "signature");
  return { editor, pages, sourceId: source!.id, byId, signatures, docId };
}

describe("turning a field on its side", () => {
  it("turns it about its centre, then the other way, then upright again", () => {
    const { editor, sourceId, byId } = setup();
    act(() => { editor().rotateFields([sourceId]); });
    const up = byId(sourceId)!;
    expect(up.rotation).toBe(90);
    expect(up.rect.width).toBeCloseTo(UPRIGHT.height / A4_ASPECT_RATIO, 6);
    expect(up.rect.height).toBeCloseTo(UPRIGHT.width * A4_ASPECT_RATIO, 6);
    expect(up.rect.x + up.rect.width / 2).toBeCloseTo(UPRIGHT.x + UPRIGHT.width / 2, 6);

    act(() => { editor().rotateFields([sourceId]); });
    expect(byId(sourceId)!.rotation).toBe(270);
    expect(byId(sourceId)!.rect).toEqual(up.rect);

    act(() => { editor().rotateFields([sourceId]); });
    const back = byId(sourceId)!;
    expect("rotation" in back).toBe(false);
    expect(back.rect.width).toBeCloseTo(UPRIGHT.width, 6);
    expect(back.rect.height).toBeCloseTo(UPRIGHT.height, 6);
  });

  it("goes straight to a chosen orientation, and undoes in one step", () => {
    const { editor, sourceId, byId } = setup();
    act(() => { editor().rotateFields([sourceId], 270); });
    expect(byId(sourceId)!.rotation).toBe(270);
    act(() => { editor().undo(); });
    expect(byId(sourceId)!.rotation).toBeUndefined();
    expect(byId(sourceId)!.rect).toEqual(UPRIGHT);
  });

  it("keeps a field people type into upright", () => {
    const { editor, pages, docId } = setup();
    let text: FieldDefinition | undefined;
    act(() => {
      text = editor().addField({
        type: "text", documentId: docId, pageId: pages[0]!, rect: { x: 0.1, y: 0.8, width: 0.3, height: 0.036 },
        participantId: "pax_1", label: "Address", required: true, demonstrationOnly: true,
      });
    });
    const before = editor().fields;
    act(() => { editor().rotateFields([text!.id]); });
    expect(editor().fields).toBe(before);
  });
});

describe("the same field on other pages", () => {
  it("places linked copies at the same spot on every page, in one undo step", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().rotateFields([sourceId]); });
    let result: ReturnType<ReturnType<typeof editor>["placeOnPages"]> | undefined;
    act(() => { result = editor().placeOnPages([sourceId], pages); });

    expect(result).toEqual({ added: 3, removed: 0 });
    const all = signatures();
    expect(all.map(f => f.pageId).sort()).toEqual([...pages].sort());
    const group = all[0]!.copyGroup;
    expect(group).toMatch(/^cg_[a-z0-9]+$/);
    for (const copy of all) {
      expect(copy.copyGroup).toBe(group);
      expect(copy.rect).toEqual(all[0]!.rect);
      expect(copy.rotation).toBe(90);
      expect(copy.participantId).toBe("pax_1");
    }
    expect(new Set(all.map(f => f.id)).size).toBe(4);

    act(() => { editor().undo(); });
    expect(signatures()).toHaveLength(1);
  });

  it("every page except the last leaves the last page alone", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().placeOnPages([sourceId], pages.slice(0, -1)); });
    expect(signatures().map(f => f.pageId)).not.toContain(pages[3]);
    expect(signatures()).toHaveLength(3);
  });

  it("moving, resizing, turning or reassigning one copy changes them all", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().placeOnPages([sourceId], pages); });
    const onPage3 = signatures().find(f => f.pageId === pages[2])!;

    act(() => { editor().moveField(onPage3.id, { ...onPage3.rect, x: 0.05, y: 0.6 }); });
    for (const f of signatures()) expect([f.rect.x, f.rect.y]).toEqual([0.05, 0.6]);

    act(() => { editor().resizeField(onPage3.id, "e", 0.05, 0); });
    const width = signatures()[0]!.rect.width;
    for (const f of signatures()) expect(f.rect.width).toBe(width);

    act(() => { editor().rotateFields([onPage3.id]); });
    for (const f of signatures()) expect(f.rotation).toBe(90);

    act(() => { editor().updateField(onPage3.id, { participantId: null, label: "Witness" }); });
    for (const f of signatures()) {
      expect(f.participantId).toBeNull();
      expect(f.label).toBe("Witness");
    }
    // Each copy keeps its own page.
    expect(signatures().map(f => f.pageId).sort()).toEqual([...pages].sort());
  });

  it("a sender's note says the same on every page it is placed on", () => {
    const { editor, pages, docId } = setup();
    let note: FieldDefinition | undefined;
    act(() => {
      note = editor().addField({
        type: "sender-text", documentId: docId, pageId: pages[0]!,
        rect: { x: 0.1, y: 0.05, width: 0.6, height: 0.05 },
        participantId: null, label: "Sender Note", required: false, demonstrationOnly: true,
      });
    });
    act(() => { editor().placeOnPages([note!.id], pages); });
    const notes = () => editor().fields.filter(f => f.type === "sender-text");
    expect(notes()).toHaveLength(4);

    const onPage4 = notes().find(f => f.pageId === pages[3])!;
    act(() => { editor().updateField(onPage4.id, { senderText: "Confidential: initial every page." }); });
    for (const f of notes()) expect(f.senderText).toBe("Confidential: initial every page.");
  });

  it("Delete takes this page's copy only; with copies it takes them all", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().placeOnPages([sourceId], pages); });
    const onPage2 = signatures().find(f => f.pageId === pages[1])!;

    act(() => { editor().deleteFields([onPage2.id]); });
    expect(signatures()).toHaveLength(3);
    expect(new Set(signatures().map(f => f.copyGroup)).size).toBe(1);

    act(() => { editor().deleteFields([sourceId], { withCopies: true }); });
    expect(signatures()).toHaveLength(0);

    act(() => { editor().undo(); });
    expect(signatures()).toHaveLength(3);
  });

  it("the last copy left is a plain field again", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().placeOnPages([sourceId], pages.slice(0, 2)); });
    const copy = signatures().find(f => f.id !== sourceId)!;
    act(() => { editor().deleteFields([copy.id]); });
    expect(signatures()).toHaveLength(1);
    expect(signatures()[0]!.copyGroup).toBeNull();
  });

  it("an unlinked copy moves on its own; the others stay linked", () => {
    const { editor, pages, sourceId, signatures, byId } = setup();
    act(() => { editor().placeOnPages([sourceId], pages); });
    const freed = signatures().find(f => f.pageId === pages[3])!;
    act(() => { editor().unlinkCopies([freed.id]); });
    expect(byId(freed.id)!.copyGroup).toBeNull();

    act(() => { editor().moveField(sourceId, { ...byId(sourceId)!.rect, y: 0.1 }); });
    expect(byId(freed.id)!.rect.y).toBe(UPRIGHT.y);
    expect(signatures().filter(f => f.rect.y === 0.1)).toHaveLength(3);
  });

  it("Unlink all fields makes every copy independent, in one undo step", () => {
    const { editor, pages, sourceId, signatures, byId } = setup();
    act(() => { editor().placeOnPages([sourceId], pages); });
    const onPage3 = signatures().find(f => f.pageId === pages[2])!;
    act(() => { editor().unlinkAllCopies([onPage3.id]); });
    expect(signatures()).toHaveLength(4);
    expect(signatures().every(f => f.copyGroup === null)).toBe(true);

    // Turning or moving one now changes that one only.
    act(() => { editor().rotateFields([sourceId]); });
    act(() => { editor().moveField(onPage3.id, { ...byId(onPage3.id)!.rect, y: 0.1 }); });
    expect(signatures().filter(f => f.rotation === 90).map(f => f.id)).toEqual([sourceId]);
    expect(signatures().filter(f => f.rect.y === 0.1).map(f => f.id)).toEqual([onPage3.id]);

    // Undo the move and the turn, then the unlink: linked again.
    act(() => { editor().undo(); });
    act(() => { editor().undo(); });
    act(() => { editor().undo(); });
    const groups = new Set(signatures().map(f => f.copyGroup));
    expect(groups.size).toBe(1);
    expect([...groups][0]).toEqual(expect.any(String));
  });

  it("Unlink all fields on a field with no copies changes nothing", () => {
    const { editor, sourceId, signatures } = setup();
    const before = editor().fields;
    act(() => { editor().unlinkAllCopies([sourceId]); });
    expect(editor().fields).toBe(before);
    expect(editor().canUndo).toBe(true); // only the add, not an empty unlink step
    act(() => { editor().undo(); });
    expect(signatures()).toHaveLength(0);
  });

  it("taking pages out of the choice removes those copies, never the field itself", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().placeOnPages([sourceId], pages); });
    const onPage2 = signatures().find(f => f.pageId === pages[1])!;
    let result: { added: number; removed: number } | undefined;
    // Acting on the page-2 copy with only page 1 chosen: page 2 keeps it.
    act(() => { result = editor().placeOnPages([onPage2.id], [pages[0]!]); });
    expect(result).toEqual({ added: 0, removed: 2 });
    expect(signatures().map(f => f.pageId).sort()).toEqual([pages[0], pages[1]].sort());
  });

  it("a duplicate or a pasted copy is a new field, not another linked copy", () => {
    const { editor, pages, sourceId, signatures } = setup();
    act(() => { editor().placeOnPages([sourceId], pages); });
    let dup: FieldDefinition | null = null;
    act(() => { dup = editor().duplicateField(sourceId); });
    expect(dup!.copyGroup).toBeNull();

    act(() => { editor().selectFields([sourceId]); });
    act(() => { editor().copySelected(); });
    act(() => { editor().paste(); });
    const pasted = signatures().filter(f => f.copyGroup === null);
    expect(pasted).toHaveLength(2);
  });

  it("refuses, changing nothing, when a document would pass 500 fields", () => {
    const { editor, pages, docId } = setup();
    act(() => {
      editor().addFields(Array.from({ length: 129 }, (_, i) => ({
        type: "initials" as const, documentId: docId, pageId: pages[0]!,
        rect: { x: 0.1, y: (i % 50) / 60, width: 0.118, height: 0.047 },
        participantId: "pax_1", label: `Initials ${String(i)}`, required: true, demonstrationOnly: true,
      })));
    });
    const ids = editor().fields.map(f => f.id);
    expect(ids).toHaveLength(130);
    let result: { added: number; removed: number; error?: string } | undefined;
    act(() => { result = editor().placeOnPages(ids, pages); });
    expect(result?.added).toBe(0);
    expect(result?.error).toMatch(/would have 520 fields\. One document can hold up to 500\./);
    expect(editor().fields).toHaveLength(130);
  });
});
