import { AppSidebar, AppTopBar } from "@/components/app-sidebar";
import { Toaster } from "@/components/ui/sonner";
import { getServerPrincipal } from "@/server/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Auth gate for EVERY app page — no session → redirect to /login.
  const principal = await getServerPrincipal();
  const user =
    principal.kind === "user"
      ? { name: principal.user.name, email: principal.user.email, role: principal.user.role }
      : null;

  return (
    <div className="flex h-dvh overflow-hidden">
      <AppSidebar user={user} />
      <main className="min-w-0 flex-1 overflow-y-auto bg-surface">
        <AppTopBar user={user} />
        <div className="mx-auto max-w-page p-4 sm:p-6 xl:p-12">{children}</div>
      </main>
      <Toaster position="bottom-right" />
    </div>
  );
}
