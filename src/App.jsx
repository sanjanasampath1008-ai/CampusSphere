import React from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, BookOpen, Building2, CalendarDays, Check, ChevronDown, ClipboardList, ClipboardCheck, DoorOpen, GraduationCap, LayoutDashboard, LogOut, Menu, Moon, Shield, Sun, Users, Wrench, X, Settings as SettingsIcon, PanelLeftClose, PanelLeftOpen, UserRound, ScanLine, FileWarning, FileText, Clock3, CalendarCheck, Search, MessageSquare } from "lucide-react";
import { getAll, sessionStore, themeStore } from "./data/db.js";
import { isSupabaseConfigured } from "./data/supabase.js";
import { logout as logoutUser, restoreSession } from "./services/auth.js";
import { canAccessModule } from "./services/authorization.js";
import { markAllRead, markRead } from "./services/notifications.js";
import { Button, Card, Input, Badge, PageHeading } from "./components.jsx";
import { HomeScreen, UsersScreen, DirectoryScreen, ClassroomsScreen, BookingsScreen, LateScreen, ComplaintsScreen, GatePassScreen, SecurityScreen, EventsScreen, NotificationsScreen, SettingsScreen, ProfileScreen, DepartmentsScreen, AuditScreen, ReportsScreen, ApprovalsScreen } from "./screens.jsx";
import { LandingPage, LoginPage, SignupPage, ForgotPasswordPage, AboutPage, PublicNavbar } from "./pages/PublicPages.jsx";
import RoleHelpChat from "./components/RoleHelpChat.jsx";
import CommunicationsScreen from "./communications.jsx";

const roles = ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"];
const navItems = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Approvals", path: "/approvals", icon: ClipboardCheck },
  { label: "Users", path: "/admin/users", icon: Users, module: "people" },
  { label: "People directory", path: "/directory", icon: Users, module: "directory" },
  { label: "Departments", path: "/admin/departments", icon: Building2, module: "people" },
  { label: "Settings", path: "/admin/settings", icon: SettingsIcon, module: "settings" },
  { label: "Audit Log", path: "/admin/audit", icon: FileWarning, roles: ["Super Admin"] },
  { label: "Reports", path: "/reports", icon: CalendarCheck, roles: ["Super Admin", "Campus Administrator", "HOD"] },
  { label: "Classrooms", path: "/venues", icon: Building2, module: "classrooms" },
  { label: "Hall bookings", path: "/bookings", icon: DoorOpen, module: "bookings" },
  { label: "Late arrivals", path: "/latecomers", icon: Clock3, module: "latecomers" },
  { label: "Complaints", path: "/complaints", icon: FileWarning, module: "complaints" },
  { label: "Gate Pass", path: "/gatepass", icon: ClipboardList, module: "gatepasses" },
  { label: "Gate security", path: "/security", icon: ScanLine, module: "security" },
  { label: "Events", path: "/events", icon: CalendarDays, module: "events" },
  { label: "Notifications", path: "/notifications", icon: Bell, module: "notifications" },
  { label: "Communications", path: "/communications", icon: MessageSquare },
  { label: "My Profile", path: "/profile", icon: UserRound },
  { label: "Help / About", path: "/about", icon: FileText }
];
function navForRole(role) {
  if (!roles.includes(role)) return navItems.filter((item) => item.path === "/dashboard");
  return navItems.filter((item) =>
    (!item.module || canAccessModule(role, item.module)) &&
    (!item.roles || item.roles.includes(role))
  );
}
const pageMap = {
  "/dashboard": { title: "Overview", component: HomeScreen },
  "/approvals": { title: "Approvals", component: ApprovalsScreen, roles: ["Super Admin", "Campus Administrator", "HOD"] },
  "/admin/users": { title: "People", component: UsersScreen, module: "people" },
  "/directory": { title: "People directory", component: DirectoryScreen, module: "directory" },
  "/admin/departments": { title: "Departments", component: DepartmentsScreen, module: "people" },
  "/admin/settings": { title: "Settings", component: SettingsScreen, module: "settings" },
  "/admin/audit": { title: "Audit log", component: AuditScreen, roles: ["Super Admin"] },
  "/reports": { title: "Reports", component: ReportsScreen, roles: ["Super Admin", "Campus Administrator", "HOD"] },
  "/venues": { title: "Classroom information", component: ClassroomsScreen, module: "classrooms" },
  "/bookings": { title: "Hall bookings", component: BookingsScreen, module: "bookings" },
  "/latecomers": { title: "Late arrivals", component: LateScreen, module: "latecomers" },
  "/complaints": { title: "Complaints", component: ComplaintsScreen, module: "complaints" },
  "/gatepass": { title: "Gate passes", component: GatePassScreen, module: "gatepasses" },
  "/security": { title: "Gate security", component: SecurityScreen, module: "security" },
  "/events": { title: "Events", component: EventsScreen, module: "events" },
  "/notifications": { title: "Notifications", component: NotificationsScreen, module: "notifications" },
  "/communications": { title: "Communications", component: CommunicationsScreen },
  "/profile": { title: "My profile", component: ProfileScreen },
  "/about": { title: "About CampusSphere", component: AboutPage }
};

