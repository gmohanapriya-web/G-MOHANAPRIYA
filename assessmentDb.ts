import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { MAX_ROSTER_SIZE, TOTAL_TIME_SECONDS } from '../config/exam';
import { QUESTIONS } from '../data/questions';
import {
  AccessStatus,
  ActiveExamSnapshot,
  OptionKey,
  StudentRecord,
} from '../types/assessment';
import {
  extractRollNumber,
  generateDefaultRoster,
  normalizeEmail,
} from '../utils/roster';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

const ROSTER_STORAGE_KEY = 'ml_assessment_roster_v2';
const DEVICE_RESULT_STORAGE_KEY = 'ml_assessment_device_result_v1';
const ACTIVE_SESSION_STORAGE_KEY = 'ml_assessment_active_session_v1';

let supabaseClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return supabaseClient;
}

interface SupabaseRow {
  email: string;
  roll_number: string;
  student_name: string | null;
  access_status: AccessStatus;
  attempt_status: StudentRecord['attemptStatus'];
  score: number | null;
  total_questions: number | null;
  percentage: number | null;
  attempted_count: number | null;
  unanswered_count: number | null;
  time_taken_seconds: number | null;
  violation_reason: string | null;
  submitted_at: string | null;
  updated_at: string;
}

function fromDbRow(row: SupabaseRow): StudentRecord {
  return {
    email: row.email,
    rollNumber: row.roll_number,
    studentName: row.student_name ?? '',
    accessStatus: row.access_status,
    attemptStatus: row.attempt_status,
    score: row.score,
    totalQuestions: row.total_questions ?? QUESTIONS.length,
    percentage: row.percentage !== null ? Number(row.percentage) : null,
    attemptedCount: row.attempted_count,
    unansweredCount: row.unanswered_count,
    timeTakenSeconds: row.time_taken_seconds,
    violationReason: row.violation_reason,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
  };
}

function toDbRow(record: StudentRecord): SupabaseRow {
  return {
    email: normalizeEmail(record.email),
    roll_number: record.rollNumber,
    student_name: record.studentName?.trim() || null,
    access_status: record.accessStatus,
    attempt_status: record.attemptStatus,
    score: record.score,
    total_questions: record.totalQuestions,
    percentage: record.percentage,
    attempted_count: record.attemptedCount,
    unanswered_count: record.unansweredCount,
    time_taken_seconds: record.timeTakenSeconds,
    violation_reason: record.violationReason ?? null,
    submitted_at: record.submittedAt ?? null,
    updated_at: record.updatedAt,
  };
}

function readLocalRoster(): StudentRecord[] {
  try {
    const raw = localStorage.getItem(ROSTER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudentRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default seed
  }
  const seeded = generateDefaultRoster();
  writeLocalRoster(seeded);
  return seeded;
}

function writeLocalRoster(records: StudentRecord[]): void {
  try {
    localStorage.setItem(ROSTER_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota errors
  }
}

export function saveActiveExamSnapshot(snapshot: ActiveExamSnapshot): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors
  }
}

export function loadActiveExamSnapshot(): ActiveExamSnapshot | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveExamSnapshot;
  } catch {
    return null;
  }
}

