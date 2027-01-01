import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Dumbbell,
  Flame,
  Plus,
  Sparkles,
  Trash2,
  X,
  Check,
  Info,
} from 'lucide-react';
import type {
  DailyLog,
  DayType,
  FoodCategory,
  FoodItem,
  MealSlot,
  MuscleGroup,
  PriorityMicroKey,
  UserSettings,
  WorkoutIntensity,
} from '../types';
import { CATEGORY_LABELS, PRIORITY_MICROS } from '../data/foods';
import {
  computeDailyNutrients,
  computeEntriesNutrients,
  computeExtraCalories,
  estimateWorkoutKcal,
  getFoodHighlightsForDay,
  getNutrientSourcesForDay,
  shiftDateKey,
  toDateKey,
} from '../engine/nutrition';

const MUSCLE_GROUPS: MuscleGroup[] = [
  'Ngực',
  'Lưng',
  'Vai',
  'Tay trước',
  'Tay sau',
  'Chân & Mông',
  'Bụng / Core',
  'Cardio',
];

interface TodayTabProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  dayLog: DailyLog;
  foods: FoodItem[];
  settings: UserSettings;
  carriedFromDate?: string | null;
  hasPreviousLog: boolean;
  onCopyFromPrevious: () => void;
  onUpdateDayLog: (updater: (prev: DailyLog) => DailyLog) => void;
}

