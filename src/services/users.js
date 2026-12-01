import { getAll, insert, remove, update } from "../data/db.js";
import { audit } from "../utils/index.js";
import { ADMIN_ROLES, requireRole } from "./authorization.js";

export function saveUser(data, actor) {
  requireRole(actor, ADMIN_ROLES, "Only Super Admin or Campus Administrator can manage user accounts.");
  if (!data.name.trim() || !data.email.includes("@")) throw new Error("Enter a name and a valid email address.");
  if (getAll("users").some((x) => x.email.toLowerCase() === data.email.toLowerCase() && x.id !== data.id)) throw new Error("That email address is already in use.");
  if ((!data.id || data.password) && String(data.password || "").length < 10) throw new Error("Passwords must contain at least 10 characters.");
  const { password, ...profile } = data;
  const saved = data.id
    ? update("users", data.id, password ? { ...profile, password } : profile)
    : insert("users", { ...profile, password });
  audit(actor.id, data.id ? "Updated user" : "Created user", saved.name); return saved;
}
export function deleteUser(id, actor) { requireRole(actor, ADMIN_ROLES, "Only Super Admin or Campus Administrator can delete users."); remove("users", id); audit(actor.id, "Deleted user", id); }
export function saveDepartment(data, actor) {
  requireRole(actor, ADMIN_ROLES, "Only Super Admin or Campus Administrator can manage departments.");
  if (!data.name.trim()) throw new Error("Department name is required.");
  const saved = data.id ? update("departments", data.id, data) : insert("departments", data);
  audit(actor.id, data.id ? "Updated department" : "Created department", saved.name); return saved;
}
