import assert from "node:assert/strict";
import test from "node:test";
import { createSessionLedger, foldIncrement, type SessionLedgerDeps } from "./session";

const tokens = (input: number, cached: number, output: number) => ({ input, cached, output });

function harness(opts: { maxAgents?: number; flushMs?: number; fail?: () => boolean } = {}) {
  let clock = 1_000;
  const writes: Array<Record<string, unknown>> = [];
  const deps: SessionLedgerDeps = {
    async flush(increments) {
      writes.push(increments);
      return opts.fail ? !opts.fail() : true;
    },
  };
  const ledger = createSessionLedger({
    ...deps,
    maxAgents: opts.maxAgents,
    flushMs: opts.flushMs ?? 5,
    now: () => clock,
  });
  return {
    ledger,
    writes,
    advance(ms: number) {
      clock += ms;
    },
    async settle() {
      await new Promise((resolve) => setTimeout(resolve, 25));
    },
  };
}

test("a finished turn adds to its agent's total, and the same turn is counted once", async () => {
  const h = harness();
  let notified = 0;
  const unsubscribe = h.ledger.subscribe(() => {
    notified += 1;
  });
  assert.equal(h.ledger.record("a", "t1", tokens(100, 900, 50)), true);
  assert.equal(h.ledger.record("a", "t1", tokens(100, 900, 50)), false, "the same turn twice");
  h.advance(10_000);
  assert.equal(h.ledger.record("a", "t2", tokens(10, 0, 5)), true);
  assert.equal(h.ledger.record("b", "t1", tokens(1, 1, 1)), true, "another agent's t1 is its own");
  assert.deepEqual(h.ledger.get("a"), { input: 110, cached: 900, output: 55, turns: 2, lastEndedAt: 11_000 });
  assert.equal(h.ledger.get("c"), null);
  assert.equal(notified, 3);
  unsubscribe();
  await h.ledger.close();
});

test("what is written is the increment, so two clients add up", async () => {
  const h = harness();
  h.ledger.record("a", "t1", tokens(100, 0, 10));
  h.ledger.record("a", "t2", tokens(50, 0, 5));
  await h.settle();
  assert.equal(h.writes.length, 1);
  assert.deepEqual(h.writes[0], { a: { input: 150, cached: 0, output: 15, turns: 2, lastEndedAt: 1_000 } });
  // Once written, nothing is written again until a new turn lands.
  await h.settle();
  assert.equal(h.writes.length, 1);
  h.ledger.record("a", "t3", tokens(1, 0, 1));
  await h.ledger.close();
  assert.equal(h.writes.length, 2);
  assert.deepEqual((h.writes[1] as { a: { turns: number } }).a.turns, 1);
});

test("a write that does not land keeps its increment for the next one", async () => {
  let fail = true;
  const h = harness({ fail: () => fail });
  h.ledger.record("a", "t1", tokens(10, 0, 1));
  await h.settle();
  assert.equal(h.writes.length, 1, "the failed attempt was made");
  fail = false;
  h.ledger.record("a", "t2", tokens(5, 0, 1));
  await h.ledger.close();
  assert.equal(h.writes.length, 2);
  assert.deepEqual(h.writes[1], { a: { input: 15, cached: 0, output: 2, turns: 2, lastEndedAt: 1_000 } });
  assert.deepEqual(h.ledger.get("a"), { input: 15, cached: 0, output: 2, turns: 2, lastEndedAt: 1_000 });
});

test("a stored total is the starting point, and what was not yet written is added to it", async () => {
  const h = harness();
  const stored = { a: { input: 1_000, cached: 2_000, output: 300, turns: 7, lastEndedAt: 5 } };
  h.ledger.load(stored);
  assert.deepEqual(h.ledger.get("a"), stored.a);
  h.ledger.record("a", "t8", tokens(10, 20, 3));
  h.ledger.load(stored);
  // The reload after a reconnect must not lose the turn counted in between.
  assert.deepEqual(h.ledger.get("a"), { input: 1_010, cached: 2_020, output: 303, turns: 8, lastEndedAt: 1_000 });
  await h.ledger.close();
});

test("past the cap the agent whose last turn ended longest ago is dropped", async () => {
  const h = harness({ maxAgents: 2 });
  h.ledger.load({
    old: { input: 1, cached: 0, output: 0, turns: 1, lastEndedAt: 1 },
    newer: { input: 1, cached: 0, output: 0, turns: 1, lastEndedAt: 2 },
  });
  h.advance(10);
  h.ledger.record("fresh", "t1", tokens(1, 0, 1));
  assert.equal(h.ledger.get("old"), null);
  assert.ok(h.ledger.get("newer"));
  assert.ok(h.ledger.get("fresh"));
  await h.ledger.close();
});

test("folding an increment adds tokens and turns and keeps the later end time", () => {
  assert.deepEqual(
    foldIncrement(
      { input: 1, cached: 2, output: 3, turns: 4, lastEndedAt: 50 },
      { input: 10, cached: 20, output: 30, turns: 1, lastEndedAt: 40 },
    ),
    { input: 11, cached: 22, output: 33, turns: 5, lastEndedAt: 50 },
  );
});
