// The institution screen: AthenIQ's site, catalog, admissions and roster, in
// OpenMaus.
//
// It is a view of the institution, not a second one. Every button lands on the
// same Registry and Catalog the registrar's console uses, through atheniq-mcp,
// so an admission here issues the same student account and a course edit is the
// course the LMS sync checks. The screen renders what the owner is allowed to
// change and says so when the bridge is not configured.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Archive,
  BookOpen,
  Check,
  ExternalLink,
  GraduationCap,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { api } from "@/state/api";
import type {
  AtheniqApplication,
  AtheniqBridgeAnswer,
  AtheniqSite,
  AtheniqSnapshot,
  AtheniqStudent,
} from "../../shared/atheniq";

const QUIET_BUTTON =
  "ui-button ui-button-sm inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]";
const FIELD =
  "w-full rounded-lg border border-hairline/60 bg-raised px-3 py-2 text-[13px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent";

type Tab = "overview" | "site" | "courses" | "admissions" | "students";

const TABS: Tab[] = ["overview", "site", "courses", "admissions", "students"];

const STATUS_TONE: Record<string, string> = {
  submitted: "bg-accent/10 text-accent",
  under_review: "bg-ink/[0.06] text-ink",
  admitted: "bg-accent/10 text-accent",
  denied: "bg-danger/10 text-danger",
  published: "bg-accent/10 text-accent",
  draft: "bg-ink/[0.05] text-ink-secondary",
  archived: "bg-ink/[0.05] text-ink-tertiary",
  registered: "bg-accent/10 text-accent",
  completed: "bg-ink/[0.06] text-ink",
  withdrawn: "bg-ink/[0.05] text-ink-tertiary",
};

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-hairline/35 bg-raised/40 px-4 py-3">
      <div className="text-[20px] font-semibold leading-6 text-ink">{value}</div>
      <div className="mt-0.5 text-[12px] text-ink-secondary">{label}</div>
    </div>
  );
}

function Section({ title, hint, aside, children }: { title: string; hint?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-2 flex flex-wrap items-baseline gap-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-tertiary">{title}</h2>
        {hint && <span className="text-[12px] text-ink-tertiary">{hint}</span>}
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

type AtheniqStatus =
  | "submitted"
  | "under_review"
  | "admitted"
  | "denied"
  | "published"
  | "draft"
  | "archived"
  | "registered"
  | "completed"
  | "withdrawn";

function Status({ status }: { status: AtheniqStatus }) {
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_TONE[status] ?? STATUS_TONE.draft)}>
      {t(`institution.status.${status}`)}
    </span>
  );
}

const EMPTY_SITE: AtheniqSite = {
  version: 1,
  announcement: "",
  announcementHref: "",
  heroEyebrow: "",
  heroTitle: "",
  heroLede: "",
  heroNote: "",
  contactEmail: "",
  updatedAt: null,
  updatedBy: null,
};

