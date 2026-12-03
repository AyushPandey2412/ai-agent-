"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  CircularProgress,
  MenuItem,
  Select,
} from "@mui/material";
import {
  ApiError,
  apiFetch,
  errorMessage,
  type Organization,
} from "@/lib/api";
import styles from "./workspace-shell.module.css";

const navigation = [
  { label: "Overview", href: "/app" },
  { label: "Documents", href: "/app/documents" },
  { label: "Invoices", href: "/app/invoices" },
  { label: "Review queue", href: "/app/reviews" },
  { label: "Bank imports", href: "/app/bank-imports" },
  { label: "Reconciliation", href: "/app/reconciliation" },
  { label: "Reports", href: "/app/reports" },
  { label: "Ask LedgerAI", href: "/app/chat" },
  { label: "Vendors", href: "/app/vendors" },
  { label: "Webhooks", href: "/app/webhooks" },
];

interface OrganizationContextValue {
  organizationId: string;
  ready: boolean;
  hasOrganizations: boolean;
  loadError: string | null;
  preview: boolean;
}

const OrganizationContext = createContext<OrganizationContextValue>({
  organizationId: "",
  ready: false,
  hasOrganizations: false,
  loadError: null,
  preview: false,
});

export function useOrganizationId(): OrganizationContextValue {
  return useContext(OrganizationContext);
}

export function WorkspaceShell({
  children,
  preview,
}: {
  children: ReactNode;
  preview: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeOrganizationId, setActiveOrganizationId] = useState("");
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const organizationsQuery = useQuery({
    queryKey: ["organizations"],
    queryFn: () =>
      apiFetch<{ organizations: Organization[] }>("/organizations"),
  });
  const organizations = organizationsQuery.data?.organizations ?? [];

  useEffect(() => {
    if (!organizationsQuery.data) return;
    const storedId = window.localStorage.getItem("ledgerai.organization");
    const storedOrganization = organizations.find((org) => org.id === storedId);
    const nextOrganization = storedOrganization ?? organizations[0];
    setActiveOrganizationId(nextOrganization?.id ?? "");
    if (nextOrganization) {
      window.localStorage.setItem("ledgerai.organization", nextOrganization.id);
    } else {
      window.localStorage.removeItem("ledgerai.organization");
    }
  }, [organizationsQuery.data]);

  useEffect(() => {
    if (
      organizationsQuery.error instanceof ApiError &&
      organizationsQuery.error.status === 401
    ) {
      router.replace("/login");
      router.refresh();
    }
  }, [organizationsQuery.error, router]);

  const activeOrganization = useMemo(
    () => organizations.find((org) => org.id === activeOrganizationId),
    [activeOrganizationId, organizations],
  );

  const changeOrganization = (organizationId: string) => {
    setActiveOrganizationId(organizationId);
    window.localStorage.setItem("ledgerai.organization", organizationId);
    void queryClient.invalidateQueries();
  };

  const signOut = async () => {
    setLogoutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        setLogoutError("Could not sign out. Please try again.");
        return;
      }
      window.localStorage.removeItem("ledgerai.organization");
      queryClient.clear();
      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError("Could not reach LedgerAI to sign out.");
    }
  };

  return (
    <OrganizationContext.Provider
      value={{
        organizationId: activeOrganizationId,
        ready: organizationsQuery.isSuccess || organizationsQuery.isError,
        hasOrganizations: organizations.length > 0,
        loadError: organizationsQuery.isError
          ? errorMessage(organizationsQuery.error)
          : null,
        preview,
      }}
    >
      <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/app" className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            L
          </span>
          <span>LedgerAI</span>
        </Link>

        <div className={styles.navLabel}>WORKSPACE</div>
        <nav className={styles.navigation} aria-label="Main navigation">
          {navigation.map((item) => {
            const active =
              item.href === "/app"
                ? pathname === item.href
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navLink}${active ? ` ${styles.navActive}` : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span className={styles.navRule} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarBottom}>
          <p>Every record has a trail.</p>
          <span>LEDGERAI · FINANCE OPERATIONS</span>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.mobileBrand}>
            <span className={styles.mark} aria-hidden="true">
              L
            </span>
            LedgerAI
          </div>
          <div className={styles.workspaceSelector}>
            <span className={styles.orgLabel}>WORKSPACE</span>
            {organizationsQuery.isPending ? (
              <CircularProgress size={18} aria-label="Loading workspaces" />
            ) : organizations.length > 0 ? (
              <Select
                size="small"
                value={activeOrganizationId || organizations[0].id}
                onChange={(event) => changeOrganization(event.target.value)}
                aria-label="Select workspace"
                className={styles.orgSelect}
              >
                {organizations.map((organization) => (
                  <MenuItem key={organization.id} value={organization.id}>
                    {organization.name ?? "Unnamed workspace"}
                  </MenuItem>
                ))}
              </Select>
            ) : (
              <span className={styles.orgEmpty}>No workspace yet</span>
            )}
          </div>
          <div className={styles.topbarActions}>
            {preview && <span className={styles.previewTag}>PREVIEW</span>}
            <Button size="small" onClick={signOut}>
              {preview ? "Exit preview" : "Sign out"}
            </Button>
          </div>
        </header>

        <main className={styles.content}>
          {preview && (
            <div className={styles.previewBanner} role="status">
              <strong>Sample data preview</strong>
              <span>Records are illustrative. Uploads and decisions are disabled.</span>
            </div>
          )}
          {logoutError && (
            <Alert severity="error" className={styles.alert}>
              {logoutError}
            </Alert>
          )}
          {organizationsQuery.isSuccess &&
            organizations.length > 1 &&
            !activeOrganization && (
              <Alert severity="info" className={styles.alert}>
                Choose a workspace to view its records.
              </Alert>
            )}
          {organizationsQuery.isSuccess &&
          organizations.length === 0 &&
          pathname !== "/app" ? (
            <Alert severity="info" className={styles.alert}>
              Create a workspace before adding records.{" "}
              <Link href="/app">Go to workspace setup</Link>.
            </Alert>
          ) : (
            children
          )}
        </main>
      </div>
      </div>
    </OrganizationContext.Provider>
  );
}
