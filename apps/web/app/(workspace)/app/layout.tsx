import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { PREVIEW_COOKIE, SESSION_COOKIE } from "@/lib/server-api";

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE);
  const preview =
    process.env.NODE_ENV !== "production" &&
    cookieStore.get(PREVIEW_COOKIE)?.value === "1";
  if (!session && !preview) redirect("/login");

  return <WorkspaceShell preview={preview}>{children}</WorkspaceShell>;
}
