import type {
  DailyLog,
  FoodItem,
  MealEntry,
  NutrientProfile,
  PriorityMicroKey,
  UserSettings,
  WorkoutIntensity,
} from '../types';
import { PRIORITY_MICROS } from '../data/foods';

export function emptyNutrients(): NutrientProfile {
  return {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    calcium: 0,
    vitaminD: 0,
    magnesium: 0,
    potassium: 0,
    folate: 0,
    vitaminA: 0,
    omega3: 0,
    vitaminC: 0,
    vitaminE: 0,
    iodine: 0,
  };
}

export function scaleNutrients(per100: NutrientProfile, grams: number): NutrientProfile {
  const factor = Math.max(0, grams) / 100;
  return {
    calories: per100.calories * factor,
    protein: per100.protein * factor,
    carbs: per100.carbs * factor,
    fat: per100.fat * factor,
    fiber: per100.fiber * factor,
    calcium: per100.calcium * factor,
    vitaminD: per100.vitaminD * factor,
    magnesium: per100.magnesium * factor,
    potassium: per100.potassium * factor,
    folate: per100.folate * factor,
    vitaminA: per100.vitaminA * factor,
    omega3: per100.omega3 * factor,
    vitaminC: per100.vitaminC * factor,
    vitaminE: per100.vitaminE * factor,
    iodine: per100.iodine * factor,
  };
}

export function sumNutrients(a: NutrientProfile, b: NutrientProfile): NutrientProfile {
  return {
    calories: a.calories + b.calories,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fiber: a.fiber + b.fiber,
    calcium: a.calcium + b.calcium,
    vitaminD: a.vitaminD + b.vitaminD,
    magnesium: a.magnesium + b.magnesium,
    potassium: a.potassium + b.potassium,
    folate: a.folate + b.folate,
    vitaminA: a.vitaminA + b.vitaminA,
    omega3: a.omega3 + b.omega3,
    vitaminC: a.vitaminC + b.vitaminC,
    vitaminE: a.vitaminE + b.vitaminE,
    iodine: a.iodine + b.iodine,
  };
}

export function computeEntriesNutrients(
  entries: MealEntry[],
  foodMap: Map<string, FoodItem>
): NutrientProfile {
  return entries.reduce((acc, entry) => {
    const food = foodMap.get(entry.foodId);
    if (!food) return acc;
    return sumNutrients(acc, scaleNutrients(food.per100, entry.grams));
  }, emptyNutrients());
}

export function computeExtraCalories(dayLog?: DailyLog): number {
  if (!dayLog?.extraCalories?.length) return 0;
  return dayLog.extraCalories.reduce((sum, item) => sum + Math.max(0, item.calories || 0), 0);
}

/** Compute full daily nutrients including estimated calories from miscellaneous extra foods */
export function computeDailyNutrients(
  dayLog: DailyLog,
  foodMap: Map<string, FoodItem>
): NutrientProfile {
  const base = computeEntriesNutrients(dayLog.entries, foodMap);
  const extraKcal = computeExtraCalories(dayLog);
  if (extraKcal === 0) return base;
  return {
    ...base,
    calories: base.calories + extraKcal,
  };
}

export interface NutrientSourceItem {
  foodId: string;
  foodName: string;
  grams: number;
  amountLabel: string;
  value: number;
  pctOfTotal: number;
}

/** For a given priority micronutrient, list all foods eaten today that contributed to it (highest first) */
export function getNutrientSourcesForDay(
  entries: MealEntry[],
  foodMap: Map<string, FoodItem>,
  microKey: PriorityMicroKey
): NutrientSourceItem[] {
  const byFood = new Map<string, { food: FoodItem; grams: number; value: number }>();
  for (const e of entries) {
    const food = foodMap.get(e.foodId);
    if (!food || e.grams <= 0) continue;
    const val = (food.per100[microKey] * e.grams) / 100;
    if (val <= 0) continue;
    const prev = byFood.get(food.id);
    if (prev) {
      prev.grams += e.grams;
      prev.value += val;
    } else {
      byFood.set(food.id, { food, grams: e.grams, value: val });
    }
  }

  const total = Array.from(byFood.values()).reduce((s, x) => s + x.value, 0);
  return Array.from(byFood.values())
    .sort((a, b) => b.value - a.value)
    .map(({ food, grams, value }) => {
      const amountLabel =
        food.defaultUnit === 'hộp'
          ? `${Math.round((grams / food.unitToBase) * 10) / 10} hộp`
          : food.defaultUnit === 'quả'
            ? `${Math.round((grams / food.unitToBase) * 10) / 10} quả`
            : `${grams}g`;
      return {
        foodId: food.id,
        foodName: food.name,
        grams,
        amountLabel,
        value,
        pctOfTotal: total > 0 ? Math.round((value / total) * 100) : 0,
      };
    });
}