export function clearActiveExamSnapshot(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function saveDeviceResultLock(record: StudentRecord): void {
  try {
    localStorage.setItem(DEVICE_RESULT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore
  }
}

export function loadDeviceResultLock(): StudentRecord | null {
  try {
    const raw = localStorage.getItem(DEVICE_RESULT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StudentRecord;
  } catch {
    return null;
  }
}

export function clearDeviceResultLock(): void {
  try {
    localStorage.removeItem(DEVICE_RESULT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function buildScoredRecord(params: {
  email: string;
  studentName: string;
  answers: Record<number, OptionKey>;
  timeTakenSeconds: number;
  locked: boolean;
  violationReason?: string;
}): StudentRecord {
  const email = normalizeEmail(params.email);
  const totalQuestions = QUESTIONS.length;
  let score = 0;
  let attemptedCount = 0;

  for (const question of QUESTIONS) {
    const chosen = params.answers[question.id];
    if (chosen) {
      attemptedCount += 1;
      if (chosen === question.correctOption) {
        score += 1;
      }
    }
  }

  const unansweredCount = totalQuestions - attemptedCount;
  const percentage = Math.round((score / totalQuestions) * 100);
  const now = new Date().toISOString();
  const safeTime = Math.min(TOTAL_TIME_SECONDS, Math.max(0, Math.round(params.timeTakenSeconds)));

  return {
    email,
    rollNumber: extractRollNumber(email),
    studentName: params.studentName.trim(),
    accessStatus: 'Allowed',
    attemptStatus: params.locked ? 'Auto-Locked' : 'Completed',
    score,
    totalQuestions,
    percentage,
    attemptedCount,
    unansweredCount,
    timeTakenSeconds: safeTime,
    violationReason: params.locked
      ? params.violationReason || 'Session Locked: Violation Detected'
      : null,
    submittedAt: now,
    updatedAt: now,
  };
}

async function ensureSupabaseSeeded(client: SupabaseClient): Promise<void> {
  const { count, error } = await client
    .from('assessment_students')
    .select('email', { count: 'exact', head: true });

  if (!error && (count === 0 || count === null)) {
    const defaults = generateDefaultRoster().map(toDbRow);
    await client.from('assessment_students').upsert(defaults, { onConflict: 'email' });
  }
}

export async function fetchAllStudents(): Promise<StudentRecord[]> {
  const client = getSupabase();
  if (client) {
    await ensureSupabaseSeeded(client);
    const { data, error } = await client
      .from('assessment_students')
      .select('*')
      .order('email', { ascending: true });

    if (!error && data) {
      const mapped = (data as SupabaseRow[]).map(fromDbRow);
      writeLocalRoster(mapped);
      return mapped;
    }
  }

  return readLocalRoster().sort((a, b) => a.email.localeCompare(b.email));
}

export async function getStudentByEmail(rawEmail: string): Promise<StudentRecord | null> {
  const email = normalizeEmail(rawEmail);
  const client = getSupabase();
  if (client) {
    await ensureSupabaseSeeded(client);
    const { data, error } = await client
      .from('assessment_students')
      .select('*')
      .eq('email', email)
      .maybeSingle();

    if (!error && data) {
      return fromDbRow(data as SupabaseRow);
    }
    if (!error && !data) {
      return null;
    }
  }

  const local = readLocalRoster();
  return local.find((item) => normalizeEmail(item.email) === email) ?? null;
}

export async function saveAttemptResult(record: StudentRecord): Promise<StudentRecord> {
  const normalized: StudentRecord = {
    ...record,
    email: normalizeEmail(record.email),
    updatedAt: new Date().toISOString(),
  };

  saveDeviceResultLock(normalized);
  clearActiveExamSnapshot();

  const local = readLocalRoster();
  const idx = local.findIndex((s) => normalizeEmail(s.email) === normalized.email);
  if (idx >= 0) {
    local[idx] = { ...local[idx], ...normalized };
  } else {
    local.push(normalized);
  }
  writeLocalRoster(local);

  const client = getSupabase();
  if (client) {
    await client.from('assessment_students').upsert(toDbRow(normalized), {
      onConflict: 'email',
    });
  }

  return normalized;
}

export async function toggleStudentAccess(
  rawEmail: string,
  accessStatus: AccessStatus
): Promise<StudentRecord | null> {
  const email = normalizeEmail(rawEmail);
  const now = new Date().toISOString();

  const local = readLocalRoster();
  const idx = local.findIndex((s) => normalizeEmail(s.email) === email);
  if (idx >= 0) {
    local[idx] = { ...local[idx], accessStatus, updatedAt: now };
    writeLocalRoster(local);
  }

  const client = getSupabase();
  if (client) {
    const { data, error } = await client
      .from('assessment_students')
      .update({ access_status: accessStatus, updated_at: now })
      .eq('email', email)
      .select('*')
      .maybeSingle();

    if (!error && data) {
      return fromDbRow(data as SupabaseRow);
    }
  }

  return idx >= 0 ? local[idx] : null;
}

export async function resetStudentAttempt(rawEmail: string): Promise<StudentRecord | null> {
  const email = normalizeEmail(rawEmail);
  const now = new Date().toISOString();

  const deviceLock = loadDeviceResultLock();
  if (deviceLock && normalizeEmail(deviceLock.email) === email) {
    clearDeviceResultLock();
  }

  const active = loadActiveExamSnapshot();
  if (active && normalizeEmail(active.email) === email) {
    clearActiveExamSnapshot();
  }

  const resetFields: Partial<StudentRecord> = {
    accessStatus: 'Allowed',
    attemptStatus: 'Not Attempted',
    score: null,
    percentage: null,
    attemptedCount: null,
    unansweredCount: null,
    timeTakenSeconds: null,
    violationReason: null,
    submittedAt: null,
    updatedAt: now,
  };

  const local = readLocalRoster();
  const idx = local.findIndex((s) => normalizeEmail(s.email) === email);
  if (idx >= 0) {
    local[idx] = { ...local[idx], ...resetFields };
    writeLocalRoster(local);
  }

  const client = getSupabase();
  if (client) {
    const { data, error } = await client
      .from('assessment_students')
      .update({
        access_status: 'Allowed',
        attempt_status: 'Not Attempted',
        score: null,
        percentage: null,
        attempted_count: null,
        unanswered_count: null,
        time_taken_seconds: null,
        violation_reason: null,
        submitted_at: null,
        updated_at: now,
      })
      .eq('email', email)
      .select('*')
      .maybeSingle();

    if (!error && data) {
      return fromDbRow(data as SupabaseRow);
    }
  }

  return idx >= 0 ? local[idx] : null;
}

export async function bulkUpsertRoster(
  rawEmails: string[],
  mode: 'merge' | 'replace' = 'merge'
): Promise<StudentRecord[]> {
  const now = new Date().toISOString();
  const capped = rawEmails.slice(0, MAX_ROSTER_SIZE).map(normalizeEmail);
  const existing = await fetchAllStudents();
  const existingMap = new Map(existing.map((s) => [normalizeEmail(s.email), s]));

  let nextRecords: StudentRecord[];

  if (mode === 'replace') {
    nextRecords = capped.map((email) => {
      const prev = existingMap.get(email);
      if (prev) return prev;
      return {
        email,
        rollNumber: extractRollNumber(email),
        studentName: '',
        accessStatus: 'Allowed',
        attemptStatus: 'Not Attempted',
        score: null,
        totalQuestions: QUESTIONS.length,
        percentage: null,
        attemptedCount: null,
        unansweredCount: null,
        timeTakenSeconds: null,
        violationReason: null,
        submittedAt: null,
        updatedAt: now,
      };
    });
  } else {
    const merged = new Map(existingMap);
    for (const email of capped) {
      if (!merged.has(email) && merged.size < MAX_ROSTER_SIZE) {
        merged.set(email, {
          email,
          rollNumber: extractRollNumber(email),
          studentName: '',
          accessStatus: 'Allowed',
          attemptStatus: 'Not Attempted',
          score: null,
          totalQuestions: QUESTIONS.length,
          percentage: null,
          attemptedCount: null,
          unansweredCount: null,
          timeTakenSeconds: null,
          violationReason: null,
          submittedAt: null,
          updatedAt: now,
        });
      }
    }
    nextRecords = Array.from(merged.values()).slice(0, MAX_ROSTER_SIZE);
  }

  nextRecords.sort((a, b) => a.email.localeCompare(b.email));
  writeLocalRoster(nextRecords);

  const client = getSupabase();
  if (client) {
    if (mode === 'replace') {
      const keepSet = new Set(nextRecords.map((r) => r.email));
      const toDelete = existing.filter((e) => !keepSet.has(e.email)).map((e) => e.email);
      if (toDelete.length > 0) {
        await client.from('assessment_students').delete().in('email', toDelete);
      }
    }
    await client
      .from('assessment_students')
      .upsert(nextRecords.map(toDbRow), { onConflict: 'email' });
  }

  return nextRecords;
}
