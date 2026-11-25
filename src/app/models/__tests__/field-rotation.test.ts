// 135: a field turned on its side — which types may turn, and the box maths.
//
// A rect is always the box ON THE PAGE, normalised per axis: x and width
// against the page's width, y and height against its height. So turning a
// field moves a length from one axis to the other, and on a non-square page
// that length changes as a number while staying the same on paper.

import { describe, it, expect } from "vitest";
import {
  A4_ASPECT_RATIO, FIELD_SIZE_CONSTRAINTS, ROTATION_LABELS,
  clampRect, applyResizeDelta, constraintsFor, mayRotateFieldType,
  nextRotation, quarterTurnRect, rotationOf,
  type FieldType,
} from "../field-editor";

const A4 = A4_ASPECT_RATIO; // 595 / 842
const LETTER = 612 / 792;

describe("which fields may turn", () => {
  it("lets the ones nobody types into turn, and keeps typed ones upright", () => {
    const turnable: FieldType[] = [
      "signature", "initials", "signature-block", "full-name", "email",
      "date-signed", "review-block", "approval-block",
    ];
    const upright: FieldType[] = [
      "text", "multiline-text", "title", "company", "checkbox",
      "radio-group", "acknowledgment", "sender-text",
    ];
    for (const type of turnable) expect(mayRotateFieldType(type), type).toBe(true);
    for (const type of upright) expect(mayRotateFieldType(type), type).toBe(false);
  });

  it("reads anything but a quarter turn as upright", () => {
    expect(rotationOf({})).toBe(0);
    expect(rotationOf({ rotation: 90 })).toBe(90);
    expect(rotationOf({ rotation: 270 })).toBe(270);
    expect(rotationOf({ rotation: 180 as never })).toBe(0);
    expect(rotationOf({ rotation: null })).toBe(0);
  });

  it("turns upright → bottom to top → top to bottom → upright", () => {
    expect(nextRotation(0)).toBe(90);
    expect(nextRotation(90)).toBe(270);
    expect(nextRotation(270)).toBe(0);
    expect(ROTATION_LABELS[90]).toBe("Reads bottom to top");
    expect(ROTATION_LABELS[270]).toBe("Reads top to bottom");
  });
});

describe("the box of a turned field", () => {
  it("keeps the upright limits as they are", () => {
    expect(constraintsFor("signature", 0, LETTER)).toEqual(FIELD_SIZE_CONSTRAINTS.signature);
  });

  it("swaps the limits onto the other axes, converted by the page's shape", () => {
    const upright = FIELD_SIZE_CONSTRAINTS.signature;
    const turned = constraintsFor("signature", 90, A4);
    // The box's width on the page is the field's height, and so on.
    expect(turned.minWidth).toBeCloseTo(upright.minHeight / A4, 10);
    expect(turned.maxWidth).toBeCloseTo(upright.maxHeight / A4, 10);
    expect(turned.minHeight).toBeCloseTo(upright.minWidth * A4, 10);
    expect(turned.maxHeight).toBeCloseTo(upright.maxWidth * A4, 10);
    expect(constraintsFor("signature", 270, A4)).toEqual(turned);
  });

  it("turns a box about its centre, keeping its size on paper", () => {
    const upright = { x: 0.3, y: 0.4, width: 0.302, height: 0.059 };
    const turned = quarterTurnRect(upright, A4);
    expect(turned.x + turned.width / 2).toBeCloseTo(upright.x + upright.width / 2, 10);
    expect(turned.y + turned.height / 2).toBeCloseTo(upright.y + upright.height / 2, 10);
    // On paper: the new width in points is the old height in points.
    expect(turned.width * 595).toBeCloseTo(upright.height * 842, 6);
    expect(turned.height * 842).toBeCloseTo(upright.width * 595, 6);
    // And back again is where it started.
    const back = quarterTurnRect(turned, A4);
    expect(back.x).toBeCloseTo(upright.x, 10);
    expect(back.y).toBeCloseTo(upright.y, 10);
    expect(back.width).toBeCloseTo(upright.width, 10);
    expect(back.height).toBeCloseTo(upright.height, 10);
  });

  it("accepts a tall narrow margin box once turned, which upright it would refuse", () => {
    const margin = { x: 0.02, y: 0.3, width: 0.06, height: 0.3 };
    const asUpright = clampRect(margin, "signature");
    expect(asUpright.width).toBe(FIELD_SIZE_CONSTRAINTS.signature.minWidth);
    expect(asUpright.height).toBe(FIELD_SIZE_CONSTRAINTS.signature.maxHeight);
    expect(clampRect(margin, "signature", 90, A4)).toEqual(margin);
  });

  it("resizes a turned box within its turned limits", () => {
    const turned = { x: 0.02, y: 0.3, width: 0.06, height: 0.3 };
    const c = constraintsFor("signature", 90, A4);
    // Dragging the east edge far out stops at the turned maximum width.
    const wide = applyResizeDelta(turned, "e", 0.5, 0, "signature", 90, A4);
    expect(wide.width).toBeCloseTo(c.maxWidth, 10);
    // Dragging the south edge stretches it along the margin.
    const long = applyResizeDelta(turned, "s", 0, 0.1, "signature", 90, A4);
    expect(long.height).toBeCloseTo(0.4, 10);
  });
});