export interface FoodHighlightItem {
  foodId: string;
  foodName: string;
  amountLabel: string;
  calories: number;
  protein: number;
  highlights: { label: string; text: string }[];
}

/** For each food eaten today, summarize what key nutrients it supplied */
export function getFoodHighlightsForDay(
  entries: MealEntry[],
  foodMap: Map<string, FoodItem>,
  settings: UserSettings
): FoodHighlightItem[] {
  const byFood = new Map<string, { food: FoodItem; grams: number }>();
  for (const e of entries) {
    const food = foodMap.get(e.foodId);
    if (!food || e.grams <= 0) continue;
    const prev = byFood.get(food.id);
    if (prev) {
      prev.grams += e.grams;
    } else {
      byFood.set(food.id, { food, grams: e.grams });
    }
  }

  return Array.from(byFood.values()).map(({ food, grams }) => {
    const n = scaleNutrients(food.per100, grams);
    const amountLabel =
      food.defaultUnit === 'hộp'
        ? `${Math.round((grams / food.unitToBase) * 10) / 10} hộp`
        : food.defaultUnit === 'quả'
          ? `${Math.round((grams / food.unitToBase) * 10) / 10} quả`
          : `${grams}g`;

    const candidates: { label: string; text: string; score: number }[] = [];
    for (const m of PRIORITY_MICROS) {
      const rda = settings.microRda[m.key] || m.defaultRda;
      const val = n[m.key];
      const pct = rda > 0 ? (val / rda) * 100 : 0;
      if (pct >= 8) {
        candidates.push({
          label: m.label,
          text: `${m.label} +${m.key === 'vitaminD' ? val.toFixed(1) : Math.round(val)}${m.unit} (${Math.round(pct)}%)`,
          score: pct,
        });
      }
    }
    if (n.omega3 >= 0.3) {
      candidates.push({ label: 'Omega-3', text: `Omega-3 +${n.omega3.toFixed(1)}g`, score: 90 });
    }
    if (n.vitaminC >= 20) {
      candidates.push({ label: 'Vit C', text: `Vit C +${Math.round(n.vitaminC)}mg`, score: 50 });
    }
    if (n.vitaminE >= 2) {
      candidates.push({ label: 'Vit E', text: `Vit E +${n.vitaminE.toFixed(1)}mg`, score: 45 });
    }
    if (n.iodine >= 30) {
      candidates.push({ label: 'I-ốt', text: `I-ốt +${Math.round(n.iodine)}mcg`, score: 60 });
    }
    if (n.protein >= 15) {
      candidates.push({ label: 'Protein', text: `Protein +${Math.round(n.protein)}g`, score: 70 });
    }
    if (n.fiber >= 3) {
      candidates.push({ label: 'Chất xơ', text: `Xơ +${n.fiber.toFixed(1)}g`, score: 40 });
    }

    candidates.sort((a, b) => b.score - a.score);
    return {
      foodId: food.id,
      foodName: food.name,
      amountLabel,
      calories: Math.round(n.calories),
      protein: Math.round(n.protein),
      highlights: candidates.slice(0, 4).map(({ label, text }) => ({ label, text })),
    };
  });
}

/**
 * Quick workout burn estimation (informational only — NOT added to TDEE target to avoid double-counting).
 * light: 3.5 MET, moderate: 5.0 MET, intense: 6.8 MET.
 */
export function estimateWorkoutKcal(
  weightKg: number,
  durationMinutes: number,
  intensity: WorkoutIntensity
): number {
  const met = intensity === 'light' ? 3.5 : intensity === 'intense' ? 6.8 : 5.0;
  const safeWeight = Math.max(35, Math.min(180, weightKg || 68));
  const safeMinutes = Math.max(0, Math.min(300, durationMinutes || 0));
  return Math.round((met * 3.5 * safeWeight * safeMinutes) / 200);
}

/** Format Date to local YYYY-MM-DD */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toDateKey(dt);
}

