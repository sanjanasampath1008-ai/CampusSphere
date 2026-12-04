import { getAll, initializeRemoteDatabase, insert, remove, update } from "../data/db.js";
import { supabase } from "../data/supabase.js";
import { audit } from "../utils/index.js";
import { SUPER_ADMIN_ROLES, requireRole } from "./authorization.js";

export function saveUser(data, actor) {
  requireRole(actor, SUPER_ADMIN_ROLES, "Only the Super Admin can manage user accounts.");
  if (!data.name.trim() || !data.email.includes("@")) throw new Error("Enter a name and a valid email address.");
  if (!["Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator", "Super Admin"].includes(data.role)) throw new Error("Choose a valid campus role.");
  const existing = data.id && getAll("users").find((user) => user.id === data.id);
  if (data.role === "Super Admin" && existing?.role !== "Super Admin") throw new Error("Super Admin access cannot be assigned from the people directory.");
  if (existing?.role === "Super Admin" && data.role !== "Super Admin" && getAll("users").filter((user) => user.role === "Super Admin").length <= 1) throw new Error("The last Super Admin cannot be demoted.");
  if (getAll("users").some((x) => x.email.toLowerCase() === data.email.toLowerCase() && x.id !== data.id)) throw new Error("That email address is already in use.");
  if ((!data.id || data.password) && String(data.password || "").length < 10) throw new Error("Passwords must contain at least 10 characters.");
  const { password, ...profile } = data;
  const saved = data.id
    ? update("users", data.id, password ? { ...profile, password } : profile)
    : insert("users", { ...profile, password });
  audit(actor.id, data.id ? "Updated user" : "Created user", saved.name); return saved;
}
export async function createUserAccount(data, actor) {
  requireRole(actor, SUPER_ADMIN_ROLES, "Only the Super Admin can manage user accounts.");
  if (!supabase) return saveUser(data, actor);
  if (data.id) return saveUser(data, actor);
  if (!data.name?.trim() || !data.email?.includes("@") || !data.registerNo?.trim()) {
    throw new Error("Enter a name, valid email address and register / staff number.");
  }
  if (!["Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"].includes(data.role)) {
    throw new Error("Choose a valid campus role.");
  }
  if (String(data.password || "").length < 10) throw new Error("Passwords must contain at least 10 characters.");
  if (getAll("users").some((person) => person.email.toLowerCase() === data.email.trim().toLowerCase())) {
    throw new Error("That email address is already in use.");
  }

  const { error } = await supabase.functions.invoke("admin-create-user", {
    body: {
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone || "",
      role: data.role,
      departmentId: data.departmentId || "",
      registerNo: data.registerNo.trim(),
      password: data.password
    }
  });
  if (error) throw new Error(error.message || "Could not create the Supabase login account.");
  await initializeRemoteDatabase();
  const created = getAll("users").find((person) => person.email.toLowerCase() === data.email.trim().toLowerCase());
  if (!created) throw new Error("The Auth account was created, but its directory profile was not returned after synchronization.");
  audit(actor.id, "Created user", created.name);
  return created;
}
export function deleteUser(id, actor) {
  requireRole(actor, SUPER_ADMIN_ROLES, "Only the Super Admin can delete users.");
  const target = getAll("users").find((user) => user.id === id);
  if (!target) throw new Error("User not found.");
  if (target.id === actor.id) throw new Error("You cannot delete your own active Super Admin account.");
  if (target.role === "Super Admin" && getAll("users").filter((user) => user.role === "Super Admin").length <= 1) throw new Error("The last Super Admin account cannot be deleted.");
  remove("users", id);
  audit(actor.id, "Deleted user", id);
}
export function saveDepartment(data, actor) {
  requireRole(actor, SUPER_ADMIN_ROLES, "Only the Super Admin can manage departments.");
  if (!data.name.trim()) throw new Error("Department name is required.");
  const saved = data.id ? update("departments", data.id, data) : insert("departments", data);
  audit(actor.id, data.id ? "Updated department" : "Created department", saved.name); return saved;
}
