// The Institution screen's two routes. Reads and writes both pass through
// atheniq-mcp, which holds the institution token. Owner/admin only:
// one bridge token can rewrite the public site, admit applicants and issue
// student credentials, so a guest must never borrow it.
import type { AtheniqBridgeAnswer } from "../../shared/atheniq.ts";
import { ownerOrAdmin } from "../request-auth.ts";
import { atheniqAction, atheniqConfigured, atheniqConsoleUrl, atheniqSnapshot } from "../atheniq.ts";
import { PASS, type RouteHandler } from "./table.ts";

const NO_STORE = { "cache-control": "no-store" } as const;

/** Actions this screen may ask for. Anything else never reaches atheniq-mcp. */
const SCREEN_ACTIONS = new Set([
  "site_update",
  "course_create",
  "course_update",
  "course_status",
  "course_delete",
  "course_sync",
  "application_decide",
  "student_register",
  "student_reset",
  "enrollment_complete",
  "lms_courses",
  "lms_course_create",
  "lms_course_update",
  "lms_enrol",
  "design_brief",
]);

/**
 * The fields those actions define. Values are scalars or string arrays; a body
 * cannot smuggle an object (or a token) through to the institution service.
 */
const SCREEN_FIELDS = new Set([
  "announcement",
  "announcementHref",
  "heroEyebrow",
  "heroTitle",
  "heroLede",
  "heroNote",
  "contactEmail",
  "actor",
  "code",
  "title",
  "termId",
  "credits",
  "instructor",
  "format",
  "seats",
  "weeks",
  "summary",
  "description",
  "outcomes",
  "prerequisites",
  "audience",
  "programs",
  "status",
  "applicationId",
  "decision",
  "note",
  "studentId",
  "courseCode",
  "enrollmentId",
  "grade",
  "fullname",
  "shortname",
  "categoryId",
  "sections",
  "visible",
  "courseId",
  "userId",
  "roleId",
  "brief",
  "pages",
]);

function payloadOf(body: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const key of SCREEN_FIELDS) {
    const value = body[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) payload[key] = trimmed.slice(0, 4_000);
    } else if (typeof value === "number" || typeof value === "boolean") {
      payload[key] = value;
    } else if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
      payload[key] = value.slice(0, 24).map((item) => item.slice(0, 240));
    }
  }
  return payload;
}

export function createAtheniqRoutes(): RouteHandler {
  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path !== "/api/atheniq") return PASS;
    if (!ownerOrAdmin(auth)) {
      json(res, 403, { ok: false, error: "This session lacks the admin scope." });
      return;
    }

    if (method === "GET") {
      if (!atheniqConfigured()) {
        const answer: AtheniqBridgeAnswer = {
          ok: false,
          configured: false,
          error:
            "AthenIQ is not configured on this server. Set ATHENIQ_MCP_URL and ATHENIQ_MCP_TOKEN, then restart OpenMaus.",
        };
        res.writeHead(200, { "content-type": "application/json", ...NO_STORE });
        res.end(JSON.stringify(answer));
        return;
      }
      try {
        const answer: AtheniqBridgeAnswer = {
          ok: true,
          configured: true,
          consoleUrl: atheniqConsoleUrl() || undefined,
          snapshot: await atheniqSnapshot(),
        };
        res.writeHead(200, { "content-type": "application/json", ...NO_STORE });
        res.end(JSON.stringify(answer));
      } catch (error) {
        json(res, 502, {
          ok: false,
          configured: true,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }

    if (method !== "POST") return PASS;
    const body = (await readBody(req, 64_000).catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string" || !SCREEN_ACTIONS.has(body.action)) {
      json(res, 400, { ok: false, error: "Send an institution action this screen offers." });
      return;
    }
    try {
      json(res, 200, {
        ok: true,
        action: body.action,
        result: await atheniqAction(body.action, payloadOf(body)),
      });
    } catch (error) {
      json(res, 502, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  };
}
