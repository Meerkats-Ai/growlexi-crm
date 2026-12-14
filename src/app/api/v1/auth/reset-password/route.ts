import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { authService } from "@/server/services/auth.service";
import { toErrorResponse } from "@/server/api/errors";

const Body = z.object({ token: z.string().min(10), password: z.string().min(8) });

/** Consume a single-use reset token and set the new password. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "token and password (min 8 chars) required" },
        { status: 400 },
      );
    }
    await authService.resetPassword(parsed.data.token, parsed.data.password);
    return NextResponse.json({ success: true, data: { ok: true } });
  } catch (err) {
    const { body, status } = toErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
