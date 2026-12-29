import { WorkspaceShell } from "@/components/WorkspaceShell";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    redirect("/login");
  }
  return <WorkspaceShell />;
}