export function TodayTab({
  selectedDate,
  onSelectDate,
  dayLog,
  foods,
  settings,
  carriedFromDate,
  hasPreviousLog,
  onCopyFromPrevious,
  onUpdateDayLog,
}: TodayTabProps) {
  const [pickerSlot, setPickerSlot] = useState<MealSlot | null>(null);
  /** Batch draft values keyed by foodId, stored in display units (e.g., '200' g, '3' quả, '1' hộp) */
  const [batchDraft, setBatchDraft] = useState<Record<string, string>>({});
  const [microViewMode, setMicroViewMode] = useState<'by_micro' | 'by_food'>('by_micro');
  const [selectedMicroKey, setSelectedMicroKey] = useState<PriorityMicroKey | null>('calcium');
  const [extraNote, setExtraNote] = useState('');
  const [extraKcalInput, setExtraKcalInput] = useState('');

  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);
  const totals = useMemo(
    () => computeDailyNutrients(dayLog, foodMap),
    [dayLog, foodMap]
  );
  const totalExtraKcal = useMemo(() => computeExtraCalories(dayLog), [dayLog]);

  const selectedMicroSources = useMemo(() => {
    if (!selectedMicroKey) return [];
    return getNutrientSourcesForDay(dayLog.entries, foodMap, selectedMicroKey);
  }, [dayLog.entries, foodMap, selectedMicroKey]);

  const foodHighlights = useMemo(
    () => getFoodHighlightsForDay(dayLog.entries, foodMap, settings),
    [dayLog.entries, foodMap, settings]
  );

  const targets =
    dayLog.dayType === 'training' ? settings.trainingTargets : settings.restTargets;
  const calPct = targets.calories > 0 ? Math.min(100, (totals.calories / targets.calories) * 100) : 0;
  const remainingCal = Math.round(targets.calories - totals.calories);
  const actualDeficit = Math.round(targets.tdee - totals.calories);
  const isToday = selectedDate === toDateKey(new Date());

  const setDayType = (dayType: DayType) => {
    onUpdateDayLog((prev) => ({
      ...prev,
      dayType,
      workout:
        dayType === 'rest'
          ? { ...prev.workout, completed: false, estimatedBurnKcal: 0 }
          : prev.workout,
    }));
  };

  const applyDailyFixed = () => {
    onUpdateDayLog((prev) => {
      const kept = prev.entries.filter((e) => e.mealSlot !== 'daily_fixed');
      const fixedEntries = Object.entries(settings.dailyFixedDefaults)
        .filter(([, g]) => g > 0)
        .map(([foodId, grams]) => ({
          id: `${prev.date}-fixed-${foodId}`,
          foodId,
          mealSlot: 'daily_fixed' as const,
          grams,
        }));
      return { ...prev, entries: [...fixedEntries, ...kept] };
    });
  };

  const openPicker = (slot: MealSlot) => {
    // Pre-populate batch draft with all items already in this slot so user can edit/add everything in 1 sweep
    const existingInSlot = dayLog.entries.filter((e) => e.mealSlot === slot);
    const initialDraft: Record<string, string> = {};
    for (const e of existingInSlot) {
      const food = foodMap.get(e.foodId);
      if (!food) continue;
      const displayVal =
        food.unitToBase > 1
          ? Math.round((e.grams / food.unitToBase) * 10) / 10
          : e.grams;
      // Sum if duplicate foodId existed in same slot
      const prev = parseFloat(initialDraft[e.foodId] || '0') || 0;
      initialDraft[e.foodId] = String(Math.round((prev + displayVal) * 10) / 10);
    }
    setBatchDraft(initialDraft);
    setPickerSlot(slot);
  };

  const setDraftValue = (foodId: string, val: string) => {
    setBatchDraft((prev) => ({ ...prev, [foodId]: val }));
  };

  const fillTypicalValue = (food: FoodItem) => {
    const current = parseFloat(batchDraft[food.id] || '0') || 0;
    if (current > 0) {
      setDraftValue(food.id, '');
      return;
    }
    const typicalDisplay =
      food.unitToBase > 1
        ? Math.round((food.typicalGrams / food.unitToBase) * 10) / 10
        : food.typicalGrams;
    setDraftValue(food.id, String(typicalDisplay));
  };

  const batchSummary = useMemo(() => {
    let count = 0;
    let kcal = 0;
    let protein = 0;
    for (const [foodId, raw] of Object.entries(batchDraft)) {
      const qty = parseFloat(raw);
      if (isNaN(qty) || qty <= 0) continue;
      const food = foodMap.get(foodId);
      if (!food) continue;
      const grams = qty * food.unitToBase;
      count += 1;
      kcal += (food.per100.calories * grams) / 100;
      protein += (food.per100.protein * grams) / 100;
    }
    return { count, kcal: Math.round(kcal), protein: Math.round(protein) };
  }, [batchDraft, foodMap]);

  const handleSaveBatch = () => {
    if (!pickerSlot) return;
    const newSlotEntries: DailyLog['entries'] = [];
    for (const food of foods) {
      const raw = batchDraft[food.id];
      if (!raw) continue;
      const qty = parseFloat(raw);
      if (isNaN(qty) || qty <= 0) continue;
      const baseGrams = Math.round(qty * food.unitToBase);
      if (baseGrams <= 0) continue;
      newSlotEntries.push({
        id: `${selectedDate}-${pickerSlot}-${food.id}`,
        foodId: food.id,
        mealSlot: pickerSlot,
        grams: baseGrams,
      });
    }

    onUpdateDayLog((prev) => ({
      ...prev,
      entries: [
        ...prev.entries.filter((e) => e.mealSlot !== pickerSlot),
        ...newSlotEntries,
      ],
    }));
    setPickerSlot(null);
  };

  const updateEntryGrams = (entryId: string, newGrams: number) => {
    const safe = Math.max(0, Math.round(newGrams));
    onUpdateDayLog((prev) => ({
      ...prev,
      entries:
        safe === 0
          ? prev.entries.filter((e) => e.id !== entryId)
          : prev.entries.map((e) => (e.id === entryId ? { ...e, grams: safe } : e)),
    }));
  };

  const removeEntry = (entryId: string) => {
    onUpdateDayLog((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== entryId),
    }));
  };

  const handleAddExtraCalorie = () => {
    const kcal = Math.round(Number(extraKcalInput));
    if (isNaN(kcal) || kcal <= 0) return;
    const note = extraNote.trim() || 'Món ăn thêm';
    onUpdateDayLog((prev) => ({
      ...prev,
      extraCalories: [
        ...(prev.extraCalories ?? []),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          note,
          calories: kcal,
        },
      ],
    }));
    setExtraNote('');
    setExtraKcalInput('');
  };

  const removeExtraCalorie = (id: string) => {
    onUpdateDayLog((prev) => ({
      ...prev,
      extraCalories: (prev.extraCalories ?? []).filter((x) => x.id !== id),
    }));
  };

  const toggleMuscle = (m: MuscleGroup) => {
    onUpdateDayLog((prev) => {
      const exists = prev.workout.muscleGroups.includes(m);
      const nextMuscles = exists
        ? prev.workout.muscleGroups.filter((x) => x !== m)
        : [...prev.workout.muscleGroups, m];
      const completed = nextMuscles.length > 0;
      const duration = prev.workout.durationMinutes || 60;
      const burn = completed
        ? estimateWorkoutKcal(settings.bodyWeightKg, duration, prev.workout.intensity)
        : 0;
      return {
        ...prev,
        dayType: completed ? 'training' : prev.dayType,
        workout: {
          ...prev.workout,
          completed,
          muscleGroups: nextMuscles,
          durationMinutes: duration,
          estimatedBurnKcal: burn,
        },
      };
    });
  };

  const updateWorkoutMeta = (durationMinutes: number, intensity: WorkoutIntensity) => {
    onUpdateDayLog((prev) => {
      const burn = prev.workout.completed
        ? estimateWorkoutKcal(settings.bodyWeightKg, durationMinutes, intensity)
        : 0;
      return {
        ...prev,
        workout: {
          ...prev.workout,
          durationMinutes,
          intensity,
          estimatedBurnKcal: burn,
        },
      };
    });
  };

  const formatDateLabel = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return `${weekdays[dt.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  };

  const groupedFoods = useMemo(() => {
    const groups: Record<FoodCategory, FoodItem[]> = {
      starch: [],
      protein: [],
      fat: [],
      dairy_spice: [],
      veggie: [],
      fruit: [],
      supplement: [],
    };
    foods.forEach((f) => groups[f.category].push(f));
    return groups;
  }, [foods]);

  const renderSlotSection = (
    slot: MealSlot,
    title: string,
    subtitle: string,
    extraAction?: React.ReactNode
  ) => {
    const slotEntries = dayLog.entries.filter((e) => e.mealSlot === slot);
    const slotNutrients = computeEntriesNutrients(slotEntries, foodMap);

    return (
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
            <p className="text-xs text-slate-400">
              {subtitle} • {Math.round(slotNutrients.calories)} kcal •{' '}
              {Math.round(slotNutrients.protein)}g P
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {extraAction}
            <button
              onClick={() => openPicker(slot)}
              className="flex items-center gap-1 rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              Nhập nhanh
            </button>
          </div>
        </div>

        {slotEntries.length === 0 ? (
          <p className="py-2 text-center text-xs text-slate-500">Chưa nhập món nào</p>
        ) : (
          <div className="space-y-2">
            {slotEntries.map((entry) => {
              const food = foodMap.get(entry.foodId);
              if (!food) return null;
              const kcal = Math.round((food.per100.calories * entry.grams) / 100);
              const prot = Math.round((food.per100.protein * entry.grams) / 100);
              const step = food.unitToBase > 1 ? food.unitToBase : 10;
              const unitLabel =
                food.defaultUnit === 'hộp'
                  ? `${Math.round((entry.grams / food.unitToBase) * 10) / 10} hộp (${entry.grams}ml)`
                  : food.defaultUnit === 'quả'
                    ? `${Math.round((entry.grams / food.unitToBase) * 10) / 10} quả (${entry.grams}g)`
                    : `${entry.grams}g`;

              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2 ring-1 ring-slate-800/80"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-100">{food.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {unitLabel} • {kcal} kcal • {prot}g P
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => updateEntryGrams(entry.id, entry.grams - step)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 text-sm font-bold text-slate-200 active:scale-90"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      value={entry.grams}
                      onChange={(e) => updateEntryGrams(entry.id, Number(e.target.value))}
                      className="h-7 w-14 rounded-lg bg-slate-900 text-center text-xs font-semibold text-slate-100 ring-1 ring-slate-700 focus:outline-none focus:ring-emerald-500"
                    />
                    <button
                      onClick={() => updateEntryGrams(entry.id, entry.grams + step)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 text-sm font-bold text-slate-200 active:scale-90"
                    >
                      +
                    </button>
                    <button
                      onClick={() => removeEntry(entry.id)}
                      className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:text-rose-400"
                      aria-label="Xóa món"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Date Selector + Training/Rest Switch */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          <button
            onClick={() => onSelectDate(shiftDateKey(selectedDate, -1))}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => onSelectDate(toDateKey(new Date()))}
            className="px-2 text-xs font-semibold text-slate-100"
          >
            {isToday ? `Hôm nay • ${formatDateLabel(selectedDate)}` : formatDateLabel(selectedDate)}
          </button>
          <button
            onClick={() => onSelectDate(shiftDateKey(selectedDate, 1))}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          <button
            onClick={() => setDayType('training')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              dayLog.dayType === 'training'
                ? 'bg-orange-500 text-slate-950 shadow'
                : 'text-slate-400'
            }`}
          >
            Ngày tập
          </button>
          <button
            onClick={() => setDayType('rest')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              dayLog.dayType === 'rest' ? 'bg-sky-400 text-slate-950 shadow' : 'text-slate-400'
            }`}
          >
            Ngày nghỉ
          </button>
        </div>
      </div>

      {/* Hero Calories & Macros Card */}
      <div
        className={`rounded-2xl border p-4 ${
          dayLog.dayType === 'training'
            ? 'border-orange-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950/30'
            : 'border-sky-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/30'
        }`}
      >
        <div className="flex items-end justify-between">
          <div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                dayLog.dayType === 'training'
                  ? 'bg-orange-500/15 text-orange-300'
                  : 'bg-sky-500/15 text-sky-300'
              }`}
            >
              <Flame className="h-3 w-3" />
              {dayLog.dayType === 'training' ? 'Ngày tập' : 'Ngày nghỉ'} • TDEE {targets.tdee}
            </span>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold tracking-tight text-white">
                {Math.round(totals.calories)}
              </span>
              <span className="text-sm text-slate-400">/ {targets.calories} kcal</span>
            </div>
          </div>
          <div className="text-right">
            <div
              className={`text-sm font-semibold ${
                remainingCal >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {remainingCal >= 0 ? `Còn ${remainingCal}` : `Vượt ${Math.abs(remainingCal)}`} kcal
            </div>
            <div
              className={`text-[11px] font-medium ${
                actualDeficit >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {totals.calories === 0
                ? `Mục tiêu thâm hụt -${settings.deficitKcal}`
                : actualDeficit >= 0
                  ? `Thâm hụt: -${actualDeficit} kcal`
                  : `Dư +${Math.abs(actualDeficit)} kcal so với TDEE`}
            </div>
          </div>
        </div>

        {/* Main Calorie Bar */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all ${
              dayLog.dayType === 'training' ? 'bg-orange-500' : 'bg-sky-400'
            }`}
            style={{ width: `${calPct}%` }}
          />
        </div>

        {/* 4 Macros */}
        <div className="mt-4 grid grid-cols-4 gap-2">
          {[
            { label: 'Protein', val: totals.protein, target: targets.protein, color: 'bg-emerald-400' },
            { label: 'Carb', val: totals.carbs, target: targets.carbs, color: 'bg-amber-400' },
            { label: 'Fat', val: totals.fat, target: targets.fat, color: 'bg-rose-400' },
            { label: 'Chất xơ', val: totals.fiber, target: targets.fiber, color: 'bg-teal-400' },
          ].map((m) => {
            const pct = m.target > 0 ? Math.min(100, (m.val / m.target) * 100) : 0;
            return (
              <div key={m.label} className="rounded-xl bg-slate-950/60 p-2">
                <div className="text-[11px] text-slate-400">{m.label}</div>
                <div className="mt-0.5 text-xs font-bold text-slate-100">
                  {Math.round(m.val)}
                  <span className="font-normal text-slate-500">/{m.target}g</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full rounded-full ${m.color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gym Check-in Card */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dumbbell
              className={`h-4 w-4 ${
                dayLog.workout.completed ? 'text-orange-400' : 'text-slate-500'
              }`}
            />
            <span className="text-sm font-semibold text-slate-100">Check-in Tập Gym</span>
          </div>
          {dayLog.workout.completed && (
            <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-xs font-semibold text-orange-300">
              ~{dayLog.workout.estimatedBurnKcal} kcal tiêu hao
            </span>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {MUSCLE_GROUPS.map((m) => {
            const active = dayLog.workout.muscleGroups.includes(m);
            return (
              <button
                key={m}
                onClick={() => toggleMuscle(m)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition active:scale-95 ${
                  active
                    ? 'bg-orange-500 text-slate-950 font-semibold'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>

        {dayLog.workout.completed && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Thời gian:</span>
              <input
                type="number"
                value={dayLog.workout.durationMinutes}
                onChange={(e) =>
                  updateWorkoutMeta(Number(e.target.value) || 0, dayLog.workout.intensity)
                }
                className="w-14 rounded-lg bg-slate-950 px-2 py-1 text-center font-semibold text-slate-100 ring-1 ring-slate-700"
              />
              <span className="text-slate-400">phút</span>
            </div>
            <div className="flex rounded-lg bg-slate-950 p-0.5 ring-1 ring-slate-800">
              {(
                [
                  ['light', 'Nhẹ'],
                  ['moderate', 'Vừa'],
                  ['intense', 'Nặng'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => updateWorkoutMeta(dayLog.workout.durationMinutes, val)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    dayLog.workout.intensity === val
                      ? 'bg-orange-500 text-slate-950 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Carryover banner if auto-filled from previous day */}
      {carriedFromDate && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200">
          <span>
            Đã tự giữ nguyên thực đơn từ ngày <strong>{formatDateLabel(carriedFromDate)}</strong> — chỉ cần sửa món thay đổi.
          </span>
        </div>
      )}

      {/* Meal Sections */}
      {renderSlotSection(
        'daily_fixed',
        'Cố định hằng ngày',
        'Sữa 220ml, Ổi, Dầu gạo lứt, Muối i-ốt',
        <button
          onClick={applyDailyFixed}
          className="flex items-center gap-1 rounded-xl bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 active:scale-95"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          Nạp nhanh
        </button>
      )}

      {renderSlotSection(
        'main_daily',
        'Nấu chính trong ngày',
        'Nhập 1 lần toàn bộ nguyên liệu cân sống',
        dayLog.entries.length === 0 && hasPreviousLog ? (
          <button
            onClick={onCopyFromPrevious}
            className="flex items-center gap-1 rounded-xl bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 active:scale-95"
          >
            <Copy className="h-3.5 w-3.5 text-sky-400" />
            Chép hôm trước
          </button>
        ) : undefined
      )}
      {/* Extra Miscellaneous Food (Quick Calorie Estimate Only) */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Ăn thêm (ước tính calo)</h3>
            <p className="text-xs text-slate-400">
              Món ngoài thực đơn • Tổng +{totalExtraKcal} kcal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            placeholder="Tên món (VD: bánh, cà phê sữa...)"
            value={extraNote}
            onChange={(e) => setExtraNote(e.target.value)}
            className="h-9 min-w-0 flex-1 rounded-xl bg-slate-950 px-3 text-xs text-slate-100 placeholder-slate-500 ring-1 ring-slate-800 focus:outline-none focus:ring-emerald-500"
          />
          <input
            type="number"
            inputMode="numeric"
            placeholder="kcal"
            value={extraKcalInput}
            onChange={(e) => setExtraKcalInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddExtraCalorie();
            }}
            className="h-9 w-20 rounded-xl bg-slate-950 px-2.5 text-right text-xs font-bold text-amber-300 placeholder-slate-500 ring-1 ring-slate-800 focus:outline-none focus:ring-emerald-500"
          />
          <button
            onClick={handleAddExtraCalorie}
            className="flex h-9 items-center gap-1 rounded-xl bg-amber-500/20 px-3 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/40 active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm
          </button>
        </div>

        {(dayLog.extraCalories ?? []).length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {(dayLog.extraCalories ?? []).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2 text-xs ring-1 ring-slate-800/80"
              >
                <span className="truncate font-medium text-slate-200">{item.note}</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-amber-300">+{item.calories} kcal</span>
                  <button
                    onClick={() => removeExtraCalorie(item.id)}
                    className="text-slate-500 hover:text-rose-400"
                    aria-label="Xóa món ăn thêm"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6 Priority Micronutrients + Source Attribution (2-way: By Nutrient & By Food) */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-emerald-400" />
            <span className="text-sm font-semibold text-slate-100">Vi chất &amp; Nguồn hôm nay</span>
          </div>
          <div className="flex rounded-lg bg-slate-950 p-0.5 ring-1 ring-slate-800">
            <button
              onClick={() => setMicroViewMode('by_micro')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                microViewMode === 'by_micro' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Theo chất
            </button>
            <button
              onClick={() => setMicroViewMode('by_food')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                microViewMode === 'by_food' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Theo món
            </button>
          </div>
        </div>

        {microViewMode === 'by_micro' ? (
          <>
            <p className="mt-1 text-[11px] text-slate-500">
              Chạm vào 1 vi chất để xem chất đó đến từ những món nào hôm nay
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {PRIORITY_MICROS.map((m) => {
                const val = totals[m.key];
                const target = settings.microRda[m.key] || m.defaultRda;
                const pct = target > 0 ? Math.round((val / target) * 100) : 0;
                const color =
                  pct >= 85 ? 'text-emerald-400' : pct >= 50 ? 'text-amber-300' : 'text-rose-400';
                const isSelected = selectedMicroKey === m.key;
                return (
                  <button
                    key={m.key}
                    onClick={() => setSelectedMicroKey(isSelected ? null : m.key)}
                    className={`rounded-xl p-2 text-left transition active:scale-95 ${
                      isSelected
                        ? 'bg-emerald-950/40 ring-2 ring-emerald-400'
                        : 'bg-slate-950/70 ring-1 ring-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">{m.label}</span>
                      <span className={`font-bold ${color}`}>{pct}%</span>
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-slate-100">
                      {m.key === 'vitaminD' ? val.toFixed(1) : Math.round(val)}
                      <span className="text-[10px] font-normal text-slate-500">
                        /{target}
                        {m.unit}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedMicroKey && (
              <div className="mt-3 rounded-xl bg-slate-950/80 p-3 ring-1 ring-slate-800">
                {(() => {
                  const meta = PRIORITY_MICROS.find((x) => x.key === selectedMicroKey)!;
                  return (
                    <>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-emerald-300">
                          Nguồn {meta.label} đã ăn hôm nay
                        </span>
                        <span className="text-slate-400">
                          Tổng:{' '}
                          <strong className="text-white">
                            {meta.key === 'vitaminD'
                              ? totals[meta.key].toFixed(1)
                              : Math.round(totals[meta.key])}{' '}
                            {meta.unit}
                          </strong>
                        </span>
                      </div>
                      {selectedMicroSources.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Hôm nay chưa có món nào cung cấp {meta.label}.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {selectedMicroSources.map((src) => (
                            <div
                              key={src.foodId}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-slate-200">
                                {src.foodName}{' '}
                                <span className="text-slate-500">({src.amountLabel})</span>
                              </span>
                              <span className="font-semibold text-slate-100">
                                +{meta.key === 'vitaminD' ? src.value.toFixed(1) : Math.round(src.value)}{' '}
                                {meta.unit}{' '}
                                <span className="text-[10px] text-emerald-400">
                                  ({src.pctOfTotal}%)
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2.5 text-xs">
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-slate-300">
                Omega-3: <strong className="text-white">{totals.omega3.toFixed(2)}g</strong>
              </div>
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-slate-300">
                Vitamin C: <strong className="text-white">{Math.round(totals.vitaminC)} mg</strong>
              </div>
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-slate-300">
                Vitamin E: <strong className="text-white">{totals.vitaminE.toFixed(1)} mg</strong>
              </div>
              <div className="rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-slate-300">
                I-ốt: <strong className="text-white">{Math.round(totals.iodine)} mcg</strong>
              </div>
            </div>
          </>
        ) : (
          <div className="mt-3 space-y-2">
            {foodHighlights.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-500">
                Chưa có món nào hôm nay để phân tích chất dinh dưỡng.
              </p>
            ) : (
              foodHighlights.map((item) => (
                <div
                  key={item.foodId}
                  className="rounded-xl bg-slate-950/75 p-2.5 ring-1 ring-slate-800"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-100">
                      {item.foodName}{' '}
                      <span className="font-normal text-slate-400">({item.amountLabel})</span>
                    </span>
                    <span className="text-[11px] text-slate-400">{item.calories} kcal</span>
                  </div>
                  {item.highlights.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.highlights.map((h) => (
                        <span
                          key={h.label}
                          className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300"
                        >
                          {h.text}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 text-[10px] text-slate-500">
                      Chủ yếu cung cấp năng lượng / tinh bột
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Batch Quick-Entry Bottom Sheet Modal */}
      {pickerSlot && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-700 bg-slate-900">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div>
                <h3 className="text-base font-bold text-white">Nhập nhanh toàn bộ 1 lần</h3>
                <p className="text-xs text-slate-400">
                  {pickerSlot === 'main_daily'
                    ? 'Nấu chính trong ngày'
                    : pickerSlot === 'extra'
                      ? 'Ăn thêm (tùy chọn)'
                      : 'Cố định hằng ngày'}{' '}
                  • Chạm tên món để điền nhanh định lượng chuẩn
                </p>
              </div>
              <button
                onClick={() => setPickerSlot(null)}
                className="rounded-full bg-slate-800 p-2 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable All-Foods Input List */}
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
              {(Object.keys(CATEGORY_LABELS) as FoodCategory[]).map((cat) => {
                const items = groupedFoods[cat];
                if (!items.length) return null;
                return (
                  <div key={cat}>
                    <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {CATEGORY_LABELS[cat]}
                    </div>
                    <div className="space-y-1.5">
                      {items.map((f) => {
                        const rawVal = batchDraft[f.id] ?? '';
                        const numeric = parseFloat(rawVal);
                        const active = !isNaN(numeric) && numeric > 0;
                        return (
                          <div
                            key={f.id}
                            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition ${
                              active
                                ? 'bg-emerald-950/35 ring-1 ring-emerald-500/50'
                                : 'bg-slate-950/75 ring-1 ring-slate-800/90'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => fillTypicalValue(f)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div
                                className={`truncate text-xs font-semibold ${
                                  active ? 'text-emerald-300' : 'text-slate-100'
                                }`}
                              >
                                {f.name}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {f.per100.calories} kcal • {f.per100.protein}g P /100
                                {f.defaultUnit === 'hộp' ? 'ml' : 'g'}
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                inputMode="decimal"
                                placeholder="0"
                                value={rawVal}
                                onChange={(e) => setDraftValue(f.id, e.target.value)}
                                className={`h-8 w-20 rounded-lg px-2 text-right text-sm font-bold focus:outline-none ${
                                  active
                                    ? 'bg-slate-900 text-emerald-300 ring-1 ring-emerald-500/70'
                                    : 'bg-slate-900 text-slate-200 ring-1 ring-slate-700 focus:ring-emerald-500'
                                }`}
                              />
                              <span className="w-7 text-[11px] font-medium text-slate-400">
                                {f.defaultUnit}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Footer Save Bar */}
            <div className="safe-bottom flex items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/95 px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-white">
                  {batchSummary.count} món • {batchSummary.kcal} kcal
                </div>
                <div className="text-[11px] text-emerald-400">
                  {batchSummary.protein}g Protein
                </div>
              </div>
              <button
                onClick={handleSaveBatch}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-95"
              >
                <Check className="h-4 w-4" />
                Lưu tất cả
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
