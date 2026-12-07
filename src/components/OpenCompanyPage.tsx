// The company screen: OpenCompany's employees, in OpenMaus.
//
// It is a view of the authority, not a second one. Every button lands on
// OpenCompany's own API through the bridge, so plans, approvals, checks and the
// audit trail behave exactly as they do in the console. The screen renders what
// the owner is allowed to see and nothing more; when the bridge is not
// configured it says so instead of pretending the company is empty.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Building2, Check, CircleSlash, Pause, Play, Plus, RefreshCw, ShieldCheck, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { api } from "@/state/api";
import type {
  CompanyBridgeAnswer,
  CompanyEmployee,
  CompanySnapshot,
} from "../../shared/opencompany";

const OPEN_TASK = new Set(["pending", "running", "blocked", "awaiting_review", "awaiting_approval"]);
const QUIET_BUTTON =
  "ui-button ui-button-sm inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]";
const FIELD =
  "w-full rounded-lg border border-hairline/60 bg-raised px-3 py-2 text-[13px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent";

const STATUS_TONE: Record<string, string> = {
  working: "bg-accent/10 text-accent",
  blocked: "bg-danger/10 text-danger",
  awaiting_approval: "bg-ink/[0.06] text-ink",
  paused: "bg-ink/[0.05] text-ink-secondary",
  idle: "bg-ink/[0.05] text-ink-secondary",
  error: "bg-danger/10 text-danger",
};

function initials(name: string): string {
  const words = name.trim().split(/\s+/).slice(0, 2);
  return words.map((word) => word[0]?.toUpperCase() ?? "").join("") || "?";
}

function authorityLabel(authority: CompanyEmployee["authority"]): string {
  if (authority === "observe") return t("company.authority.observe");
  if (authority === "limited_external") return t("company.authority.external");
  return t("company.authority.internal");
}

type CountKey = "employees" | "working" | "open" | "running" | "completed" | "blocked";

function countOf(snapshot: CompanySnapshot, key: CountKey, fallback: number): number {
  const value = snapshot.live?.counts?.[key];
  return typeof value === "number" ? value : fallback;
}

