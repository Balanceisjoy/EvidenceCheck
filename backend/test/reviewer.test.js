import assert from "node:assert/strict";
import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createReviewerServer, reviewerConfig } from "../src/reviewer.js";
import reviewer, { vercelHandler } from "../../api/reviewer.mjs";

const directory = mkdtempSync(join(tmpdir(), "evidencecheck-review-"));
const files = {
  "index.html":
    '<script src="/assets/app-test.js"></script><link href="/assets/app-test.css">',
  "assets/app-test.js": "/* fixture */",
  "assets/app-test.css": "body {}",
  "assets/unlisted.js": "unlisted",
};
mkdirSync(join(directory, "assets"));
for (const [name, content] of Object.entries(files))
  writeFileSync(join(directory, name), content);
after(() => {
  for (const name of Object.keys(files)) unlinkSync(join(directory, name));
  rmdirSync(join(directory, "assets"));
  rmdirSync(directory);
});

const env = {
  PORT: "10000",
  REVIEWER_USER: "test",
  REVIEWER_PASSWORD: "x".repeat(24),
  ETHERSCAN_API_KEY: "test-only",
  ETHEREUM_ARCHIVE_RPC_URL: "https://eth-mainnet.g.alchemy.com/v2/test-only",
};
const authorization =
  "Basic " +
  Buffer.from(env.REVIEWER_USER + ":" + env.REVIEWER_PASSWORD).toString(
    "base64",
  );
const localFetch = globalThis.fetch;
const hash = "0x" + "a".repeat(64);
const path = "/api/transactions/" + hash;

