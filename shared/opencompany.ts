// The shape of `GET /company` on the OpenCompany bridge (openco-mcp) and of the
// OpenMaus `/api/opencompany` route that proxies it. Everything is optional past
// the identity fields: OpenCompany is the authority, and a screen must render a
// partial snapshot (one upstream resource failing) rather than vanish.

export type CompanyEmployeeStatus =
  | "idle"
  | "working"
  | "blocked"
  | "awaiting_approval"
  | "paused"
  | "error";

export type CompanyAuthority = "observe" | "internal" | "limited_external";

export interface CompanyIdentity {
  id: string;
  name: string;
  slug?: string;
}

export interface CompanyEmployee {
  id: string;
  name: string;
  title: string;
  departmentId?: string | null;
  managerId?: string | null;
  status?: CompanyEmployeeStatus;
  paused?: boolean;
  authority?: CompanyAuthority;
  backend?: string;
  allowedTools?: string[];
  spendLimitCents?: number;
}

export interface CompanyDepartment {
  id: string;
  name: string;
}

export interface CompanyTask {
  id: string;
  title: string;
  status: string;
  kind?: string;
  employeeId?: string | null;
  projectId?: string | null;
  updatedAt?: string;
}

export interface CompanyGoal {
  id: string;
  title: string;
  status?: string;
  budgetCents?: number;
  createdAt?: string;
}

export interface CompanyApproval {
  id: string;
  summary?: string;
  title?: string;
  kind?: string;
  actionKind?: string;
  createdAt?: string;
}

export interface CompanyActivityRow {
  id: string;
  type: string;
  summary: string;
  actorType?: string;
  actorId?: string | null;
  /** The bridge's own field name (it calls the timestamp `createdAt`): a row read as `at` renders Invalid Date. */
  createdAt: string;
}

export interface CompanyLive {
  at?: string;
  halted?: boolean;
  worker?: { alive?: boolean; ageSeconds?: number };
  counts?: {
    employees?: number;
    working?: number;
    open?: number;
    running?: number;
    completed?: number;
    blocked?: number;
  };
  activity?: CompanyActivityRow[];
}

export interface CompanySnapshot {
  ok: boolean;
  at: string;
  company: CompanyIdentity | null;
  owner?: { id: string; name?: string; email?: string } | null;
  live?: CompanyLive | null;
  employees: CompanyEmployee[];
  departments: CompanyDepartment[];
  goals: CompanyGoal[];
  tasks: CompanyTask[];
  approvals: CompanyApproval[];
  budget?: unknown;
  activity?: CompanyActivityRow[];
  autonomy?: unknown;
  integrations?: unknown;
  /** Per-resource upstream failures, keyed by resource name. */
  errors?: Record<string, string>;
}

/** What `/api/opencompany` answers: a snapshot, or why there is none. */
export interface CompanyBridgeAnswer {
  ok: boolean;
  configured: boolean;
  consoleUrl?: string;
  snapshot?: CompanySnapshot;
  error?: string;
}
