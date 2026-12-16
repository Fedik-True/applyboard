import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { reducer, type Action, type BoardState } from "../src/logic/board";
import { parseImport } from "../src/logic/io";
import { EMPTY_CRITERIA } from "../src/logic/jobSearch";
import { changes, NEVER_SYNCED, positions, readSearch, readSync, receiveSearch, type Change, type Item } from "../src/logic/sync";
import type { Application } from "../src/types";

const today = "2026-12-15";

function card(id: string, patch: Partial<Application> = {}): Application {
  const parsed = parseImport(JSON.stringify([{ id, company: id, role: "Tester", stage: "wishlist", ...patch }]), today, en);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.apps[0];
}

/** Does what push_items in supabase/migrations does, including the order Postgres gives to object keys. */
class Server {
  rows = new Map<string, Item>();
  private rev = 0;

  pull = (cursor: number) =>
    [...this.rows.values()]
      .filter((row) => row.rev > cursor)
      .sort((a, b) => a.rev - b.rev)
      .map((row) => structuredClone(row));

  push(sent: Change[]) {
    return sent.flatMap((change) => {
      const row = this.rows.get(change.id);
      if (change.rev === 0 ? row && !row.deleted : !row || row.rev !== change.rev) return [];
      const sorted = change.data && Object.fromEntries(Object.entries(change.data).sort(([a], [b]) => (a < b ? -1 : 1)));
      const { id, position, deleted } = change;
      this.rows.set(id, { id, position, deleted, data: deleted ? null : structuredClone(sorted), rev: ++this.rev });
      return [{ id, rev: this.rev }];
    });
  }
}

class Device {
  state: BoardState = { apps: [], demo: false, deleted: null, sync: NEVER_SYNCED };
  constructor(private server: Server) {}

  do(action: Action) {
    this.state = reducer(this.state, action);
    return this;
  }
  add = (...ids: string[]) => this.do({ type: "adopt", apps: ids.map((id) => card(id)) });
  edit = (id: string, patch: Partial<Application>) => this.do({ type: "update", id, patch, today });
  get = (id: string) => this.state.apps.find((a) => a.id === id);
  ids = () => this.state.apps.map((a) => a.id);

  receive() {
    const items = this.server.pull(this.state.sync!.cursor);
    if (items.length) this.do({ type: "received", items, search: null, today, t: en });
    return this;
  }
  send() {
    const sent = changes(this.state.apps, null, this.state.sync!);
    this.do({ type: "stored", sent, accepted: this.server.push(sent) });
    return sent.length;
  }
  sync() {
    for (let i = 0; i < 6; i++) {
      this.receive();
      if (!this.send()) return this;
    }
    throw new Error("didn't settle");
  }
}

const devices = () => {
  const server = new Server();
  return [new Device(server), new Device(server), server] as const;
};

