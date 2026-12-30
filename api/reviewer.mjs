import { join } from "node:path";
import {
  createReviewerHandler,
  reviewerAccess,
} from "../backend/src/reviewer.js";

function utcTime(value) {
  const time = Date.parse(value);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== value) {
    throw new Error("Invalid reviewer window.");
  }
  return time;
}

// Keep one handler per warm instance. Cold instances share only the fixed UTC window.
export function vercelHandler(env, directory, now) {
  const start = utcTime(env.REVIEWER_START_UTC);
  const end = utcTime(env.REVIEWER_END_UTC);
  if (end <= start || end - start > 7 * 86400000)
    throw new Error("Invalid reviewer window.");
  const publicUntil = env.REVIEWER_PUBLIC_UNTIL_UTC
    ? utcTime(env.REVIEWER_PUBLIC_UNTIL_UTC)
    : undefined;

  if (
    publicUntil !== undefined &&
    (publicUntil <= start || publicUntil > end)
  ) {
    throw new Error("Invalid public reviewer window.");
  }

  const serve = createReviewerHandler(
    {
      ...reviewerAccess(env),
      start,
      end,
      publicUntil,
      lookupLimit: 30,
    },
    directory,
    now,
  );
  return (req, res) => {
    // Vercel can expose either the original URL or the internal rewrite target.
    const url = new URL(req.url, "https://reviewer.invalid");
    if (
      url.pathname === "/api/reviewer" ||
      url.searchParams.has("reviewPath")
    ) {
      const path =
        url.pathname === "/api/reviewer"
          ? "/" + (url.searchParams.get("reviewPath") ?? "")
          : url.pathname;
      url.searchParams.delete("reviewPath");
      req.url = path + url.search;
    }
    return serve(req, res);
  };
}

let handler;
export default async function reviewer(req, res) {
  try {
    handler ??= vercelHandler(
      process.env,
      join(process.cwd(), "frontend", "dist"),
    );
    await handler(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(503, { "Cache-Control": "no-store" });
    res.end("Reviewer service unavailable.");
  }
}
