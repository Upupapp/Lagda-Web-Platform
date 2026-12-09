// Shared browser-File → PrepFile classification.
// PRIVACY / SECURITY:
//   • browser File objects are NEVER passed to domain state.
//   • only metadata (name, size, type) is stored in PrepFile.
//   • no file contents are read, buffered, or hashed here. The live build
//     uploads the File itself (UploadStep.tsx); this module only classifies.
//
// Extracted from the authenticated Documents step (UploadStep.tsx) so the
// public pre-auth intake uses the exact same validation rules rather than a
// second, potentially-drifting copy.

import type { PrepFile, PrepFileState } from "../../models/prepare";

/** The most one file may weigh, on both builds. */
export const DEMO_SIZE_LIMIT_BYTES = 20 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
export const ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx"];
export const MAX_FILES_PER_TRANSACTION = 10;
/** The server's own page limit for one document (`UPLOAD_MAX_PAGES`). */
export const MAX_PAGES_PER_DOCUMENT = 500;

// ── What one request may hold ──────────────────────────────────────────────
//
// The live site sends ONE PDF per request. The server takes PDF only, and a
// signing request is built for exactly one document: a second one used to be
// accepted here and then blocked at Review (send-readiness), so the sender
// found out on the last step. The demonstration build, which never uploads,
// keeps its wider rules.

export interface IntakeRules {
  /** The `accept` attribute of a file input. */
  readonly accept: string;
  readonly extensions: readonly string[];
  readonly mimeTypes: ReadonlySet<string>;
  /** The most documents one request may hold. */
  readonly maxFiles: number;
}

export const DEMO_INTAKE: IntakeRules = {
  accept: ".pdf,.doc,.docx",
  extensions: ALLOWED_EXTENSIONS,
  mimeTypes: ALLOWED_MIME_TYPES,
  maxFiles: MAX_FILES_PER_TRANSACTION,
};

export const LIVE_INTAKE: IntakeRules = {
  accept: ".pdf,application/pdf",
  extensions: [".pdf"],
  mimeTypes: new Set(["application/pdf"]),
  maxFiles: 1,
};

export function humanFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileStateLabel(s: PrepFileState): { text: string; color: string } {
  switch (s) {
    case "ready":
      return { text: "Ready", color: "#2E7D32" };
    case "unsupported-type":
      return { text: "Unsupported type — PDF, DOC, or DOCX only", color: "#8A6A16" };
    case "empty-file":
      return { text: "Empty file — cannot be used", color: "#8A6A16" };
    case "demonstration-size-limit":
      return { text: "Too large: over 20 MB", color: "#C9960C" };
    case "duplicate":
      return { text: "Duplicate filename", color: "#C9960C" };
    case "unavailable":
      return { text: "File unavailable", color: "#8A6A16" };
    case "removed":
      return { text: "Removed", color: "#8A9BAE" };
    default:
      return { text: s, color: "#8A9BAE" };
  }
}

export function classifyFile(
  file: File,
  existingNames: Set<string>,
  rules: IntakeRules = DEMO_INTAKE,
): PrepFileState {
  if (file.size === 0) return "empty-file";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byMime = rules.mimeTypes.has(file.type);
  const byExt = rules.extensions.includes(`.${ext}`);
  if (!byMime && !byExt) return "unsupported-type";
  if (file.size > DEMO_SIZE_LIMIT_BYTES) return "demonstration-size-limit";
  if (existingNames.has(file.name)) return "duplicate";
  return "ready";
}

