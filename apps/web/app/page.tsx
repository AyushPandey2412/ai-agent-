import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PREVIEW_COOKIE, SESSION_COOKIE } from "@/lib/server-api";

export default async function HomePage() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE);
  const preview =
    process.env.NODE_ENV !== "production" &&
    cookieStore.get(PREVIEW_COOKIE)?.value === "1";
  redirect(session || preview ? "/app" : "/login");
}
