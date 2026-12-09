import React, { useEffect, useState } from 'react';
import { TOTAL_TIME_SECONDS } from './config/exam';
import { ActiveTestWindow } from './components/ActiveTestWindow';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLogin } from './components/AdminLogin';
import { ResultScreen } from './components/ResultScreen';
import { StartWindow } from './components/StartWindow';
import {
  buildScoredRecord,
  clearActiveExamSnapshot,
  clearDeviceResultLock,
  getStudentByEmail,
  loadActiveExamSnapshot,
  loadDeviceResultLock,
  saveAttemptResult,
} from './services/assessmentDb';
import { StudentRecord } from './types/assessment';

type AppView = 'start' | 'active' | 'result' | 'admin-login' | 'admin-dashboard';

export function App(): React.ReactElement {
  const [view, setView] = useState<AppView>('start');
  const [activeStudent, setActiveStudent] = useState<{
    email: string;
    studentName: string;
  } | null>(null);
  const [resultRecord, setResultRecord] = useState<StudentRecord | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        // 1. Check if an exam was interrupted mid-session (e.g., page reload / forced close)
        const interrupted = loadActiveExamSnapshot();
        if (interrupted) {
          const elapsed = Math.min(
            TOTAL_TIME_SECONDS,
            Math.max(1, TOTAL_TIME_SECONDS - interrupted.globalRemaining)
          );
          const lockedRecord = buildScoredRecord({
            email: interrupted.email,
            studentName: interrupted.studentName,
            answers: interrupted.answers,
            timeTakenSeconds: elapsed,
            locked: true,
            violationReason: 'Session Locked: Page reload or navigation during active exam',
          });
          await saveAttemptResult(lockedRecord);
          clearActiveExamSnapshot();
          setResultRecord(lockedRecord);
          setView('result');
          return;
        }

        // 2. Check if this device has a permanently locked/completed result
        const cachedResult = loadDeviceResultLock();
        if (cachedResult) {
          const latestDbRecord = await getStudentByEmail(cachedResult.email);
          // If admin reset the student's attempt in DB, clear stale device lock
          if (latestDbRecord && latestDbRecord.attemptStatus === 'Not Attempted') {
            clearDeviceResultLock();
          } else {
            setResultRecord(latestDbRecord ?? cachedResult);
            setView('result');
            return;
          }
        }
      } finally {
        setIsInitializing(false);
      }
    };

    void bootstrap();
  }, []);

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-warm-ivory text-deep-teal font-label text-label-lg">
        Verifying assessment session...
      </div>
    );
  }

  if (view === 'active' && activeStudent) {
    return (
      <ActiveTestWindow
        email={activeStudent.email}
        studentName={activeStudent.studentName}
        onFinish={(record) => {
          setActiveStudent(null);
          setResultRecord(record);
          setView('result');
        }}
      />
    );
  }

  if (view === 'result' && resultRecord) {
    return (
      <ResultScreen
        record={resultRecord}
        onOpenAdmin={() => setView('admin-login')}
      />
    );
  }

  if (view === 'admin-login') {
    return (
      <AdminLogin
        onSuccess={() => setView('admin-dashboard')}
        onBack={() => setView(resultRecord ? 'result' : 'start')}
      />
    );
  }

  if (view === 'admin-dashboard') {
    return (
      <AdminDashboard
        onLogout={async () => {
          if (resultRecord) {
            const refreshed = await getStudentByEmail(resultRecord.email);
            if (refreshed && refreshed.attemptStatus === 'Not Attempted') {
              clearDeviceResultLock();
              setResultRecord(null);
              setView('start');
              return;
            }
            setView('result');
            return;
          }
          setView('start');
        }}
      />
    );
  }

  return (
    <StartWindow
      onStartExam={(student) => {
        setActiveStudent(student);
        setView('active');
      }}
      onOpenAdmin={() => setView('admin-login')}
      onShowExistingResult={(record) => {
        setResultRecord(record);
        setView('result');
      }}
    />
  );
}

export default App;
