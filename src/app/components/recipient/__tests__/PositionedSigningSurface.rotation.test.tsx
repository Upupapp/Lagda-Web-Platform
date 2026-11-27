// 135: a field the sender turned on its side is drawn on its side for the
// signer, the way the sealed page will draw it.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { CeremonyField } from "../../../services/real/signing-access.service";

const page = {
  getViewport: ({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale }),
  render: () => ({ promise: Promise.resolve(), cancel: () => undefined }),
};
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: () => ({
    promise: Promise.resolve({ numPages: 1, getPage: () => Promise.resolve(page), destroy: () => Promise.resolve() }),
  }),
}));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "worker.js" }));

import { PositionedSigningSurface } from "../PositionedSigningSurface";

/** Up the left margin: tall and narrow on the page. */
function marginField(extra: Partial<CeremonyField> = {}): CeremonyField {
  return {
    fieldId: "f_margin", type: "signature", pageNumber: 1,
    x: 0.02, y: 0.3, width: 0.06, height: 0.3, required: true,
    label: "Margin signature", layer: 0,
    valueAuthority: "RECIPIENT_SUPPLIED", valueKind: "representation", maxLength: null,
    ...extra,
  };
}

const loadBlob = () => Promise.resolve({
  type: "application/pdf",
  arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
} as unknown as Blob);

function show(fields: CeremonyField[]) {
  render(
    <PositionedSigningSurface
      loadBlob={loadBlob}
      fields={fields}
      signerName="Maria Santos"
      signature={null}
      initials={null}
      textValues={{}}
      onSignature={vi.fn()}
      onInitials={vi.fn()}
      onTextValue={vi.fn()}
    />,
  );
}

beforeEach(() => {
  // 595px shown for a 595 × 842 page: one px per point.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 595 });
});

function faceOf(element: HTMLElement): HTMLElement | null {
  return element.closest<HTMLElement>("[data-turned-face]");
}

describe("a turned field on the signer's page", () => {
  it("lays a signature up the margin on its side, reading bottom to top", async () => {
    show([marginField({ rotation: 90 })]);
    const button = await screen.findByRole("button", { name: /Add your signature — Margin signature/ });
    const face = faceOf(button)!;
    expect(face.getAttribute("data-turned-face")).toBe("90");
    expect(face.style.transform).toBe("translate(-50%, -50%) rotate(-90deg)");
    // The face is the field as it reads: as wide as the box is tall.
    expect(parseFloat(face.style.width)).toBeCloseTo(0.3 * 842, 3);
    expect(parseFloat(face.style.height)).toBeCloseTo(0.06 * 595, 3);
  });

  it("turns the other way for a field reading top to bottom", async () => {
    show([marginField({ rotation: 270 })]);
    const face = faceOf(await screen.findByRole("button", { name: /Add your signature/ }))!;
    expect(face.style.transform).toBe("translate(-50%, -50%) rotate(90deg)");
  });

  it("draws an upright field exactly as before, with nothing turned", async () => {
    show([marginField({ x: 0.1, y: 0.7, width: 0.3, height: 0.06 })]);
    const button = await screen.findByRole("button", { name: /Add your signature/ });
    expect(faceOf(button)).toBeNull();
  });

  it("turns a signature over name's rule and printed name with the mark", async () => {
    show([marginField({ type: "signature-block", width: 0.07, height: 0.34, rotation: 90 })]);
    const name = await screen.findByText("Maria Santos");
    expect(faceOf(name)?.getAttribute("data-turned-face")).toBe("90");
  });

  it("turns a reviewer's stamp box too", async () => {
    show([marginField({
      fieldId: "f_review", type: "review-block", label: "Reviewed",
      valueAuthority: "SERVER_DERIVED", rotation: 270,
    })]);
    await screen.findByRole("note", { name: /Reviewed: Filled in when you complete/ });
    expect(faceOf(screen.getByText("Filled in when you complete"))?.getAttribute("data-turned-face")).toBe("270");
  });
});
