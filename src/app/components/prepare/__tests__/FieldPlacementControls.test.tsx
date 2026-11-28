// 135: choosing which way a field reads, and which pages carry a copy.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrientationControl, PlaceOnPagesPicker } from "../FieldPlacementControls";
import { coverageChange, describeCoverage } from "../../../services/prepare/field-copies";

const PAGES = [1, 2, 3, 4].map(n => ({ id: `p${String(n)}`, pageNumber: n }));

describe("the orientation choice", () => {
  it("is a radio group of three, with the current one checked", () => {
    render(<OrientationControl value={90} onChange={vi.fn()} />);
    const group = screen.getByRole("radiogroup", { name: "Orientation" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Upright" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("radio", { name: "Reads bottom to top" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Reads top to bottom" }).getAttribute("aria-checked")).toBe("false");
  });

  it("chooses on a click, and moves with the arrow keys like any radio group", async () => {
    const onChange = vi.fn();
    render(<OrientationControl value={0} onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "Reads top to bottom" }));
    expect(onChange).toHaveBeenLastCalledWith(270);

    screen.getByRole("radio", { name: "Upright" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith(90);
    expect(screen.getByRole("radio", { name: "Reads bottom to top" })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith(270);
  });

  it("checks none when the selected fields differ", () => {
    render(<OrientationControl value="mixed" onChange={vi.fn()} />);
    for (const radio of screen.getAllByRole("radio")) expect(radio.getAttribute("aria-checked")).toBe("false");
  });
});

describe("choosing pages for a field with no copies yet", () => {
  function pick(onApply = vi.fn(() => ({ added: 3, removed: 0 }))) {
    render(
      <PlaceOnPagesPicker
        pages={PAGES}
        coverage={[{ ownPageId: "p1", coveredPageIds: new Set(["p1"]) }]}
        onApply={onApply}
        onCancel={vi.fn()}
      />,
    );
    return onApply;
  }

  it("starts on every page, with the field's own page always on", () => {
    pick();
    expect(screen.getByRole("radio", { name: "Every page (4)" })).toBeChecked();
    for (const n of [1, 2, 3, 4]) {
      const chip = screen.getByRole("button", { name: new RegExp(`^Page ${String(n)}`) });
      expect(chip.getAttribute("aria-pressed")).toBe("true");
    }
    expect(screen.getByRole("button", { name: "Page 1, this field's own page" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Adds 3 copies.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Place on 4 pages" })).toBeEnabled();
  });

  it("every page except the last leaves the last one out", async () => {
    pick();
    await userEvent.click(screen.getByRole("radio", { name: "Every page except the last (3)" }));
    expect(screen.getByRole("button", { name: "Page 4" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Adds 2 copies.")).toBeTruthy();
  });

  it("switches to choosing pages when one is tapped, and applies them in page order", async () => {
    const onApply = pick();
    await userEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByRole("radio", { name: "Choose pages" })).toBeChecked();
    // The own page cannot be taken off.
    await userEvent.click(screen.getByRole("button", { name: "Page 1, this field's own page" }));
    await userEvent.click(screen.getByRole("button", { name: "Place on 3 pages" }));
    expect(onApply).toHaveBeenCalledWith(["p1", "p2", "p4"]);
  });

  it("shows why nothing changed when the field limit would be passed", async () => {
    pick(vi.fn(() => ({ added: 0, removed: 0, error: "Contract would have 520 fields. One document can hold up to 500." })));
    await userEvent.click(screen.getByRole("button", { name: "Place on 4 pages" }));
    expect(screen.getByRole("alert").textContent).toMatch(/520 fields/);
  });

  it("offers no 'except the last' on a two-page document", () => {
    render(
      <PlaceOnPagesPicker
        pages={PAGES.slice(0, 2)}
        coverage={[{ ownPageId: "p1", coveredPageIds: new Set(["p1"]) }]}
        onApply={vi.fn(() => ({ added: 1, removed: 0 }))}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.queryByRole("radio", { name: /except the last/ })).toBeNull();
  });
});

describe("changing the pages of a field that has copies", () => {
  it("opens on where the copies are, with nothing to apply yet", async () => {
    render(
      <PlaceOnPagesPicker
        pages={PAGES}
        coverage={[{ ownPageId: "p2", coveredPageIds: new Set(["p1", "p2", "p3"]) }]}
        onApply={vi.fn(() => ({ added: 0, removed: 1 }))}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole("radio", { name: "Every page except the last (3)" })).toBeChecked();
    expect(screen.getByText("No change yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Place on 3 pages" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(screen.getByText("Removes 1 copy.")).toBeTruthy();
  });

  it("says when it will be on its own page only", async () => {
    render(
      <PlaceOnPagesPicker
        pages={PAGES.slice(0, 2)}
        coverage={[{ ownPageId: "p1", coveredPageIds: new Set(["p1", "p2"]) }]}
        onApply={vi.fn(() => ({ added: 0, removed: 1 }))}
        onCancel={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Page 2" }));
    expect(screen.getByRole("button", { name: "Keep on this page only" })).toBeEnabled();
  });
});

describe("the wording", () => {
  it("counts adds and removes over every selected field", () => {
    const coverage = [
      { ownPageId: "p1", coveredPageIds: new Set(["p1"]) },
      { ownPageId: "p1", coveredPageIds: new Set(["p1", "p2", "p3"]) },
    ];
    expect(coverageChange(coverage, new Set(["p1", "p2"]))).toEqual({ added: 1, removed: 1 });
  });

  it("describes where a field is", () => {
    expect(describeCoverage(1, 4)).toBe("On this page only");
    expect(describeCoverage(3, 4)).toBe("On 3 of 4 pages, linked");
  });
});
