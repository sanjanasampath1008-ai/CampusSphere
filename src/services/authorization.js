export const ADMIN_ROLES = ["Super Admin", "Campus Administrator"];

const moduleRoles = {
  people: ADMIN_ROLES,
  classrooms: [...ADMIN_ROLES, "HOD", "Faculty/Staff"],
  latecomers: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Security Personnel"],
  bookings: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Event Coordinator"],
  complaints: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Student", "Maintenance Staff"],
  gatepasses: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Student", "Security Personnel"],
  security: [...ADMIN_ROLES, "Security Personnel"],
  events: [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Student", "Event Coordinator"],
  notifications: ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"],
  settings: ADMIN_ROLES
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
  return isAdministrator(role);
}
