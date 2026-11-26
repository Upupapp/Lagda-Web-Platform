// 135: linked copies of a field on other pages — the pure half.

import { describe, it, expect } from "vitest";
import {
  applyPageCoverage, copyGroupMembers, dissolveLoneGroups, fieldCountsByDocument,
  hasLinkedCopies, idsWithCopies, newCopyGroupId, presetPageIds, propagateToCopies,
  unlinkAllCopies, type CopyableField,
} from "../field-copies";

interface F extends CopyableField {
  readonly rect: { x: number; y: number; width: number; height: number };
  readonly label: string;
  readonly rotation?: 0 | 90 | 270;
}

const RECT = { x: 0.02, y: 0.3, width: 0.06, height: 0.3 };

function field(id: string, pageId: string, extra: Partial<F> = {}): F {
  return { id, documentId: "doc_a", pageId, layer: 1, rect: RECT, label: "Signature", ...extra };
}

let seq = 0;
const makeCopy = (source: F, pageId: string, copyGroup: string): F =>
  ({ ...source, id: `copy_${String(++seq)}`, pageId, copyGroup });

describe("Unlink all fields", () => {
  const fields = [
    field("a1", "p1", { copyGroup: "g" }),
    field("a2", "p2", { copyGroup: "g" }),
    field("a3", "p3", { copyGroup: "g" }),
    field("b1", "p1", { copyGroup: "h" }),
    field("b2", "p2", { copyGroup: "h" }),
    // The same group id in another document is another group.
    { ...field("c1", "p1", { copyGroup: "g" }), documentId: "doc_b" },
    { ...field("c2", "p2", { copyGroup: "g" }), documentId: "doc_b" },
    field("solo", "p1"),
  ];

  it("frees every copy of the given field, and only its group", () => {
    const out = unlinkAllCopies(fields, [fields[1]!]);
    const group = (id: string) => out.find(f => f.id === id)!.copyGroup;
    expect(["a1", "a2", "a3"].map(group)).toEqual([null, null, null]);
    expect(["b1", "b2"].map(group)).toEqual(["h", "h"]);
    expect(["c1", "c2"].map(group)).toEqual(["g", "g"]);
    expect(group("solo")).toBeUndefined();
  });

  it("frees several groups at once and leaves positions, pages and order alone", () => {
    const out = unlinkAllCopies(fields, [fields[0]!, fields[3]!]);
    expect(out.map(f => f.id)).toEqual(fields.map(f => f.id));
    expect(out.filter(f => f.documentId === "doc_a" && f.copyGroup !== null && f.copyGroup !== undefined)).toEqual([]);
    expect(out.map(f => [f.pageId, f.rect])).toEqual(fields.map(f => [f.pageId, f.rect]));
  });

  it("changes nothing for a field with no copies", () => {
    expect(unlinkAllCopies(fields, [fields[7]!])).toEqual(fields);
  });
});

describe("copy-group ids", () => {
  it("are what the server accepts: letters, digits, _ and -, at most 64", () => {
    for (let i = 0; i < 50; i += 1) {
      const id = newCopyGroupId();
      expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(id.length).toBeLessThanOrEqual(64);
    }
    expect(newCopyGroupId()).not.toBe(newCopyGroupId());
  });
});

describe("a field's copy group", () => {
  const fields = [
    field("a1", "p1", { copyGroup: "g" }),
    field("a2", "p2", { copyGroup: "g" }),
    field("b1", "p1"),
    // Same group id, another document: not the same group.
    { ...field("c1", "p1", { copyGroup: "g" }), documentId: "doc_b" },
  ];

  it("is every member in the same document, or just the field", () => {
    expect(copyGroupMembers(fields, fields[0]!).map(f => f.id)).toEqual(["a1", "a2"]);
    expect(copyGroupMembers(fields, fields[2]!).map(f => f.id)).toEqual(["b1"]);
    expect(copyGroupMembers(fields, fields[3]!).map(f => f.id)).toEqual(["c1"]);
    expect(hasLinkedCopies(fields, fields[0]!)).toBe(true);
    expect(hasLinkedCopies(fields, fields[3]!)).toBe(false);
  });

  it("is what a delete with copies takes", () => {
    expect(idsWithCopies(fields, ["a2"]).sort()).toEqual(["a1", "a2"]);
    expect(idsWithCopies(fields, ["b1", "missing"])).toEqual(["b1"]);
  });

  it("dissolves when only one member is left", () => {
    const left = dissolveLoneGroups(fields.filter(f => f.id !== "a2"));
    expect(left.find(f => f.id === "a1")?.copyGroup).toBeNull();
    expect(left.find(f => f.id === "c1")?.copyGroup).toBeNull();
  });
});

