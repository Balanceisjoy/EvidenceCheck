import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { handleRequest } from "./server.js";

const dist = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
const hash = (value) => createHash("sha256").update(value).digest();
const minute = 60_000;
const day = 24 * 60 * minute;
const perMinute = 10;
const perDay = 100;

export function reviewerAccess(env) {
  const { REVIEWER_USER: user, REVIEWER_PASSWORD: password } = env;
  const archive = URL.parse(env.ETHEREUM_ARCHIVE_RPC_URL ?? "");
  if (
    !/^[A-Za-z0-9._-]{1,64}$/.test(user ?? "") ||
    !/^[!-~]{20,128}$/.test(password ?? "") ||
    !env.ETHERSCAN_API_KEY?.trim() ||
    archive?.origin !== "https://eth-mainnet.g.alchemy.com" ||
    !/^\/v2\/[\w-]+$/.test(archive.pathname) ||
    archive.username ||
    archive.password ||
    archive.search ||
    archive.hash
  ) {
    throw new Error("Invalid reviewer service configuration.");
  }
  const token = Buffer.from(user + ":" + password).toString("base64");
  return { authorization: hash(token) };
}

export function reviewerConfig(env) {
  const { PORT } = env;
  if (!/^[1-9]\d{0,4}$/.test(PORT ?? "") || Number(PORT) > 65535) {
    throw new Error("Invalid reviewer service configuration.");
  }
  return { ...reviewerAccess(env), port: Number(PORT), host: "0.0.0.0" };
}

// Load only the Vite entry page and its local JS/CSS bundles at startup.
function loadFrontend(directory) {
  const html = readFileSync(join(directory, "index.html"), "utf8");
  const files = new Map();
  files.set("/", ["text/html", html]);
  files.set("/index.html", files.get("/"));
  for (const [, path, extension] of html.matchAll(
    /(?:src|href)="(\/assets\/[\w-]+\.(js|css))"/g,
  )) {
    const type = extension === "js" ? "text/javascript" : "text/css";
    files.set(path, [type, readFileSync(join(directory, path))]);
  }
  if (![...files.keys()].some((path) => path.endsWith(".js")))
    throw new Error("Missing frontend bundle.");
  return files;
}

function limited(response, seconds) {
  response.writeHead(429, { "Retry-After": String(seconds) });
  response.end("Too many requests. Try again later.");
}

export function createReviewerServer(config, directory = dist, now = Date.now) {
  return createServer(createReviewerHandler(config, directory, now));
}

export function createReviewerHandler(
  config,
  directory = dist,
  now = Date.now,
) {
  const files = loadFrontend(directory);
  // Shared budgets cannot be multiplied by changing client addresses or proxy headers.
  const failures = [];
  const lookups = [];
  let busy = false;
  let nextLookup = 0;

  return async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Robots-Tag", "noindex, nofollow");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self' https://ethereum-sepolia-rpc.publicnode.com https://sepolia.drpc.org; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    );
    const time = now();
    if (
      config.start !== undefined &&
      !(time >= config.start && time < config.end)
    ) {
      response.writeHead(403);
      return response.end("Outside the review window.");
    }
    if (!Number.isFinite(config.publicUntil) || time >= config.publicUntil) {
      while (failures.length && failures[0] <= time - minute) failures.shift();
      if (failures.length >= 10) return limited(response, 60);
      const header = request.headers.authorization;
      const token = /^Basic ([A-Za-z0-9+/]+=*)$/i.exec(header ?? "")?.[1];
      if (!token || !timingSafeEqual(hash(token), config.authorization)) {
        if (header) failures.push(time);
        response.writeHead(401, {
          "WWW-Authenticate": 'Basic realm="EvidenceCheck reviewer"',
        });
        return response.end("Authentication required.");
      }
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      return response.end();
    }
    const path = request.url.split("?")[0];
    const file = files.get(path);
    if (file) {
      response.writeHead(200, { "Content-Type": file[0] + "; charset=utf-8" });
      return response.end(file[1]);
    }
    if (path === "/health") return handleRequest(request, response);
    if (!path.startsWith("/api/transactions/")) {
      response.writeHead(404);
      return response.end();
    }
    const site = request.headers["sec-fetch-site"];
    if (site && site !== "same-origin" && site !== "none") {
      response.writeHead(403);
      return response.end();
    }
    // Only the standalone server uses a rolling day. Vercel keeps the entire window.
    if (config.end === undefined) {
      while (lookups.length && lookups[0] <= time - day) lookups.shift();
    }
    if (lookups.length >= (config.lookupLimit ?? perDay)) {
      const reset = config.end ?? lookups[0] + day;
      return limited(response, Math.ceil((reset - time) / 1000));
    }
    if (lookups.length >= perMinute && lookups.at(-perMinute) > time - minute) {
      return limited(
        response,
        Math.ceil((lookups.at(-perMinute) + minute - time) / 1000),
      );
    }
    if (busy || time < nextLookup) return limited(response, 1);
    lookups.push(time);
    busy = true;
    try {
      await handleRequest(request, response);
    } finally {
      // Wait after the last upstream call, even if the browser closed early.
      nextLookup = now() + 1000;
      busy = false;
    }
  };
}

if (import.meta.main) {
  const config = reviewerConfig(process.env);
  createReviewerServer(config).listen(config.port, config.host);
}
