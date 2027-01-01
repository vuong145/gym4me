import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Settings, AlertTriangle } from 'lucide-react';
import { DEFAULT_FOODS } from './data/foods';
import { toDateKey } from './engine/nutrition';
import {
  buildSampleWeekLogs,
  createEmptyDayLog,
  loadLocalState,
  saveLocalState,
  syncBackupToAndroidDocuments,
  type AppState,
} from './storage/storage';
import type { DailyLog, UserSettings } from './types';
import { TodayTab } from './components/TodayTab';
import { RecommendTab } from './components/RecommendTab';
import { ReportsTab } from './components/ReportsTab';
import { SettingsTab } from './components/SettingsTab';

type TabKey = 'today' | 'recommend' | 'reports' | 'settings';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadLocalState());
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [carriedFromDate, setCarriedFromDate] = useState<string | null>(null);

  const foods = useMemo(
    () => [...DEFAULT_FOODS, ...state.customFoods],
    [state.customFoods]
  );

  /** Find the most recent logged date strictly before `targetDate` that has food entries */
  const findLatestPreviousLog = (
    logs: Record<string, DailyLog>,
    targetDate: string
  ): DailyLog | null => {
    const prevDates = Object.keys(logs)
      .filter((d) => d < targetDate && logs[d].entries.length > 0)
      .sort()
      .reverse();
    return prevDates.length > 0 ? logs[prevDates[0]] : null;
  };

  // Auto carry-over meals from the most recent previous day when opening an empty "today"
  useEffect(() => {
    const today = toDateKey(new Date());
    if (selectedDate !== today) return;
    const existing = state.logs[today];
    if (existing && existing.entries.length > 0) return;

    const prevLog = findLatestPreviousLog(state.logs, today);
    if (!prevLog) return;

    setState((prev) => {
      const current = prev.logs[today];
      if (current && current.entries.length > 0) return prev;
      const clonedEntries = prevLog.entries.map((e, idx) => ({
        ...e,
        id: `${today}-carry-${idx}-${e.foodId}`,
      }));
      return {
        ...prev,
        logs: {
          ...prev.logs,
          [today]: {
            ...(current ?? createEmptyDayLog(today, prevLog.dayType)),
            entries: clonedEntries,
          },
        },
      };
    });
    setCarriedFromDate(prevLog.date);
  }, [selectedDate, state.logs]);

  // Persist to localStorage immediately + debounced auto-backup to Android Documents for Syncthing
  useEffect(() => {
    saveLocalState(state);
    if (!state.settings.autoSyncthingBackup) return;
    const timer = window.setTimeout(() => {
      void syncBackupToAndroidDocuments(state);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [state]);

  const currentDayLog: DailyLog = useMemo(
    () => state.logs[selectedDate] ?? createEmptyDayLog(selectedDate, 'training'),
    [state.logs, selectedDate]
  );

  const handleUpdateDayLog = (updater: (prev: DailyLog) => DailyLog) => {
    setState((prev) => {
      const existing = prev.logs[selectedDate] ?? createEmptyDayLog(selectedDate, 'training');
      const updated = updater(existing);
      return {
        ...prev,
        logs: {
          ...prev.logs,
          [selectedDate]: updated,
        },
      };
    });
  };

  const handleUpdateSettings = (updater: (prev: UserSettings) => UserSettings) => {
    setState((prev) => ({
      ...prev,
      settings: updater(prev.settings),
    }));
  };

  const handleCopyFromPrevious = () => {
    const prevLog = findLatestPreviousLog(state.logs, selectedDate);
    if (!prevLog) return;
    handleUpdateDayLog((prev) => ({
      ...prev,
      entries: prevLog.entries.map((e, idx) => ({
        ...e,
        id: `${selectedDate}-copy-${idx}-${e.foodId}`,
      })),
    }));
    setCarriedFromDate(prevLog.date);
  };

  const handleSeedSampleData = () => {
    const sample = buildSampleWeekLogs();
    setState((prev) => ({
      ...prev,
      logs: {
        ...sample,
        ...prev.logs,
      },
    }));
  };

  const handleClearAllLogs = () => {
    setState((prev) => ({
      ...prev,
      logs: {},
    }));
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col bg-[#090d16] text-slate-100">
      {/* Top Bar */}
      <header className="safe-top sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/90 px-4 pb-2.5 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white">
              Gym<span className="text-emerald-400">4Me</span>
            </h1>
            <p className="text-[11px] text-slate-400">
              Cân sống • 6 vi chất ưu tiên • Syncthing offline
            </p>
          </div>
          <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-slate-800">
            v1.0
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pt-4 pb-20">
        {activeTab === 'today' && (
          <TodayTab
            selectedDate={selectedDate}
            onSelectDate={(d) => {
              setSelectedDate(d);
              setCarriedFromDate(null);
            }}
            dayLog={currentDayLog}
            foods={foods}
            settings={state.settings}
            carriedFromDate={carriedFromDate}
            hasPreviousLog={Boolean(findLatestPreviousLog(state.logs, selectedDate))}
            onCopyFromPrevious={handleCopyFromPrevious}
            onUpdateDayLog={handleUpdateDayLog}
          />
        )}
        {activeTab === 'recommend' && (
          <RecommendTab
            selectedDate={selectedDate}
            dayLog={currentDayLog}
            logs={state.logs}
            foods={foods}
            settings={state.settings}
          />
        )}
        {activeTab === 'reports' && (
          <ReportsTab
            selectedDate={selectedDate}
            logs={state.logs}
            foods={foods}
            settings={state.settings}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsTab
            state={state}
            onUpdateSettings={handleUpdateSettings}
            onRestoreState={(next) => setState(next)}
            onSeedSampleData={handleSeedSampleData}
            onClearAllLogs={handleClearAllLogs}
          />
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav className="safe-bottom fixed right-0 bottom-0 left-0 z-40 mx-auto max-w-lg border-t border-slate-800/90 bg-[#090d16]/95 px-2 pt-2 backdrop-blur-md">
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['today', 'Hôm nay', CalendarDays],
              ['recommend', 'Thiếu hụt', AlertTriangle],
              ['reports', 'Báo cáo', BarChart3],
              ['settings', 'Cài đặt', Settings],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
