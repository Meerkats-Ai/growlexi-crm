import { redirect } from "next/navigation";
import { authDisabled } from "@/server/auth/dev";

/** With AUTH_DISABLED=true there is nothing to sign in to: go straight to the app. */
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  if (authDisabled()) redirect("/");
  return children;
}
