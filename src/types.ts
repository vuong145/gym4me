export type FoodCategory =
  | 'starch'
  | 'protein'
  | 'fat'
  | 'dairy_spice'
  | 'veggie'
  | 'fruit'
  | 'supplement';

/**
 * daily_fixed: Sữa 220ml, Ổi, Dầu gạo lứt, Muối i-ốt
 * main_daily: Tổng nguyên liệu nấu 1 lần cho cả ngày
 * extra: Ăn thêm tùy chọn trong ngày
 */
export type MealSlot = 'daily_fixed' | 'main_daily' | 'extra';

export type DayType = 'training' | 'rest';

export type PriorityMicroKey =
  | 'calcium'
  | 'vitaminD'
  | 'magnesium'
  | 'potassium'
  | 'folate'
  | 'vitaminA';

export type SecondaryMicroKey = 'omega3' | 'vitaminC' | 'vitaminE' | 'iodine';

export interface NutrientProfile {
  calories: number; // kcal
  protein: number; // g
  carbs: number; // g
  fat: number; // g
  fiber: number; // g
  // 6 priority micronutrients
  calcium: number; // mg
  vitaminD: number; // mcg
  magnesium: number; // mg
  potassium: number; // mg
  folate: number; // mcg
  vitaminA: number; // mcg RAE
  // Secondary tracked nutrients
  omega3: number; // g (EPA+DHA)
  vitaminC: number; // mg
  vitaminE: number; // mg
  iodine: number; // mcg
}

export interface FoodItem {
  id: string;
  name: string;
  category: FoodCategory;
  /** Always raw weight unless noted (e.g., milk ml, egg unit) */
  stateNote: string;
  /** Display unit for quick input: 'g' | 'ml' | 'quả' | 'hộp' */
  defaultUnit: 'g' | 'ml' | 'quả' | 'hộp';
  /** Grams/ml equivalent of 1 display unit (e.g., 55 for 1 egg, 220 for 1 milk box, 1 for g/ml) */
  unitToBase: number;
  /** Suggested typical serving in base units (g or ml) */
  typicalGrams: number;
  /** Whether this food is optional in weekly rotation */
  optional?: boolean;
  /** Whether this food belongs to the daily fixed baseline */
  isDailyFixed?: boolean;
  /** Default daily amount in base units (g/ml) if isDailyFixed */
  dailyFixedGrams?: number;
  /** Nutrients per 100g (or per 100ml for liquids) */
  per100: NutrientProfile;
}

export interface MealEntry {
  id: string;
  foodId: string;
  mealSlot: MealSlot;
  /** Always stored in base units: grams (or ml for milk) */
  grams: number;
}

export type MuscleGroup =
  | 'Ngực'
  | 'Lưng'
  | 'Vai'
  | 'Tay trước'
  | 'Tay sau'
  | 'Chân & Mông'
  | 'Bụng / Core'
  | 'Cardio';

export type WorkoutIntensity = 'light' | 'moderate' | 'intense';

export interface WorkoutCheckIn {
  completed: boolean;
  muscleGroups: MuscleGroup[];
  durationMinutes: number;
  intensity: WorkoutIntensity;
  estimatedBurnKcal: number;
  note?: string;
}

export interface ExtraCalorieEntry {
  id: string;
  note: string;
  calories: number;
}

export interface DailyLog {
  /** YYYY-MM-DD */
  date: string;
  dayType: DayType;
  entries: MealEntry[];
  /** Quick estimated calories for miscellaneous extra foods/snacks */
  extraCalories?: ExtraCalorieEntry[];
  workout: WorkoutCheckIn;
  bodyWeightKg?: number;
}

export interface MacroTargets {
  /** Maintenance TDEE for this day type */
  tdee: number;
  /** Actual eating target (TDEE - deficitKcal) */
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface UserSettings {
  /** Calorie deficit for fat loss (kcal/day subtracted from TDEE) */
  deficitKcal: number;
  trainingTargets: MacroTargets;
  restTargets: MacroTargets;
  microRda: Record<PriorityMicroKey, number>;
  /** Editable daily fixed items (foodId -> base grams/ml) */
  dailyFixedDefaults: Record<string, number>;
  /** Weight in kg used for quick workout calorie estimation */
  bodyWeightKg: number;
  /** Auto-save JSON backup to Android Documents/Gym4Me for Syncthing */
  autoSyncthingBackup: boolean;
}

export interface Gym4MeBackupData {
  version: number;
  exportedAt: string;
  settings: UserSettings;
  logs: Record<string, DailyLog>;
  customFoods?: FoodItem[];
}