describe("carrying a change onto the copies", () => {
  it("copies the shared settings, and never the id, page or z-order", () => {
    const fields = [
      field("a1", "p1", { copyGroup: "g", layer: 3 }),
      field("a2", "p2", { copyGroup: "g", layer: 7 }),
      field("b1", "p3"),
    ];
    const moved: F = { ...fields[0]!, rect: { ...RECT, y: 0.5 }, rotation: 90, label: "Margin" };
    const result = propagateToCopies(
      fields.map(f => (f.id === "a1" ? moved : f)), [moved], ["rect", "rotation", "label"]);
    const copy = result.find(f => f.id === "a2")!;
    expect(copy.rect.y).toBe(0.5);
    expect(copy.rotation).toBe(90);
    expect(copy.label).toBe("Margin");
    expect(copy.pageId).toBe("p2");
    expect(copy.layer).toBe(7);
    expect(result.find(f => f.id === "b1")).toBe(fields[2]);
  });

  it("drops an optional setting from the copies when the field no longer has it", () => {
    const fields = [
      field("a1", "p1", { copyGroup: "g", rotation: 90 }),
      field("a2", "p2", { copyGroup: "g", rotation: 90 }),
    ];
    const { rotation: _gone, ...rest } = fields[0]!;
    const upright: F = rest;
    const result = propagateToCopies<F>([upright, fields[1]!], [upright], ["rotation"]);
    expect("rotation" in result[1]!).toBe(false);
  });
});

describe("placing a field on pages", () => {
  it("adds a linked copy on every chosen page, at the same spot, on top of what is there", () => {
    const fields = [field("a1", "p1"), field("x", "p3", { layer: 5 })];
    const result = applyPageCoverage(fields, ["a1"], new Set(["p1", "p2", "p3"]), makeCopy, () => "g_new");
    expect(result.added).toBe(2);
    expect(result.removed).toBe(0);
    const group = result.fields.filter(f => f.copyGroup === "g_new");
    expect(group.map(f => f.pageId).sort()).toEqual(["p1", "p2", "p3"]);
    for (const member of group) expect(member.rect).toEqual(RECT);
    expect(group.find(f => f.pageId === "p3")?.layer).toBe(6);
    expect(result.addedIds).toHaveLength(2);
  });

  it("changes nothing when the pages are already covered", () => {
    const fields = [field("a1", "p1", { copyGroup: "g" }), field("a2", "p2", { copyGroup: "g" })];
    const result = applyPageCoverage(fields, ["a1"], new Set(["p1", "p2"]), makeCopy);
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
    expect(result.fields).toEqual(fields);
  });

  it("removes copies from pages left out, but never the field itself", () => {
    const fields = [
      field("a1", "p1", { copyGroup: "g" }),
      field("a2", "p2", { copyGroup: "g" }),
      field("a3", "p3", { copyGroup: "g" }),
    ];
    // a2 is the field acted on, and its page is not in the choice.
    const result = applyPageCoverage(fields, ["a2"], new Set(["p1"]), makeCopy);
    expect(result.removed).toBe(1);
    expect(result.fields.map(f => f.id).sort()).toEqual(["a1", "a2"]);
  });

  it("leaves a plain field when only it is left", () => {
    const fields = [field("a1", "p1", { copyGroup: "g" }), field("a2", "p2", { copyGroup: "g" })];
    const result = applyPageCoverage(fields, ["a1"], new Set(["p1"]), makeCopy);
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0]!.copyGroup).toBeNull();
  });

  it("counts fields per document, for the limit", () => {
    const counts = fieldCountsByDocument([field("a", "p1"), field("b", "p2"), { ...field("c", "p1"), documentId: "doc_b" }]);
    expect(counts.get("doc_a")).toBe(2);
    expect(counts.get("doc_b")).toBe(1);
  });

  it("offers every page, or every page except the last", () => {
    expect(presetPageIds(["p1", "p2", "p3"], "all")).toEqual(["p1", "p2", "p3"]);
    expect(presetPageIds(["p1", "p2", "p3"], "all-but-last")).toEqual(["p1", "p2"]);
    expect(presetPageIds([], "all-but-last")).toEqual([]);
  });
});
