import { describe, expect, it } from 'vitest';
import { DEFAULT_FOODS, DEFAULT_SETTINGS } from '../data/foods';
import {
  computeDailyMicroGaps,
  computeEntriesNutrients,
  computeFoodRotation,
  computeWeeklyMicroGaps,
  estimateWorkoutKcal,
} from './nutrition';
import type { DailyLog } from '../types';

const foodMap = new Map(DEFAULT_FOODS.map((f) => [f.id, f]));

describe('Nutrition Engine', () => {
  it('computes raw white rice and raw chicken breast accurately', () => {
    const res = computeEntriesNutrients(
      [
        { id: '1', foodId: 'gao_trang', mealSlot: 'main_daily', grams: 220 },
        { id: '2', foodId: 'uc_ga', mealSlot: 'main_daily', grams: 300 },
        { id: '3', foodId: 'sua_dau_nanh', mealSlot: 'daily_fixed', grams: 220 },
      ],
      foodMap
    );

    // 220g raw rice = 792 kcal, 300g raw chicken = 360 kcal, 220ml soy milk = 127.6 kcal => 1279.6
    expect(res.calories).toBeCloseTo(1279.6, 1);
    // Protein: 14.74 + 67.5 + 4.4 = 86.64g
    expect(res.protein).toBeCloseTo(86.64, 1);
    // Calcium: 19.8 + 15 + 253 = 287.8mg
    expect(res.calcium).toBeCloseTo(287.8, 1);
  });

  it('estimates workout calories proportionally to weight, duration, and intensity', () => {
    const light = estimateWorkoutKcal(70, 60, 'light');
    const moderate = estimateWorkoutKcal(70, 60, 'moderate');
    const intense = estimateWorkoutKcal(70, 60, 'intense');
    expect(light).toBeGreaterThan(200);
    expect(moderate).toBeGreaterThan(light);
    expect(intense).toBeGreaterThan(moderate);
  });

  it('identifies daily & weekly micronutrient gaps and suggests top foods from catalog', () => {
    const logs: Record<string, DailyLog> = {};
    for (let i = 1; i <= 6; i++) {
      const date = `2027-01-0${i}`;
      logs[date] = {
        date,
        dayType: 'training',
        entries: [
          { id: `${date}-1`, foodId: 'gao_trang', mealSlot: 'main_daily', grams: 200 },
          { id: `${date}-2`, foodId: 'uc_ga', mealSlot: 'main_daily', grams: 300 },
          { id: `${date}-3`, foodId: 'cai_ngot', mealSlot: 'main_daily', grams: 200 },
        ],
        workout: {
          completed: true,
          muscleGroups: ['Ngực'],
          durationMinutes: 60,
          intensity: 'moderate',
          estimatedBurnKcal: 360,
        },
      };
    }

    const dailyGaps = computeDailyMicroGaps(logs['2027-01-06'], DEFAULT_FOODS, DEFAULT_SETTINGS);
    const vitDDaily = dailyGaps.find((g) => g.key === 'vitaminD');
    expect(vitDDaily).toBeDefined();
    expect(vitDDaily!.missing).toBeGreaterThan(14);
    expect(vitDDaily!.topFoodSuggestions[0].food.id).toBe('ca_thu_dao');

    const weeklyGaps = computeWeeklyMicroGaps(logs, '2027-01-06', DEFAULT_FOODS, DEFAULT_SETTINGS);
    const vitDWeekly = weeklyGaps.find((g) => g.key === 'vitaminD');
    expect(vitDWeekly!.deficitRatio).toBeGreaterThan(0.9);

    const rotation = computeFoodRotation(logs, '2027-01-06', DEFAULT_FOODS);
    const sauryRot = rotation.find((r) => r.food.id === 'ca_thu_dao');
    expect(sauryRot!.eatenCount7d).toBe(0);
    expect(sauryRot!.daysSinceLastEaten).toBe(8);
  });
});
