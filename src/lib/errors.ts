import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { WorkflowError } from "@/lib/workflow/rules";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const unauthorized = () => new HttpError(401, "Please sign in");
export const forbidden = (msg = "You do not have permission to do this") => new HttpError(403, msg);
export const notFound = (what = "Not found") => new HttpError(404, what);
export const conflict = (msg = "This item was changed by someone else. Refresh and try again.") => new HttpError(409, msg);
export const badRequest = (msg: string) => new HttpError(400, msg);

/** Convert any thrown error into a JSON response with the right status code. */
export function toResponse(err: unknown): NextResponse {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof WorkflowError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: 422 });
  }
  if (err instanceof ZodError) {
    const msg = err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  // Unique constraint lost to a concurrent request (e.g. two users given the same email at once)
  if ((err as { code?: string } | null)?.code === "P2002") {
    return NextResponse.json({ error: "This value is already in use" }, { status: 409 });
  }
  console.error(err);
  return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
}

/** Wrap a route handler so thrown errors become JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      return toResponse(err);
    }
  };
}
