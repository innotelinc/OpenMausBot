// OpenCompany as a company, from OpenMaus's side.
//
// OpenMaus does not talk to OpenCompany's console cookie: openco-mcp holds that
// credential and exposes the company as one snapshot plus one control endpoint.
// This module is the only place the bridge token lives; it never reaches the
// renderer.
import type { CompanySnapshot } from "../shared/opencompany.ts";

const SNAPSHOT_TIMEOUT_MS = 15_000;
const ACTION_TIMEOUT_MS = 60_000;

/** `OPENCO_MCP_URL` may carry the `/mcp` suffix; `/company` is a sibling of it. */
function bridgeBase(): string {
  return (process.env.OPENCO_MCP_URL ?? "").trim().replace(/\/+$/, "").replace(/\/mcp$/, "");
}

function bridgeToken(): string {
  return (process.env.OPENCO_MCP_TOKEN ?? "").trim();
}

export function openCompanyConfigured(): boolean {
  return bridgeBase() !== "";
}

/** Where the owner can open the full console, when this deployment configures one. */
export function openCompanyConsoleUrl(): string {
  return (process.env.OPENCO_CONSOLE_URL ?? "").trim();
}

function headers(): Record<string, string> {
  const token = bridgeToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

function unreachable(error: unknown): Error {
  const detail = error instanceof Error ? error.message : String(error);
  return new Error(
    `Could not reach the OpenCompany bridge at ${bridgeBase()}: ${detail}. ` +
      "Check OPENCO_MCP_URL and OPENCO_MCP_TOKEN on the OpenMaus server.",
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

/** The whole company in one read: identity, roster, queue, approvals, budget, activity. */
export async function openCompanySnapshot(): Promise<CompanySnapshot> {
  if (!openCompanyConfigured()) throw new Error("OpenCompany is not configured on this server.");
  let response: Response;
  try {
    response = await fetch(`${bridgeBase()}/company`, {
      headers: { accept: "application/json", ...headers() },
      signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
    });
  } catch (error) {
    throw unreachable(error);
  }
  return answered<CompanySnapshot>(response, "OpenCompany refused the company read");
}

/** One action, delegated to the same routes the OpenCompany console calls. */
export async function openCompanyAction(
  action: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  if (!openCompanyConfigured()) throw new Error("OpenCompany is not configured on this server.");
  let response: Response;
  try {
    response = await fetch(`${bridgeBase()}/company/action`, {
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
    "OpenCompany refused the action",
  );
  return body.result ?? body;
}
