import test from "node:test";
import assert from "node:assert/strict";
import { canAccessModule, canViewAuditLogs, isAdministrator, requireRole } from "../src/services/authorization.js";

test("operational modules follow the requested role access matrix", () => {
  const allowed = {
    people: ["Super Admin", "Campus Administrator"],
    classrooms: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff"],
    latecomers: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Security Personnel"],
    bookings: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Event Coordinator"],
    gatepasses: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel"],
    events: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Event Coordinator"],
    complaints: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Maintenance Staff"],
    security: ["Super Admin", "Campus Administrator", "Security Personnel"]
  };
  const roles = [
    "Super Admin", "Campus Administrator", "HOD", "Faculty/Staff",
    "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"
  ];

  for (const [module, moduleRoles] of Object.entries(allowed)) {
    for (const role of roles) assert.equal(canAccessModule(role, module), moduleRoles.includes(role), `${role} access to ${module}`);
  }
});

test("only administrators can manage people and inspect audit logs", () => {
  for (const role of ["Super Admin", "Campus Administrator"]) {
    assert.equal(isAdministrator(role), true);
    assert.equal(canAccessModule(role, "people"), true);
    assert.equal(canViewAuditLogs(role), true);
  }
  for (const role of ["HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"]) {
    assert.equal(isAdministrator(role), false);
    assert.equal(canAccessModule(role, "people"), false);
    assert.equal(canViewAuditLogs(role), false);
  }
});

test("service role guard rejects unauthorized actors", () => {
  assert.throws(() => requireRole({ role: "Student" }, ["Super Admin", "Campus Administrator"]), /cannot perform this action/);
  assert.doesNotThrow(() => requireRole({ role: "Campus Administrator" }, ["Super Admin", "Campus Administrator"]));
});
