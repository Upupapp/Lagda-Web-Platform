// The Documents step's intake rules: one PDF per request on the live site,
// the wider demonstration rules elsewhere.

import { describe, it, expect } from "vitest";
import {
  admitFiles, classifyFilesWithRefs, fileStateLabel, refusalLines, uploadFailureMessage,
  DEMO_INTAKE, LIVE_INTAKE, type RefusedFile,
} from "../file-intake";
import type { PrepFile } from "../../../models/prepare";

const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A file of the given name and type; `size` overrides its byte count. */
function file(name: string, type: string, size?: number): File {
  const f = new File(["%PDF-1.7 test"], name, { type });
  if (size !== undefined) Object.defineProperty(f, "size", { value: size });
  return f;
}

const EXISTING: PrepFile = {
  id: "pf_1", fileName: "contract.pdf", fileSizeBytes: 1000, mimeType: PDF, fileState: "ready", order: 0,
};

describe("the live intake: one PDF per request", () => {
  it("adds one PDF", () => {
    const { admitted, refused } = admitFiles([file("contract.pdf", PDF)], [], LIVE_INTAKE);
    expect(admitted.map(a => a.prepFile.fileName)).toEqual(["contract.pdf"]);
    expect(admitted[0]!.prepFile.fileState).toBe("ready");
    expect(refused).toEqual([]);
  });

  it("refuses a Word file at once, with its reason", () => {
    const { admitted, refused } = admitFiles([file("contract.docx", DOCX), file("old.doc", "application/msword")], [], LIVE_INTAKE);
    expect(admitted).toEqual([]);
    expect(refused).toEqual([
      { name: "contract.docx", reason: "unsupported-type" },
      { name: "old.doc", reason: "unsupported-type" },
    ]);
  });

  it("takes the first usable PDF of several and refuses the rest", () => {
    const { admitted, refused } = admitFiles(
      [file("notes.docx", DOCX), file("a.pdf", PDF), file("b.pdf", PDF), file("c.pdf", PDF)], [], LIVE_INTAKE,
    );
    expect(admitted.map(a => a.prepFile.fileName)).toEqual(["a.pdf"]);
    expect(refused).toEqual([
      { name: "notes.docx", reason: "unsupported-type" },
      { name: "b.pdf", reason: "over-limit" },
      { name: "c.pdf", reason: "over-limit" },
    ]);
  });

  it("refuses a second document when the request already has one", () => {
    const { admitted, refused } = admitFiles([file("other.pdf", PDF)], [EXISTING], LIVE_INTAKE);
    expect(admitted).toEqual([]);
    expect(refused).toEqual([{ name: "other.pdf", reason: "over-limit" }]);
  });

  it("refuses a file over 20 MB and an empty one", () => {
    const { admitted, refused } = admitFiles(
      [file("big.pdf", PDF, 20 * 1024 * 1024 + 1), file("empty.pdf", PDF, 0)], [], LIVE_INTAKE,
    );
    expect(admitted).toEqual([]);
    expect(refused).toEqual([
      { name: "big.pdf", reason: "demonstration-size-limit" },
      { name: "empty.pdf", reason: "empty-file" },
    ]);
  });

  it("accepts a PDF by its name when the browser gives no type", () => {
    const { admitted } = admitFiles([file("scan.PDF", "")], [], LIVE_INTAKE);
    expect(admitted).toHaveLength(1);
  });
});

describe("what the page says about refused files", () => {
  it("says why each file could not be used", () => {
    const refused: RefusedFile[] = [
      { name: "contract.docx", reason: "unsupported-type" },
      { name: "big.pdf", reason: "demonstration-size-limit" },
      { name: "empty.pdf", reason: "empty-file" },
      { name: "contract.pdf", reason: "duplicate" },
    ];
    expect(refusalLines(refused)).toEqual([
      "“contract.docx” is not a PDF. Save it as a PDF, then add it.",
      "“big.pdf” is larger than 20 MB.",
      "“empty.pdf” is empty.",
      "“contract.pdf” is already added.",
    ]);
  });

  it("puts every file left out by the one-document rule on one line", () => {
    const extra = (names: string[]): RefusedFile[] => names.map(name => ({ name, reason: "over-limit" }));
    expect(refusalLines(extra(["b.pdf"]))).toEqual(["“b.pdf” was not added: one document per request."]);
    expect(refusalLines(extra(["b.pdf", "c.pdf", "d.pdf"]))).toEqual([
      "“b.pdf”, “c.pdf” and “d.pdf” were not added: one document per request.",
    ]);
    expect(refusalLines(extra(["b", "c", "d", "e"]))).toEqual(["4 files were not added: one document per request."]);
    expect(refusalLines([])).toEqual([]);
  });
});

describe("a file the server refused", () => {
  it("names the page limit", () => {
    expect(uploadFailureMessage("TOO_MANY_PAGES", "The document has too many pages."))
      .toBe("This PDF has more than 500 pages, the most one document can have.");
  });

  it("keeps the server's own message otherwise", () => {
    expect(uploadFailureMessage("UNSUPPORTED_FILE_TYPE", "Only PDF documents are supported."))
      .toBe("Only PDF documents are supported.");
    expect(uploadFailureMessage(undefined, "Network down")).toBe("Network down");
  });
});

describe("the demonstration build keeps its rules", () => {
  it("takes PDF, DOC and DOCX, up to ten files", () => {
    const many = Array.from({ length: 12 }, (_, i) => file(`f${String(i)}.docx`, DOCX));
    const out = classifyFilesWithRefs(many, [], DEMO_INTAKE);
    expect(out).toHaveLength(10);
    expect(out.every(c => c.prepFile.fileState === "ready")).toBe(true);
  });

  it("no longer calls the size limit a demonstration", () => {
    expect(fileStateLabel("demonstration-size-limit").text).toBe("Too large: over 20 MB");
  });
});
