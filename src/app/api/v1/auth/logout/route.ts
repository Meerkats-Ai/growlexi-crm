import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/server/auth/credentials";

/** Clear the session cookie. */
export async function POST(): Promise<NextResponse> {
  const res = NextResponse.json({ success: true, data: null });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