describe("the same board on two devices", () => {
  it("is the same, in the same order", () => {
    const [pc, laptop] = devices();
    pc.add("a", "b", "c").sync();
    laptop.sync();
    expect(laptop.state.apps).toEqual(pc.state.apps);
    laptop.do({ type: "move", id: "c", stage: "wishlist", beforeId: "a", today }).sync();
    expect(pc.sync().ids()).toEqual(["c", "a", "b"]);
  });

  it("sends nothing when nothing changed", () => {
    const [pc, laptop] = devices();
    pc.add("a", "b").sync();
    laptop.sync();
    expect(pc.receive().send()).toBe(0);
    expect(laptop.receive().send()).toBe(0);
  });

  it("sends only the card that moved", () => {
    const [pc] = devices();
    pc.add("a", "b", "c", "d").sync();
    pc.do({ type: "move", id: "d", stage: "wishlist", beforeId: "b", today });
    expect(changes(pc.state.apps, null, pc.state.sync!).map((c) => c.id)).toEqual(["card:d"]);
  });

  it("keeps both changes to the same card", () => {
    const [pc, laptop] = devices();
    pc.add("a").sync();
    laptop.sync();
    pc.edit("a", { salary: "2 000 €" }).sync();
    laptop.edit("a", { notes: "Called." }).edit("a", { stage: "applied" }).sync();
    pc.sync();
    expect(pc.get("a")).toMatchObject({ salary: "2 000 €", notes: "Called.", stage: "applied", appliedOn: today });
    expect(pc.get("a")).toEqual(laptop.get("a"));
  });

  it("never mixes the stage of one with the history of the other", () => {
    const [pc, laptop] = devices();
    pc.add("a").sync();
    laptop.sync();
    pc.edit("a", { stage: "interview" }).sync();
    laptop.edit("a", { stage: "closed", closedReason: "withdrew" }).sync();
    pc.sync();
    expect(pc.get("a")).toMatchObject({ stage: "closed", closedReason: "withdrew" });
    expect(pc.get("a")!.history.at(-1)!.stage).toBe("closed");
  });

  it("deletes everywhere, and Undo brings it back everywhere", () => {
    const [pc, laptop] = devices();
    pc.add("a", "b").sync();
    laptop.sync();
    pc.do({ type: "remove", id: "a" }).sync();
    expect(laptop.sync().ids()).toEqual(["b"]);
    pc.do({ type: "undoRemove" }).sync();
    expect(laptop.sync().ids()).toEqual(["a", "b"]);
    expect(laptop.state.apps).toEqual(pc.state.apps);
  });

  it("doesn't delete a card somebody was working on elsewhere", () => {
    const [pc, laptop] = devices();
    pc.add("a", "b").sync();
    laptop.sync();
    // edited here, deleted there
    laptop.edit("a", { notes: "Interview on Monday" });
    pc.do({ type: "remove", id: "a" }).sync();
    laptop.sync();
    expect(pc.sync().get("a")?.notes).toBe("Interview on Monday");
    // deleted here, edited there
    laptop.do({ type: "remove", id: "b" });
    pc.edit("b", { notes: "Offer!" }).sync();
    expect(laptop.sync().get("b")?.notes).toBe("Offer!");
  });

  it("deletes a card that was only moved elsewhere", () => {
    const [pc, laptop] = devices();
    pc.add("a", "b", "c").sync();
    laptop.sync();
    pc.do({ type: "remove", id: "c" });
    laptop.do({ type: "move", id: "c", stage: "wishlist", beforeId: "a", today }).sync();
    pc.sync();
    expect(laptop.sync().ids()).toEqual(["a", "b"]);
  });

  it("doesn't lose a change made between receiving and sending", () => {
    const [pc, laptop] = devices();
    pc.add("a").sync();
    laptop.sync().receive();
    pc.edit("a", { notes: "from the computer" }).sync();
    expect(laptop.edit("a", { contact: "from the laptop" }).send()).toBe(1); // turned down
    laptop.sync();
    expect(pc.sync().get("a")).toMatchObject({ notes: "from the computer", contact: "from the laptop" });
  });

  it("skips cards it can't read and leaves them on the server", () => {
    const [pc, laptop, server] = devices();
    pc.add("a").sync();
    server.rows.set("card:future", { id: "card:future", data: { stage: "onboarding" }, position: 9, deleted: false, rev: 99 });
    laptop.sync();
    expect(laptop.ids()).toEqual(["a"]);
    expect(server.rows.get("card:future")!.deleted).toBe(false);
  });

  it("ends up the same whatever happens, and loses no card", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < 150; game++) {
      const server = new Server();
      const three = [new Device(server), new Device(server), new Device(server)];
      const alive = new Set<string>();
      for (let step = 0; step < 60; step++) {
        const device = three[random(3)];
        const id = device.ids()[random(device.ids().length || 1)];
        const kind = random(10);
        if (kind < 3 || !id) {
          const name = `g${game}s${step}`;
          device.add(name);
          alive.add(name);
        } else if (kind < 5) device.edit(id, { notes: `note ${step}` });
        else if (kind < 6) device.edit(id, { stage: (["applied", "interview", "closed"] as const)[random(3)] });
        else if (kind < 7) {
          const before = device.ids()[random(device.ids().length)];
          if (before !== id) device.do({ type: "move", id, stage: device.get(before)!.stage, beforeId: before, today });
        } else if (kind < 8) {
          device.do({ type: "remove", id });
          alive.delete(id);
        } else if (kind < 9) device.receive();
        else device.sync();
      }
      for (let i = 0; i < 4; i++) three.forEach((device) => device.sync());
      expect(three[1].state.apps).toEqual(three[0].state.apps);
      expect(three[2].state.apps).toEqual(three[0].state.apps);
      expect(new Set(three[0].ids()).size).toBe(three[0].ids().length);
      for (const id of alive) expect(three[0].ids()).toContain(id);
    }
  });
});

describe("positions", () => {
  const known = (entries: [string, number][]) =>
    Object.fromEntries(entries.map(([id, position]) => [id, { app: card(id), position, rev: 1 }]));
  const apps = (ids: string) => [...ids].map((id) => card(id));

  it("fit new cards between the old ones", () => {
    expect(positions(apps("abc"), {})).toEqual([1, 2, 3]);
    expect(positions(apps("xya"), known([["a", 1]]))).toEqual([-1, 0, 1]);
    expect(positions(apps("axb"), known([["a", 1], ["b", 2]]))).toEqual([1, 1.5, 2]); // prettier-ignore
    expect(positions(apps("abx"), known([["a", 1], ["b", 2]]))).toEqual([1, 2, 3]); // prettier-ignore
  });

  it("start over when there's no room left", () => {
    expect(positions(apps("axb"), known([["a", 1], ["b", 1 + 1e-7]]))).toEqual([1, 2, 3]); // prettier-ignore
  });
});

describe("the saved job search", () => {
  const search = (position: string, skip: string[] = []) => ({
    criteria: { ...EMPTY_CRITERIA, position, location: "Trnava" },
    plan: null,
    skip,
  });

  it("takes the newest wishes and adds up the ads already seen", () => {
    const base = search("tester", ["1"]);
    expect(receiveSearch(null, null, base)).toEqual(base);
    expect(receiveSearch(base, base, search("cook", ["9"]))).toEqual(search("cook", ["9"]));
    expect(receiveSearch(search("cook", ["9"]), base, search("tester", ["1", "2"]))).toEqual(search("cook", ["9"]));
    expect(receiveSearch(search("tester", ["1", "3"]), base, search("tester", ["1", "2"])).skip).toEqual(["1", "2", "3"]);
  });

  it("is checked when it comes from the server", () => {
    const item = { id: "search", position: 0, deleted: false, rev: 3 };
    expect(readSearch([{ ...item, data: search("tester", ["1"]) }])).toEqual({ data: search("tester", ["1"]), rev: 3 });
    expect(readSearch([{ ...item, data: { criteria: { position: "" } } }])).toBeNull();
    expect(readSearch([])).toBeNull();
  });
});

it("a damaged memory of the last sync is forgotten, not trusted", () => {
  expect(readSync({ cards: { a: { app: card("a"), position: 1, rev: 1 } }, cursor: 4 })).toMatchObject({
    cursor: 4,
    search: null,
  });
  for (const bad of [null, "x", {}, { cards: {}, cursor: "4" }, { cards: { a: null }, cursor: 1 }])
    expect(readSync(bad)).toBeNull();
});
