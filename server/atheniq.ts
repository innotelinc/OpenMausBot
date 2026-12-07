// AthenIQ Institute, from OpenMaus's side.
//
// atheniq-mcp holds the institution service token (and the Open edX catalog for
// atheniq.courses). OpenMaus never sees either: it sends one bridge token, and
// every write lands on the same Registry and Catalog the registrar uses.
// This module is the only place that token is read, and it never reaches the
// renderer.
import type { AtheniqSnapshot } from "../shared/atheniq.ts";

const SNAPSHOT_TIMEOUT_MS = 20_000;
const ACTION_TIMEOUT_MS = 45_000;

/** `ATHENIQ_MCP_URL` may carry the `/mcp` suffix; `/atheniq` is its sibling. */
function bridgeBase(): string {
  return (process.env.ATHENIQ_MCP_URL ?? "").trim().replace(/\/+$/, "").replace(/\/mcp$/, "");
}

function bridgeToken(): string {
  return (process.env.ATHENIQ_MCP_TOKEN ?? "").trim();
}

export function atheniqConfigured(): boolean {
  return bridgeBase() !== "";
}

/** Where staff open the registrar when they need the full HTML console. */
export function atheniqConsoleUrl(): string {
  return (process.env.ATHENIQ_CONSOLE_URL ?? process.env.ATHENIQ_REGISTRAR_URL ?? "").trim();
}

function headers(): Record<string, string> {
  const token = bridgeToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

function unreachable(error: unknown): Error {
  const detail = error instanceof Error ? error.message : String(error);
  return new Error(
    `Could not reach the AthenIQ bridge at ${bridgeBase()}: ${detail}. ` +
      "Check ATHENIQ_MCP_URL and ATHENIQ_MCP_TOKEN on the OpenMaus server.",
  );
}

async function answered<T>(response: Response, what: string): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = typeof body.error === "string" ? body.error : `${response.status} ${response.statusText}`;
    throw new Error(`${what}: ${error}`);
  }
  return body as T;
}

/** The whole institute in one read: site, catalog, admissions, students, sync. */
export async function atheniqSnapshot(): Promise<AtheniqSnapshot> {
  if (!atheniqConfigured()) throw new Error("AthenIQ is not configured on this server.");
  let response: Response;
  try {
    response = await fetch(`${bridgeBase()}/atheniq`, {
      headers: { accept: "application/json", ...headers() },
      signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
    });
  } catch (error) {
    throw unreachable(error);
  }
  const answer = await answered<AtheniqSnapshot & { ok?: boolean; error?: string }>(
    response,
    "The AthenIQ bridge refused the institute read",
  );
  if (answer.ok === false) {
    throw new Error(answer.error ?? "The AthenIQ bridge could not read the institution.");
  }
  return answer;
}

/** One action, delegated to the institution service (or atheniq.courses) by atheniq-mcp. */
export async function atheniqAction(
  action: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  if (!atheniqConfigured()) throw new Error("AthenIQ is not configured on this server.");
  let response: Response;
  try {
    response = await fetch(`${bridgeBase()}/atheniq/action`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", ...headers() },
      body: JSON.stringify({ action, ...payload }),
      signal: AbortSignal.timeout(ACTION_TIMEOUT_MS),
    });
  } catch (error) {
    throw unreachable(error);
  }
  const body = await answered<{ ok?: boolean; action?: string; result?: unknown }>(
    response,
    "The AthenIQ bridge refused the action",
  );
  return body.result ?? body;
}