export function AtheniqPage() {
  const [answer, setAnswer] = useState<AtheniqBridgeAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [site, setSite] = useState<AtheniqSite>(EMPTY_SITE);
  const [savedSite, setSavedSite] = useState<string | null>(null);
  const [courseDraft, setCourseDraft] = useState({
    code: "",
    title: "",
    termId: "2027A",
    credits: "15",
    instructor: "",
    format: "Studio · 12 weeks",
    seats: "30",
    weeks: "12",
    summary: "",
  });
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [brief, setBrief] = useState({ title: "", brief: "", pages: "" });
  const [briefed, setBriefed] = useState<{ employee?: { name?: string }; task?: unknown } | null>(null);
  const [admitted, setAdmitted] = useState<{ number?: string; email?: string; tempPassword?: string } | null>(null);
  const [registering, setRegistering] = useState<string | null>(null);
  const [registerCode, setRegisterCode] = useState("");
  const [completing, setCompleting] = useState<string | null>(null);
  const [grade, setGrade] = useState("");

  const load = useCallback(async (background = true) => {
    try {
      setAnswer(await api<AtheniqBridgeAnswer>("/api/atheniq", { background }));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const snapshot: AtheniqSnapshot | null = answer?.snapshot ?? null;

  useEffect(() => {
    if (!snapshot?.site) return;
    setSite((current) =>
      current.updatedAt === snapshot.site?.updatedAt && current.heroTitle === snapshot.site?.heroTitle
        ? current
        : { ...snapshot.site! },
    );
  }, [snapshot?.site]);

  const act = useCallback(
    async (action: string, payload: Record<string, unknown>, tag: string) => {
      setBusy(tag);
      setError(null);
      try {
        const result = (await api("/api/atheniq", {
          method: "POST",
          body: JSON.stringify({ action, ...payload }),
        })) as { result?: Record<string, unknown> };
        await load(false);
        return result.result ?? {};
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
        return null;
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  const siteFields: { key: keyof AtheniqSite; label: string; area?: boolean }[] = [
    { key: "announcement", label: t("institution.site.announcement") },
    { key: "announcementHref", label: t("institution.site.announcementHref") },
    { key: "heroEyebrow", label: t("institution.site.heroEyebrow") },
    { key: "heroTitle", label: t("institution.site.heroTitle") },
    { key: "heroLede", label: t("institution.site.heroLede"), area: true },
    { key: "heroNote", label: t("institution.site.heroNote") },
    { key: "contactEmail", label: t("institution.site.contactEmail") },
  ];

  const awaiting = useMemo(
    () => (snapshot?.applications ?? []).filter((one) => one.status === "submitted" || one.status === "under_review").length,
    [snapshot?.applications],
  );

  const published = useMemo(
    () => (snapshot?.courses ?? []).filter((one) => one.status === "published").length,
    [snapshot?.courses],
  );

  const channels = snapshot?.channels ?? { site: "https://atheniq.institute", courses: "https://atheniq.courses", registrar: "https://registrar.atheniq.institute" };

  const decide = useCallback(
    async (application: AtheniqApplication, decision: "admit" | "deny") => {
      const result = await act("application_decide", { applicationId: application.id, decision }, `${application.id}:${decision}`);
      if (!result || decision !== "admit") return;
      const student = (result.student ?? {}) as AtheniqStudent;
      setAdmitted({
        number: student.number,
        email: student.schoolEmail,
        tempPassword: typeof result.tempPassword === "string" ? result.tempPassword : undefined,
      });
    },
    [act],
  );

  return (
    <main aria-label={t("institution.title")} data-atheniq-page className="flex h-full min-w-0 flex-1 flex-col bg-app animate-workspace-in">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-hairline/40 px-6 py-4 max-md:pl-12">
        <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-ink/[0.05] text-ink-secondary">
          <GraduationCap size={18} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[18px] font-semibold tracking-tight text-ink">
            {snapshot?.institution?.name ?? t("institution.title")}
          </h1>
          <p className="truncate text-[12px] text-ink-tertiary">{t("institution.subtitle")}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <a className={QUIET_BUTTON} href={channels.site} target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> {t("institution.openSite")}
          </a>
          <a className={QUIET_BUTTON} href={channels.courses} target="_blank" rel="noreferrer">
            <BookOpen size={13} /> {t("institution.openCourses")}
          </a>
          <a className={QUIET_BUTTON} href={answer?.consoleUrl ?? channels.registrar} target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> {t("institution.openRegistrar")}
          </a>
          <button
            type="button"
            aria-label={t("institution.refresh")}
            title={t("institution.refresh")}
            className="flex size-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-raised hover:text-ink"
            onClick={() => void load(false)}
          >
            <RefreshCw size={15} className={answer === null ? "animate-spin" : undefined} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 max-md:pb-16">
        <div className="mx-auto w-full max-w-4xl">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/[0.06] px-4 py-3 text-[13px] text-danger">
              {error}
            </div>
          )}

          {answer && !answer.configured && (
            <div data-atheniq-unconfigured className="rounded-xl border border-hairline/40 bg-raised/40 px-5 py-6">
              <h2 className="text-[15px] font-semibold text-ink">{t("institution.notConfigured")}</h2>
              <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary">{t("institution.notConfiguredHint")}</p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-ink/[0.05] px-3 py-2 text-[12px] text-ink-secondary">
                ATHENIQ_MCP_URL=http://127.0.0.1:8811{"\n"}ATHENIQ_MCP_TOKEN=…
              </pre>
            </div>
          )}

          {answer === null && !error && (
            <div role="status" className="py-16 text-center text-[13px] text-ink-secondary">
              {t("institution.loading")}
            </div>
          )}

          {snapshot && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Metric label={t("institution.metric.awaiting")} value={awaiting} />
                <Metric label={t("institution.metric.students")} value={snapshot.summary?.students ?? snapshot.students.length} />
                <Metric label={t("institution.metric.courses")} value={snapshot.catalog?.published ?? published} />
                <Metric label={t("institution.metric.registrations")} value={snapshot.summary?.registrations ?? 0} />
              </div>

              <nav aria-label={t("institution.title")} className="mt-5 flex flex-wrap gap-1 border-b border-hairline/40 pb-2">
                {TABS.map((one) => (
                  <button
                    key={one}
                    type="button"
                    data-atheniq-tab={one}
                    onClick={() => setTab(one)}
                    aria-current={tab === one ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-[13px] font-medium",
                      tab === one ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/50 hover:text-ink",
                    )}
                  >
                    {t(`institution.tabs.${one}`)}
                  </button>
                ))}
              </nav>

              {admitted && (
                <div data-atheniq-admitted className="mt-4 rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-[13px] text-ink">
                  <div className="flex items-start gap-2">
                    <Check size={15} className="mt-0.5 text-accent" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{t("institution.admissions.admitted")}</p>
                      <p className="mt-0.5 text-[12px] text-ink-secondary">
                        {t("institution.admissions.studentNumber")}: {admitted.number} · {admitted.email}
                      </p>
                      {admitted.tempPassword && (
                        <p className="mt-1 text-[12px]">
                          {t("institution.admissions.tempPassword")}:{" "}
                          <code className="rounded bg-ink/[0.06] px-1.5 py-0.5">{admitted.tempPassword}</code>
                        </p>
                      )}
                    </div>
                    <button type="button" className={QUIET_BUTTON} onClick={() => setAdmitted(null)} aria-label={t("institution.admissions.dismiss")}>
                      <X size={13} />
                    </button>
                  </div>
                </div>
              )}

              {tab === "overview" && (
                <>
                  <Section title={t("institution.channels")}>
                    <ul className="grid gap-2 sm:grid-cols-3">
                      {[
                        { href: channels.site, label: t("institution.openSite"), body: t("institution.channel.site") },
                        { href: channels.courses, label: t("institution.openCourses"), body: t("institution.channel.courses") },
                        { href: channels.registrar, label: t("institution.openRegistrar"), body: t("institution.channel.registrar") },
                      ].map((one) => (
                        <li key={one.href}>
                          <a className="block h-full rounded-xl border border-hairline/35 bg-raised/20 px-4 py-3 hover:bg-raised/40" href={one.href} target="_blank" rel="noreferrer">
                            <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                              {one.label} <ExternalLink size={12} className="text-ink-tertiary" />
                            </div>
                            <div className="mt-0.5 truncate text-[12px] text-ink-tertiary">{one.body}</div>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </Section>

                  <Section title={t("institution.design.heading")} hint={t("institution.design.hint")}>
                    {briefed ? (
                      <div className="rounded-xl border border-accent/30 bg-accent/[0.06] px-4 py-3 text-[13px] text-ink">
                        {t("institution.design.sent", { name: briefed.employee?.name ?? t("institution.design.team") })}
                        <button type="button" className={cn(QUIET_BUTTON, "ml-2")} onClick={() => setBriefed(null)}>
                          {t("institution.design.another")}
                        </button>
                      </div>
                    ) : (
                      <form
                        className="space-y-2 rounded-xl border border-hairline/35 bg-raised/20 px-4 py-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (!brief.title.trim()) return;
                          void act(
                            "design_brief",
                            {
                              title: brief.title,
                              brief: brief.brief,
                              pages: brief.pages
                                .split(/[\s,]+/)
                                .map((page) => page.trim())
                                .filter(Boolean),
                            },
                            "brief",
                          ).then((result) => {
                            if (result) setBriefed(result as { employee?: { name?: string } });
                          });
                        }}
                      >
                        <input
                          className={FIELD}
                          value={brief.title}
                          onChange={(event) => setBrief({ ...brief, title: event.target.value })}
                          placeholder={t("institution.design.title")}
                          aria-label={t("institution.design.title")}
                        />
                        <textarea
                          className={cn(FIELD, "min-h-16 resize-y")}
                          value={brief.brief}
                          onChange={(event) => setBrief({ ...brief, brief: event.target.value })}
                          placeholder={t("institution.design.brief")}
                          aria-label={t("institution.design.brief")}
                        />
                        <input
                          className={FIELD}
                          value={brief.pages}
                          onChange={(event) => setBrief({ ...brief, pages: event.target.value })}
                          placeholder={t("institution.design.pages")}
                          aria-label={t("institution.design.pages")}
                        />
                        <div className="flex justify-end">
                          <button type="submit" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null || !brief.title.trim()}>
                            <Send size={13} /> {t("institution.design.send")}
                          </button>
                        </div>
                      </form>
                    )}
                  </Section>

                  <Section title={t("institution.admissions.heading")} aside={
                    <button type="button" className={QUIET_BUTTON} onClick={() => setTab("admissions")}>
                      {t("institution.admissions.all")}
                    </button>
                  }>
                    <ApplicationList
                      rows={(snapshot.applications ?? []).slice(0, 4)}
                      busy={busy}
                      onDecide={(application, decision) => void decide(application, decision)}
                    />
                  </Section>

                  <Section title={t("institution.sync.heading")} hint={snapshot.sync?.at ? new Date(snapshot.sync.at).toLocaleString() : t("institution.sync.never")}>
                    <div className="rounded-xl border border-hairline/35 bg-raised/20 px-4 py-3 text-[13px] text-ink-secondary">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{t("institution.sync.live", { live: snapshot.sync?.live.length ?? 0, total: snapshot.courses.length })}</span>
                        <span className="text-ink-tertiary">·</span>
                        <span>{t("institution.sync.missing", { count: snapshot.sync?.missing.length ?? 0 })}</span>
                        <span className="text-ink-tertiary">·</span>
                        <span>{t("institution.sync.external", { count: snapshot.sync?.external.length ?? 0 })}</span>
                      </div>
                      {snapshot.sync?.error && <p className="mt-1 text-[12px] text-danger">{snapshot.sync.error}</p>}
                      <button
                        type="button"
                        className={cn(QUIET_BUTTON, "mt-2")}
                        disabled={busy !== null}
                        onClick={() => void act("course_sync", {}, "sync")}
                      >
                        <RefreshCw size={13} /> {t("institution.courses.sync")}
                      </button>
                    </div>
                  </Section>
                </>
              )}

              {tab === "site" && (
                <Section title={t("institution.site.heading")} hint={t("institution.site.hint")}>
                  <form
                    className="space-y-3 rounded-xl border border-hairline/35 bg-raised/20 px-4 py-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void act(
                        "site_update",
                        {
                          announcement: site.announcement,
                          announcementHref: site.announcementHref,
                          heroEyebrow: site.heroEyebrow,
                          heroTitle: site.heroTitle,
                          heroLede: site.heroLede,
                          heroNote: site.heroNote,
                          contactEmail: site.contactEmail,
                        },
                        "site",
                      ).then((result) => {
                        if (result) setSavedSite(new Date().toLocaleTimeString());
                      });
                    }}
                  >
                    {siteFields.map((field) => (
                      <label key={field.key} className="block">
                        <span className="mb-1 block text-[12px] font-medium text-ink-secondary">{field.label}</span>
                        {field.area ? (
                          <textarea
                            className={cn(FIELD, "min-h-16 resize-y")}
                            value={String(site[field.key] ?? "")}
                            onChange={(event) => setSite({ ...site, [field.key]: event.target.value })}
                          />
                        ) : (
                          <input
                            className={FIELD}
                            value={String(site[field.key] ?? "")}
                            onChange={(event) => setSite({ ...site, [field.key]: event.target.value })}
                          />
                        )}
                      </label>
                    ))}
                    <div className="flex items-center gap-2">
                      <button type="submit" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null}>
                        <Save size={13} /> {t("institution.site.save")}
                      </button>
                      {savedSite && <span className="text-[12px] text-ink-tertiary">{t("institution.site.saved")} · {savedSite}</span>}
                      <span className="ml-auto text-[12px] text-ink-tertiary">
                        {site.updatedAt ? t("institution.site.updated", { at: new Date(site.updatedAt).toLocaleString() }) : ""}
                      </span>
                    </div>
                  </form>
                </Section>
              )}

              {tab === "courses" && (
                <Section
                  title={t("institution.courses.heading")}
                  hint={t("institution.courses.hint")}
                  aside={
                    <span className="flex items-center gap-1.5">
                      <button type="button" className={QUIET_BUTTON} disabled={busy !== null} onClick={() => void act("course_sync", {}, "sync")}>
                        <RefreshCw size={13} /> {t("institution.courses.sync")}
                      </button>
                      <button type="button" className={cn(QUIET_BUTTON, "text-accent")} onClick={() => setCreatingCourse((open) => !open)}>
                        <Plus size={13} /> {t("institution.courses.new")}
                      </button>
                    </span>
                  }
                >
                  {creatingCourse && (
                    <form
                      className="mb-3 space-y-2 rounded-xl border border-hairline/40 bg-raised/30 px-3 py-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void act(
                          "course_create",
                          {
                            ...courseDraft,
                            credits: Number(courseDraft.credits),
                            seats: Number(courseDraft.seats),
                            weeks: Number(courseDraft.weeks),
                            status: "draft",
                          },
                          "course:new",
                        ).then((result) => {
                          if (result) {
                            setCreatingCourse(false);
                            setCourseDraft({ ...courseDraft, code: "", title: "", instructor: "", summary: "" });
                          }
                        });
                      }}
                    >
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input className={FIELD} value={courseDraft.code} onChange={(event) => setCourseDraft({ ...courseDraft, code: event.target.value.toUpperCase() })} placeholder={t("institution.courses.code")} aria-label={t("institution.courses.code")} />
                        <input className={cn(FIELD, "sm:col-span-2")} value={courseDraft.title} onChange={(event) => setCourseDraft({ ...courseDraft, title: event.target.value })} placeholder={t("institution.courses.title")} aria-label={t("institution.courses.title")} />
                        <input className={FIELD} value={courseDraft.termId} onChange={(event) => setCourseDraft({ ...courseDraft, termId: event.target.value })} placeholder={t("institution.courses.term")} aria-label={t("institution.courses.term")} />
                        <input className={FIELD} value={courseDraft.credits} onChange={(event) => setCourseDraft({ ...courseDraft, credits: event.target.value })} placeholder={t("institution.courses.credits")} aria-label={t("institution.courses.credits")} />
                        <input className={FIELD} value={courseDraft.seats} onChange={(event) => setCourseDraft({ ...courseDraft, seats: event.target.value })} placeholder={t("institution.courses.seats")} aria-label={t("institution.courses.seats")} />
                        <input className={cn(FIELD, "sm:col-span-2")} value={courseDraft.instructor} onChange={(event) => setCourseDraft({ ...courseDraft, instructor: event.target.value })} placeholder={t("institution.courses.instructor")} aria-label={t("institution.courses.instructor")} />
                        <input className={FIELD} value={courseDraft.weeks} onChange={(event) => setCourseDraft({ ...courseDraft, weeks: event.target.value })} placeholder={t("institution.courses.weeks")} aria-label={t("institution.courses.weeks")} />
                      </div>
                      <textarea className={cn(FIELD, "min-h-16 resize-y")} value={courseDraft.summary} onChange={(event) => setCourseDraft({ ...courseDraft, summary: event.target.value })} placeholder={t("institution.courses.summary")} aria-label={t("institution.courses.summary")} />
                      <div className="flex justify-end gap-2">
                        <button type="button" className={QUIET_BUTTON} onClick={() => setCreatingCourse(false)}>{t("institution.cancel")}</button>
                        <button type="submit" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null || !courseDraft.code.trim() || !courseDraft.title.trim()}>
                          <Check size={13} /> {t("institution.courses.create")}
                        </button>
                      </div>
                    </form>
                  )}
                  {(snapshot.courses ?? []).length === 0 ? (
                    <p className="text-[13px] text-ink-secondary">{t("institution.courses.empty")}</p>
                  ) : (
                    <ul className="divide-y divide-hairline/25 overflow-hidden rounded-xl border border-hairline/35">
                      {snapshot.courses.map((course) => (
                        <li key={course.code} data-atheniq-course={course.code} className="flex flex-wrap items-start gap-3 bg-raised/20 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px] font-semibold text-ink">{course.code}</span>
                              <Status status={course.status} />
                              <span className="text-[11px] text-ink-tertiary">{course.termId}</span>
                            </div>
                            <div className="truncate text-[13px] text-ink">{course.title}</div>
                            <div className="truncate text-[12px] text-ink-tertiary">
                              {course.instructor} · {course.format} · {course.seats} {t("institution.courses.seatsLower")} · {course.credits} {t("institution.courses.creditsLower")}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              className={cn(QUIET_BUTTON, "text-accent")}
                              disabled={busy !== null || course.status === "published"}
                              onClick={() => void act("course_status", { code: course.code, status: "published" }, `${course.code}:publish`)}
                            >
                              <Megaphone size={13} /> {t("institution.courses.publish")}
                            </button>
                            <button
                              type="button"
                              className={QUIET_BUTTON}
                              disabled={busy !== null || course.status === "archived"}
                              onClick={() => void act("course_status", { code: course.code, status: "archived" }, `${course.code}:archive`)}
                            >
                              <Archive size={13} /> {t("institution.courses.archive")}
                            </button>
                            <button
                              type="button"
                              className={cn(QUIET_BUTTON, "text-danger")}
                              disabled={busy !== null}
                              onClick={() => void act("course_delete", { code: course.code }, `${course.code}:delete`)}
                            >
                              <Trash2 size={13} /> {t("institution.courses.delete")}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              )}

              {tab === "admissions" && (
                <Section title={t("institution.admissions.heading")} hint={t("institution.admissions.hint")}>
                  <ApplicationList
                    rows={snapshot.applications ?? []}
                    busy={busy}
                    onDecide={(application, decision) => void decide(application, decision)}
                  />
                </Section>
              )}

              {tab === "students" && (
                <Section title={t("institution.students.heading")} hint={t("institution.students.hint")}>
                  {(snapshot.students ?? []).length === 0 ? (
                    <p className="text-[13px] text-ink-secondary">{t("institution.students.empty")}</p>
                  ) : (
                    <ul className="divide-y divide-hairline/25 overflow-hidden rounded-xl border border-hairline/35">
                      {snapshot.students.map((student) => (
                        <li key={student.id} data-atheniq-student={student.id} className="bg-raised/20 px-4 py-3">
                          <div className="flex flex-wrap items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[14px] font-medium text-ink">{student.firstName} {student.lastName}</span>
                                <span className="text-[11px] text-ink-tertiary">{student.number}</span>
                                {student.status !== "active" && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] text-danger">{student.status}</span>}
                              </div>
                              <div className="truncate text-[12px] text-ink-secondary">{student.schoolEmail}</div>
                              <div className="text-[12px] text-ink-tertiary">
                                {student.programSlug} · {student.termId} · {student.creditsEarned ?? 0} {t("institution.students.credits")}
                                {student.mailbox ? ` · ${t("institution.students.mailbox")}: ${student.mailbox.status}` : ""}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                className={QUIET_BUTTON}
                                disabled={busy !== null}
                                onClick={() => {
                                  setRegistering(registering === student.id ? null : student.id);
                                  setRegisterCode("");
                                }}
                              >
                                <UserPlus size={13} /> {t("institution.students.register")}
                              </button>
                              <button
                                type="button"
                                className={QUIET_BUTTON}
                                disabled={busy !== null}
                                onClick={() => void act("student_reset", { studentId: student.id }, `${student.id}:reset`)}
                              >
                                {t("institution.students.reset")}
                              </button>
                            </div>
                          </div>

                          {registering === student.id && (
                            <form
                              className="mt-2 flex gap-2"
                              onSubmit={(event) => {
                                event.preventDefault();
                                if (!registerCode.trim()) return;
                                void act("student_register", { studentId: student.id, courseCode: registerCode }, `${student.id}:register`).then((result) => {
                                  if (result) setRegistering(null);
                                });
                              }}
                            >
                              <input className={FIELD} value={registerCode} onChange={(event) => setRegisterCode(event.target.value.toUpperCase())} placeholder={t("institution.students.registerHint")} aria-label={t("institution.students.registerHint")} autoFocus />
                              <button type="submit" className={QUIET_BUTTON} disabled={busy !== null || !registerCode.trim()}>{t("institution.students.registerSubmit")}</button>
                            </form>
                          )}

                          {(student.enrollments ?? []).length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {student.enrollments!.map((enrollment) => (
                                <li key={enrollment.id} className="flex flex-wrap items-center gap-2 text-[12px]">
                                  <span className="font-medium text-ink">{enrollment.courseCode}</span>
                                  <Status status={enrollment.status} />
                                  {enrollment.grade && <span className="text-ink-tertiary">{t("institution.students.grade")}: {enrollment.grade}</span>}
                                  {enrollment.status === "registered" && (
                                    completing === enrollment.id ? (
                                      <form
                                        className="ml-auto flex gap-1.5"
                                        onSubmit={(event) => {
                                          event.preventDefault();
                                          void act("enrollment_complete", { enrollmentId: enrollment.id, grade }, `${enrollment.id}:complete`).then((result) => {
                                            if (result) {
                                              setCompleting(null);
                                              setGrade("");
                                            }
                                          });
                                        }}
                                      >
                                        <input className={cn(FIELD, "h-7 w-24 py-1")} value={grade} onChange={(event) => setGrade(event.target.value)} placeholder={t("institution.students.grade")} aria-label={t("institution.students.grade")} autoFocus />
                                        <button type="submit" className={QUIET_BUTTON} disabled={busy !== null}>{t("institution.students.complete")}</button>
                                      </form>
                                    ) : (
                                      <button type="button" className={cn(QUIET_BUTTON, "ml-auto")} disabled={busy !== null} onClick={() => { setCompleting(enrollment.id); setGrade(""); }}>
                                        {t("institution.students.complete")}
                                      </button>
                                    )
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              )}

              {snapshot.error && <p className="mt-5 text-[12px] text-ink-tertiary">{snapshot.error}</p>}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function ApplicationList({
  rows,
  busy,
  onDecide,
}: {
  rows: AtheniqApplication[];
  busy: string | null;
  onDecide: (application: AtheniqApplication, decision: "admit" | "deny") => void;
}) {
  if (rows.length === 0) return <p className="text-[13px] text-ink-secondary">{t("institution.admissions.empty")}</p>;
  return (
    <ul className="divide-y divide-hairline/25 overflow-hidden rounded-xl border border-hairline/35">
      {rows.map((application) => (
        <li key={application.id} data-atheniq-application={application.id} className="bg-raised/20 px-4 py-3">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-medium text-ink">{application.firstName} {application.lastName}</span>
                <Status status={application.status} />
              </div>
              <div className="truncate text-[12px] text-ink-secondary">
                {application.email} · {application.country}
              </div>
              <div className="text-[12px] text-ink-tertiary">
                {application.programSlug} · {application.termId} · {new Date(application.submittedAt).toLocaleDateString()}
              </div>
            </div>
            {(application.status === "submitted" || application.status === "under_review") && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" className={cn(QUIET_BUTTON, "text-accent")} disabled={busy !== null} onClick={() => onDecide(application, "admit")}>
                  <Check size={13} /> {t("institution.admissions.admit")}
                </button>
                <button type="button" className={cn(QUIET_BUTTON, "text-danger")} disabled={busy !== null} onClick={() => onDecide(application, "deny")}>
                  <X size={13} /> {t("institution.admissions.deny")}
                </button>
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