function App() {
  const [user, setUser] = React.useState(() => isSupabaseConfigured ? null : sessionStore.read());
  const [authLoading, setAuthLoading] = React.useState(isSupabaseConfigured);
  const [theme, setTheme] = React.useState(() => themeStore.read());
  const [collapsed, setCollapsed] = React.useState(false), [mobileOpen, setMobileOpen] = React.useState(false);
  const [version, setVersion] = React.useState(0), [toastList, setToastList] = React.useState([]);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false), [profileOpen, setProfileOpen] = React.useState(false);
  const location = useLocation(), navigate = useNavigate();
  const refresh = React.useCallback(() => setVersion((n) => n + 1), []);
  const toast = React.useCallback((message, kind = "success") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToastList((list) => [...list, { id, message, kind }]);
    window.setTimeout(() => setToastList((list) => list.filter((item) => item.id !== id)), 3500);
  }, []);
  React.useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    if (location.pathname === "/forgot-password" && window.location.hash.includes("type=recovery")) {
      setUser(null);
      setAuthLoading(false);
      return undefined;
    }
    let active = true;
    restoreSession()
      .then((savedUser) => { if (active) setUser(savedUser); })
      .catch((error) => { if (active) toast(`Could not connect to Supabase: ${error.message}`, "error"); })
      .finally(() => { if (active) setAuthLoading(false); });
    const handleSyncError = (event) => toast(`Database save failed: ${event.detail?.message || "Please retry."}`, "error");
    window.addEventListener("campussphere:sync-error", handleSyncError);
    return () => {
      active = false;
      window.removeEventListener("campussphere:sync-error", handleSyncError);
    };
  }, [location.pathname, toast]);
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    themeStore.write(theme);
  }, [theme]);
  React.useEffect(() => { setMobileOpen(false); setNotificationsOpen(false); setProfileOpen(false); }, [location.pathname]);
  function login(nextUser) { setUser(nextUser); if (!isSupabaseConfigured) sessionStore.write(nextUser); navigate("/dashboard"); }
  async function logout() {
    try { await logoutUser(); setUser(null); navigate("/"); }
    catch (error) { toast(`Could not sign out: ${error.message}`, "error"); }
  }
  const props = { user, toast, refresh, version };
  const unread = user ? getAll("notifications").filter((n) => n.userId === user.id && !n.read).length : 0;
  if (authLoading) return <main className="auth-loading" role="status">Connecting to CampusSphere...</main>;
  if (!user) return <>
    <Routes>
      <Route path="/" element={<LandingPage theme={theme} onTheme={() => setTheme(theme === "light" ? "dark" : "light")} onLogin={login} />} />
      <Route path="/login" element={<LoginPage onLogin={login} toast={toast} databaseConfigured={isSupabaseConfigured} />} />
      <Route path="/signup" element={<SignupPage toast={toast} />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage toast={toast} />} />
      <Route path="/about" element={<><PublicNavbar theme={theme} onTheme={() => setTheme(theme === "light" ? "dark" : "light")} /><AboutPage /></>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    <ToastStack list={toastList} />
  </>;

  return <div className="app-shell">
    <div className={`screen-overlay ${mobileOpen ? "show" : ""}`} onClick={() => setMobileOpen(false)} />
    <aside className={`sidebar glass-card ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <Link to="/dashboard" className="brand"><div className="brand-mark"><GraduationCap size={22} /></div><div className="brand-name">Campus<span>Sphere</span></div></Link>
      <div className="nav-section">Workspace</div>
      <nav className="nav-list" aria-label="Main navigation">{navForRole(user.role).filter((item) => (!item.module || canAccessModule(user.role, item.module)) && (!item.roles || item.roles.includes(user.role))).map(({ label, path, icon: Icon }) =>
        <Link key={path} to={path} title={collapsed ? label : undefined} className={`nav-link ${location.pathname === path ? "active" : ""}`}><Icon size={17} /><span>{label}{path === "/notifications" && unread > 0 ? ` · ${unread}` : ""}</span></Link>)}</nav>
      <div className="sidebar-bottom"><button className="nav-link collapse-button" onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}<span>Collapse menu</span></button>
        <div className="nav-link"><div className="avatar">{user.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</div><span>{user.role}</span></div></div>
    </aside>
    <main className={`main-area ${collapsed ? "shell-collapsed" : ""}`}>
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileOpen(true)}><Menu size={18} /></button>
        <div className="topbar-search"><GlobalSearch user={user} /></div><div className="topbar-spacer" />
        <button className="icon-button" aria-label={`Toggle ${theme === "light" ? "dark" : "light"} theme`} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={17} /> : <Sun size={17} />}</button>
        <div style={{ position: "relative" }}><button className="icon-button" aria-label="Notifications" onClick={() => { setNotificationsOpen(!notificationsOpen); setProfileOpen(false); }}><Bell size={17} />{unread > 0 && <span className="notification-dot" />}</button>
          {notificationsOpen && <div className="popover glass-card"><div className="popover-head"><strong>Notifications</strong><button className="text-button" onClick={() => { markAllRead(user.id); refresh(); }}>Mark all read</button></div>{getAll("notifications").filter((x) => x.userId === user.id).slice(-5).reverse().map((n) => <button className={`notification-row ${n.read ? "read" : ""}`} key={n.id} onClick={() => { markRead(n.id); refresh(); navigate(n.link || "/notifications"); }}><span className="notification-dot-inline" /><span>{n.message}<small>{new Date(n.createdAt).toLocaleString()}</small></span></button>)}{!getAll("notifications").some((x) => x.userId === user.id) && <div className="popover-empty">You're all caught up.</div>}<Link className="popover-link" to="/notifications">Open notifications →</Link></div>}</div>
        <div style={{ position: "relative" }}><button className="profile-chip" onClick={() => { setProfileOpen(!profileOpen); setNotificationsOpen(false); }} aria-expanded={profileOpen}><div className="avatar">{user.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</div><div className="user-meta"><strong>{user.name.split(" ")[0]}</strong><small>{user.role}</small></div><ChevronDown size={13} /></button>
          {profileOpen && <div className="profile-menu glass-card"><div className="profile-menu-name"><strong>{user.name}</strong><small>{user.email}</small></div><button onClick={logout}><LogOut size={15} /> Sign out</button></div>}</div>
      </header>
      <AnimatePresence mode="wait"><motion.div key={location.pathname} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .18 }}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<Navigate to="/dashboard" replace />} />
          <Route path="/signup" element={<Navigate to="/dashboard" replace />} />
          <Route path="/forgot-password" element={<Navigate to="/dashboard" replace />} />
          <Route path="/people" element={<Navigate to="/admin/users" replace />} />
          <Route path="/classrooms" element={<Navigate to="/venues" replace />} />
          <Route path="/settings" element={<Navigate to="/admin/settings" replace />} />
          <Route path="/gate-passes" element={<Navigate to={`/gatepass${location.search}`} replace />} />
          <Route path="/latecomers/add" element={<Navigate to="/latecomers" replace />} />
          <Route path="/latecomers/reports" element={<Navigate to="/latecomers" replace />} />
          <Route path="/venues/free-room" element={<Navigate to="/venues" replace />} />
          <Route path="/gatepass/request" element={<Navigate to="/gatepass" replace />} />
          <Route path="/gatepass/approvals" element={<Navigate to="/gatepass" replace />} />
          <Route path="/gatepass/security" element={<Navigate to="/security" replace />} />
          <Route path="/gatepass/live-board" element={<Navigate to="/security" replace />} />
          <Route path="/gatepass/history" element={<Navigate to="/gatepass" replace />} />
          <Route path="/events/create" element={<Navigate to="/events" replace />} />
          <Route path="/events/attendance" element={<Navigate to="/events" replace />} />
          <Route path="/events/certificates" element={<Navigate to="/events" replace />} />
          <Route path="/complaints/raise" element={<Navigate to="/complaints" replace />} />
          <Route path="/complaints/tasks" element={<Navigate to="/complaints" replace />} />
          {Object.entries(pageMap).map(([path, page]) => {
            const Screen = page.component;
            const denied = page.module && !canAccessModule(user.role, page.module) || page.roles && !page.roles.includes(user.role);
            return <Route key={path} path={path} element={denied ? <Navigate to="/dashboard" replace /> : <Screen {...props} />} />;
          })}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </motion.div></AnimatePresence>
    </main>
    <RoleHelpChat user={user} />
    <ToastStack list={toastList} />
  </div>;
}
function GlobalSearch({ user }) {
  const [query, setQuery] = React.useState("");
  const navigate = useNavigate();
  const pages = navForRole(user.role).filter((item) => item.path !== "/" && (!item.module || canAccessModule(user.role, item.module)) && (!item.roles || item.roles.includes(user.role)));
  return <div className="global-search-wrap"><div className="search-box"><Search size={15} /><input placeholder="Find a page..." value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { const found = pages.find((x) => x.label.toLowerCase().includes(query.toLowerCase())); if (found) navigate(found.path); } }} /></div>{query && <div className="search-results glass-card">{pages.filter((x) => x.label.toLowerCase().includes(query.toLowerCase())).map((x) => <Link key={x.path} to={x.path} onClick={() => setQuery("")}>{x.label}</Link>)}</div>}</div>;
}
function ToastStack({ list }) {
  return <div className="toast-stack" aria-live="polite">{list.map((item) => <div key={item.id} className={`toast ${item.kind}`} role="status">{item.message}</div>)}</div>;
}
export default App;