export function getDateRangeKeys(endDateKey: string, days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(shiftDateKey(endDateKey, -i));
  }
  return keys;
}

export interface MicroGapInfo {
  key: PriorityMicroKey;
  label: string;
  unit: string;
  actual: number;
  target: number;
  missing: number;
  pctAchieved: number;
  /** 0..1 where 1 means 100% deficient */
  deficitRatio: number;
  /** Top foods from user's own catalog that best top up this nutrient */
  topFoodSuggestions: { food: FoodItem; amountLabel: string; contribution: number }[];
}

export interface FoodRotationInfo {
  food: FoodItem;
  eatenCount7d: number;
  daysSinceLastEaten: number; // 8 means not eaten in last 7 days
}

function findTopFoodsForMicro(
  microKey: PriorityMicroKey,
  foods: FoodItem[],
  limit = 3
): { food: FoodItem; amountLabel: string; contribution: number }[] {
  return foods
    .map((food) => {
      const serving = scaleNutrients(food.per100, food.typicalGrams);
      const contribution = serving[microKey];
      const amountLabel =
        food.defaultUnit === 'hộp'
          ? `${Math.round((food.typicalGrams / food.unitToBase) * 10) / 10} hộp`
          : food.defaultUnit === 'quả'
            ? `${Math.round((food.typicalGrams / food.unitToBase) * 10) / 10} quả`
            : `${food.typicalGrams}g`;
      return { food, amountLabel, contribution };
    })
    .filter((item) => item.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, limit);
}

/**
 * Compute nutrient gaps for a single day (e.g. today).
 */
export function computeDailyMicroGaps(
  dayLog: DailyLog,
  foods: FoodItem[],
  settings: UserSettings
): MicroGapInfo[] {
  const foodMap = new Map(foods.map((f) => [f.id, f]));
  const totals = computeEntriesNutrients(dayLog.entries, foodMap);

  return PRIORITY_MICROS.map((m) => {
    const target = settings.microRda[m.key] || m.defaultRda;
    const actual = totals[m.key];
    const missing = Math.max(0, target - actual);
    const pctAchieved = target > 0 ? (actual / target) * 100 : 100;
    const deficitRatio = target > 0 ? Math.max(0, (target - actual) / target) : 0;
    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      actual,
      target,
      missing,
      pctAchieved,
      deficitRatio,
      topFoodSuggestions: findTopFoodsForMicro(m.key, foods, 3),
    };
  });
}

/**
 * Compute 7-day rolling micronutrient gaps (ending on `referenceDate`, inclusive).
 */
export function computeWeeklyMicroGaps(
  logs: Record<string, DailyLog>,
  referenceDate: string,
  foods: FoodItem[],
  settings: UserSettings
): MicroGapInfo[] {
  const foodMap = new Map(foods.map((f) => [f.id, f]));
  const keys = getDateRangeKeys(referenceDate, 7);
  let total = emptyNutrients();
  for (const key of keys) {
    const log = logs[key];
    if (log && log.entries.length > 0) {
      total = sumNutrients(total, computeEntriesNutrients(log.entries, foodMap));
    }
  }

  return PRIORITY_MICROS.map((m) => {
    const target = (settings.microRda[m.key] || m.defaultRda) * 7;
    const actual = total[m.key];
    const missing = Math.max(0, target - actual);
    const pctAchieved = target > 0 ? (actual / target) * 100 : 100;
    const deficitRatio = target > 0 ? Math.max(0, (target - actual) / target) : 0;
    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      actual,
      target,
      missing,
      pctAchieved,
      deficitRatio,
      topFoodSuggestions: findTopFoodsForMicro(m.key, foods, 3),
    };
  });
}

export function computeFoodRotation(
  logs: Record<string, DailyLog>,
  referenceDate: string,
  foods: FoodItem[]
): FoodRotationInfo[] {
  const keys = getDateRangeKeys(referenceDate, 7); // oldest -> newest
  return foods.map((food) => {
    let eatenCount7d = 0;
    let lastIndex = -1;
    keys.forEach((k, idx) => {
      const log = logs[k];
      if (log && log.entries.some((e) => e.foodId === food.id && e.grams > 0)) {
        eatenCount7d += 1;
        lastIndex = idx;
      }
    });
    const daysSinceLastEaten = lastIndex === -1 ? 8 : keys.length - 1 - lastIndex;
    return { food, eatenCount7d, daysSinceLastEaten };
  });
}
