import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { authService } from "@/server/services/auth.service";
import { SESSION_COOKIE } from "@/server/auth/credentials";
import { toErrorResponse } from "@/server/api/errors";

const Body = z.object({ email: z.email(), password: z.string().min(1) });

/** Credential login → httpOnly session cookie (7d). */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "email and password required" },
        { status: 400 },
      );
    }
    const { token, user } = await authService.login(parsed.data.email, parsed.data.password);
    const res = NextResponse.json({ success: true, data: { user } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    const { body, status } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
