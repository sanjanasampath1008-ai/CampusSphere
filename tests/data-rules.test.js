import test from "node:test";
import assert from "node:assert/strict";

const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.get(key) || null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};

const { getAll, update } = await import("../src/data/db.js");
const { recordLate } = await import("../src/services/latecomers.js");
const { rotatingPassToken, scanPass } = await import("../src/services/gatepasses.js");

test("expanded seed data includes the requested additional student population", () => {
  assert.equal(getAll("users").filter((user) => user.role === "Student").length, 25);
  assert.equal(getAll("lateRecords").length, 36);
  assert.equal(getAll("bookings").length, 12);
  assert.equal(getAll("events").length, 8);
  assert.equal(getAll("complaints").length, 16);
});

test("a security gate-pass return creates a late-arrival record", async () => {
  const security = getAll("users").find((user) => user.role === "Security Personnel");
  const pass = getAll("gatePasses").find((item) => item.status === "out");
  update("gatePasses", pass.id, { expectedReturn: "00:00" });
  const token = rotatingPassToken(getAll("gatePasses").find((item) => item.id === pass.id));
  const result = await scanPass(token, { lat: 12.9716, lng: 77.5946 }, security);

  assert.equal(result.valid, true);
  assert.equal(result.action, "return");
  assert.ok(getAll("lateRecords").some((record) =>
    record.studentId === pass.studentId && record.source === "gatepass"
  ));
});

test("security cannot create manual late-arrival records", () => {
  const security = getAll("users").find((user) => user.role === "Security Personnel");
  const student = getAll("users").find((user) => user.role === "Student");
  assert.throws(() => recordLate({
    studentId: student.id, date: new Date().toISOString().slice(0, 10),
    time: "09:00", reason: "Manual record", source: "manual"
  }, security), /can record late arrivals/);
});
