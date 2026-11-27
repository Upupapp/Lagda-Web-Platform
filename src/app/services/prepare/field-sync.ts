// Translates between the field-placement editor's FieldDefinition and the
// backend's PreparationField. Both use identically-normalized 0–1 rects, so
// coordinates pass through untouched — the only real work here is the field
// TYPE boundary: the editor supports 13 types, the backend only 9 (see
// BackendFieldType in real/preparation.service.ts). A field of an
// unsupported type is never sent to the backend and never silently dropped
// either — see isBackendFieldType() and its callers in FieldsPage.tsx.

import type { FieldDefinition, FieldType } from "../../models/field-editor";
import { mayRotateFieldType, rotationOf } from "../../models/field-editor";
import { editorPageId } from "../../data/mock/field-editor";
import type { BackendFieldType, BackendPreparationField, BackendPreparationFieldInput } from "../real/preparation.service";

const BACKEND_FIELD_TYPES = new Set<FieldType>([
  "signature", "initials", "date-signed", "text",
  "checkbox", "full-name", "email", "title", "company", "signature-block",
  // Server-stamped outcome blocks (backend fills them at completion).
  "review-block", "approval-block",
]);

export function isBackendFieldType(type: FieldType): type is BackendFieldType {
  return BACKEND_FIELD_TYPES.has(type);
}

/**
 * The palette's field-type groups, with the types the server can't store
 * removed on the live system (and any group left empty dropped). A type that
 * can be placed but never sent is a trap no fix can resolve, so it isn't
 * offered at all. The demo keeps every type.
 */
export function placeableFieldTypeGroups<G extends { readonly types: readonly FieldType[] }>(
  groups: readonly G[],
  realBackend: boolean,
): G[] {
  if (!realBackend) return [...groups];
  return groups
    .map(group => ({ ...group, types: group.types.filter(isBackendFieldType) }))
    .filter(group => group.types.length > 0);
}

/**
 * Real recipient id required — a field assigned to a not-yet-persisted
 * local participant id cannot be saved to the backend (it would reference a
 * recipient the backend has never heard of); the caller filters those out
 * before calling this (see FieldsPage.tsx's saveToBackend()).
 *
 * `pageNumberOf` resolves the editor's opaque EditorPageId to the backend's
 * plain 1-based page number — sourced from the actual EditorPage records
 * the caller already has (each already carries its own `pageNumber`),
 * rather than this module guessing at the id's string shape.
 */
export function toBackendFieldInput(
  field: FieldDefinition,
  pageNumberOf: (pageId: string) => number | null,
): BackendPreparationFieldInput | null {
  const pageNumber = pageNumberOf(field.pageId);
  if (pageNumber === null) return null;
  return {
    ...(field.id.startsWith("bf_") ? { fieldId: field.id.slice(3) } : {}),
    type: field.type as BackendFieldType,
    pageNumber,
    rect: { x: field.rect.x, y: field.rect.y, width: field.rect.width, height: field.rect.height },
    required: field.required,
    label: field.label,
    layer: field.layer,
    // EXACTLY ONE. A static value means nobody signs this field — sending
    // both is refused by the backend's completeness CHECK (062), and sending
    // neither leaves a field no one can fill.
    ...(field.staticValue !== undefined && field.staticValue !== null
      ? { staticValue: field.staticValue, recipientId: null }
      : { recipientId: field.participantId }),
    // 135. Only when it says something: absent is upright and unlinked, and
    // a type someone types into is never sent turned (the server refuses it).
    ...(rotationOf(field) !== 0 && mayRotateFieldType(field.type) ? { rotation: rotationOf(field) } : {}),
    ...(field.copyGroup ? { copyGroup: field.copyGroup } : {}),
  };
}

/**
 * Page ids for a document's saved fields, from the page count the server
 * returns WITH them. The editor's own page list is only a guess (from the
 * file's size) until the PDF is read, so a field past the guessed last page
 * used to be dropped on load: Review counted "0 fields" and refused to send.
 * Without a usable count, the editor's list is all there is.
 */
export function pageIdsForSavedFields(
  documentId: string,
  editorPages: readonly { id: string; pageNumber: number }[],
  serverPageCount: number,
): (pageNumber: number) => string | null {
  if (!Number.isInteger(serverPageCount) || serverPageCount < 1) {
    return (n) => editorPages.find((p) => p.pageNumber === n)?.id ?? null;
  }
  return (n) => (Number.isInteger(n) && n >= 1 && n <= serverPageCount ? editorPageId(documentId, n) : null);
}

/** Reverse direction — used when loading real fields into the editor for a
 *  specific document/page set. `fieldId` is prefixed with "bf_" (backend
 *  field) so it can never collide with the editor's own locally-generated
 *  ids and is recognizable as already-real on the next save. */
export function fromBackendField(
  field: BackendPreparationField,
  documentId: string,
  pageIdForNumber: (pageNumber: number) => string | null,
): FieldDefinition | null {
  const pageId = pageIdForNumber(field.pageNumber);
  if (!pageId) return null;
  return {
    id: `bf_${field.fieldId}`,
    type: field.type,
    documentId,
    pageId,
    rect: { x: field.rect.x, y: field.rect.y, width: field.rect.width, height: field.rect.height },
    participantId: field.recipientId,
    staticValue: field.staticValue,
    label: field.label,
    required: field.required,
    layer: field.layer,
    // 135. Kept off an upright, unlinked field, so it reads exactly as it did
    // before the server knew either.
    ...(field.rotation === 90 || field.rotation === 270 ? { rotation: field.rotation } : {}),
    ...(field.copyGroup ? { copyGroup: field.copyGroup } : {}),
    demonstrationOnly: false,
  };
}
