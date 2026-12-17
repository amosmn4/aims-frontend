import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import AssignmentOutlined from "@mui/icons-material/AssignmentOutlined";
import WaterDropOutlined from "@mui/icons-material/WaterDropOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import ExpandMoreOutlined from "@mui/icons-material/ExpandMoreOutlined";
import AppsOutlined from "@mui/icons-material/AppsOutlined";
import { ReportingNotifications } from "./reporting/ReportingNotifications";
import "./reporting/reporting.css";
import { Link, useLocation } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  FileText,
  Building2,
  Briefcase,
  FolderLock,
  Users,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Gavel,
  Inbox,
  Store,
  Logout,
} from "./icons";
import { canViewDepartments, useRole } from "@/lib/role";
import { canSeeBusinesses, canSeeRequests, canSeeTenders } from "@/lib/business";
import { useBusinessAccess } from "@/lib/access";
import { useWorkspace } from "@/lib/workspace";
import { useAccount } from "@/lib/account";
import { Avatar, Card } from "./kit";
import { cn } from "@/lib/utils";
import { moduleAccess } from "@/lib/modules";
import { Button } from "./ui/button";
import { isDemo } from "@/lib/api";
import { CeoImpersonationControl } from "./CeoImpersonationControl";
import { ThemeToggle } from "./ThemeToggle";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/reporting", label: "Reporting", icon: AssignmentOutlined },
  { to: "/inventory", label: "Inventory", icon: Inventory2Outlined },
  { to: "/tenders", label: "Tenders", icon: Gavel },
  { to: "/client-requests", label: "Client requests", icon: Inbox },
  { to: "/departments", label: "Departments", icon: Building2 },
  { to: "/clients", label: "Clients", icon: Briefcase },
  { to: "/businesses", label: "Businesses", icon: Store },
  { to: "/documents", label: "Documents", icon: FolderLock },
  { to: "/people", label: "Staff", icon: Users },
  { to: "/water", label: "Water Project", icon: WaterDropOutlined },
  { to: "/marketing/blog", label: "Blog", icon: FileText },
  { to: "/payment-ledger", label: "Amsol Pay", icon: ReceiptLongOutlined },
] as const;
const ceoSections = [
  {
    label: "Workspace",
    items: ["/", "/tasks", "/projects", "/reporting", "/departments", "/people"],
  },
  { label: "Business", items: ["/businesses", "/clients", "/tenders", "/documents"] },
  {
    label: "Other modules",
    items: ["/inventory", "/water", "/marketing/blog", "/payment-ledger"],
  },
] as const;
const ceoLabels: Partial<Record<string, string>> = {
  "/": "CEO dashboard",
  "/businesses": "Businesses & finance",
};
const systemAdminNav = [
  { to: "/system-admin", label: "System administration", icon: Settings },
  { to: "/settings", label: "My account", icon: Users },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { mode, setMode, me } = useRole();
  const { account, signOut, error: accountError, retry, reconnecting } = useAccount();
  const { pathname, searchStr } = useLocation();
  const { businesses, tenders, clientRequests, people, deptName, settings, storageError } =
    useWorkspace();
  const access = useBusinessAccess();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const compact = collapsed && !mobileOpen;
  const [manualGroups, setManualGroups] = useState<{
    path: string;
    open: Partial<Record<"reporting" | "client" | "modules", boolean>>;
  }>({ path: "", open: {} });
  const activeGroups = {
    reporting: ["/reporting", "/reports", "/weekly-brief", "/weekly-settings"].includes(pathname),
    client: pathname.startsWith("/clients") || pathname.startsWith("/client-requests"),
    modules: ceoSections[2].items.some((to) => pathname.startsWith(to)),
  };
  const groupOpen = (group: keyof typeof activeGroups) =>
    manualGroups.path === pathname && manualGroups.open[group] !== undefined
      ? !!manualGroups.open[group]
      : activeGroups[group];
  const toggleGroup = (group: keyof typeof activeGroups) =>
    setManualGroups((current) => ({
      path: pathname,
      open: { ...(current.path === pathname ? current.open : {}), [group]: !groupOpen(group) },
    }));
  const reportingOpen = groupOpen("reporting");
  const clientOpen = groupOpen("client");
  const modulesOpen = groupOpen("modules");
  const ceoNav = mode === "ceo" && account?.role !== "system_admin";
  const reportingView =
    new URLSearchParams(searchStr).get("view") ?? (mode === "ceo" ? "overview" : "weekly-plan");
  const reportingLinks =
    mode === "ceo"
      ? ([
          { view: "overview", label: "Overview" },
          { view: "team-plans", label: "Team Plans" },
          { view: "team-reports", label: "Weekly Reports" },
          { view: "monthly", label: "Monthly Reports" },
          { view: "performance", label: "Performance" },
        ] as const)
      : ([
          { view: "weekly-plan", label: "Weekly Plan" },
          { view: "weekly-report", label: "Weekly Reporting" },
          { view: "monthly", label: "Monthly Reporting" },
          { view: "submissions", label: "My Submissions" },
        ] as const);
  const reportingPage =
    account?.role !== "system_admin" &&
    (pathname === "/reporting" ||
      pathname === "/reports" ||
      pathname === "/weekly-reports" ||
      (pathname === "/" && mode === "staff"));
  const visible = (account?.role === "system_admin" ? systemAdminNav : nav).filter(
    (item) =>
      (item.to !== "/payment-ledger" || !!moduleAccess(account, "ledger")) &&
      (item.to !== "/water" || !!moduleAccess(account, "water")) &&
      (item.to !== "/marketing/blog" || !!moduleAccess(account, "blog")) &&
      (item.to !== "/inventory" || !!moduleAccess(account, "inventory")) &&
      (item.to !== "/departments" || canViewDepartments(mode)) &&
      (item.to !== "/people" || mode === "ceo") &&
      (item.to !== "/tenders" ||
        (isDemo ? canSeeTenders(mode, me.id, tenders) : !!moduleAccess(account, "tender"))) &&
      (item.to !== "/client-requests" ||
        canSeeRequests(
          mode,
          me.id,
          me.dept,
          clientRequests,
          people,
          access.permissions?.filter((grant) => grant.manage).map((grant) => grant.business),
        )) &&
      (item.to !== "/businesses" || canSeeBusinesses(mode, me.id, me.dept, businesses, access)),
  );
  const restricted =
    (account?.role === "system_admin" &&
      pathname !== "/system-admin" &&
      pathname !== "/settings") ||
    (pathname.startsWith("/payment-ledger") && !moduleAccess(account, "ledger")) ||
    ((pathname === "/water" || pathname.startsWith("/water/")) &&
      !moduleAccess(account, "water")) ||
    (pathname.startsWith("/marketing/blog") && !moduleAccess(account, "blog")) ||
    (pathname.startsWith("/inventory") && !moduleAccess(account, "inventory")) ||
    (pathname.startsWith("/tenders") && !isDemo && !moduleAccess(account, "tender")) ||
    (pathname.startsWith("/departments") && !canViewDepartments(mode)) ||
    (pathname === "/admin" && mode !== "ceo");
  const ceoLabelClass =
    "px-2.5 pb-1 pt-3 text-[10px] uppercase tracking-[0.14em] text-sidebar-foreground/60";
  const ceoLinkClass = ceoNav ? "gap-3 rounded-[9px] px-3 py-2 text-[13px]" : "";
  const activeClass = "bg-sidebar-accent !text-sidebar-foreground font-medium";
  const close = () => setMobileOpen(false);
  const renderItem = (item: (typeof visible)[number]) => {
    const label = ceoNav ? (ceoLabels[item.to] ?? item.label) : item.label;
    if (item.to === "/reporting") {
      const title = ceoNav ? "Reports" : "Reporting";
      return (
        <div key="reporting">
          {compact ? (
            <Link to="/reporting" title={title} className="nav-link" onClick={close}>
              <AssignmentOutlined className="h-4 w-4" />
            </Link>
          ) : (
            <button
              className={cn("nav-link w-full text-left", ceoLinkClass)}
              aria-expanded={reportingOpen}
              onClick={() => toggleGroup("reporting")}
            >
              <AssignmentOutlined className="h-4 w-4" />
              <span className="flex-1">{title}</span>
              <ExpandMoreOutlined className={reportingOpen ? "rotate-180" : ""} fontSize="small" />
            </button>
          )}
          {!compact && reportingOpen && (
            <div className="report-nav-children">
              {reportingLinks.map((link) =>
                link.view === "monthly" ? (
                  <Link
                    key="monthly"
                    to="/reports"
                    className={pathname === "/reports" ? "active" : ""}
                    onClick={close}
                  >
                    {link.label}
                  </Link>
                ) : (
                  <Link
                    key={link.view}
                    to="/reporting"
                    search={{ view: link.view }}
                    className={
                      pathname === "/reporting" && reportingView === link.view ? "active" : ""
                    }
                    onClick={close}
                  >
                    {link.label}
                  </Link>
                ),
              )}
            </div>
          )}
        </div>
      );
    }
    if (ceoNav && item.to === "/clients") {
      const children = visible.filter(
        (entry) => entry.to === "/clients" || entry.to === "/client-requests",
      );
      return (
        <div key="client">
          {compact ? (
            <Link to="/clients" title="Client" className="nav-link" onClick={close}>
              <Briefcase className="h-4 w-4" />
            </Link>
          ) : (
            <button
              className={cn("nav-link w-full text-left", ceoLinkClass)}
              aria-expanded={clientOpen}
              onClick={() => toggleGroup("client")}
            >
              <Briefcase className="h-4 w-4" />
              <span className="flex-1">Client</span>
              <ExpandMoreOutlined className={clientOpen ? "rotate-180" : ""} fontSize="small" />
            </button>
          )}
          {!compact && clientOpen && (
            <div className="report-nav-children">
              {children.map((entry) => (
                <Link
                  key={entry.to}
                  to={entry.to}
                  className={pathname.startsWith(entry.to) ? "active" : ""}
                  onClick={close}
                >
                  {entry.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      );
    }
    return (
      <Link
        key={item.to}
        to={item.to}
        title={compact ? label : undefined}
        onClick={close}
        activeOptions={{ exact: item.to === "/" }}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
          ceoLinkClass,
        )}
        activeProps={{ className: activeClass }}
      >
        <item.icon className="h-4 w-4 shrink-0" />
        {!compact && label}
      </Link>
    );
  };
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={cn(
          "top-0 z-40 h-screen shrink-0 flex-col overflow-y-auto bg-sidebar text-sidebar-foreground md:sticky md:flex",
          mobileOpen ? "fixed left-0 flex w-60" : "hidden",
          compact ? "md:w-16" : ceoNav ? "md:w-61" : "md:w-56",
        )}
      >
        <div className={cn("pb-6 pt-6", compact ? "px-2" : ceoNav ? "px-4" : "px-5")}>
          {!compact ? (
            <>
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                aria-label="Amsol Ops home"
                className="inline-flex h-11.5 max-w-full items-center rounded-[10px] bg-white px-2.75"
              >
                <img src="/amsol-logo.png" alt="Amsol" className="h-9 w-auto object-contain" />
              </Link>
              <div className="mt-3 text-xs text-sidebar-foreground/70">{settings.company}</div>
            </>
          ) : (
            <Link
              to="/"
              aria-label="Dashboard"
              className="block text-center font-display text-2xl font-bold"
            >
              A.
            </Link>
          )}
        </div>
        <nav
          aria-label="Main navigation"
          className={cn("flex-1", ceoNav ? "grid content-start gap-0.5 px-4" : "space-y-0.5 px-3")}
        >
          {ceoNav ? (
            <>
              {ceoSections.map((section) => {
                const items = section.items.flatMap((to) => {
                  const found = visible.find((item) => item.to === to);
                  return found ? [found] : [];
                });
                if (!items.length) return null;
                if (section.label === "Other modules" && !compact)
                  return (
                    <div key={section.label} className="mt-2">
                      <button
                        className={cn("nav-link w-full text-left", ceoLinkClass)}
                        aria-expanded={modulesOpen}
                        onClick={() => toggleGroup("modules")}
                      >
                        <AppsOutlined className="h-4 w-4" />
                        <span className="flex-1">Other modules</span>
                        <ExpandMoreOutlined
                          className={modulesOpen ? "rotate-180" : ""}
                          fontSize="small"
                        />
                      </button>
                      {modulesOpen && (
                        <div className="report-nav-children">
                          {items.map((entry) => (
                            <Link
                              key={entry.to}
                              to={entry.to}
                              className={pathname.startsWith(entry.to) ? "active" : ""}
                              onClick={close}
                            >
                              {entry.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                return (
                  <div key={section.label} className="grid gap-0.5">
                    {!compact && <div className={ceoLabelClass}>{section.label}</div>}
                    {items.map(renderItem)}
                  </div>
                );
              })}
              <div className="grid gap-0.5">
                {!compact && <div className={ceoLabelClass}>Administration</div>}
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className={cn("nav-link", ceoLinkClass)}
                  activeProps={{
                    className: "bg-sidebar-accent !text-sidebar-foreground font-medium",
                  }}
                  title="Settings"
                >
                  <Settings className="h-4 w-4" />
                  {!compact && "Settings"}
                </Link>
                <Link
                  to="/settings"
                  onClick={() => setMobileOpen(false)}
                  className={cn("nav-link", ceoLinkClass)}
                  activeProps={{
                    className: "bg-sidebar-accent !text-sidebar-foreground font-medium",
                  }}
                  title="My account"
                >
                  <Users className="h-4 w-4" />
                  {!compact && "My account"}
                </Link>
              </div>
            </>
          ) : (
            visible.map(renderItem)
          )}
          {!ceoNav && account?.role !== "system_admin" && (
            <Link
              to="/settings"
              onClick={() => setMobileOpen(false)}
              className="nav-link"
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-foreground font-medium" }}
              title="My account"
            >
              <Settings className="h-4 w-4" />
              {!compact && "My account"}
            </Link>
          )}
        </nav>
        <div className="m-3 space-y-3 border-t border-sidebar-border pt-4">
          {!compact && (
            <>
              <div className="flex items-center gap-2">
                <Avatar name={me.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium">{me.name}</div>
                  <div className="truncate text-[10px] text-sidebar-foreground/70">
                    {me.dept ? deptName(me.dept) : "Executive"}
                  </div>
                </div>
              </div>
              {mode !== "ceo" && account?.role !== "system_admin" && (
                <select
                  aria-label="Workspace view"
                  value={mode}
                  onChange={(event) => setMode(event.target.value as "staff" | "department")}
                  className="w-full rounded border border-sidebar-border bg-sidebar p-2 text-xs"
                >
                  <option value="staff">My workspace</option>
                  <option value="department">My department workspace</option>
                </select>
              )}
            </>
          )}
          <Button
            variant="ghost"
            className="w-full justify-start bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-accent/80 hover:text-sidebar-foreground"
            onClick={signOut}
            aria-label="Sign out"
          >
            <Logout className="h-4 w-4" />
            {!collapsed && "Sign out"}
          </Button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-5 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <PanelLeftOpen />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            {account?.role !== "system_admin" && <ReportingNotifications />}
            <Avatar name={me.name} size="sm" />
            <CeoImpersonationControl placement="topbar" />
          </div>
        </header>
        <main
          className={cn(
            "min-w-0 px-5 py-7 lg:px-8",
            reportingPage && "report-content reporting-active",
          )}
        >
          {accountError && (
            <div role="status" className="mb-5 rounded-lg border bg-muted/30 p-4 text-sm">
              <p className="mb-1 font-medium">Connection paused</p>
              <p>{accountError}</p>
              <Button variant="outline" className="mt-3" disabled={reconnecting} onClick={retry}>
                {reconnecting ? "Reconnecting..." : "Reconnect"}
              </Button>
            </div>
          )}
          {storageError && (
            <p role="alert" className="mb-5 rounded-lg border p-4 text-sm text-destructive">
              {storageError}
            </p>
          )}
          {restricted ? (
            <Card>
              <h1 className="font-display text-xl font-semibold">Access restricted</h1>
              <p className="my-3 text-muted-foreground">
                {pathname.startsWith("/water") ||
                pathname.startsWith("/marketing/blog") ||
                pathname.startsWith("/payment-ledger")
                  ? "Ask the CEO to assign this module to your account in Settings."
                  : "This page is available to the CEO account."}
              </p>
              <Link to="/" className="text-primary underline">
                Return to dashboard
              </Link>
            </Card>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
