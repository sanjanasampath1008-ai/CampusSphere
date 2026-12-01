import { getAll, initializeRemoteDatabase, insert, sessionStore } from "../data/db.js";
import { supabase } from "../data/supabase.js";

function safeUser(user) { const { password: _password, ...safe } = user; return safe; }

export async function authenticate(email, password) {
  if (supabase) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message || "That email and password combination does not match.");
    try {
      await initializeRemoteDatabase();
      const user = getAll("users").find((x) => x.email.toLowerCase() === email.toLowerCase());
      if (!user) throw new Error("This account is not listed in the campus directory.");
      if (user.status === "pending") throw new Error("Your account is waiting for Super Admin approval.");
      if (user.status === "rejected") throw new Error("Your sign-up request was rejected.");
      return safeUser(user);
    } catch (error) {
      await supabase.auth.signOut();
      throw error;
    }
  }

  const user = getAll("users").find((x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
  if (!user) throw new Error("That email and password combination does not match.");
  if (user.status === "pending") throw new Error("Your account is waiting for Super Admin approval.");
  if (user.status === "rejected") throw new Error("Your sign-up request was rejected.");
  const safe = safeUser(user); sessionStore.write(safe); return safe;
}

export async function loginAs(id) {
  const user = getAll("users").find((x) => x.id === id);
  if (!user) throw new Error("Demo account not found.");
  if (supabase) return authenticate(user.email, "Pass@123");
  const safe = safeUser(user); sessionStore.write(safe); return safe;
}

export async function signUpAccount(profile) {
  if (!profile.name?.trim() || !profile.email?.includes("@") || !profile.phone?.trim()) {
    throw new Error("Complete all account details.");
  }
  if (!["Student", "Faculty/Staff"].includes(profile.role)) throw new Error("Sign-ups are allowed only for Students and Faculty/Staff.");
  if (!profile.registerNo?.trim()) throw new Error("Register number or staff ID is required.");
  if (String(profile.password || "").length < 10) throw new Error("Password must contain at least 10 characters.");

  if (getAll("users").some((user) => user.email.toLowerCase() === profile.email.toLowerCase())) {
    throw new Error("An account already exists with this email.");
  }

  if (supabase) {
    const { error: signUpError } = await supabase.auth.signUp({
      email: profile.email,
      password: profile.password,
      options: { data: { name: profile.name, role: profile.role } }
    });
    if (signUpError) throw new Error(signUpError.message);
  }

  const pending = insert("users", {
    name: profile.name.trim(),
    email: profile.email.trim().toLowerCase(),
    phone: profile.phone.trim(),
    password: supabase ? undefined : profile.password,
    role: profile.role,
    departmentId: profile.departmentId,
    registerNo: profile.registerNo.trim(),
    status: "pending"
  });
  if (supabase) {
    const { error } = await supabase.rpc("submit_campus_signup", {
      p_email: profile.email.trim().toLowerCase(),
      p_name: profile.name.trim(),
      p_phone: profile.phone.trim(),
      p_role: profile.role,
      p_department_id: profile.departmentId,
      p_register_no: profile.registerNo.trim()
    });
    if (error) throw new Error(error.message);
  }
  return pending;
}

export async function restoreSession() {
  if (!supabase) return sessionStore.read();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const email = data.session?.user?.email;
  if (!email) return null;
  await initializeRemoteDatabase();
  const user = getAll("users").find((record) => record.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    await supabase.auth.signOut();
    return null;
  }
  if (user.status === "pending") {
    await supabase.auth.signOut();
    throw new Error("Your account is waiting for Super Admin approval.");
  }
  return safeUser(user);
}

export async function logout() {
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
  sessionStore.clear();
}
