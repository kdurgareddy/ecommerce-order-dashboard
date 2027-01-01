import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { HttpError } from "./errors.js";

/** Wrap async handlers so rejected promises reach the error middleware. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  return schema.parse(data);
}

// Postgres INTEGER (int4) upper bound; larger ids can't exist and would make pg throw.
const MAX_ID = 2_147_483_647;

/**
 * Read a numeric route param such as `:id`. Anything that isn't a whole number
 * from 1 to MAX_ID is a 400, so junk like `/orders/abc` never reaches Postgres
 * (where `NaN` or an out-of-range value would surface as a 500).
 */
export function idParam(req: Request, name = "id"): number {
  const raw = req.params[name] ?? "";
  const id = /^[0-9]{1,10}$/.test(raw) ? Number(raw) : NaN;
  if (!(id >= 1 && id <= MAX_ID)) throw new HttpError(400, `invalid ${name}`);
  return id;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({ error: "validation failed", details: err.flatten().fieldErrors });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
    return;
  }
  const pgErr = err as { code?: string; detail?: string };
  if (pgErr?.code === "23505") {
    res.status(409).json({ error: "already exists", details: pgErr.detail });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "internal server error" });
}
