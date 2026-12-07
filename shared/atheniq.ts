// The shape of `GET /atheniq` on atheniq-mcp and of OpenMaus's `/api/atheniq`.
// The institution service is the authority; this is a read of its records plus
// the three public channels staff work in.

export type AtheniqApplicationStatus = "submitted" | "under_review" | "admitted" | "denied";
export type AtheniqCourseStatus = "draft" | "published" | "archived";
export type AtheniqEnrollmentStatus = "registered" | "completed" | "withdrawn";

export interface AtheniqChannels {
  site: string;
  courses: string;
  registrar: string;
}

export interface AtheniqLms {
  configured: boolean;
  url: string | null;
  name: string;
}

export interface AtheniqSite {
  version: 1;
  announcement: string;
  announcementHref: string;
  heroEyebrow: string;
  heroTitle: string;
  heroLede: string;
  heroNote: string;
  contactEmail: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface AtheniqCourse {
  code: string;
  key?: string;
  title: string;
  termId: string;
  credits: number;
  instructor: string;
  format: string;
  seats: number;
  weeks: number;
  summary: string;
  description?: string;
  status: AtheniqCourseStatus;
  programs?: string[];
  updatedAt?: string;
}

export interface AtheniqApplication {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  programSlug: string;
  termId: string;
  status: AtheniqApplicationStatus;
  submittedAt: string;
  decidedAt?: string;
  decisionNote?: string;
  studentId?: string;
}

export interface AtheniqEnrollment {
  id: string;
  studentId: string;
  courseCode: string;
  termId: string;
  status: AtheniqEnrollmentStatus;
  registeredAt: string;
  grade?: string;
}

export interface AtheniqStudent {
  id: string;
  number: string;
  firstName: string;
  lastName: string;
  personalEmail: string;
  schoolEmail: string;
  programSlug: string;
  termId: string;
  status: "active" | "suspended";
  createdAt: string;
  mustChangePassword?: boolean;
  mailbox?: { address: string; status: string; provider?: string };
  creditsEarned?: number;
  enrollments?: AtheniqEnrollment[];
}

export interface AtheniqSummary {
  applications: number;
  awaitingDecision: number;
  students: number;
  registrations: number;
  mailboxesReserved: number;
  programs: number;
  courses: number;
  terms: number;
}

export interface AtheniqSyncState {
  at: string | null;
  error: string | null;
  live: string[];
  missing: string[];
  external: { code: string; title: string; key: string }[];
}

export interface AtheniqSnapshot {
  ok: boolean;
  configured: boolean;
  at: string;
  channels: AtheniqChannels;
  lms?: AtheniqLms;
  institution?: {
    name?: string;
    publicOrigin?: string;
    registrarOrigin?: string;
    coursesOrigin?: string | null;
    mailDomain?: string;
    consoleUrl?: string | null;
  };
  summary?: AtheniqSummary;
  catalog?: { courses: number; published: number; draft: number; live: number };
  sync?: AtheniqSyncState;
  site?: AtheniqSite | null;
  courses: AtheniqCourse[];
  applications: AtheniqApplication[];
  students: AtheniqStudent[];
  enrollments: AtheniqEnrollment[];
  capabilities?: { site?: string[]; courseStatus?: string[] };
  error?: string;
}

/** What `/api/atheniq` answers: a snapshot, or why there is none. */
export interface AtheniqBridgeAnswer {
  ok: boolean;
  configured: boolean;
  consoleUrl?: string;
  snapshot?: AtheniqSnapshot;
  error?: string;
}
