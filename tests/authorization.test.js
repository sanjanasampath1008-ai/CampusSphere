import test from "node:test";
import assert from "node:assert/strict";
import { canAccessModule, canViewAuditLogs, isAdministrator, requireRole } from "../src/services/authorization.js";

test("operational modules follow the requested role access matrix", () => {
  const allowed = {
    people: ["Super Admin"],
    directory: ["Super Admin", "Campus Administrator", "HOD"],
    settings: ["Super Admin"],
    classrooms: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff"],
    latecomers: ["Super Admin", "Campus Administrator", "HOD"],
    bookings: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Event Coordinator"],
    gatepasses: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel"],
    events: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Event Coordinator"],
    complaints: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Maintenance Staff"],
    security: ["Super Admin", "Security Personnel"]
  };
  const roles = [
    "Super Admin", "Campus Administrator", "HOD", "Faculty/Staff",
    "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"
  ];

  for (const [module, moduleRoles] of Object.entries(allowed)) {
    for (const role of roles) assert.equal(canAccessModule(role, module), moduleRoles.includes(role), `${role} access to ${module}`);
  }
});

test("only the Super Admin manages people/settings and inspects audit logs", () => {
  for (const role of ["Super Admin"]) {
    assert.equal(isAdministrator(role), true);
    assert.equal(canAccessModule(role, "people"), true);
    assert.equal(canViewAuditLogs(role), true);
  }
  assert.equal(isAdministrator("Campus Administrator"), true);
  assert.equal(canAccessModule("Campus Administrator", "people"), false);
  assert.equal(canAccessModule("Campus Administrator", "directory"), true);
  assert.equal(canViewAuditLogs("Campus Administrator"), false);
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
