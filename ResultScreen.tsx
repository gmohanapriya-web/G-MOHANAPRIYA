import React from 'react';
import { motion } from 'framer-motion';
import { StudentRecord } from '../types/assessment';
import { exportStudentResultExcel } from '../utils/excelExport';
import { formatMMSS, formatResultDate } from '../utils/formatters';

interface ResultScreenProps {
  record: StudentRecord;
  onOpenAdmin: () => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({ record, onOpenAdmin }) => {
  const isLocked = record.attemptStatus === 'Auto-Locked';
  const score = record.score ?? 0;
  const totalQuestions = record.totalQuestions || 10;
  const percentage = record.percentage ?? 0;
  const attempted = record.attemptedCount ?? 0;
  const unanswered = record.unansweredCount ?? totalQuestions;
  const timeTaken = formatMMSS(record.timeTakenSeconds ?? 0);

  return (
    <div className="min-h-screen flex flex-col bg-warm-ivory text-deep-teal">
      {/* Top Editorial Header */}
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-md bg-deep-teal text-on-deep-teal flex items-center justify-center">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              school
            </span>
          </span>
          <span className="font-mono text-mono-sm text-deep-teal-muted">
            {record.rollNumber}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-mono-sm text-deep-teal-muted px-3 py-1 rounded-full bg-crisp-card border border-deep-teal-border">
            Submitted · {formatResultDate(record.submittedAt)}
          </span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-crisp-card/80 border border-deep-teal-border text-deep-teal-muted font-label text-label-md hover:text-deep-teal hover:bg-crisp-card"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              admin_panel_settings
            </span>
            <span>Admin</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        {/* Single Centered, Elevated Deep Teal Scorecard */}
        <motion.section
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
          aria-label="Assessment Result Scorecard"
          className="w-full max-w-xl rounded-xl bg-deep-teal text-on-deep-teal p-6 sm:p-10 shadow-xl border border-deep-teal flex flex-col gap-7"
        >
          {/* Header: Student Email / Roll Number & Submission Status Badge */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-on-deep-teal/15 pb-6">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="font-label text-label-md text-on-deep-teal/80">
                Verified Student Email · {record.rollNumber}
              </span>
              <h1 className="font-mono text-mono-sm sm:text-mono-lg text-on-deep-teal truncate">
                {record.email}
              </h1>
            </div>

            {isLocked ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-error-container text-on-error-container font-label text-label-md shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  gpp_bad
                </span>
                <span>Session Locked: Violation Detected</span>
              </span>
            ) : (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-success-container text-on-success-container font-label text-label-md shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  check_circle
                </span>
                <span>Completed</span>
              </span>
            )}
          </div>

          {/* Primary Highlight: Large Final Score & Percentage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 p-5 rounded-lg bg-on-deep-teal/10">
              <span className="font-label text-label-md text-on-deep-teal/80">Final Score</span>
              <span className="font-mono text-display-lg-mobile sm:text-display-lg text-on-deep-teal tabular-nums">
                {score} / {totalQuestions}
              </span>
            </div>

            <div className="flex flex-col gap-1.5 p-5 rounded-lg bg-on-deep-teal/10">
              <span className="font-label text-label-md text-on-deep-teal/80">Percentage</span>
              <span className="font-mono text-display-lg-mobile sm:text-display-lg text-on-deep-teal tabular-nums">
                {percentage}%
              </span>
            </div>
          </div>

          {/* Secondary Metrics: Attempted vs. Unanswered & Time Taken */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-on-deep-teal/10 min-w-0">
              <span className="font-label text-label-md text-on-deep-teal/80">
                Attempted vs. Unanswered
              </span>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-mono text-mono-md text-on-deep-teal tabular-nums">
                  {attempted} Attempted
                </span>
                <span className="font-mono text-mono-sm text-on-deep-teal/80 tabular-nums">
                  · {unanswered} Unanswered
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-on-deep-teal/10">
              <span className="font-label text-label-md text-on-deep-teal/80">Time Taken</span>
              <span className="font-mono text-title-lg text-on-deep-teal tabular-nums">
                {timeTaken}
              </span>
            </div>
          </div>

          {/* Warm Ivory Primary Action Button */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-on-deep-teal/15">
            <motion.button
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              type="button"
              onClick={() => exportStudentResultExcel(record)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md bg-warm-ivory text-deep-teal font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-crisp-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warm-ivory"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                download
              </span>
              <span>Download Result (.xlsx)</span>
            </motion.button>
            <span className="font-label text-label-md text-on-deep-teal/80 text-center sm:text-right">
              Official score record
            </span>
          </div>
        </motion.section>
      </main>
    </div>
  );
};
