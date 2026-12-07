/**
 * The Institution bridge: the token stays server-side, the `/mcp` suffix is
 * accepted, and the browser-facing route only offers the actions it lists.
 */

import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import test from "node:test";
import { atheniqAction, atheniqConfigured, atheniqSnapshot } from "./atheniq.ts";
import { createAtheniqRoutes } from "./routes/atheniq.ts";
import type { RouteContext } from "./routes/table.ts";
import type { RequestAuth } from "./request-auth.ts";

const TOKEN = "openmaus-atheniq-bridge-token-0123456789";

const SNAPSHOT = {
  ok: true,
  configured: true,
  at: "2026-12-07T00:00:00.000Z",
  channels: {
    site: "https://atheniq.institute",
    courses: "https://atheniq.courses",
    registrar: "https://registrar.atheniq.institute",
  },
  courses: [{ code: "AI101", title: "Foundations", status: "published" }],
  applications: [],
  students: [],
  enrollments: [],
};

function listen(handler: (request: IncomingMessage, response: ServerResponse) => unknown) {
  return new Promise<ReturnType<typeof createServer>>((resolve) => {
    const server = createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function port(server: ReturnType<typeof createServer>): number {
  const address = server.address();
  return typeof address === "object" && address ? address.port : 0;
}

const owner = { kind: "loopback", trust: "owner" } as unknown as RequestAuth;

async function boot() {
  const calls: { path: string; auth: string; body: unknown }[] = [];
  const upstream = await listen(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const text = Buffer.concat(chunks).toString("utf8");
    const body = text ? JSON.parse(text) : null;
    calls.push({ path: url.pathname, auth: request.headers.authorization ?? "", body });
    response.setHeader("content-type", "application/json");
    if (url.pathname === "/atheniq") return response.end(JSON.stringify(SNAPSHOT));
    if (url.pathname === "/atheniq/action") {
      return response.end(JSON.stringify({ ok: true, action: body?.action, result: { echo: body } }));
    }
    response.statusCode = 404;
    return response.end(JSON.stringify({ ok: false, error: "no" }));
  });

  process.env.ATHENIQ_MCP_URL = `http://127.0.0.1:${port(upstream)}/mcp`;
  process.env.ATHENIQ_MCP_TOKEN = TOKEN;
  process.env.ATHENIQ_CONSOLE_URL = "https://registrar.atheniq.institute";

  return {
    calls,
    close: () => new Promise<void>((resolve) => upstream.close(() => resolve())),
  };
}

function routeContext(input: { method: string; body?: unknown }) {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const context = {
    req: {} as RouteContext["req"],
    res: {
      writeHead: (status: number) => {
        captured.status = status;
      },
      end: (text?: string) => {
        if (text) captured.body = JSON.parse(text);
      },
    } as unknown as RouteContext["res"],
    url: new URL("http://localhost/api/atheniq"),
    path: "/api/atheniq",
    method: input.method,
    auth: owner,
    json: (_res: unknown, status: number, body: unknown) => {
      captured.status = status;
      captured.body = body;
    },
    readBody: async () => input.body ?? null,
  } as unknown as RouteContext;
  return { context, captured };
}

test("the bridge accepts the /mcp suffix and sends the service token", async () => {
  const app = await boot();
  try {
    assert.equal(atheniqConfigured(), true);
    const snapshot = await atheniqSnapshot();
    assert.equal(snapshot.channels.site, "https://atheniq.institute");
    assert.equal(app.calls[0]?.path, "/atheniq");
    assert.equal(app.calls[0]?.auth, `Bearer ${TOKEN}`);

    const result = (await atheniqAction("site_update", { announcement: "Open evening" })) as {
      action: string;
      echo: { announcement: string };
    };
    assert.equal(result.echo.announcement, "Open evening");
  } finally {
    await app.close();
  }
});

test("the screen route reads the snapshot and names the console link", async () => {
  const app = await boot();
  try {
    const { context, captured } = routeContext({ method: "GET" });
    await createAtheniqRoutes()(context);
    assert.equal(captured.status, 200, JSON.stringify(captured.body));
    const answer = captured.body as {
      configured: boolean;
      consoleUrl: string;
      snapshot: typeof SNAPSHOT;
    };
    assert.equal(answer.configured, true);
    assert.equal(answer.consoleUrl, "https://registrar.atheniq.institute");
    assert.equal(answer.snapshot.courses[0]?.code, "AI101");
  } finally {
    await app.close();
  }
});

test("the screen route refuses an action it does not offer", async () => {
  const app = await boot();
  try {
    const { context, captured } = routeContext({ method: "POST", body: { action: "drop_database" } });
    await createAtheniqRoutes()(context);
    assert.equal(captured.status, 400);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test("the screen route forwards only listed fields", async () => {
  const app = await boot();
  try {
    const { context, captured } = routeContext({
      method: "POST",
      body: { action: "site_update", announcement: "Hello", smuggled: "nope", actor: "staff" },
    });
    await createAtheniqRoutes()(context);
    assert.equal(captured.status, 200);
    const forwarded = app.calls[0]?.body as { announcement: string; smuggled?: string; action: string };
    assert.equal(forwarded.action, "site_update");
    assert.equal(forwarded.announcement, "Hello");
    assert.equal(forwarded.smuggled, undefined);
  } finally {
    await app.close();
  }
});
