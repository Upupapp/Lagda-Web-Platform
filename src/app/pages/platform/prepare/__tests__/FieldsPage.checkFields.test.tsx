// The Check fields flow through the REAL field editor: the toolbar's live
// count, "Place a signature" placing one field for exactly that person, the
// Add Field window's choice of person, and Continue opening the panel. The
// panel's wiring per button has its own suite (FieldCheckPanel.test.tsx) and
// the wording and grouping theirs (field-check.test.ts).

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

const ONE_SIGNER = [{ id: "pax_1", name: "Signer One", email: "s1@x.com", role: "signer" }];
const TWO_SIGNERS = [
  { id: "pax_1", name: "Signer One", email: "s1@x.com", role: "signer" },
  { id: "pax_2", name: "Signer Two", email: "s2@x.com", role: "signer" },
];

const prepare = {
  draft: {
    id: "d1",
    details: { title: "Test Contract", description: "", folderId: null, tagIds: [] },
    files: [{ id: "f1", fileName: "contract.pdf", fileSizeBytes: 1000, mimeType: "application/pdf", fileState: "ready", order: 0 }],
    participants: ONE_SIGNER as { id: string; name: string; email: string; role: string }[],
    routing: { mode: "sequential", groups: [] },
    auth: { defaultMethod: "none", perParticipant: {} },
    settings: {},
  },
  setStep: vi.fn(),
  setFieldsSnapshot: vi.fn(),
};
vi.mock("../../../../context/PrepareContext", () => ({ usePrepare: () => prepare }));
vi.mock("../../../../context/PlatformContext", () => ({
  usePlatform: () => ({ currentWorkspace: { id: "ws_1" } }),
}));
// Real-backend mode starts with an empty canvas (see FieldsPage.render.test).
vi.mock("../../../../services/backend-flag", () => ({ USE_REAL_BACKEND: true }));

import { FieldsPage } from "../FieldsPage";
import { PERSISTENCE_KEYS } from "../../../../services/local-persistence";

beforeEach(() => {
  window.localStorage.setItem(PERSISTENCE_KEYS.prepareAutoPlacement, JSON.stringify(["d1"]));
  prepare.draft.participants = ONE_SIGNER;
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/app/prepare/fields"]}>
      <FieldsPage />
    </MemoryRouter>,
  );
}

const checkButton = () => screen.getByRole("button", { name: /^check fields/i });

/**
 * The palette button for a field type: a toggle (aria-pressed) whose name
 * starts with the type's label. "Signature" must not also match "Signature
 * over Name", hence the look-ahead.
 */
function paletteButton(label: string): HTMLElement {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return screen.getByRole("button", { name: new RegExp(`^${escaped}(?! over)`), pressed: false });
}

describe("Check fields — the toolbar count", () => {
  it("counts what must be fixed, and shows a tick once nothing is left", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    renderPage();
    // One signer, no fields: their missing signature.
    expect(checkButton()).toHaveAccessibleName("Check fields: 1 to fix");

    await user.click(screen.getByRole("button", { name: /add field using keyboard placement/i }));
    await user.click(screen.getByRole("button", { name: /^place field$/i }));

    expect(checkButton()).toHaveAccessibleName("Check fields: ready");
  });
});

describe("Check fields — placing a field for someone", () => {
  it("opens the palette for that person, and one placement is theirs and brings the panel back", { timeout: 30_000 }, async () => {
    prepare.draft.participants = TWO_SIGNERS;
    const user = userEvent.setup();
    renderPage();
    expect(checkButton()).toHaveAccessibleName("Check fields: 2 to fix");

    await user.click(checkButton());
    const second = screen.getByRole("region", { name: "Signer Two · Signer" });
    expect(within(second).getByText("No signature yet.")).toBeInTheDocument();
    await user.click(within(second).getByRole("button", { name: "Place a signature" }));

    // The palette, for Signer Two: what they need is marked, what they
    // can't fill is not offered.
    expect(screen.getByText("Placing for Signer Two (Signer)")).toBeInTheDocument();
    expect(paletteButton("Signature over Name")).toHaveTextContent(/suggested/i);
    expect(paletteButton("Reviewed over Name")).toBeDisabled();

    await user.click(paletteButton("Signature"));
    await user.click(screen.getByRole("application"));

    // One placement, then back to Check fields with the line ticked off.
    expect(screen.queryByText("Placing for Signer Two (Signer)")).toBeNull();
    expect(screen.getByRole("button", { name: /close check fields panel/i })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Signer Two · Signer" })).getByText(/fixed:/i)).toBeInTheDocument();
    // Signer One still has nothing: the field went to Signer Two, not to
    // whoever happened to be first, and not to nobody.
    expect(within(screen.getByRole("region", { name: "Signer One · Signer" })).getByRole("button", { name: "Place a signature" })).toBeInTheDocument();
    expect(checkButton()).toHaveAccessibleName("Check fields: 1 to fix");
  });

  it("ends without placing anything on Esc, and on Done", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(checkButton());

    await user.click(screen.getByRole("button", { name: "Place a signature" }));
    expect(screen.getByText("Placing for Signer One (Signer)")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByText("Placing for Signer One (Signer)")).toBeNull();
    expect(screen.getByRole("button", { name: "Place a signature" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Place a signature" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText("Placing for Signer One (Signer)")).toBeNull();
    expect(checkButton()).toHaveAccessibleName("Check fields: 1 to fix");
  });
});

describe("Check fields — Continue", () => {
  it("opens the panel instead of moving on while something must be fixed", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByRole("button", { name: /close check fields panel/i })).toBeNull();

    await user.click(screen.getByRole("button", { name: /continue to final review/i }));

    expect(screen.getByRole("button", { name: /close check fields panel/i })).toBeInTheDocument();
    expect(screen.getByText("1 thing to fix before sending")).toBeInTheDocument();
  });
});

describe("Add Field window — who fills it in", () => {
  it("chooses the only person who can fill the field, and never offers 'leave unassigned'", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /add field using keyboard placement/i }));

    const who = screen.getByRole("combobox", { name: /assign to participant/i });
    expect(who).toHaveValue("pax_1");
    expect(within(who).queryByRole("option", { name: /unassigned/i })).toBeNull();
    expect(screen.getByRole("button", { name: /^place field$/i })).toBeEnabled();
  });

  it("asks when several people could, and places nothing until one is chosen", { timeout: 30_000 }, async () => {
    prepare.draft.participants = TWO_SIGNERS;
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /add field using keyboard placement/i }));

    const who = screen.getByRole("combobox", { name: /assign to participant/i });
    expect(who).toHaveValue("");
    expect(within(who).getByRole("option", { name: "Choose who fills it in…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^place field$/i })).toBeDisabled();

    await user.selectOptions(who, "pax_2");
    await user.click(screen.getByRole("button", { name: /^place field$/i }));
    // Signer Two now has their signature; Signer One still needs one.
    expect(checkButton()).toHaveAccessibleName("Check fields: 1 to fix");
  });

  it("keeps the person when the new type is theirs too, and says when nobody can fill it", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /add field using keyboard placement/i }));
    const type = screen.getByRole("combobox", { name: /field type/i });
    const who = screen.getByRole("combobox", { name: /assign to participant/i });

    await user.selectOptions(type, "date-signed");
    expect(who).toHaveValue("pax_1");

    await user.selectOptions(type, "review-block");
    expect(screen.getByText(/nobody on this document can fill this field type/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^place field$/i })).toBeDisabled();
  });
});
