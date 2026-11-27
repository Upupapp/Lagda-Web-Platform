// 135: a turned, linked field goes to the server and comes back the same.

import { describe, it, expect } from "vitest";
import { fromBackendField, toBackendFieldInput } from "../field-sync";
import type { FieldDefinition } from "../../../models/field-editor";
import type { BackendPreparationField } from "../../real/preparation.service";

const PAGE_NUMBER = (pageId: string) => Number(pageId.replace("page_", ""));
const PAGE_ID = (n: number) => `page_${String(n)}`;

function field(extra: Partial<FieldDefinition> = {}): FieldDefinition {
  return {
    id: "local_1", type: "signature", documentId: "doc_1", pageId: "page_2",
    rect: { x: 0.02, y: 0.3, width: 0.06, height: 0.3 },
    participantId: "rcp_1", label: "Signature", required: true, layer: 1,
    demonstrationOnly: true,
    ...extra,
  };
}

function saved(extra: Partial<BackendPreparationField> = {}): BackendPreparationField {
  return {
    fieldId: "fld_1", type: "signature", pageNumber: 2,
    rect: { x: 0.02, y: 0.3, width: 0.06, height: 0.3 },
    required: true, label: "Signature", layer: 1, recipientId: "rcp_1", staticValue: null,
    ...extra,
  };
}

describe("saving a turned, linked field", () => {
  it("sends which way it reads and the copy group it belongs to", () => {
    const input = toBackendFieldInput(field({ rotation: 90, copyGroup: "cg_abc" }), PAGE_NUMBER);
    expect(input).toMatchObject({ rotation: 90, copyGroup: "cg_abc", pageNumber: 2 });
  });

  it("sends nothing new for an upright field on its own, so older payloads are unchanged", () => {
    const input = toBackendFieldInput(field(), PAGE_NUMBER)!;
    expect("rotation" in input).toBe(false);
    expect("copyGroup" in input).toBe(false);
    expect(toBackendFieldInput(field({ copyGroup: null }), PAGE_NUMBER)).not.toHaveProperty("copyGroup");
  });

  it("never sends a typed field turned, which the server would refuse", () => {
    const input = toBackendFieldInput(field({ type: "text", rotation: 270 }), PAGE_NUMBER)!;
    expect("rotation" in input).toBe(false);
  });
});

describe("loading a turned, linked field", () => {
  it("keeps its orientation and copy group", () => {
    const loaded = fromBackendField(saved({ rotation: 270, copyGroup: "cg_abc" }), "doc_1", PAGE_ID);
    expect(loaded).toMatchObject({ rotation: 270, copyGroup: "cg_abc", pageId: "page_2", id: "bf_fld_1" });
  });

  it("reads an upright, unlinked field (or an older server's) exactly as before", () => {
    for (const extra of [{}, { rotation: 0 as const, copyGroup: null }]) {
      const loaded = fromBackendField(saved(extra), "doc_1", PAGE_ID)!;
      expect("rotation" in loaded).toBe(false);
      expect("copyGroup" in loaded).toBe(false);
    }
  });

  it("round-trips", () => {
    const loaded = fromBackendField(saved({ rotation: 90, copyGroup: "cg_x" }), "doc_1", PAGE_ID)!;
    expect(toBackendFieldInput(loaded, PAGE_NUMBER)).toMatchObject({
      fieldId: "fld_1", rotation: 90, copyGroup: "cg_x", pageNumber: 2,
    });
  });
});