async function setup(
  t,
  upstream = async () => Response.json({ result: null }),
) {
  let time = 0;
  const server = createReviewerServer(
    reviewerConfig(env),
    directory,
    () => time,
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  t.mock.property(process, "env", { ...env });
  const outbound = t.mock.method(globalThis, "fetch", upstream);
  const get = (url, headers = { authorization }) =>
    localFetch(base + url, { headers });
  return {
    get,
    outbound,
    advance(ms) {
      time += ms;
    },
  };
}

test("reviewer startup validates the Render port, login and provider configuration", () => {
  const config = reviewerConfig(env);
  assert.equal(config.port, 10000);
  assert.equal(config.host, "0.0.0.0");
  for (const field of Object.keys(env)) {
    assert.throws(
      () => reviewerConfig({ ...env, [field]: undefined }),
      /Invalid reviewer/,
    );
  }
  for (const override of [
    { PORT: "0" },
    { PORT: "65536" },
    { REVIEWER_USER: "a:b" },
    { REVIEWER_PASSWORD: "short" },
    { ETHERSCAN_API_KEY: " " },
    { ETHEREUM_ARCHIVE_RPC_URL: "https://example.invalid/v2/test-only" },
    {
      ETHEREUM_ARCHIVE_RPC_URL: "http://eth-mainnet.g.alchemy.com/v2/test-only",
    },
  ]) {
    assert.throws(() => reviewerConfig({ ...env, ...override }), {
      message: "Invalid reviewer service configuration.",
    });
  }
  assert.throws(
    () => createReviewerServer(config, join(directory, "missing")),
    { code: "ENOENT" },
  );
});

test("authentication covers HTML, assets, health, API and unknown paths before routing", async (t) => {
  const { get, outbound } = await setup(t);
  for (const url of [
    "/",
    "/index.html",
    "/assets/app-test.js",
    "/assets/app-test.css",
    "/health",
    path,
    "/unknown",
  ]) {
    const res = await get(url, {});
    assert.equal(res.status, 401);
    assert.match(res.headers.get("www-authenticate"), /^Basic /);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
  for (const invalid of ["Bearer bogus", "Basic dGVzdDpiYWQ="]) {
    assert.equal((await get(path, { authorization: invalid })).status, 401);
  }
  assert.equal(outbound.mock.callCount(), 0);
});

test("authenticated service serves only build entries and shares the original API", async (t) => {
  const { get, outbound } = await setup(t);
  for (const [url, type] of [
    ["/", "text/html"],
    ["/assets/app-test.js", "text/javascript"],
    ["/assets/app-test.css", "text/css"],
  ]) {
    const res = await get(url);
    assert.equal(res.status, 200);
    assert.ok(
      res.headers
        .get("content-security-policy")
        .includes(
          "connect-src 'self' https://ethereum-sepolia-rpc.publicnode.com https://sepolia.drpc.org;",
        ),
    );
    assert.ok(res.headers.get("content-type").startsWith(type));
    assert.equal(
      await res.text(),
      files[url === "/" ? "index.html" : url.slice(1)],
    );
  }
  for (const url of [
    "/.env",
    "/backend/.env",
    "/assets/unlisted.js",
    "/assets/%2e%2e%2fserver.js",
    "/src/main.jsx",
  ]) {
    assert.equal((await get(url)).status, 404);
  }
  assert.deepEqual(await (await get("/health")).json(), { status: "ok" });
  assert.equal(
    (await get(path, { authorization, "sec-fetch-site": "cross-site" })).status,
    403,
  );
  assert.equal(outbound.mock.callCount(), 0);
  assert.equal((await get(path)).status, 404);
  assert.equal(outbound.mock.callCount(), 1);
  assert.equal(
    outbound.mock.calls[0].arguments[0].hostname,
    "api.etherscan.io",
  );
});

test("failed login budget blocks repeated guesses and recovers after a minute", async (t) => {
  const { get, advance, outbound } = await setup(t);
  for (let i = 0; i < 10; i++)
    assert.equal(
      (await get("/", { authorization: "Basic invalid" })).status,
      401,
    );
  assert.equal((await get(path)).status, 429);
  advance(60000);
  assert.equal((await get("/")).status, 200);
  assert.equal(outbound.mock.callCount(), 0);
});

test("only an ERC-20 lookup uses Alchemy after linked Etherscan evidence", async (t) => {
  const position = {
    blockNumber: "0x2",
    blockHash: "0x" + "b".repeat(64),
    transactionIndex: "0x0",
  };
  const block = {
    hash: position.blockHash,
    number: "0x2",
    transactions: [hash],
    timestamp: "0x1",
  };
  const contract = "0x" + "1".repeat(40);
  const calls = [];
  const { get, advance } = await setup(t, async (url, options) => {
    if (url.hostname === "api.etherscan.io") {
      const action = url.searchParams.get("action");
      calls.push(action);
      return Response.json({
        result: {
          eth_getTransactionByHash: { ...position, hash, chainId: "0x1" },
          eth_getTransactionReceipt: {
            ...position,
            transactionHash: hash,
            status: "0x1",
            logs: [],
          },
          eth_getBlockByNumber: block,
        }[action],
      });
    }
    assert.equal(url.hostname, "eth-mainnet.g.alchemy.com");
    const { id, method, params } = JSON.parse(options.body);
    calls.push(method);
    if (method === "eth_call") assert.equal(params[1].requireCanonical, true);
    const result = [
      "0x1",
      { ...block, parentHash: "0x" + "c".repeat(64) },
      "0x" + "6".padStart(64, "0"),
    ];
    return Response.json({
      jsonrpc: "2.0",
      id,
      result: result[Math.min(id, 3) - 1],
    });
  });
  const primary = [
    "eth_getTransactionByHash",
    "eth_getTransactionReceipt",
    "eth_getBlockByNumber",
  ];
  assert.equal((await get(path)).status, 200);
  assert.deepEqual(calls, primary);
  advance(1100);
  const evidence = await (await get(path + "?contract=" + contract)).json();
  assert.equal(evidence.token.decimals, 6);
  assert.ok(!JSON.stringify(evidence).includes("test-only"));
  assert.deepEqual(calls, [
    ...primary,
    ...primary,
    "eth_chainId",
    "eth_getBlockByNumber",
    "eth_call",
    "eth_call",
  ]);
});

test("parallel requests and cooldown cannot be bypassed with forwarded addresses", async (t) => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { get, advance, outbound } = await setup(t, async () => {
    started.resolve();
    await finish.promise;
    return Response.json({ result: null });
  });
  const first = get(path);
  await started.promise;
  advance(2000);
  const concurrent = await get(path, {
    authorization,
    "x-forwarded-for": "192.0.2.1",
  });
  finish.resolve();
  await first;
  assert.equal(concurrent.status, 429);
  assert.equal((await get(path)).status, 429);
  advance(1100);
  assert.equal((await get(path)).status, 404);
  assert.equal(outbound.mock.callCount(), 2);
});

test("rolling minute and daily budgets cap provider work and allow static access", async (t) => {
  const { get, advance, outbound } = await setup(t);
  for (let batch = 0; batch < 10; batch++) {
    for (let i = 0; i < 10; i++) {
      assert.equal((await get(path)).status, 404);
      advance(1000);
    }
    const res = await get(path);
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get("retry-after")) > 0);
    advance(50000);
  }
  assert.equal((await get(path)).status, 429);
  assert.equal((await get("/")).status, 200);
  assert.equal(outbound.mock.callCount(), 100);
  advance(86400000);
  assert.equal((await get(path)).status, 404);
});

