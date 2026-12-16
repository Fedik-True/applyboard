import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdateButton } from "../src/components/UpdateButton";
import { I18nProvider } from "../src/i18n";
import * as helper from "../src/logic/helper";
import { useUpdate, type UpdateState } from "../src/logic/update";

const show = (update: UpdateState | null, onInstall = () => {}) =>
  render(<UpdateButton update={update} onInstall={onInstall} />, { wrapper: I18nProvider });

describe("the update button", () => {
  it("is there only when there's something to install", async () => {
    const { container, rerender } = show(null);
    expect(container.textContent).toBe("");
    rerender(<UpdateButton update={{ version: "1.0.1", state: "none" }} onInstall={() => {}} />);
    expect(container.textContent).toBe("");
    const install = vi.fn();
    rerender(<UpdateButton update={{ version: "1.0.1", state: "available", next: "1.0.2" }} onInstall={install} />);
    const button = screen.getByRole("button", { name: "Update" });
    expect(button.title).toContain("1.0.2");
    await userEvent.click(button);
    expect(install).toHaveBeenCalledOnce();
  });

  it("shows how far it is, can't be clicked twice, and can be tried again after a failure", () => {
    const { rerender } = show({ version: "1.0.1", state: "downloading", percent: 40 });
    expect((screen.getByRole("button", { name: "Downloading 40%" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<UpdateButton update={{ version: "1.0.1", state: "failed" }} onInstall={() => {}} />);
    const button = screen.getByRole("button", { name: /^Update/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain("didn't work");
  });

  it("never asks on the web", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const Page = () => <p>{String(useUpdate(false).update)}</p>;
    render(<Page />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText("null")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("the restart after a download", () => {
  const ready: UpdateState = { version: "1.0.1", state: "ready", next: "1.0.2" };
  let asked: string[];
  const Page = ({ open }: { open: boolean }) => {
    const { update, install } = useUpdate(open);
    return <UpdateButton update={update} onInstall={install} />;
  };
  const page = (open: boolean) => (
    <I18nProvider>
      <Page open={open} />
    </I18nProvider>
  );

  beforeEach(() => {
    asked = [];
    vi.spyOn(helper, "isDesktop").mockReturnValue(true);
    vi.stubGlobal("fetch", async (path: string, { method }: RequestInit) => {
      asked.push(`${method} ${path}`);
      const restarting = asked.includes("POST /api/update/restart");
      return Response.json({ ...ready, state: restarting ? "installing" : "ready" });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("comes by itself when nothing is open", async () => {
    render(page(false));
    await screen.findByRole("button", { name: /^Restarting/ });
    expect(asked.filter((a) => a.startsWith("POST"))).toEqual(["POST /api/update/restart"]);
  });

  it("waits for an open form or a running search, and then comes once", async () => {
    const { rerender } = render(page(true));
    const button = await screen.findByRole("button", { name: "Restart" });
    expect(button.title).toContain("when you close the form");
    expect(asked).not.toContain("POST /api/update/restart");
    rerender(page(false));
    await screen.findByRole("button", { name: /^Restarting/ });
    rerender(page(true));
    rerender(page(false));
    expect(asked.filter((a) => a.startsWith("POST"))).toHaveLength(1);
  });

  it("doesn't wait when the user clicks", async () => {
    render(page(true));
    await userEvent.click(await screen.findByRole("button", { name: "Restart" }));
    expect(asked).toContain("POST /api/update/restart");
    expect(asked).not.toContain("POST /api/update/install");
  });
});
