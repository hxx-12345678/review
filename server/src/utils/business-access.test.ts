import assert from "node:assert/strict";
import {
  businessAccessWhere,
  memberRolesFor,
  ownerOnlyFieldsIn,
  resolveRole,
  roleAtLeast,
  seatsAvailable,
} from "./business-access";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

console.log("business-access");

test("role ranking", () => {
  assert.equal(roleAtLeast("owner", "manager"), true);
  assert.equal(roleAtLeast("manager", "manager"), true);
  assert.equal(roleAtLeast("viewer", "manager"), false);
  assert.equal(roleAtLeast("viewer", "viewer"), true);
  assert.equal(roleAtLeast(null, "viewer"), false);
});

test("member roles per minimum", () => {
  assert.deepEqual(memberRolesFor("viewer").sort(), ["MANAGER", "VIEWER"]);
  assert.deepEqual(memberRolesFor("manager"), ["MANAGER"]);
  assert.deepEqual(memberRolesFor("owner"), []);
});

test("owner-only filter is a plain owner match", () => {
  assert.deepEqual(businessAccessWhere("u1", "owner"), { userId: "u1" });
});

test("manager filter admits owner or MANAGER member, never VIEWER", () => {
  assert.deepEqual(businessAccessWhere("u1", "manager"), {
    OR: [{ userId: "u1" }, { members: { some: { userId: "u1", role: { in: ["MANAGER"] } } } }],
  });
});

test("viewer filter admits both member roles", () => {
  const w = businessAccessWhere("u1", "viewer") as any;
  assert.deepEqual(w.OR[0], { userId: "u1" });
  assert.deepEqual([...w.OR[1].members.some.role.in].sort(), ["MANAGER", "VIEWER"]);
});

test("missing user never becomes an unfiltered query", () => {
  for (const uid of [undefined, null, ""]) {
    const w = businessAccessWhere(uid as any, "viewer") as any;
    assert.equal("userId" in w, false, "must not emit userId: undefined");
    assert.equal(typeof w.id, "string");
  }
});

test("resolveRole", () => {
  const b = { userId: "owner", members: [{ userId: "m", role: "MANAGER" as const }, { userId: "v", role: "VIEWER" as const }] };
  assert.equal(resolveRole("owner", b), "owner");
  assert.equal(resolveRole("m", b), "manager");
  assert.equal(resolveRole("v", b), "viewer");
  assert.equal(resolveRole("x", b), null);
  assert.equal(resolveRole(undefined, b), null);
});

test("managers cannot repoint listing, country or owner alerts", () => {
  assert.deepEqual(ownerOnlyFieldsIn({ promptTopics: ["a"], primaryColor: "#000" }), []);
  assert.deepEqual(ownerOnlyFieldsIn({ googleReviewUrl: "https://x", smsTemplate: "hi" }), ["googleReviewUrl"]);
  assert.deepEqual(ownerOnlyFieldsIn({ notificationEmail: "x@y.com" }), ["notificationEmail"]);
});

test("re-sending unchanged owner-only values is allowed", () => {
  const current = { name: "Cafe", googleReviewUrl: "https://g", website: null };
  assert.deepEqual(ownerOnlyFieldsIn({ name: "Cafe", googleReviewUrl: "https://g", website: null }, current), []);
  assert.deepEqual(ownerOnlyFieldsIn({ name: "Cafe 2" }, current), ["name"]);
  assert.deepEqual(ownerOnlyFieldsIn({ website: "https://w" }, current), ["website"]);
  assert.deepEqual(ownerOnlyFieldsIn({ googleReviewUrl: null }, current), ["googleReviewUrl"]);
});

test("seats include the owner", () => {
  assert.equal(seatsAvailable(1, 0), 0);
  assert.equal(seatsAvailable(2, 0), 1);
  assert.equal(seatsAvailable(5, 3), 1);
  assert.equal(seatsAvailable(5, 9), 0);
  assert.equal(seatsAvailable(null, 0), 0);
});

console.log(`business-access: ${passed} passed`);
