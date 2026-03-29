import { NextRequest } from "next/server";

/**
 * V1 demo: real deployments should use Clerk/Auth0 + DB role checks.
 * Inventory mutations require header x-owner-key matching OWNER_API_KEY.
 */
export function assertOwnerKey(req: NextRequest): void {
  const key = process.env.OWNER_API_KEY;
  if (!key) {
    throw new Error("OWNER_API_KEY is not configured");
  }
  const provided = req.headers.get("x-owner-key");
  if (provided !== key) {
    const err = new Error("Forbidden");
    (err as Error & { status: number }).status = 403;
    throw err;
  }
}

export function getOwnerKeyErrorStatus(err: unknown): number {
  if (err && typeof err === "object" && "status" in err) {
    const s = (err as { status?: number }).status;
    if (typeof s === "number") return s;
  }
  return 500;
}
