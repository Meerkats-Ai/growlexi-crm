import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import { AppError, toErrorResponse } from "./errors";
import { authenticateSession } from "@/server/auth/neon-auth";
import { authenticateApiKey, requireKeyScope } from "@/server/auth/api-key";
import { requireRole } from "@/server/auth/rbac";
import { writeAudit } from "@/server/audit/log";
import type { Principal, Role } from "@/server/auth/types";

/**
 * THE API FACTORY — every route.ts is 3 lines:
 *
 *   export const GET = createHandler({
 *     auth: "session", roles: ["rep", "manager", "admin"],
 *     query: DealListQuery,
 *     handler: (ctx) => dealService.list(ctx.query),
 *   });
 *
 * Pipeline: authenticate → authorize → validate → controller → uniform
 * response. Mutations are audit-logged (fire-and-forget).
 */

export type Ctx<B = unknown, Q = unknown> = {
  req: NextRequest;
  principal: Principal;
  body: B;
  query: Q;
  params: Record<string, string>;
};

type HandlerOpts<B, Q> = {
  auth: "session" | "external-key" | "public";
  /** Required roles for session auth. Default: any authenticated user. */
  roles?: Role[];
  /** Required scope for external-key auth. Default: read. */
  keyScope?: "read" | "write";
  body?: ZodType<B>;
  query?: ZodType<Q>;
  /** Audit action name — presence turns on audit logging (use on mutations). */
  audit?: string;
  handler: (ctx: Ctx<B, Q>) => Promise<unknown>;
};

export function createHandler<B = unknown, Q = unknown>(opts: HandlerOpts<B, Q>) {
  return async (
    req: NextRequest,
    routeCtx?: { params?: Promise<Record<string, string>> },
  ): Promise<NextResponse> => {
    try {
      // 1 — authenticate
      let principal: Principal;
      if (opts.auth === "session") {
        principal = await authenticateSession(req);
      } else if (opts.auth === "external-key") {
        principal = await authenticateApiKey(req);
        requireKeyScope(principal, opts.keyScope ?? "read");
      } else {
        principal = { kind: "api_key", apiKey: { id: "public" } as never };
      }

      // 2 — authorize
      if (opts.auth === "session" && opts.roles) requireRole(principal, opts.roles);

      // 3 — validate
      const params = routeCtx?.params ? await routeCtx.params : {};
      let body = undefined as B;
      if (opts.body) {
        const raw = await req.json().catch(() => {
          throw AppError.badRequest("Invalid JSON body");
        });
        const parsed = opts.body.safeParse(raw);
        if (!parsed.success) throw AppError.validation(parsed.error.issues);
        body = parsed.data;
      }
      let query = undefined as Q;
      if (opts.query) {
        const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
        const parsed = opts.query.safeParse(raw);
        if (!parsed.success) throw AppError.validation(parsed.error.issues);
        query = parsed.data;
      }

      // 4 — run controller
      const result = await opts.handler({ req, principal, body, query, params });

      // 5 — audit mutations (fire-and-forget)
      if (opts.audit) {
        void writeAudit(principal, opts.audit, params.id ?? null, body ?? null);
      }

      // 6 — uniform response
      return NextResponse.json({ success: true, data: result ?? null });
    } catch (err) {
      const { body: errBody, status } = toErrorResponse(err);
      return NextResponse.json(errBody, { status });
    }
  };
}
