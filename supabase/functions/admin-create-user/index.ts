import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const roles = new Set([
  "Campus Administrator", "HOD", "Faculty/Staff", "Student",
  "Security Personnel", "Maintenance Staff", "Event Coordinator"
]);

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405, headers: corsHeaders });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    return Response.json({ error: "Authentication is required." }, { status: 401, headers: corsHeaders });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    return Response.json({ error: "Account provisioning is not configured on the server." }, { status: 503, headers: corsHeaders });
  }

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false }
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user?.email) {
    return Response.json({ error: "Your session is invalid or expired." }, { status: 401, headers: corsHeaders });
  }

  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  const { data: callerAccess, error: accessError } = await admin
    .from("campus_access")
    .select("role,enabled")
    .eq("email", callerData.user.email.toLowerCase())
    .maybeSingle();
  if (accessError) {
    return Response.json({ error: "Could not verify account permissions." }, { status: 500, headers: corsHeaders });
  }
  if (!callerAccess?.enabled || callerAccess.role !== "Super Admin") {
    return Response.json({ error: "Only the Super Admin can provision campus accounts." }, { status: 403, headers: corsHeaders });
  }

  let input: Record<string, unknown>;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400, headers: corsHeaders });
  }
  const email = String(input.email || "").trim().toLowerCase();
  const password = String(input.password || "");
  const name = String(input.name || "").trim();
  const role = String(input.role || "");
  const departmentId = String(input.departmentId || "");
  const registerNo = String(input.registerNo || "").trim();
  const phone = String(input.phone || "").trim();
  if (!email.includes("@") || !name || !registerNo || password.length < 10 || !roles.has(role)) {
    return Response.json({ error: "Provide valid account details and a password of at least 10 characters." }, { status: 400, headers: corsHeaders });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name }
  });
  if (createError || !created.user) {
    return Response.json({ error: createError?.message || "Could not create the login account." }, { status: 400, headers: corsHeaders });
  }

  const profile = {
    id: `user-${crypto.randomUUID()}`,
    name,
    email,
    phone,
    role,
    departmentId: departmentId || null,
    registerNo,
    status: "approved"
  };
  const { error: profileError } = await callerClient.from("campus_records").insert({
    collection: "users",
    id: profile.id,
    data: profile
  });
  if (profileError) {
    const { error: rollbackError } = await admin.auth.admin.deleteUser(created.user.id);
    if (rollbackError) {
      return Response.json({
        error: `Profile creation failed and the new login could not be rolled back: ${profileError.message}; ${rollbackError.message}`
      }, { status: 500, headers: corsHeaders });
    }
    return Response.json({ error: `Profile creation failed: ${profileError.message}` }, { status: 400, headers: corsHeaders });
  }

  return Response.json({ profile }, { status: 201, headers: corsHeaders });
});
