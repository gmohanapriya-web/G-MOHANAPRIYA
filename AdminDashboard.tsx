import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { COURSE_CODE, MAX_ROSTER_SIZE } from '../config/exam';
import {
  bulkUpsertRoster,
  fetchAllStudents,
  isSupabaseConfigured,
  resetStudentAttempt,
  toggleStudentAccess,
} from '../services/assessmentDb';
import { AttemptStatus, StudentRecord } from '../types/assessment';
import { exportMasterResultsExcel } from '../utils/excelExport';
import { formatMMSS, formatTimestamp } from '../utils/formatters';
import { parseBulkRosterInput } from '../utils/roster';

interface AdminDashboardProps {
  onLogout: () => void;
}

type AdminTab = 'results' | 'logins';
type StatusFilter = 'all' | AttemptStatus;

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onLogout }) => {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('results');

  const [resultsSearch, setResultsSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [loginsSearch, setLoginsSearch] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);
  const [isSavingBulk, setIsSavingBulk] = useState(false);

  const loadStudents = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchAllStudents();
      setStudents(data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const kpis = useMemo(() => {
    const total = students.length;
    const completed = students.filter((s) => s.attemptStatus === 'Completed').length;
    const locked = students.filter((s) => s.attemptStatus === 'Auto-Locked').length;
    const notAttempted = students.filter((s) => s.attemptStatus === 'Not Attempted').length;
    const submitted = completed;
    const completionPct = total > 0 ? ((submitted / total) * 100).toFixed(1) : '0.0';
    const allowedCount = students.filter((s) => s.accessStatus === 'Allowed').length;
    const blockedCount = total - allowedCount;

    return {
      total,
      submitted,
      completed,
      locked,
      notAttempted,
      pendingOrLocked: notAttempted + locked,
      completionPct,
      allowedCount,
      blockedCount,
    };
  }, [students]);

  const filteredResults = useMemo(() => {
    const q = resultsSearch.trim().toLowerCase();
    return students.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.attemptStatus === statusFilter;
      const matchesQuery =
        !q ||
        s.email.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.studentName || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [students, resultsSearch, statusFilter]);

  const filteredLogins = useMemo(() => {
    const q = loginsSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (!q) return true;
      return (
        s.email.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.studentName || '').toLowerCase().includes(q)
      );
    });
  }, [students, loginsSearch]);

  const handleToggleAccess = async (student: StudentRecord) => {
    const nextStatus = student.accessStatus === 'Allowed' ? 'Blocked' : 'Allowed';
    const updated = await toggleStudentAccess(student.email, nextStatus);
    if (updated) {
      setStudents((prev) => prev.map((s) => (s.email === updated.email ? updated : s)));
    }
  };

  const handleResetAttempt = async (student: StudentRecord) => {
    const updated = await resetStudentAttempt(student.email);
    if (updated) {
      setStudents((prev) => prev.map((s) => (s.email === updated.email ? updated : s)));
    }
  };

  const handleBulkUpdate = async (mode: 'merge' | 'replace') => {
    setBulkFeedback(null);
    const { validEmails, invalidEntries } = parseBulkRosterInput(bulkInput);

    if (validEmails.length === 0) {
      setBulkFeedback(
        'No valid @student.hindustanuniv.ac.in emails or roll numbers found in input.'
      );
      return;
    }

    setIsSavingBulk(true);
    try {
      const updated = await bulkUpsertRoster(validEmails, mode);
      setStudents(updated);
      setBulkInput('');
      const invalidNote =
        invalidEntries.length > 0 ? ` (${invalidEntries.length} invalid entry skipped)` : '';
      setBulkFeedback(
        `Roster updated with ${validEmails.length} email(s). Total active roster: ${updated.length}/${MAX_ROSTER_SIZE}.${invalidNote}`
      );
    } finally {
      setIsSavingBulk(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-warm-ivory text-deep-teal">
      {/* Top Header */}
      <header className="sticky top-0 z-20 w-full bg-crisp-card border-b border-deep-teal-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-md bg-deep-teal text-on-deep-teal flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                admin_panel_settings
              </span>
            </span>
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-headline text-title-lg sm:text-headline-md text-deep-teal">
                  Admin Portal
                </h1>
                <span className="font-mono text-label-sm px-2.5 py-0.5 rounded-full bg-surface-tint border border-deep-teal-border text-deep-teal-muted">
                  {isSupabaseConfigured() ? 'Supabase Synced' : 'Local Fallback Store'}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-deep-teal-muted">{COURSE_CODE}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              type="button"
              onClick={() => exportMasterResultsExcel(students)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-md bg-coral-orange text-on-coral-orange font-label text-label-md sm:text-label-lg hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                download
              </span>
              <span>Download Master Excel (.xlsx)</span>
            </motion.button>

            <button
              type="button"
              onClick={() => void loadStudents()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-md bg-crisp-card border border-deep-teal-border text-deep-teal font-label text-label-md hover:bg-surface-tint"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                refresh
              </span>
              <span>Sync</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-crisp-card border border-deep-teal text-deep-teal font-label text-label-md sm:text-label-lg hover:bg-surface-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                logout
              </span>
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6 sm:gap-8">
        {/* 3 Deep Teal KPI Summary Cards */}
        <section
          aria-label="Assessment Overview"
          className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch"
        >
          <article className="h-full rounded-xl bg-deep-teal text-on-deep-teal p-5 sm:p-6 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-on-deep-teal/80">
                Total Logins ({kpis.total})
              </span>
              <span
                className="material-symbols-outlined text-title-lg text-on-deep-teal/80"
                aria-hidden="true"
              >
                groups
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-display-lg-mobile sm:text-headline-lg text-on-deep-teal tabular-nums">
                {kpis.total}
              </span>
              <span className="font-label text-label-md text-on-deep-teal/80">
                {kpis.allowedCount} Allowed · {kpis.blockedCount} Blocked
              </span>
            </div>
          </article>

          <article className="h-full rounded-xl bg-deep-teal text-on-deep-teal p-5 sm:p-6 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-on-deep-teal/80">Submitted</span>
              <span
                className="material-symbols-outlined text-title-lg text-on-deep-teal/80"
                aria-hidden="true"
              >
                task_alt
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-display-lg-mobile sm:text-headline-lg text-on-deep-teal tabular-nums">
                {kpis.submitted}
              </span>
              <span className="font-label text-label-md text-on-deep-teal/80 tabular-nums">
                {kpis.completionPct}% Completed
              </span>
            </div>
          </article>

          <article className="h-full rounded-xl bg-deep-teal text-on-deep-teal p-5 sm:p-6 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-on-deep-teal/80">
                Pending / Locked
              </span>
              <span
                className="material-symbols-outlined text-title-lg text-on-deep-teal/80"
                aria-hidden="true"
              >
                lock_clock
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-display-lg-mobile sm:text-headline-lg text-on-deep-teal tabular-nums">
                {kpis.pendingOrLocked}
              </span>
              <span className="font-label text-label-md text-on-deep-teal/80 tabular-nums">
                {kpis.notAttempted} Pending · {kpis.locked} Locked
              </span>
            </div>
          </article>
        </section>

        {/* Tab Switcher & Content Card */}
        <section
          aria-label="Cohort Management"
          className="bg-crisp-card border border-deep-teal-border rounded-xl p-4 sm:p-6 flex flex-col gap-6"
        >
          {/* Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-deep-teal-subtle pb-4">
            <div
              role="tablist"
              aria-label="Admin Views"
              className="inline-flex p-1 rounded-lg bg-surface-dim border border-deep-teal-border gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'results'}
                onClick={() => setActiveTab('results')}
                className={`px-3.5 sm:px-4 py-2 rounded-md font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal ${
                  activeTab === 'results'
                    ? 'bg-deep-teal text-on-deep-teal'
                    : 'bg-surface-dim text-deep-teal hover:bg-surface-tint'
                }`}
              >
                Student Results
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'logins'}
                onClick={() => setActiveTab('logins')}
                className={`px-3.5 sm:px-4 py-2 rounded-md font-label text-label-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal ${
                  activeTab === 'logins'
                    ? 'bg-deep-teal text-on-deep-teal'
                    : 'bg-surface-dim text-deep-teal hover:bg-surface-tint'
                }`}
              >
                Manage {kpis.total} Logins
              </button>
            </div>

            <span className="font-mono text-mono-sm text-deep-teal-muted tabular-nums">
              {isLoading
                ? 'Loading records...'
                : activeTab === 'results'
                  ? `Showing ${filteredResults.length} of ${kpis.total} records`
                  : `${kpis.total} Whitelisted Logins`}
            </span>
          </div>

          <AnimatePresence mode="wait">
            {activeTab === 'results' ? (
              <motion.div
                key="tab-results"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.18 }}
                className="flex flex-col gap-5"
              >
                {/* Search & Filter Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="relative flex-1 max-w-md flex items-center">
                    <span
                      aria-hidden="true"
                      className="material-symbols-outlined text-title-md text-deep-teal-muted absolute left-3.5 pointer-events-none"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={resultsSearch}
                      onChange={(e) => setResultsSearch(e.target.value)}
                      placeholder="Search roll number, name, or email..."
                      aria-label="Search student results"
                      className="w-full pl-10 pr-4 py-2.5 rounded-md bg-warm-ivory/60 border border-deep-teal-border text-deep-teal font-mono text-mono-sm placeholder:text-deep-teal-muted/70 focus:bg-crisp-card focus:border-deep-teal focus:ring-2 focus:ring-deep-teal/20 focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
                    {(['all', 'Completed', 'Auto-Locked', 'Not Attempted'] as StatusFilter[]).map(
                      (status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setStatusFilter(status)}
                          className={`px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors ${
                            statusFilter === status
                              ? 'bg-deep-teal text-on-deep-teal'
                              : 'bg-surface-tint border border-deep-teal-border text-deep-teal hover:bg-surface-dim'
                          }`}
                        >
                          {status === 'all' ? 'All' : status}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Results Table */}
                <div className="w-full overflow-x-auto rounded-lg border border-deep-teal-border">
                  <table className="w-full text-left border-collapse min-w-[920px]">
                    <thead>
                      <tr className="bg-surface-tint border-b border-deep-teal-border">
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">
                          Roll Number
                        </th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">Email</th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">
                          Status
                        </th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">Score</th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">
                          Percentage
                        </th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">
                          Attempted
                        </th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">
                          Time Taken
                        </th>
                        <th className="py-3 px-4 font-label text-label-md text-deep-teal">
                          Timestamp
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-deep-teal-subtle">
                      {filteredResults.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-8 text-center font-body text-body-md text-deep-teal-muted"
                          >
                            No matching student records found.
                          </td>
                        </tr>
                      ) : (
                        filteredResults.map((s) => (
                          <tr
                            key={s.email}
                            className="bg-crisp-card hover:bg-surface-tint/60 transition-colors"
                          >
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal font-semibold">
                              {s.rollNumber}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal">
                              {s.email}
                            </td>
                            <td className="py-3.5 px-4">
                              {s.attemptStatus === 'Completed' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                                  Completed
                                </span>
                              )}
                              {s.attemptStatus === 'Auto-Locked' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-md">
                                  Auto-Locked
                                </span>
                              )}
                              {s.attemptStatus === 'Not Attempted' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-dim text-deep-teal font-label text-label-md">
                                  Not Attempted
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal tabular-nums">
                              {s.score !== null ? `${s.score} / ${s.totalQuestions}` : '—'}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal tabular-nums">
                              {s.percentage !== null ? `${s.percentage}%` : '—'}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal tabular-nums">
                              {s.attemptedCount !== null ? s.attemptedCount : '—'}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal tabular-nums">
                              {s.timeTakenSeconds !== null
                                ? formatMMSS(s.timeTakenSeconds)
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-mono-sm text-deep-teal-muted tabular-nums">
                              {formatTimestamp(s.submittedAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="tab-logins"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.18 }}
                className="flex flex-col gap-6"
              >
                {/* Bulk-Paste Input Box */}
                <div className="rounded-lg bg-surface-tint border border-deep-teal-border p-4 sm:p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h2 className="font-title text-title-md text-deep-teal">
                        Bulk-Paste Roll Numbers or Emails (Max {MAX_ROSTER_SIZE})
                      </h2>
                      <p className="font-body text-body-md text-deep-teal-muted">
                        Paste roll numbers or @student.hindustanuniv.ac.in emails (one per line or
                        comma-separated) to add or replace the eligible student roster.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSavingBulk}
                        onClick={() => void handleBulkUpdate('merge')}
                        className="px-4 py-2 rounded-md bg-deep-teal text-on-deep-teal font-label text-label-md hover:opacity-90 disabled:opacity-60"
                      >
                        Add / Merge Emails
                      </button>
                      <button
                        type="button"
                        disabled={isSavingBulk}
                        onClick={() => void handleBulkUpdate('replace')}
                        className="px-4 py-2 rounded-md bg-crisp-card border border-deep-teal text-deep-teal font-label text-label-md hover:bg-surface-dim disabled:opacity-60"
                      >
                        Replace Roster
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={bulkInput}
                    onChange={(e) => setBulkInput(e.target.value)}
                    aria-label="Bulk paste roll numbers"
                    placeholder={`24cu0390001@student.hindustanuniv.ac.in\n24cu0390002@student.hindustanuniv.ac.in\n23cu0390001`}
                    className="w-full p-3.5 rounded-md bg-crisp-card border border-deep-teal-border text-deep-teal font-mono text-mono-sm placeholder:text-deep-teal-muted/60 focus:border-deep-teal focus:ring-2 focus:ring-deep-teal/20 focus:outline-none"
                  />

                  {bulkFeedback && (
                    <p className="font-label text-label-md text-deep-teal">{bulkFeedback}</p>
                  )}
                </div>

                {/* Searchable Active Logins Roster */}
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="relative flex-1 max-w-md flex items-center">
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-title-md text-deep-teal-muted absolute left-3.5 pointer-events-none"
                      >
                        search
                      </span>
                      <input
                        type="search"
                        value={loginsSearch}
                        onChange={(e) => setLoginsSearch(e.target.value)}
                        placeholder="Search @student.hindustanuniv.ac.in logins..."
                        aria-label="Search student logins"
                        className="w-full pl-10 pr-4 py-2.5 rounded-md bg-warm-ivory/60 border border-deep-teal-border text-deep-teal font-mono text-mono-sm placeholder:text-deep-teal-muted/70 focus:bg-crisp-card focus:border-deep-teal focus:ring-2 focus:ring-deep-teal/20 focus:outline-none"
                      />
                    </label>
                    <span className="font-label text-label-md text-deep-teal-muted tabular-nums">
                      {kpis.total} Total Logins · {kpis.allowedCount} Allowed · {kpis.blockedCount}{' '}
                      Blocked
                    </span>
                  </div>

                  <div className="divide-y divide-deep-teal-subtle rounded-lg border border-deep-teal-border overflow-hidden max-h-[540px] overflow-y-auto">
                    {filteredLogins.map((student) => (
                      <div
                        key={student.email}
                        className="bg-crisp-card p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-tint/50"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-mono text-mono-sm text-deep-teal truncate">
                            {student.email}
                          </span>
                          <span className="font-label text-label-md text-deep-teal-muted">
                            {student.attemptStatus}
                            {student.score !== null
                              ? ` · Score: ${student.score}/${student.totalQuestions}`
                              : ' · 0 attempts used'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            aria-pressed={student.accessStatus === 'Allowed'}
                            onClick={() => void handleToggleAccess(student)}
                            className={`px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors ${
                              student.accessStatus === 'Allowed'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-error-container text-on-error-container'
                            }`}
                          >
                            {student.accessStatus}
                          </button>

                          <button
                            type="button"
                            disabled={student.attemptStatus === 'Not Attempted'}
                            onClick={() => void handleResetAttempt(student)}
                            className="px-3.5 py-1.5 rounded-md bg-crisp-card border border-deep-teal text-deep-teal font-label text-label-md hover:bg-surface-tint disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            Reset Attempt
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </main>
    </div>
  );
};
