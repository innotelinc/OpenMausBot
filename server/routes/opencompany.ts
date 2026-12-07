// The company screen's two routes. Reads and writes both pass through openco-mcp,
// which holds the OpenCompany credential, so OpenMaus never stores the console
// session. Owner/admin only: one bridge token is the whole company's authority,
// and a guest must not borrow it.
import type { CompanyBridgeAnswer } from "../../shared/opencompany.ts";
import { ownerOrAdmin } from "../request-auth.ts";
import { openCompanyAction, openCompanyConfigured, openCompanyConsoleUrl, openCompanySnapshot } from "../opencompany.ts";
import { PASS, type RouteHandler } from "./table.ts";

const NO_STORE = { "cache-control": "no-store" } as const;

/** Actions the company screen may ask for. An action not listed here never reaches OpenCompany. */
const SCREEN_ACTIONS = new Set([
  "assign_task",
  "task_action",
  "employee_action",
  "create_employee",
  "decide",
  "brief",
  "halt",
  "resume",
  "update_company",
  "goal_create",
  "goal_update",
  "goal_delete",
  "set_budget",
  "knowledge",
  "department_create",
  "department_rename",
  "autonomy",
  "routine_create",
  "deployment_update",
]);

const text = (value: unknown, max = 4_000): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

/** Only the fields an action defines travel on; the rest is dropped. */
function payloadOf(body: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  const strings = [
    "title",
    "description",
    "acceptanceCriteria",
    "employeeId",
    "projectId",
    "taskId",
    "taskAction",
    "employeeAction",
    "decisionId",
    "decisionAction",
    "note",
    "brief",
    "requirements",
    "name",
    "roleInstructions",
    "backend",
    "departmentId",
    "managerId",
    "authority",
    "mission",
    "operatingPrinciples",
    "goalId",
    "status",
    "id",
    "body",
    "accessScope",
    "ownerEmployeeId",
    "charter",
    "kinds",
    "instructions",
    "intervalMinutes",
  ];
  for (const key of strings) {
    const value = body[key];
    if (typeof value === "string") payload[key] = text(value);
    else if (typeof value === "number" || Array.isArray(value)) payload[key] = value;
  }
  if (typeof body.spendLimitCents === "number") payload.spendLimitCents = body.spendLimitCents;
  if (typeof body.annualBudgetCents === "number") payload.annualBudgetCents = body.annualBudgetCents;
  if (typeof body.monthlyLimitCents === "number") payload.monthlyLimitCents = body.monthlyLimitCents;
  if (typeof body.budgetCents === "number") payload.budgetCents = body.budgetCents;
  return payload;
}

export function createOpenCompanyRoutes(): RouteHandler {
  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path !== "/api/opencompany") return PASS;
    if (!ownerOrAdmin(auth)) {
      json(res, 403, { ok: false, error: "This session lacks the admin scope." });
      return;
    }

    if (method === "GET") {
      if (!openCompanyConfigured()) {
        const answer: CompanyBridgeAnswer = {
          ok: false,
          configured: false,
          error: "OpenCompany is not configured on this server. Set OPENCO_MCP_URL and OPENCO_MCP_TOKEN, then restart OpenMaus.",
        };
        res.writeHead(200, { "content-type": "application/json", ...NO_STORE });
        res.end(JSON.stringify(answer));
        return;
      }
      try {
        const answer: CompanyBridgeAnswer = {
          ok: true,
          configured: true,
          consoleUrl: openCompanyConsoleUrl() || undefined,
          snapshot: await openCompanySnapshot(),
        };
        res.writeHead(200, { "content-type": "application/json", ...NO_STORE });
        res.end(JSON.stringify(answer));
      } catch (error) {
        json(res, 502, { ok: false, configured: true, error: error instanceof Error ? error.message : String(error) });
      }
      return;
    }

    if (method !== "POST") return PASS;
    const body = (await readBody(req, 64_000).catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string" || !SCREEN_ACTIONS.has(body.action)) {
      json(res, 400, { ok: false, error: "Send a company action this screen offers." });
      return;
    }
    try {
      json(res, 200, { ok: true, action: body.action, result: await openCompanyAction(body.action, payloadOf(body)) });
    } catch (error) {
      json(res, 502, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  };
}