const start = Date.UTC(2026, 11, 23, 12);
const end = Date.UTC(2026, 11, 29);
const week = 7 * 86400000;
const session = {
  ...env,
  PORT: undefined,
  REVIEWER_START_UTC: new Date(start).toISOString(),
  REVIEWER_END_UTC: new Date(end).toISOString(),
};

async function listen(t, handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  return (route, headers = { authorization }) =>
    localFetch(base + route, { headers });
}

test("Vercel builds Vite privately with Node 24 and routes to one function", () => {
  const root = new URL("../../", import.meta.url);
  const json = (name) => JSON.parse(readFileSync(new URL(name, root), "utf8"));
  const config = json("vercel.json");
  assert.equal(json("package.json").engines.node, "24.x");
  assert.equal(config.framework, null);
  assert.match(config.installCommand, /npm --prefix frontend ci --include=dev/);
  assert.match(config.buildCommand, /npm --prefix frontend run build$/);
  for (const command of [config.installCommand, config.buildCommand]) {
    assert.ok(
      command.startsWith(
        "unset REVIEWER_USER REVIEWER_PASSWORD ETHERSCAN_API_KEY ETHEREUM_ARCHIVE_RPC_URL && ",
      ),
    );
  }
  assert.deepEqual(readdirSync(new URL(config.outputDirectory + "/", root)), [
    "robots.txt",
  ]);
  assert.deepEqual(readdirSync(new URL("api/", root)), ["reviewer.mjs"]);
  assert.equal(
    config.functions["api/reviewer.mjs"].includeFiles,
    "frontend/dist/**",
  );
  assert.equal(config.functions["api/reviewer.mjs"].maxDuration, 90);
  assert.deepEqual(config.rewrites, [
    { source: "/", destination: "/api/reviewer" },
    {
      source: "/:reviewPath*",
      destination: "/api/reviewer?reviewPath=:reviewPath*",
    },
  ]);
});

test("Vercel rejects absent secrets or invalid UTC windows without starting an open service", async (t) => {
  for (const change of [
    { REVIEWER_PASSWORD: undefined },
    { REVIEWER_START_UTC: undefined },
    { REVIEWER_START_UTC: "2026-12-23" },
    { REVIEWER_START_UTC: "invalid" },
    { REVIEWER_END_UTC: undefined },
    { REVIEWER_END_UTC: "2026-12-29T01:00:00.000+01:00" },
    { REVIEWER_END_UTC: "2026-12-32T00:00:00.000Z" },
    { REVIEWER_END_UTC: session.REVIEWER_START_UTC },
    { REVIEWER_END_UTC: new Date(start - 1).toISOString() },
    { REVIEWER_START_UTC: new Date(end - week - 1).toISOString() },
  ]) {
    assert.throws(
      () => vercelHandler({ ...session, ...change }, directory),
      /Invalid reviewer/,
    );
  }
  t.mock.property(process, "env", {});
  const get = await listen(t, reviewer);
  const response = await get("/");
  assert.equal(response.status, 503);
  assert.equal(await response.text(), "Reviewer service unavailable.");
});

test("Vercel protects original and rewritten URLs and preserves ERC-20 query validation", async (t) => {
  const get = await listen(
    t,
    vercelHandler(session, directory, () => start),
  );
  const outbound = t.mock.method(globalThis, "fetch", () => {
    throw new Error("unexpected upstream");
  });
  for (const route of [
    "/",
    "/api/reviewer",
    "/api/reviewer?reviewPath=assets/app-test.js",
    "/api/reviewer?reviewPath=health",
    "/api/reviewer?reviewPath=" + path.slice(1),
    path,
  ]) {
    assert.equal((await get(route, {})).status, 401);
  }
  assert.equal(
    await (await get("/api/reviewer?reviewPath=")).text(),
    files["index.html"],
  );
  assert.equal(
    await (await get("/api/reviewer?reviewPath=assets%2Fapp-test.js")).text(),
    files["assets/app-test.js"],
  );
  assert.equal((await get("/api/reviewer?reviewPath=..%2F.env")).status, 404);
  assert.equal((await get("/health?reviewPath=health")).status, 200);
  const res = await get(
    "/api/reviewer?reviewPath=" + path.slice(1) + "&contract=bad",
  );
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: "Invalid token contract address.",
  });
  assert.equal(outbound.mock.callCount(), 0);
});