function Metric({ label, value, tone }: { label: string; value: number; tone?: "danger" }) {
  return (
    <div className="rounded-xl border border-hairline/35 bg-raised/40 px-4 py-3">
      <div className={cn("text-[20px] font-semibold leading-6", tone === "danger" ? "text-danger" : "text-ink")}>{value}</div>
      <div className="mt-0.5 text-[12px] text-ink-secondary">{label}</div>
    </div>
  );
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-2 flex items-center gap-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-tertiary">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function OpenCompanyPage() {
  const [answer, setAnswer] = useState<CompanyBridgeAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [revising, setRevising] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [haltArmed, setHaltArmed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTitle, setNewTitle] = useState("");

  const load = useCallback(async (background = true) => {
    try {
      setAnswer(await api<CompanyBridgeAnswer>("/api/opencompany", { background }));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const snapshot = answer?.snapshot ?? null;

  const act = useCallback(
    async (action: string, payload: Record<string, unknown>, tag: string) => {
      setBusy(tag);
      setError(null);
      try {
        await api("/api/opencompany", { method: "POST", body: JSON.stringify({ action, ...payload }) });
        setAssigning(null);
        setRevising(null);
        setCreating(false);
        setTitle("");
        setDetails("");
        setNote("");
        setNewName("");
        setNewTitle("");
        await load(false);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  const currentTask = useMemo(() => {
    const byEmployee = new Map<string, string>();
    for (const task of snapshot?.tasks ?? []) {
      if (!task.employeeId || !OPEN_TASK.has(task.status) || byEmployee.has(task.employeeId)) continue;
      byEmployee.set(task.employeeId, task.title);
    }
    return byEmployee;
  }, [snapshot?.tasks]);

  const halted = snapshot?.live?.halted === true;
  const employees = snapshot?.employees ?? [];
  const approvals = snapshot?.approvals ?? [];
  const goals = snapshot?.goals ?? [];
  const activity = (snapshot?.activity ?? snapshot?.live?.activity ?? []).slice(0, 6);

  return (
    <main aria-label={t("company.title")} data-opencompany-page className="flex h-full min-w-0 flex-1 flex-col bg-app animate-workspace-in">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-hairline/40 px-6 py-4 max-md:pl-12">
        <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-ink/[0.05] text-ink-secondary">
          <Building2 size={18} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[18px] font-semibold tracking-tight text-ink">
            {snapshot?.company?.name ?? t("company.title")}
          </h1>
          <p className="truncate text-[12px] text-ink-tertiary">{t("company.subtitle")}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {halted && (
            <span className="rounded-full bg-danger/10 px-2.5 py-1 text-[12px] font-medium text-danger">{t("company.halted")}</span>
          )}
          {snapshot && (
            <button
              type="button"
              className={cn(QUIET_BUTTON, halted ? "text-accent" : "text-danger")}
              disabled={busy !== null}
              onClick={() => {
                if (!halted && !haltArmed) {
                  setHaltArmed(true);
                  return;
                }
                setHaltArmed(false);
                void act(halted ? "resume" : "halt", halted ? {} : { reason: t("company.haltReason") }, halted ? "resume" : "halt");
              }}
            >
              {halted ? <Play size={13} /> : <CircleSlash size={13} />}
              {halted ? t("company.resume") : haltArmed ? t("company.haltConfirm") : t("company.halt")}
            </button>
          )}
          {snapshot && (
            <button type="button" className={QUIET_BUTTON} onClick={() => setCreating((open) => !open)}>
              <Plus size={13} />
              {t("company.newEmployee")}
            </button>
          )}
          {answer?.consoleUrl && (
            <a className={QUIET_BUTTON} href={answer.consoleUrl} target="_blank" rel="noreferrer">
              <ShieldCheck size={13} />
              {t("company.openConsole")}
            </a>
          )}
          <button
            type="button"
            aria-label={t("company.refresh")}
            title={t("company.refresh")}
            className="flex size-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-raised hover:text-ink"
            onClick={() => void load(false)}
          >
            <RefreshCw size={15} className={answer === null ? "animate-spin" : undefined} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 max-md:pb-16">
        <div className="mx-auto w-full max-w-3xl">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/[0.06] px-4 py-3 text-[13px] text-danger">
              {error}
            </div>
          )}

          {answer && !answer.configured && (
            <div data-opencompany-unconfigured className="rounded-xl border border-hairline/40 bg-raised/40 px-5 py-6">
              <h2 className="text-[15px] font-semibold text-ink">{t("company.notConfigured")}</h2>
              <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary">{t("company.notConfiguredHint")}</p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-ink/[0.05] px-3 py-2 text-[12px] text-ink-secondary">OPENCO_MCP_URL=http://192.168.1.53:8810{"\n"}OPENCO_MCP_TOKEN=…</pre>
            </div>
          )}

          {answer === null && !error && (
            <div role="status" className="py-16 text-center text-[13px] text-ink-secondary">
              {t("company.loading")}
            </div>
          )}

          {snapshot && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Metric label={t("company.metric.employees")} value={countOf(snapshot, "employees", employees.length)} />
                <Metric label={t("company.metric.working")} value={countOf(snapshot, "working", employees.filter((one) => one.status === "working").length)} />
                <Metric label={t("company.metric.open")} value={countOf(snapshot, "open", snapshot.tasks.filter((one) => OPEN_TASK.has(one.status)).length)} />
                <Metric label={t("company.metric.completed")} value={countOf(snapshot, "completed", snapshot.tasks.filter((one) => one.status === "completed").length)} />
                <Metric label={t("company.metric.blocked")} value={countOf(snapshot, "blocked", snapshot.tasks.filter((one) => one.status === "blocked").length)} tone={snapshot.tasks.some((one) => one.status === "blocked") ? "danger" : undefined} />
              </div>

              <Section title={t("company.employees")} aside={<span className="text-[12px] text-ink-tertiary">{t("company.employeesHint")}</span>}>
                {creating && (
                  <form
                    className="mb-2 space-y-2 rounded-xl border border-hairline/40 bg-raised/30 px-3 py-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!newName.trim() || !newTitle.trim()) return;
                      void act("create_employee", { name: newName, title: newTitle }, "create");
                    }}
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input className={FIELD} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={t("company.newEmployeeName")} aria-label={t("company.newEmployeeName")} autoFocus />
                      <input className={FIELD} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder={t("company.newEmployeeRole")} aria-label={t("company.newEmployeeRole")} />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button type="button" className={QUIET_BUTTON} onClick={() => setCreating(false)}>{t("company.cancel")}</button>
                      <button type="submit" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null || !newName.trim() || !newTitle.trim()}>
                        <Check size={13} />{t("company.create")}
                      </button>
                    </div>
                  </form>
                )}
                <ul className="divide-y divide-hairline/25 overflow-hidden rounded-xl border border-hairline/35">
                  {employees.length === 0 && <li className="px-4 py-6 text-[13px] text-ink-secondary">{t("company.noEmployees")}</li>}
                  {employees.map((employee) => {
                    const status = employee.status ?? (employee.paused ? "paused" : "idle");
                    const task = currentTask.get(employee.id);
                    const paused = employee.paused === true || status === "paused";
                    return (
                      <li key={employee.id} data-company-employee={employee.id} className="bg-raised/20 px-4 py-3">
                        <div className="flex items-start gap-3">
                          <span aria-hidden="true" className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.07] text-[12px] font-semibold text-ink-secondary">
                            {initials(employee.name)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                className="truncate text-[14px] font-medium text-ink hover:underline"
                                aria-expanded={selected === employee.id}
                                onClick={() => setSelected(selected === employee.id ? null : employee.id)}
                              >
                                {employee.name}
                              </button>
                              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_TONE[status] ?? STATUS_TONE.idle)}>
                                {t(`company.status.${status}`)}
                              </span>
                              {employee.authority && <span className="text-[11px] text-ink-tertiary">{authorityLabel(employee.authority)}</span>}
                            </div>
                            <div className="truncate text-[12px] text-ink-secondary">{employee.title}</div>
                            {task && <div className="mt-1 truncate text-[12px] text-ink-tertiary">{t("company.nowOn", { title: task })}</div>}
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              className={QUIET_BUTTON}
                              disabled={busy !== null}
                              onClick={() => setAssigning(assigning === employee.id ? null : employee.id)}
                            >
                              <Plus size={13} />
                              {t("company.assign")}
                            </button>
                            <button
                              type="button"
                              className={QUIET_BUTTON}
                              disabled={busy !== null}
                              onClick={() => void act("employee_action", { employeeId: employee.id, employeeAction: paused ? "resume" : "pause" }, `${employee.id}:pause`)}
                            >
                              {paused ? <Play size={13} /> : <Pause size={13} />}
                              {paused ? t("company.resumeEmployee") : t("company.pause")}
                            </button>
                          </div>
                        </div>
                        {selected === employee.id && (
                          <div data-company-employee-detail className="mt-3 rounded-lg border border-hairline/40 bg-app px-3 py-3">
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] sm:grid-cols-4">
                              <div>
                                <dt className="text-ink-tertiary">{t("company.detail.authority")}</dt>
                                <dd className="text-ink">{authorityLabel(employee.authority)}</dd>
                              </div>
                              <div>
                                <dt className="text-ink-tertiary">{t("company.detail.backend")}</dt>
                                <dd className="truncate text-ink">{employee.backend ?? "—"}</dd>
                              </div>
                              <div>
                                <dt className="text-ink-tertiary">{t("company.detail.spend")}</dt>
                                <dd className="text-ink">
                                  {typeof employee.spendLimitCents === "number"
                                    ? `$${(employee.spendLimitCents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                                    : "—"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-ink-tertiary">{t("company.detail.tools")}</dt>
                                <dd className="truncate text-ink" title={(employee.allowedTools ?? []).join(", ")}>
                                  {(employee.allowedTools ?? []).length || "—"}
                                </dd>
                              </div>
                            </dl>
                            <div className="mt-3">
                              <div className="mb-1 text-[12px] font-medium text-ink-secondary">{t("company.detail.tasks")}</div>
                              {(snapshot.tasks.filter((task) => task.employeeId === employee.id).slice(0, 6)).length === 0 ? (
                                <p className="text-[12px] text-ink-tertiary">{t("company.detail.noTasks")}</p>
                              ) : (
                                <ul className="space-y-1">
                                  {snapshot.tasks
                                    .filter((task) => task.employeeId === employee.id)
                                    .slice(0, 6)
                                    .map((task) => (
                                      <li key={task.id} className="flex items-baseline gap-2 text-[12px]">
                                        <span className="min-w-0 flex-1 truncate text-ink-secondary">{task.title}</span>
                                        <span className="shrink-0 text-[11px] text-ink-tertiary">{task.status}</span>
                                      </li>
                                    ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        )}
                        {assigning === employee.id && (
                          <form
                            className="mt-3 space-y-2 rounded-lg border border-hairline/40 bg-app px-3 py-3"
                            onSubmit={(event) => {
                              event.preventDefault();
                              if (!title.trim()) return;
                              void act(
                                "assign_task",
                                { employeeId: employee.id, title, description: details },
                                `${employee.id}:assign`,
                              );
                            }}
                          >
                            <input
                              className={FIELD}
                              value={title}
                              onChange={(event) => setTitle(event.target.value)}
                              placeholder={t("company.assignTitle")}
                              aria-label={t("company.assignTitle")}
                              autoFocus
                            />
                            <textarea
                              className={cn(FIELD, "min-h-16 resize-y")}
                              value={details}
                              onChange={(event) => setDetails(event.target.value)}
                              placeholder={t("company.assignDescription")}
                              aria-label={t("company.assignDescription")}
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button type="button" className={QUIET_BUTTON} onClick={() => setAssigning(null)}>
                                {t("company.cancel")}
                              </button>
                              <button type="submit" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null || !title.trim()}>
                                <Check size={13} />
                                {t("company.assignSubmit")}
                              </button>
                            </div>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Section>

              {approvals.length > 0 && (
                <Section title={t("company.approvals")}>
                  <ul className="space-y-2">
                    {approvals.map((approval) => (
                      <li key={approval.id} data-company-approval={approval.id} className="rounded-xl border border-hairline/35 bg-raised/20 px-4 py-3">
                        <div className="text-[13px] text-ink">{approval.summary ?? approval.title ?? approval.kind ?? approval.actionKind ?? approval.id}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button type="button" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null}
                            onClick={() => void act("decide", { decisionId: approval.id, decisionAction: "approve" }, `${approval.id}:approve`)}>
                            <Check size={13} />{t("company.approve")}
                          </button>
                          <button type="button" className={cn(QUIET_BUTTON, "text-danger")} disabled={busy !== null}
                            onClick={() => void act("decide", { decisionId: approval.id, decisionAction: "reject" }, `${approval.id}:reject`)}>
                            <X size={13} />{t("company.reject")}
                          </button>
                          <button type="button" className={QUIET_BUTTON} disabled={busy !== null}
                            onClick={() => setRevising(revising === approval.id ? null : approval.id)}>
                            {t("company.revise")}
                          </button>
                        </div>
                        {revising === approval.id && (
                          <form
                            className="mt-2 flex gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              if (!note.trim()) return;
                              void act("decide", { decisionId: approval.id, decisionAction: "revise", note }, `${approval.id}:revise`);
                            }}
                          >
                            <input className={FIELD} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("company.reviseNote")} aria-label={t("company.reviseNote")} autoFocus />
                            <button type="submit" className={QUIET_BUTTON} disabled={busy !== null || !note.trim()}>{t("company.send")}</button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              <Section title={t("company.goals")}>
                {goals.length === 0 ? (
                  <p className="text-[13px] text-ink-secondary">{t("company.noGoals")}</p>
                ) : (
                  <ul className="divide-y divide-hairline/25 overflow-hidden rounded-xl border border-hairline/35">
                    {goals.map((goal) => (
                      <li key={goal.id} className="flex items-center gap-3 bg-raised/20 px-4 py-2.5">
                        <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{goal.title}</span>
                        {goal.status && <span className="shrink-0 text-[11px] text-ink-tertiary">{goal.status}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              {activity.length > 0 && (
                <Section title={t("company.activity")}>
                  <ul className="space-y-1.5">
                    {activity.map((row) => (
                      <li key={row.id} className="flex items-baseline gap-2 text-[12px]">
                        <span className="w-16 shrink-0 text-ink-tertiary">{new Date(row.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
                        <span className="min-w-0 flex-1 truncate text-ink-secondary">{row.summary}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              {snapshot.errors && Object.keys(snapshot.errors).length > 0 && (
                <p className="mt-6 text-[12px] text-ink-tertiary">
                  {t("company.partial", { parts: Object.keys(snapshot.errors).join(", ") })}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
