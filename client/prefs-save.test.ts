import assert from "node:assert/strict";
import test from "node:test";
import { savePreferences, type PreferencesChannel } from "./prefs-save";

type Read = { status: "ready" | "invalid"; revision: string };
type Write = { status: "saved" | "conflict" | "invalid" };

function channel(script: { reads: Read[]; writes: Array<Write | ((input: { revision: string }) => Write)> }) {
  const written: Array<{ revision: string; values: unknown }> = [];
  let reads = 0;
  const io: PreferencesChannel<Read, Write> = {
    async read() {
      const next = script.reads[Math.min(reads, script.reads.length - 1)];
      reads += 1;
      return next;
    },
    async write(input) {
      written.push(input);
      const reply = script.writes[Math.min(written.length - 1, script.writes.length - 1)];
      return typeof reply === "function" ? reply(input) : reply;
    },
  };
  return { io, written, reads: () => reads };
}

test("the document is written against the revision that was just read", async () => {
  const c = channel({ reads: [{ status: "ready", revision: "r7" }], writes: [{ status: "saved" }] });
  assert.equal(await savePreferences(c.io, { numerator: "turn", note: undefined }), true);
  assert.deepEqual(c.written, [{ revision: "r7", values: { numerator: "turn" } }], "undefined fields do not travel");
});

test("a conflict is retried once against the newer revision", async () => {
  const c = channel({
    reads: [{ status: "ready", revision: "r1" }, { status: "ready", revision: "r2" }],
    writes: [
      (input) => (input.revision === "r1" ? { status: "conflict" } : { status: "saved" }),
      { status: "saved" },
    ],
  });
  assert.equal(await savePreferences(c.io, { detail: "full" }), true);
  assert.equal(c.reads(), 2);
  assert.deepEqual(c.written.map((w) => w.revision), ["r1", "r2"]);
});

test("anything but a conflict is final, and so is a document that keeps conflicting", async () => {
  const invalid = channel({ reads: [{ status: "ready", revision: "r1" }], writes: [{ status: "invalid" }] });
  assert.equal(await savePreferences(invalid.io, { detail: "full" }), false);
  assert.equal(invalid.written.length, 1);

  const unreadable = channel({ reads: [{ status: "invalid", revision: "x" }], writes: [{ status: "saved" }] });
  assert.equal(await savePreferences(unreadable.io, { detail: "full" }), false);
  assert.equal(unreadable.written.length, 0);

  let busy = 0;
  const forever = channel({ reads: [{ status: "ready", revision: "r1" }], writes: [{ status: "conflict" }] });
  const io = { ...forever.io, write: async (input: { revision: string; values: never }) => { busy += 1; return forever.io.write(input); } };
  assert.equal(await savePreferences(io, { detail: "full" }), false);
  assert.equal(busy, 3);
});
