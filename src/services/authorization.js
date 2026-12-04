export const SUPER_ADMIN_ROLES = ["Super Admin"];
export const ADMIN_ROLES = ["Super Admin", "Campus Administrator"];
export const CAMPUS_OPERATION_ROLES = [...ADMIN_ROLES, "HOD"];
export const DEPARTMENT_ROLES = ["HOD", "Faculty/Staff"];

const moduleRoles = {
  people: SUPER_ADMIN_ROLES,
  directory: ["Super Admin", "Campus Administrator", "HOD"],
  classrooms: [...ADMIN_ROLES, "HOD", "Faculty/Staff"],
  latecomers: [...ADMIN_ROLES, "HOD"],
  bookings: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Event Coordinator"],
  complaints: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Student", "Maintenance Staff"],
  gatepasses: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Student", "Security Personnel"],
  security: ["Super Admin", "Security Personnel"],
  events: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Student", "Event Coordinator"],
  notifications: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"],
  settings: SUPER_ADMIN_ROLES
};

export function canAccessModule(role, module) {
  return Boolean(moduleRoles[module]?.includes(role));
}

export function isAdministrator(role) {
  return ADMIN_ROLES.includes(role);
}

export function requireRole(actor, roles, message = "Your role cannot perform this action.") {
  if (!actor || !roles.includes(actor.role)) throw new Error(message);
}

export function canViewAuditLogs(role) {
  return role === "Super Admin";
}