export function generatePrepFileId(): string {
  return `pf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface ClassifiedFile {
  prepFile: PrepFile;
  /** The actual browser File this entry was classified from. Callers that
   *  need to upload real bytes (see UploadStep.tsx + file-registry.ts) keep
   *  this; callers that only need metadata (the public pre-auth modal's
   *  persisted state) simply don't retain it. */
  file: File;
}

/**
 * Classifies a FileList/File[] into PrepFile metadata against an existing
 * selection, exactly as the authenticated Documents step does, and pairs
 * each result with the actual File it came from — the raw File is never
 * itself persisted anywhere; it's the caller's choice whether to hold it in
 * memory (see file-registry.ts) or discard it.
 */
export function classifyFilesWithRefs(
  files: File[],
  existing: PrepFile[],
  rules: IntakeRules = DEMO_INTAKE,
): ClassifiedFile[] {
  const currentNames = new Set(existing.map((f) => f.fileName));
  const out: ClassifiedFile[] = [];

  files.forEach((file) => {
    if (existing.length + out.length >= rules.maxFiles) return;
    const state = classifyFile(file, currentNames, rules);
    currentNames.add(file.name);
    out.push({ file, prepFile: toPrepFile(file, state, existing.length + out.length) });
  });

  return out;
}

function toPrepFile(file: File, state: PrepFileState, order: number): PrepFile {
  return {
    id: generatePrepFileId(),
    fileName: file.name,
    fileSizeBytes: file.size,
    mimeType: file.type || "application/octet-stream",
    fileState: state,
    order,
    demoPageCount:
      file.type === "application/pdf"
        ? Math.max(1, Math.floor(file.size / 40000))
        : undefined,
  };
}

// ── The live intake: refuse at once ────────────────────────────────────────

/** A file the live site did not add, and why. */
export interface RefusedFile {
  readonly name: string;
  /** Why it cannot be used, or `over-limit`: the request already has its document. */
  readonly reason: Exclude<PrepFileState, "ready" | "unavailable" | "removed"> | "over-limit";
}

export interface Admission {
  /** The files to add, in the order given. */
  readonly admitted: ClassifiedFile[];
  readonly refused: RefusedFile[];
}

/**
 * The live site's intake. Only a file that can be sent is added, and no more
 * than the request may hold; every other file is refused with its reason, so
 * the page says so at once instead of listing a file that can never go.
 */
export function admitFiles(
  files: readonly File[],
  existing: readonly PrepFile[],
  rules: IntakeRules = LIVE_INTAKE,
): Admission {
  const currentNames = new Set(existing.map((f) => f.fileName));
  const admitted: ClassifiedFile[] = [];
  const refused: RefusedFile[] = [];

  for (const file of files) {
    const state = classifyFile(file, currentNames, rules);
    if (state === "unavailable" || state === "removed") continue; // never produced by classifyFile
    if (state !== "ready") {
      refused.push({ name: file.name, reason: state });
      continue;
    }
    if (existing.length + admitted.length >= rules.maxFiles) {
      refused.push({ name: file.name, reason: "over-limit" });
      continue;
    }
    currentNames.add(file.name);
    admitted.push({ file, prepFile: toPrepFile(file, state, existing.length + admitted.length) });
  }

  return { admitted, refused };
}

const quoted = (name: string): string => `“${name}”`;

/**
 * What the page says about refused files: one line per file that cannot be
 * used, and one line for every file left out because the request already has
 * its document. Worded for the live rules (one PDF).
 */
export function refusalLines(refused: readonly RefusedFile[]): string[] {
  const lines: string[] = [];
  const extra: string[] = [];
  for (const r of refused) {
    switch (r.reason) {
      case "unsupported-type":
        lines.push(`${quoted(r.name)} is not a PDF. Save it as a PDF, then add it.`);
        break;
      case "demonstration-size-limit":
        lines.push(`${quoted(r.name)} is larger than 20 MB.`);
        break;
      case "empty-file":
        lines.push(`${quoted(r.name)} is empty.`);
        break;
      case "duplicate":
        lines.push(`${quoted(r.name)} is already added.`);
        break;
      case "over-limit":
        extra.push(r.name);
        break;
    }
  }
  if (extra.length === 1) {
    lines.push(`${quoted(extra[0]!)} was not added: one document per request.`);
  } else if (extra.length > 1 && extra.length <= 3) {
    const names = extra.map(quoted);
    lines.push(`${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!} were not added: one document per request.`);
  } else if (extra.length > 3) {
    lines.push(`${String(extra.length)} files were not added: one document per request.`);
  }
  return lines;
}

/**
 * The line under a file the server refused. The page limit is said with its
 * number, which the server's own message leaves out; everything else is the
 * server's message as sent.
 */
export function uploadFailureMessage(code: string | undefined, message: string): string {
  if (code === "TOO_MANY_PAGES") {
    return `This PDF has more than ${String(MAX_PAGES_PER_DOCUMENT)} pages, the most one document can have.`;
  }
  return message;
}

/**
 * Classifies a FileList/File[] into PrepFile metadata only — the browser
 * File objects themselves are read synchronously for metadata and are never
 * returned or retained by this function. Callers that also need the actual
 * File (to upload it) should use classifyFilesWithRefs instead.
 */
export function classifyFiles(files: File[], existing: PrepFile[], rules: IntakeRules = DEMO_INTAKE): PrepFile[] {
  return classifyFilesWithRefs(files, existing, rules).map((c) => c.prepFile);
}
