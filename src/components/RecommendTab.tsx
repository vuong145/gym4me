import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { DailyLog, FoodItem, UserSettings } from '../types';
import {
  computeDailyMicroGaps,
  computeDailyNutrients,
  computeFoodRotation,
  computeWeeklyMicroGaps,
  type MicroGapInfo,
} from '../engine/nutrition';

interface RecommendTabProps {
  selectedDate: string;
  dayLog: DailyLog;
  logs: Record<string, DailyLog>;
  foods: FoodItem[];
  settings: UserSettings;
}

export function RecommendTab({
  selectedDate,
  dayLog,
  logs,
  foods,
  settings,
}: RecommendTabProps) {
  const [scope, setScope] = useState<'today' | 'week'>('today');

  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const todayTotals = useMemo(
    () => computeDailyNutrients(dayLog, foodMap),
    [dayLog, foodMap]
  );

  const targets =
    dayLog.dayType === 'training' ? settings.trainingTargets : settings.restTargets;

  const dailyGaps = useMemo(
    () => computeDailyMicroGaps(dayLog, foods, settings),
    [dayLog, foods, settings]
  );

  const weeklyGaps = useMemo(
    () => computeWeeklyMicroGaps(logs, selectedDate, foods, settings),
    [logs, selectedDate, foods, settings]
  );

  const rotation = useMemo(
    () => computeFoodRotation(logs, selectedDate, foods),
    [logs, selectedDate, foods]
  );

  const activeGaps = scope === 'today' ? dailyGaps : weeklyGaps;
  const sortedGaps = [...activeGaps].sort((a, b) => b.deficitRatio - a.deficitRatio);
  const lackingGaps = sortedGaps.filter((g) => g.pctAchieved < 85);

  const missingProtein = Math.max(0, Math.round(targets.protein - todayTotals.protein));
  const missingFiber = Math.max(0, Math.round(targets.fiber - todayTotals.fiber));
  const remainingKcal = Math.round(targets.calories - todayTotals.calories);

  const trackedCategories = rotation.filter(
    (r) =>
      r.food.category === 'protein' ||
      r.food.category === 'veggie' ||
      r.food.category === 'supplement'
  );

  const formatVal = (gap: MicroGapInfo, val: number) =>
    gap.key === 'vitaminD' ? val.toFixed(1) : String(Math.round(val));

  return (
    <div className="space-y-4 pb-6">
      {/* Header + Scope Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">Thiếu hụt &amp; Xoay vòng</h2>
          <p className="text-[11px] text-slate-400">
            Báo chất còn thiếu để bạn tự chọn món bổ sung
          </p>
        </div>
        <div className="flex rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          <button
            onClick={() => setScope('today')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold ${
              scope === 'today' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            Hôm nay
          </button>
          <button
            onClick={() => setScope('week')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold ${
              scope === 'week' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            Tuần (7N)
          </button>
        </div>
      </div>

      {/* Today's Macro Gap Strip (only when viewing Hôm nay) */}
      {scope === 'today' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="mb-2 text-xs font-semibold text-slate-300">
            Còn thiếu so với mục tiêu cắt mỡ hôm nay ({targets.calories} kcal)
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-slate-800">
              <div className="text-[11px] text-slate-400">Calo còn lại</div>
              <div
                className={`mt-0.5 text-sm font-bold ${
                  remainingKcal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {remainingKcal >= 0 ? `${remainingKcal} kcal` : `Vượt ${Math.abs(remainingKcal)}`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-slate-800">
              <div className="text-[11px] text-slate-400">Thiếu Protein</div>
              <div
                className={`mt-0.5 text-sm font-bold ${
                  missingProtein === 0 ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {missingProtein === 0 ? 'Đủ ✓' : `-${missingProtein}g`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-2.5 ring-1 ring-slate-800">
              <div className="text-[11px] text-slate-400">Thiếu Chất xơ</div>
              <div
                className={`mt-0.5 text-sm font-bold ${
                  missingFiber === 0 ? 'text-emerald-400' : 'text-teal-300'
                }`}
              >
                {missingFiber === 0 ? 'Đủ ✓' : `-${missingFiber}g`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Priority Micronutrient Gaps + Supplement Ideas */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {lackingGaps.length > 0 ? (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            )}
            <h3 className="text-sm font-bold text-white">
              6 vi chất ưu tiên ({scope === 'today' ? 'Hôm nay' : 'Lũy kế 7 ngày'})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            {lackingGaps.length === 0 ? 'Đạt chuẩn' : `Còn ${lackingGaps.length} chất thấp`}
          </span>
        </div>

        <div className="space-y-3">
          {sortedGaps.map((g) => {
            const pct = Math.min(100, Math.round(g.pctAchieved));
            const barColor =
              pct >= 85 ? 'bg-emerald-400' : pct >= 55 ? 'bg-amber-400' : 'bg-rose-500';
            const isLow = g.pctAchieved < 85;

            return (
              <div
                key={g.key}
                className={`rounded-xl p-2.5 ring-1 ${
                  isLow
                    ? 'bg-slate-950/80 ring-slate-800'
                    : 'bg-emerald-950/15 ring-emerald-500/20'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-100">{g.label}</span>
                  <span className="text-slate-400">
                    <strong className={isLow ? 'text-amber-300' : 'text-emerald-400'}>
                      {Math.round(g.pctAchieved)}%
                    </strong>{' '}
                    ({formatVal(g, g.actual)}/{formatVal(g, g.target)} {g.unit})
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {isLow && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-rose-300">
                      Thiếu {formatVal(g, g.missing)} {g.unit} → bổ sung:
                    </span>
                    {g.topFoodSuggestions.map((s) => (
                      <span
                        key={s.food.id}
                        className="rounded-md bg-slate-800 px-1.5 py-0.5 text-slate-200"
                      >
                        {s.food.name} ({s.amountLabel})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Food Rotation Coverage (KEPT AS REQUESTED) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center gap-2">
          <RefreshCw className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-bold text-white">Độ phủ xoay vòng món (7 ngày qua)</h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {trackedCategories.map(({ food, eatenCount7d, daysSinceLastEaten }) => {
            const neverEaten = eatenCount7d === 0;
            return (
              <div
                key={food.id}
                className={`rounded-xl p-2.5 ring-1 ${
                  neverEaten && !food.optional
                    ? 'bg-rose-950/25 ring-rose-500/40'
                    : 'bg-slate-950/70 ring-slate-800'
                }`}
              >
                <div className="truncate text-xs font-semibold text-slate-100">{food.name}</div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{eatenCount7d} lần/tuần</span>
                  <span
                    className={
                      neverEaten
                        ? food.optional
                          ? 'text-slate-500'
                          : 'font-semibold text-rose-400'
                        : 'text-emerald-400'
                    }
                  >
                    {neverEaten ? 'Chưa ăn' : daysSinceLastEaten === 0 ? 'Hôm nay' : `${daysSinceLastEaten}n trước`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
