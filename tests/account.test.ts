import { afterEach, describe, expect, it, vi } from "vitest";
import { demoApps } from "../src/demo";
import { moveToAccount } from "../src/logic/account";
import { EMPTY_CRITERIA, loadSearch, saveSearch, SEARCH_KEY, searchKey } from "../src/logic/jobSearch";
import { recall, remember } from "../src/logic/remember";
import { boardKey, serialize, STORAGE_KEY } from "../src/logic/storage";

const cards = demoApps("2026-12-10", "en").map((app, i) => ({ ...app, id: `mine-${i}` }));
const board = (apps = cards) => serialize({ apps, demo: false, deleted: null });

afterEach(() => vi.restoreAllMocks());

describe("taking cards into an account", () => {
  it("removes the old copy once the cards are saved in the new place", () => {
    localStorage.setItem(STORAGE_KEY, board());
    localStorage.setItem(boardKey("anna"), board());
    saveSearch({ criteria: { ...EMPTY_CRITERIA, position: "tester", location: "Nitra" }, plan: null, skip: [], last: null });
    expect(moveToAccount("anna", cards)?.criteria.position).toBe("tester");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(SEARCH_KEY)).toBeNull();
    expect(loadSearch(searchKey("anna"))?.criteria.location).toBe("Nitra");
  });

  it("keeps the old copy when the new one didn't fit into storage, even among as many other cards", () => {
    localStorage.setItem(STORAGE_KEY, board());
    moveToAccount("anna", cards);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(board());
    localStorage.setItem(boardKey("anna"), board(cards.map((c) => ({ ...c, id: `other-${c.id}` }))));
    moveToAccount("anna", cards);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(board());
  });

  it("small settings never throw when storage is full or blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(() => remember("a", "b")).not.toThrow();
    expect(recall("a")).toBeNull();
  });
});
