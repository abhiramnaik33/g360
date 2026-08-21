import { Pandal } from "../models/index.js";
import { pandalScope } from "../middleware/auth.js";
import type { SessionUser } from "../lib/auth.js";

/**
 * Row-level scoping for collections that hang off a pandal.
 *
 * Prisma could express "complaints whose pandal matches this filter" as a
 * nested `where`; Mongo cannot join, so we resolve the scope to a concrete id
 * list once and reuse it. `null` means "no restriction" — the caller should
 * then omit the pandal clause entirely rather than matching against a list.
 */
export async function scopedPandalIds(user: SessionUser): Promise<string[] | null> {
  const scope = pandalScope(user);
  if (Object.keys(scope).length === 0) return null;
  const ids = await Pandal.find(scope).distinct("_id");
  return ids.map(String);
}

/** Builds the `pandal` clause for a query, or an empty object when unscoped. */
export function pandalClause(ids: string[] | null): Record<string, unknown> {
  return ids === null ? {} : { pandal: { $in: ids } };
}