test("a seven-day window permits delayed authenticated access until the exclusive UTC end", async (t) => {
  let time = end - week;
  const config = {
    ...session,
    REVIEWER_START_UTC: new Date(time).toISOString(),
  };
  const get = await listen(
    t,
    vercelHandler(config, directory, () => time),
  );
  const direct = "/api/reviewer?reviewPath=" + path.slice(1);
  const outbound = t.mock.method(globalThis, "fetch", () => {
    throw new Error("unexpected upstream");
  });
  assert.equal((await get("/")).status, 200);
  time = end - 86400000;
  assert.equal((await get("/health")).status, 200);
  assert.equal((await get(direct, {})).status, 401);
  time = end - 1;
  assert.equal((await get("/api/reviewer")).status, 200);
  for (time of [end, end + 1]) {
    for (const route of [
      "/",
      "/assets/app-test.js",
      "/health",
      path,
      "/api/reviewer",
      direct,
    ]) {
      assert.equal((await get(route)).status, 403);
    }
  }
  assert.equal(outbound.mock.callCount(), 0);
});

test("cold instances have separate counters but cannot extend the review window", async (t) => {
  t.mock.property(process, "env", session);
  let time = start - 1;
  const instance = () =>
    listen(
      t,
      vercelHandler(session, directory, () => time),
    );
  const first = await instance();
  const outbound = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: null }),
  );
  assert.equal((await first(path)).status, 403);
  time = start;
  for (let i = 0; i < 30; i++) {
    assert.equal((await first(path)).status, 404);
    time += 6000;
  }
  assert.equal((await first(path)).status, 429);
  time = end - 86400000;
  const exhausted = await first(path);
  assert.equal(exhausted.status, 429);
  assert.equal(exhausted.headers.get("retry-after"), "86400");
  const second = await instance();
  assert.equal((await second(path)).status, 404);
  time = end;
  for (const get of [first, second, await instance()]) {
    assert.equal((await get(path)).status, 403);
    assert.equal((await get("/")).status, 403);
  }
  assert.equal(outbound.mock.callCount(), 31);
});
test("temporary public access expires and preserves lookup limits", async (t) => {
  t.mock.property(process, "env", session);

  let time = start - 1;
  const publicUntil = start + 3600000;
  const config = {
    ...session,
    REVIEWER_PUBLIC_UNTIL_UTC: new Date(publicUntil).toISOString(),
  };

  const get = await listen(
    t,
    vercelHandler(config, directory, () => time),
  );
  const outbound = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: null }),
  );

  assert.equal((await get("/", {})).status, 403);

  time = start;

  assert.equal((await get("/", {})).status, 200);
  assert.equal((await get("/assets/app-test.js", {})).status, 200);
  assert.equal((await get("/.env", {})).status, 404);
  assert.equal(
    (await get(path, { "sec-fetch-site": "cross-site" })).status,
    403,
  );

  for (let i = 0; i < 30; i++) {
    assert.equal((await get(path, {})).status, 404);
    if (i === 0) {
      assert.equal((await get(path, {})).status, 429);
    }
    time += 6000;
  }

  assert.equal((await get(path, {})).status, 429);
  assert.equal(outbound.mock.callCount(), 30);

  time = publicUntil;

  assert.equal((await get("/", {})).status, 401);
  assert.equal((await get(path, {})).status, 401);
  assert.equal((await get("/")).status, 200);

  time = end;

  assert.equal((await get("/", {})).status, 403);
});

test("invalid public access deadlines are rejected", () => {
  for (const value of [
    "invalid",
    new Date(start).toISOString(),
    new Date(end + 1).toISOString(),
  ]) {
    assert.throws(
      () =>
        vercelHandler(
          {
            ...session,
            REVIEWER_PUBLIC_UNTIL_UTC: value,
          },
          directory,
        ),
      /Invalid/,
    );
  }
});
