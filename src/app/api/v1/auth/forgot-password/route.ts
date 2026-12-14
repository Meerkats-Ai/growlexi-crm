import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { authService } from "@/server/services/auth.service";

const Body = z.object({ email: z.email() });

/** Always 200 — never reveals whether the email exists. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "email required" }, { status: 400 });
  }
  const result = await authService.forgotPassword(parsed.data.email);
  return NextResponse.json({ success: true, data: result });
}
