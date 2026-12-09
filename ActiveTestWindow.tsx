import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PER_QUESTION_SECONDS, TOTAL_TIME_SECONDS } from '../config/exam';
import { QUESTIONS } from '../data/questions';
import {
  buildScoredRecord,
  saveActiveExamSnapshot,
  saveAttemptResult,
} from '../services/assessmentDb';
import { OptionKey, StudentRecord } from '../types/assessment';
import { formatMMSS } from '../utils/formatters';
import { QuestionPreviewModal } from './QuestionPreviewModal';

interface ActiveTestWindowProps {
  email: string;
  studentName: string;
  onFinish: (record: StudentRecord) => void;
}

export const ActiveTestWindow: React.FC<ActiveTestWindowProps> = ({
  email,
  studentName,
  onFinish,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<number, OptionKey>>({});
  const [questionTimers, setQuestionTimers] = useState<number[]>(() =>
    Array.from({ length: QUESTIONS.length }, () => PER_QUESTION_SECONDS)
  );
  const [expiredQuestions, setExpiredQuestions] = useState<boolean[]>(() =>
    Array.from({ length: QUESTIONS.length }, () => false)
  );
  const [globalRemaining, setGlobalRemaining] = useState<number>(TOTAL_TIME_SECONDS);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isFullscreenActive, setIsFullscreenActive] = useState<boolean>(() =>
    Boolean(document.fullscreenElement)
  );

  const startedAtMsRef = useRef<number>(Date.now());
  const answersRef = useRef(answers);
  const globalRemainingRef = useRef(globalRemaining);
  const currentIndexRef = useRef(currentIndex);
  const questionTimersRef = useRef(questionTimers);
  const expiredQuestionsRef = useRef(expiredQuestions);
  const hasSubmittedRef = useRef(false);
  const enteredFullscreenRef = useRef(Boolean(document.fullscreenElement));
  const lockdownArmedRef = useRef(false);
  const baselineWidthRef = useRef<number>(window.innerWidth);

  answersRef.current = answers;
  globalRemainingRef.current = globalRemaining;
  currentIndexRef.current = currentIndex;
  questionTimersRef.current = questionTimers;
  expiredQuestionsRef.current = expiredQuestions;

  const currentQuestion = QUESTIONS[currentIndex];
  const isCurrentExpired = expiredQuestions[currentIndex];
  const currentQuestionSeconds = isCurrentExpired ? 0 : questionTimers[currentIndex];
  const questionProgressPercent = Math.max(
    0,
    Math.min(100, (currentQuestionSeconds / PER_QUESTION_SECONDS) * 100)
  );

  const finalizeAssessment = useCallback(
    async (locked: boolean, violationReason?: string) => {
      if (hasSubmittedRef.current) return;
      hasSubmittedRef.current = true;

      const elapsedSeconds = Math.min(
        TOTAL_TIME_SECONDS,
        Math.max(1, TOTAL_TIME_SECONDS - globalRemainingRef.current)
      );

      const record = buildScoredRecord({
        email,
        studentName,
        answers: answersRef.current,
        timeTakenSeconds: elapsedSeconds,
        locked,
        violationReason,
      });

      await saveAttemptResult(record);

      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exit fullscreen error
        }
      }

      onFinish(record);
    },
    [email, studentName, onFinish]
  );

  // Persist live active snapshot for reload detection
  useEffect(() => {
    if (hasSubmittedRef.current) return;
    saveActiveExamSnapshot({
      email,
      rollNumber: email.split('@')[0]?.toUpperCase() || email,
      studentName,
      startedAtMs: startedAtMsRef.current,
      globalRemaining,
      currentIndex,
      answers,
      questionTimers,
      expiredQuestions,
    });
  }, [email, studentName, globalRemaining, currentIndex, answers, questionTimers, expiredQuestions]);

  // Dual-Timer Engine: pure 1-second master tick (never resets on question navigation)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (hasSubmittedRef.current) return;

      const nextGlobal = globalRemainingRef.current - 1;
      if (nextGlobal <= 0) {
        globalRemainingRef.current = 0;
        setGlobalRemaining(0);
        void finalizeAssessment(false);
        return;
      }
      globalRemainingRef.current = nextGlobal;
      setGlobalRemaining(nextGlobal);

      const idx = currentIndexRef.current;
      if (expiredQuestionsRef.current[idx]) return;

      const nextQLeft = questionTimersRef.current[idx] - 1;
      const updatedTimers = [...questionTimersRef.current];

      if (nextQLeft <= 0) {
        updatedTimers[idx] = 0;
        questionTimersRef.current = updatedTimers;
        setQuestionTimers(updatedTimers);

        const nextExp = [...expiredQuestionsRef.current];
        nextExp[idx] = true;
        expiredQuestionsRef.current = nextExp;
        setExpiredQuestions(nextExp);

        if (idx < QUESTIONS.length - 1) {
          setSlideDirection(1);
          setCurrentIndex(idx + 1);
        } else {
          const firstOpen = nextExp.findIndex((exp) => !exp);
          if (firstOpen !== -1) {
            setSlideDirection(-1);
            setCurrentIndex(firstOpen);
          } else {
            void finalizeAssessment(false);
          }
        }
      } else {
        updatedTimers[idx] = nextQLeft;
        questionTimersRef.current = updatedTimers;
        setQuestionTimers(updatedTimers);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [finalizeAssessment]);

  // Strict Anti-Cheating & Full-Screen Lockdown (Desktop + Mobile Safe Fallback)
  useEffect(() => {
    const isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      'ontouchstart' in window;

    // Sync fullscreen state if activated from StartWindow; never block if unsupported or pending
    if (document.fullscreenElement) {
      enteredFullscreenRef.current = true;
      setIsFullscreenActive(true);
    } else if (document.documentElement.requestFullscreen) {
      try {
        void Promise.resolve(document.documentElement.requestFullscreen())
          .then(() => {
            if (document.fullscreenElement) {
              enteredFullscreenRef.current = true;
              setIsFullscreenActive(true);
            }
          })
          .catch(() => {
            enteredFullscreenRef.current = false;
            setIsFullscreenActive(false);
          });
      } catch {
        enteredFullscreenRef.current = false;
        setIsFullscreenActive(false);
      }
    }

    // Arm tab-switch, split-screen, and desktop blur listeners after 400ms startup grace
    const armTimer = window.setTimeout(() => {
      baselineWidthRef.current = window.innerWidth;
      lockdownArmedRef.current = true;
    }, 400);

    // Block browser Back / Forward navigation
    window.history.pushState({ examLock: true }, '', window.location.href);
    const handlePopState = () => {
      window.history.pushState({ examLock: true }, '', window.location.href);
    };

    const handleFullscreenChange = () => {
      if (document.fullscreenElement) {
        enteredFullscreenRef.current = true;
        setIsFullscreenActive(true);
        return;
      }
      setIsFullscreenActive(false);
      // Only enforce exit lockdown if fullscreen had actually activated
      if (enteredFullscreenRef.current && !hasSubmittedRef.current) {
        void finalizeAssessment(true, 'Session Locked: Full-screen mode exited');
      }
    };

    const handleVisibilityChange = () => {
      if (lockdownArmedRef.current && document.hidden && !hasSubmittedRef.current) {
        void finalizeAssessment(true, 'Session Locked: Tab or app switch detected');
      }
    };

    const handlePageHide = () => {
      if (lockdownArmedRef.current && !hasSubmittedRef.current) {
        void finalizeAssessment(true, 'Session Locked: Browser page backgrounded or closed');
      }
    };

    const handleWindowBlur = () => {
      if (!isTouchDevice && lockdownArmedRef.current && !hasSubmittedRef.current) {
        void finalizeAssessment(true, 'Session Locked: Window focus lost');
      }
    };

    const handleResize = () => {
      if (!lockdownArmedRef.current || hasSubmittedRef.current) return;
      const currentWidth = window.innerWidth;
      if (currentWidth < baselineWidthRef.current * 0.75) {
        void finalizeAssessment(true, 'Session Locked: Split-screen or floating window detected');
      }
    };

    const preventEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      const isBlockedCombo =
        (mod && ['c', 'v', 'x', 'a', 'p', 's', 'u'].includes(key)) ||
        (mod && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (e.metaKey && e.altKey && ['i', 'j'].includes(key)) ||
        e.key === 'F12' ||
        e.key === 'PrintScreen';

      if (isBlockedCombo) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasSubmittedRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('popstate', handlePopState);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('resize', handleResize);
    if (!isTouchDevice) {
      window.addEventListener('blur', handleWindowBlur);
      window.onblur = handleWindowBlur;
    }

    document.addEventListener('copy', preventEvent, { capture: true });
    document.addEventListener('cut', preventEvent, { capture: true });
    document.addEventListener('paste', preventEvent, { capture: true });
    document.addEventListener('dragstart', preventEvent, { capture: true });
    document.addEventListener('contextmenu', preventEvent, { capture: true });
    document.addEventListener('selectstart', preventEvent, { capture: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('resize', handleResize);
      if (!isTouchDevice) {
        window.removeEventListener('blur', handleWindowBlur);
        window.onblur = null;
      }

      document.removeEventListener('copy', preventEvent, { capture: true });
      document.removeEventListener('cut', preventEvent, { capture: true });
      document.removeEventListener('paste', preventEvent, { capture: true });
      document.removeEventListener('dragstart', preventEvent, { capture: true });
      document.removeEventListener('contextmenu', preventEvent, { capture: true });
      document.removeEventListener('selectstart', preventEvent, { capture: true });
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [finalizeAssessment]);

  const handleSelectOption = (optionKey: OptionKey) => {
    if (isCurrentExpired) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: optionKey,
    }));
  };

  const handleNavigate = (targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= QUESTIONS.length || targetIndex === currentIndex) return;
    setSlideDirection(targetIndex > currentIndex ? 1 : -1);
    setCurrentIndex(targetIndex);
  };

  const selectedOption = answers[currentQuestion.id];

  return (
    <div
      className={`${
        isFullscreenActive
          ? 'min-h-screen'
          : 'fixed inset-0 z-30 h-[100dvh] overflow-y-auto overscroll-none'
      } flex flex-col justify-between bg-warm-ivory text-deep-teal select-none exam-no-select`}
    >
      {/* Top Status Bar */}
      <header className="sticky top-0 z-20 w-full bg-crisp-card border-b border-deep-teal-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          {/* Verified Student Email */}
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="material-symbols-outlined text-title-md text-deep-teal shrink-0"
              aria-hidden="true"
            >
              verified_user
            </span>
            <span className="font-mono text-mono-sm text-deep-teal truncate">{email}</span>
          </div>

          {/* Deep Teal Global Countdown */}
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full shrink-0 transition-colors ${
              globalRemaining <= 30
                ? 'bg-coral-orange text-on-coral-orange'
                : 'bg-deep-teal text-on-deep-teal'
            }`}
            aria-label="Global time remaining"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              timer
            </span>
            <span className="font-mono text-mono-md tabular-nums">
              {formatMMSS(globalRemaining)}
            </span>
          </div>
        </div>

        {/* Coral Orange Per-Question Progress Bar */}
        <div className="w-full bg-surface-dim">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-3">
            <span className="font-label text-label-md text-deep-teal shrink-0">
              Question Timer
            </span>
            <div
              className="flex-1 h-2 rounded-full bg-crisp-card border border-deep-teal-border/60 overflow-hidden"
              role="progressbar"
              aria-valuenow={currentQuestionSeconds}
              aria-valuemin={0}
              aria-valuemax={PER_QUESTION_SECONDS}
            >
              <motion.div
                className="h-full rounded-full bg-coral-orange"
                initial={false}
                animate={{ width: `${questionProgressPercent}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              />
            </div>
            <span className="font-mono text-mono-sm text-deep-teal tabular-nums shrink-0">
              {formatMMSS(currentQuestionSeconds)} / {formatMMSS(PER_QUESTION_SECONDS)}
            </span>
          </div>
        </div>
      </header>

      {/* Center Question Card */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6 sm:py-10 overflow-hidden">
        <div className="w-full max-w-3xl relative">
          <AnimatePresence mode="popLayout" initial={false} custom={slideDirection}>
            <motion.article
              key={currentQuestion.id}
              custom={slideDirection}
              initial={{ opacity: 0, x: slideDirection * 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDirection * -28, pointerEvents: 'none' }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              className="w-full bg-crisp-card border border-deep-teal-border rounded-xl p-5 sm:p-8 shadow-sm flex flex-col gap-6"
            >
              {/* Question Counter & Topic */}
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-deep-teal-subtle pb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-mono-md text-deep-teal tabular-nums px-3 py-1 rounded-full bg-surface-tint border border-deep-teal-border">
                    Question {String(currentIndex + 1).padStart(2, '0')} /{' '}
                    {String(QUESTIONS.length).padStart(2, '0')}
                  </span>

                  {isCurrentExpired && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-md">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        lock_clock
                      </span>
                      <span>Time Expired · Read-Only</span>
                    </span>
                  )}
                </div>

                <span className="font-label text-label-md text-deep-teal-muted">
                  {currentQuestion.topic} · 1 Mark
                </span>
              </header>

              {/* Question Stem */}
              <div className="flex flex-col gap-2">
                <h1 className="font-headline text-headline-lg-mobile sm:text-headline-md text-deep-teal text-pretty">
                  {currentQuestion.prompt}
                </h1>
              </div>

              {/* 4 Selectable Option Cards (A, B, C, D) */}
              <div
                className="grid grid-cols-1 gap-3.5"
                role="radiogroup"
                aria-label="Answer options"
              >
                {currentQuestion.options.map((option) => {
                  const isSelected = selectedOption === option.key;
                  return (
                    <motion.button
                      key={option.key}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isCurrentExpired}
                      whileHover={isCurrentExpired ? undefined : { scale: 1.008 }}
                      whileTap={isCurrentExpired ? undefined : { scale: 0.992 }}
                      onClick={() => handleSelectOption(option.key)}
                      className={`text-left w-full flex items-center gap-4 p-4 rounded-md transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal ${
                        isSelected
                          ? 'bg-deep-teal border-2 border-deep-teal text-on-deep-teal'
                          : 'bg-crisp-card border border-deep-teal text-deep-teal hover:bg-surface-tint'
                      } ${isCurrentExpired ? 'opacity-75 cursor-not-allowed hover:bg-crisp-card' : 'cursor-pointer'}`}
                    >
                      <span
                        className={`font-mono text-mono-md w-8 h-8 rounded-sm flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-coral-orange text-on-coral-orange'
                            : 'text-deep-teal border border-deep-teal bg-surface-tint'
                        }`}
                      >
                        {option.key}
                      </span>
                      <span
                        className={`font-body text-body-md sm:text-body-lg ${
                          isSelected ? 'text-on-deep-teal' : 'text-deep-teal'
                        }`}
                      >
                        {option.text}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.article>
          </AnimatePresence>
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="sticky bottom-0 z-20 w-full bg-crisp-card border-t border-deep-teal-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          {/* Navigation Group */}
          <div className="contents sm:flex sm:items-center sm:gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => handleNavigate(currentIndex - 1)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-crisp-card border border-deep-teal text-deep-teal font-label text-label-lg hover:bg-surface-tint disabled:bg-surface-dim disabled:text-deep-teal-muted disabled:border-deep-teal-border disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
              <span>Previous</span>
            </button>

            <button
              type="button"
              disabled={currentIndex === QUESTIONS.length - 1}
              onClick={() => handleNavigate(currentIndex + 1)}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-md bg-deep-teal text-on-deep-teal font-label text-label-lg transition-opacity duration-state-change ease-state-change hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
            >
              <span>Next</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>

          {/* Preview Grid & Submit Test */}
          <div className="contents sm:flex sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-crisp-card border border-deep-teal text-deep-teal font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-surface-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                grid_view
              </span>
              <span>Preview Grid</span>
            </button>

            <button
              type="button"
              onClick={() => void finalizeAssessment(false)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-coral-orange text-on-coral-orange font-label text-label-lg transition-opacity duration-state-change ease-state-change hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-teal"
            >
              <span>Submit Test</span>
            </button>
          </div>
        </div>
      </footer>

      <QuestionPreviewModal
        isOpen={isPreviewOpen}
        currentIndex={currentIndex}
        answers={answers}
        expiredQuestions={expiredQuestions}
        onSelectQuestion={(idx) => handleNavigate(idx)}
        onClose={() => setIsPreviewOpen(false)}
        onSubmitTest={() => void finalizeAssessment(false)}
      />
    </div>
  );
};
