import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Dumbbell } from 'lucide-react';
import type { DailyLog, FoodItem, MuscleGroup, UserSettings } from '../types';
import { PRIORITY_MICROS } from '../data/foods';
import {
  computeDailyNutrients,
  emptyNutrients,
  getDateRangeKeys,
  sumNutrients,
} from '../engine/nutrition';

interface ReportsTabProps {
  selectedDate: string;
  logs: Record<string, DailyLog>;
  foods: FoodItem[];
  settings: UserSettings;
}

export function ReportsTab({ selectedDate, logs, foods, settings }: ReportsTabProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const report = useMemo(() => {
    const keys = getDateRangeKeys(selectedDate, rangeDays);
    let loggedDays = 0;
    let trainingDays = 0;
    let restDays = 0;
    let totalBurnKcal = 0;
    let totalDeficitKcal = 0;
    let sumAll = emptyNutrients();
    const muscleCounts: Partial<Record<MuscleGroup, number>> = {};

    const chartData = keys.map((key) => {
      const log = logs[key];
      const hasEntries = Boolean(
        log && (log.entries.length > 0 || (log.extraCalories?.length ?? 0) > 0)
      );
      const dayType = log?.dayType ?? 'rest';
      const n = hasEntries ? computeDailyNutrients(log!, foodMap) : emptyNutrients();
      const dayTdee =
        dayType === 'training' ? settings.trainingTargets.tdee : settings.restTargets.tdee;

      if (hasEntries) {
        loggedDays += 1;
        sumAll = sumNutrients(sumAll, n);
        totalDeficitKcal += dayTdee - n.calories;
      }
      if (log?.workout.completed) {
        trainingDays += 1;
        totalBurnKcal += log.workout.estimatedBurnKcal || 0;
        log.workout.muscleGroups.forEach((m) => {
          muscleCounts[m] = (muscleCounts[m] ?? 0) + 1;
        });
      } else if (hasEntries) {
        restDays += 1;
      }

      const [, m, d] = key.split('-');
      return {
        date: key,
        label: `${d}/${m}`,
        calories: Math.round(n.calories),
        protein: Math.round(n.protein),
        carbs: Math.round(n.carbs),
        fat: Math.round(n.fat),
        dayType,
        target:
          dayType === 'training'
            ? settings.trainingTargets.calories
            : settings.restTargets.calories,
      };
    });

    const divisor = Math.max(1, loggedDays);
    return {
      chartData,
      loggedDays,
      trainingDays,
      restDays,
      totalBurnKcal,
      avgCalories: Math.round(sumAll.calories / divisor),
      avgDeficit: Math.round(totalDeficitKcal / divisor),
      estFatLossKg: (totalDeficitKcal / 7700).toFixed(2),
      avgProtein: Math.round(sumAll.protein / divisor),
      avgCarbs: Math.round(sumAll.carbs / divisor),
      avgFat: Math.round(sumAll.fat / divisor),
      sumAll,
      muscleCounts,
    };
  }, [selectedDate, rangeDays, logs, foodMap, settings]);

  return (
    <div className="space-y-4 pb-6">
      {/* Range Toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-bold text-white">Báo cáo &amp; Biểu đồ</h2>
        </div>
        <div className="flex rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              onClick={() => setRangeDays(d)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                rangeDays === d ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              {d === 7 ? 'Tuần (7N)' : 'Tháng (30N)'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="text-[11px] text-slate-400">TB Thâm hụt</div>
          <div
            className={`mt-1 text-lg font-bold ${
              report.avgDeficit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {report.avgDeficit >= 0 ? `-${report.avgDeficit}` : `+${Math.abs(report.avgDeficit)}`}
          </div>
          <div className="text-[10px] text-slate-500">
            TB ăn {report.avgCalories} • ~{report.estFatLossKg}kg mỡ
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="text-[11px] text-slate-400">TB Protein</div>
          <div className="mt-1 text-lg font-bold text-emerald-400">{report.avgProtein}g</div>
          <div className="text-[10px] text-slate-500">
            C {report.avgCarbs}g • F {report.avgFat}g
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="text-[11px] text-slate-400">Buổi tập</div>
          <div className="mt-1 text-lg font-bold text-orange-400">{report.trainingDays}</div>
          <div className="text-[10px] text-slate-500">~{report.totalBurnKcal} kcal</div>
        </div>
      </div>

      {/* Calories Bar Chart (Color-coded Training vs Rest) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Calo hằng ngày (Ngày tập vs Ngày nghỉ)</h3>
          <div className="flex items-center gap-2.5 text-[11px]">
            <span className="flex items-center gap-1 text-orange-300">
              <span className="h-2.5 w-2.5 rounded-xs bg-orange-500" /> Tập
            </span>
            <span className="flex items-center gap-1 text-sky-300">
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" /> Nghỉ
            </span>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.chartData} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                interval={rangeDays === 30 ? 4 : 0}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: number, _name: string, item: { payload?: { dayType: string; protein: number } }) => [
                  `${value} kcal (${item.payload?.protein ?? 0}g P)`,
                  item.payload?.dayType === 'training' ? 'Ngày tập' : 'Ngày nghỉ',
                ]}
              />
              <ReferenceLine
                y={settings.trainingTargets.calories}
                stroke="#f97316"
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
              <ReferenceLine
                y={settings.restTargets.calories}
                stroke="#38bdf8"
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
              <Bar dataKey="calories" radius={[6, 6, 0, 0]} maxBarSize={28}>
                {report.chartData.map((entry) => (
                  <Cell
                    key={entry.date}
                    fill={entry.dayType === 'training' ? '#f97316' : '#38bdf8'}
                    fillOpacity={entry.calories === 0 ? 0.2 : 0.92}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-slate-500">
          <span>
            Cam đứt: Mục tiêu tập ({settings.trainingTargets.calories} / TDEE{' '}
            {settings.trainingTargets.tdee})
          </span>
          <span>
            Xanh đứt: Mục tiêu nghỉ ({settings.restTargets.calories} / TDEE{' '}
            {settings.restTargets.tdee})
          </span>
        </div>
      </div>

      {/* 6 Priority Micronutrients Compliance */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="mb-3 text-sm font-bold text-white">
          Đạt chuẩn 6 vi chất ưu tiên (TB/ngày trên {report.loggedDays || 1} ngày có log)
        </h3>
        <div className="space-y-2.5">
          {PRIORITY_MICROS.map((m) => {
            const avgVal = report.sumAll[m.key] / Math.max(1, report.loggedDays);
            const rda = settings.microRda[m.key] || m.defaultRda;
            const pct = rda > 0 ? Math.round((avgVal / rda) * 100) : 0;
            const color =
              pct >= 85 ? 'bg-emerald-400' : pct >= 55 ? 'bg-amber-400' : 'bg-rose-500';
            return (
              <div key={m.key}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium text-slate-200">{m.label}</span>
                  <span className="text-slate-400">
                    <strong className="text-white">{pct}%</strong> (
                    {m.key === 'vitaminD' ? avgVal.toFixed(1) : Math.round(avgVal)}/{rda} {m.unit})
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${color}`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Muscle Group Frequency */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-2.5 flex items-center gap-2">
          <Dumbbell className="h-4 w-4 text-orange-400" />
          <h3 className="text-sm font-bold text-white">Tần suất nhóm cơ ({rangeDays} ngày)</h3>
        </div>
        {Object.keys(report.muscleCounts).length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có buổi tập nào trong khoảng thời gian này.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(report.muscleCounts)
              .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
              .map(([muscle, count]) => (
                <div
                  key={muscle}
                  className="rounded-xl bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-300 ring-1 ring-orange-500/30"
                >
                  {muscle}: <span className="text-white">{count} buổi</span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
