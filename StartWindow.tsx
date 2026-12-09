import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ASSESSMENT_TITLE,
  PER_QUESTION_SECONDS,
  TOTAL_TIME_SECONDS,
} from '../config/exam';
import { QUESTIONS } from '../data/questions';
import { getStudentByEmail } from '../services/assessmentDb';
import { StudentRecord } from '../types/assessment';
import { normalizeEmail, VALID_STUDENT_REGEX } from '../utils/roster';

interface StartWindowProps {
  onStartExam: (student: { email: string; studentName: string }) => void;
  onOpenAdmin: () => void;
  onShowExistingResult: (record: StudentRecord) => void;
}

export const StartWindow: React.FC<StartWindowProps> = ({
  onStartExam,
  onOpenAdmin,
  onShowExistingResult,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [existingLockedRecord, setExistingLockedRecord] = useState<StudentRecord | null>(null);
  const [isEmailEligible, setIsEmailEligible] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const totalMinutes = Math.round(TOTAL_TIME_SECONDS / 60);
  const perQuestionPill =
    PER_QUESTION_SECONDS >= 60 && PER_QUESTION_SECONDS % 60 === 0
      ? `${PER_QUESTION_SECONDS / 60} Min Per Question`
      : `${PER_QUESTION_SECONDS} Sec Per Question`;
  const perQuestionCopy =
    PER_QUESTION_SECONDS >= 60 && PER_QUESTION_SECONDS % 60 === 0
      ? `${PER_QUESTION_SECONDS / 60}-minute`
      : `${PER_QUESTION_SECONDS}-second`;

  // Live eligibility validation against VALID_STUDENT_REGEX and the active student roster
  React.useEffect(() => {
    const normalized = normalizeEmail(email);
    if (!normalized || !normalized.includes('@')) {
      setIsEmailEligible(false);
      setErrorMessage(null);
      setExistingLockedRecord(null);
      return;
    }

    if (!VALID_STUDENT_REGEX.test(normalized)) {
      setIsEmailEligible(false);
      setExistingLockedRecord(null);
      setErrorMessage('Access denied: Your roll number is not registered for this assessment.');
      return;
    }

    let cancelled = false;
    setIsChecking(true);

    void getStudentByEmail(normalized).then((record) => {
      if (cancelled) return;
      setIsChecking(false);

      if (!record) {
        setIsEmailEligible(false);
        setExistingLockedRecord(null);
        setErrorMessage('Access denied: Your roll number is not registered for this assessment.');
        return;
      }

      if (record.accessStatus === 'Blocked') {
        setIsEmailEligible(false);
        setExistingLockedRecord(null);
        setErrorMessage(
          'Access denied: Your login has been marked Blocked by the administrator.'
        );
        return;
      }

      if (record.attemptStatus === 'Completed' || record.attemptStatus === 'Auto-Locked') {
        setIsEmailEligible(false);
        setExistingLockedRecord(record);
        setErrorMessage(
          record.attemptStatus === 'Auto-Locked'
            ? 'Access denied: Your previous session was auto-locked due to a lockdown violation. Single-attempt policy applies.'
            : 'Access denied: You have already submitted this assessment. Only one attempt is permitted.'
        );
        return;
      }

      setErrorMessage(null);
      setExistingLockedRecord(null);
      setIsEmailEligible(true);
    });

    return () => {
      cancelled = true;
    };
  }, [email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setExistingLockedRecord(null);

    const normalized = normalizeEmail(email);
    const trimmedName = fullName.trim() || normalized.split('@')[0]?.toUpperCase() || 'Student';

    if (!normalized) {
      setErrorMessage('Please enter your university-issued student email.');
      return;
    }

    if (!VALID_STUDENT_REGEX.test(normalized)) {
      setIsEmailEligible(false);
      setErrorMessage('Access denied: Your roll number is not registered for this assessment.');
      return;
    }

    setIsChecking(true);
    try {
      const record = await getStudentByEmail(normalized);

      if (!record) {
        setIsEmailEligible(false);
        setErrorMessage('Access denied: Your roll number is not registered for this assessment.');
        return;
      }

      if (record.accessStatus === 'Blocked') {
        setIsEmailEligible(false);
        setErrorMessage(
          'Access denied: Your login has been marked Blocked by the administrator.'
        );
        return;
      }

      if (record.attemptStatus === 'Completed' || record.attemptStatus === 'Auto-Locked') {
        setIsEmailEligible(false);
        setExistingLockedRecord(record);
        setErrorMessage(
          record.attemptStatus === 'Auto-Locked'
            ? 'Access denied: Your previous session was auto-locked due to a lockdown violation. Single-attempt policy applies.'
            : 'Access denied: You have already submitted this assessment. Only one attempt is permitted.'
        );
        return;
      }

      // Request mandatory full-screen directly inside user gesture with a 300ms safety timeout
      // so embedded webviews or browsers whose requestFullscreen() never settles don't hang.
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await Promise.race([
            document.documentElement.requestFullscreen().catch(() => undefined),
            new Promise<void>((resolve) => window.setTimeout(resolve, 300)),
          ]);
        }
      } catch {
        // Proceed cleanly into locked 100dvh viewport fallback
      }

      onStartExam({ email: normalized, studentName: trimmedName });
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between relative overflow-x-hidden bg-warm-ivory text-deep-teal">
      {/* Top Editorial Header */}
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-md bg-deep-teal text-on-deep-teal flex items-center justify-center">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              school
            </span>
          </span>
          <span className="font-mono text-mono-sm text-deep-teal-muted hidden sm:inline">
            Hindustan University · Academic Assessment
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-crisp-card/80 border border-deep-teal-border text-deep-teal-muted font-label text-label-md transition-colors duration-state-change ease-state-change hover:text-deep-teal hover:bg-crisp-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            admin_panel_settings
          </span>
          <span>Admin</span>
        </button>
      </header>

      {/* Main Hero Section */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="relative w-full max-w-2xl">
          {/* Soft Coral Orange Radial Ambient Glow Behind Hero Card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 sm:-inset-10 rounded-full opacity-50 blur-3xl"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, #EC6745 0%, rgba(236, 103, 69, 0.25) 45%, rgba(243, 236, 233, 0) 75%)',
            }}
          />

          {/* Crisp Elevated Hero Card */}
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
            className="relative z-10 w-full bg-crisp-card border border-deep-teal-border rounded-xl p-6 sm:p-10 shadow-sm flex flex-col gap-6 sm:gap-8"
          >
            {/* Headline + Subtitle */}
            <div className="flex flex-col gap-3">
              <h1 className="font-display text-display-lg-mobile md:text-display-lg text-deep-teal text-balance">
                Machine Learning <em className="italic text-coral-orange-ink">Foundations</em>{' '}
                Assessment
              </h1>
              <p className="font-body text-body-md sm:text-body-lg text-deep-teal-muted max-w-prose text-pretty">
                Complete all {QUESTIONS.length} multiple-choice questions within the allotted time.
                Each question has an independent {perQuestionCopy} timer and advances
                automatically when time expires.
              </p>
            </div>

            {/* 3 Metric Pills */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-tint border border-deep-teal-border text-deep-teal font-label text-label-md"
              >
                <span
                  className="material-symbols-outlined text-title-md text-deep-teal"
                  aria-hidden="true"
                >
                  quiz
                </span>
                <span className="tabular-nums">{QUESTIONS.length} Questions</span>
              </span>

              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-tint border border-deep-teal-border text-deep-teal font-label text-label-md"
              >
                <span
                  className="material-symbols-outlined text-title-md text-deep-teal"
                  aria-hidden="true"
                >
                  hourglass_top
                </span>
                <span className="tabular-nums">{perQuestionPill}</span>
              </span>

              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-tint border border-deep-teal-border text-deep-teal font-label text-label-md"
              >
                <span
                  className="material-symbols-outlined text-title-md text-deep-teal"
                  aria-hidden="true"
                >
                  timer
                </span>
                <span className="tabular-nums">{totalMinutes} Min Limit</span>
              </span>
            </div>

            {/* Deep Teal Tab-Switch Lockdown Banner */}
            <div
              role="note"
              className="w-full rounded-lg bg-deep-teal text-on-deep-teal p-4 sm:p-5 flex items-start gap-3.5"
            >
              <span
                className="material-symbols-outlined text-title-lg text-on-deep-teal shrink-0 mt-0.5"
                aria-hidden="true"
              >
                lock
              </span>
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-on-deep-teal">
                  Strict Full-Screen &amp; Tab-Switch Lockdown
                </span>
                <p className="font-body text-body-md text-on-deep-teal/90 text-pretty">
                  Clicking Start enters mandatory full-screen mode (or locked mobile viewport).
                  Exiting full-screen, switching apps/tabs, splitting your screen, or copying
                  immediately locks and force-submits your assessment.
                </p>
                <p className="font-label text-label-md text-coral-glow text-pretty">
                  Enable Do Not Disturb (DND) before starting. Leaving the browser tab will
                  permanently lock your test.
                </p>
              </div>
            </div>

            {/* Student Name, Email Verification & Primary CTA Form */}
            <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
              <label className="flex flex-col gap-2 w-full">
                <span className="font-label text-label-md text-deep-teal">Full Name (Optional)</span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-title-lg text-deep-teal-muted absolute left-3.5 pointer-events-none"
                  >
                    person
                  </span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    autoComplete="name"
                    className="w-full pl-11 pr-4 py-3.5 rounded-md bg-warm-ivory/60 border border-deep-teal-border text-deep-teal font-body text-body-md placeholder:text-deep-teal-muted/70 focus:bg-crisp-card focus:border-deep-teal focus:ring-2 focus:ring-deep-teal/20 focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-2 w-full">
                <span className="font-label text-label-md text-deep-teal">
                  Verified Student Email
                </span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-title-lg text-deep-teal-muted absolute left-3.5 pointer-events-none"
                  >
                    mail
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) {
                        setErrorMessage(null);
                        setExistingLockedRecord(null);
                      }
                    }}
                    placeholder="24cu0390001@student.hindustanuniv.ac.in"
                    inputMode="email"
                    aria-describedby="email-hint"
                    className="w-full pl-11 pr-4 py-3.5 rounded-md bg-warm-ivory/60 border border-deep-teal-border text-deep-teal font-mono text-mono-md placeholder:text-deep-teal-muted/70 focus:bg-crisp-card focus:border-deep-teal focus:ring-2 focus:ring-deep-teal/20 focus:outline-none"
                  />
                </div>
                <span id="email-hint" className="font-body text-body-md text-deep-teal-muted">
                  Enter your university-issued address ({ASSESSMENT_TITLE}).
                </span>
              </label>

              {/* Inline Coral Orange (#EC6745) Access Denied Message */}
              <AnimatePresence mode="wait">
                {errorMessage && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    role="alert"
                    className="rounded-md bg-coral-tint border border-coral-orange p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-start gap-2.5 text-coral-orange">
                      <span
                        className="material-symbols-outlined text-title-md shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        error
                      </span>
                      <p className="font-label text-label-md text-coral-orange leading-snug">
                        {errorMessage}
                      </p>
                    </div>
                    {existingLockedRecord && (
                      <div className="pl-7">
                        <button
                          type="button"
                          onClick={() => onShowExistingResult(existingLockedRecord)}
                          className="font-label text-label-md text-deep-teal underline underline-offset-2 hover:text-coral-orange-ink"
                        >
                          View your official result summary →
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-1">
                <motion.button
                  whileHover={isEmailEligible ? { scale: 1.01 } : undefined}
                  whileTap={isEmailEligible ? { scale: 0.98 } : undefined}
                  type="submit"
                  disabled={!isEmailEligible || isChecking}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-md bg-coral-orange text-on-coral-orange font-label text-label-lg transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
                >
                  <span>{isChecking ? 'Verifying Eligibility...' : 'Start Assessment'}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </motion.button>
                <span className="font-label text-label-md text-deep-teal-muted text-center sm:text-right">
                  Single attempt · Auto-saves every answer
                </span>
              </div>
            </form>
          </motion.article>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-2 border-t border-deep-teal-border/60">
        <span className="font-label text-label-md text-deep-teal-muted">
          Academic Integrity Verified
        </span>
        <span className="font-mono text-mono-sm text-deep-teal-muted">
          Whitelisted Roster Enforced
        </span>
      </footer>
    </div>
  );
};
