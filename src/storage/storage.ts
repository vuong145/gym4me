import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { DailyLog, FoodItem, Gym4MeBackupData, UserSettings } from '../types';
import { DEFAULT_SETTINGS } from '../data/foods';
import { shiftDateKey, toDateKey } from '../engine/nutrition';

const STORAGE_KEY = 'gym4me_state_v1';
export const SYNCTHING_RELATIVE_PATH = 'Gym4Me/gym4me-backup.json';

export interface AppState {
  settings: UserSettings;
  logs: Record<string, DailyLog>;
  customFoods: FoodItem[];
}

export function createEmptyDayLog(date: string, dayType: 'training' | 'rest' = 'training'): DailyLog {
  return {
    date,
    dayType,
    entries: [],
    extraCalories: [],
    workout: {
      completed: false,
      muscleGroups: [],
      durationMinutes: 60,
      intensity: 'moderate',
      estimatedBurnKcal: 0,
    },
  };
}

function normalizeMealSlot(slot: string): 'daily_fixed' | 'main_daily' | 'extra' {
  if (slot === 'daily_fixed') return 'daily_fixed';
  if (slot === 'extra') return 'extra';
  return 'main_daily';
}

function normalizeLogs(logs: Record<string, DailyLog>): Record<string, DailyLog> {
  const out: Record<string, DailyLog> = {};
  for (const [k, log] of Object.entries(logs)) {
    out[k] = {
      ...log,
      entries: (log.entries ?? []).map((e) => ({
        ...e,
        mealSlot: normalizeMealSlot(e.mealSlot),
      })),
      extraCalories: log.extraCalories ?? [],
    };
  }
  return out;
}

export function loadLocalState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        settings: DEFAULT_SETTINGS,
        logs: {},
        customFoods: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        trainingTargets: {
          ...DEFAULT_SETTINGS.trainingTargets,
          ...(parsed.settings?.trainingTargets ?? {}),
        },
        restTargets: {
          ...DEFAULT_SETTINGS.restTargets,
          ...(parsed.settings?.restTargets ?? {}),
        },
        microRda: {
          ...DEFAULT_SETTINGS.microRda,
          ...(parsed.settings?.microRda ?? {}),
        },
        dailyFixedDefaults: {
          ...DEFAULT_SETTINGS.dailyFixedDefaults,
          ...(parsed.settings?.dailyFixedDefaults ?? {}),
        },
      },
      logs: normalizeLogs(parsed.logs ?? {}),
      customFoods: parsed.customFoods ?? [],
    };
  } catch {
    return {
      settings: DEFAULT_SETTINGS,
      logs: {},
      customFoods: [],
    };
  }
}

export function saveLocalState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function buildBackupPayload(state: AppState): Gym4MeBackupData {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    logs: state.logs,
    customFoods: state.customFoods,
  };
}

export function parseBackupPayload(jsonText: string): AppState {
  const parsed = JSON.parse(jsonText) as Partial<Gym4MeBackupData>;
  if (!parsed || typeof parsed !== 'object' || !parsed.logs || !parsed.settings) {
    throw new Error('File backup không đúng định dạng Gym4Me.');
  }
  return {
    settings: {
      ...DEFAULT_SETTINGS,
      ...parsed.settings,
      trainingTargets: {
        ...DEFAULT_SETTINGS.trainingTargets,
        ...(parsed.settings.trainingTargets ?? {}),
      },
      restTargets: {
        ...DEFAULT_SETTINGS.restTargets,
        ...(parsed.settings.restTargets ?? {}),
      },
      microRda: {
        ...DEFAULT_SETTINGS.microRda,
        ...(parsed.settings.microRda ?? {}),
      },
      dailyFixedDefaults: {
        ...DEFAULT_SETTINGS.dailyFixedDefaults,
        ...(parsed.settings.dailyFixedDefaults ?? {}),
      },
    },
    logs: normalizeLogs(parsed.logs),
    customFoods: parsed.customFoods ?? [],
  };
}

/**
 * Write JSON backup directly to Android Documents/Gym4Me/gym4me-backup.json
 * so Syncthing on Android can sync it automatically to PC.
 */
export async function syncBackupToAndroidDocuments(
  state: AppState
): Promise<{ ok: boolean; path?: string; message: string }> {
  if (!Capacitor.isNativePlatform()) {
    return {
      ok: false,
      message: 'Đang chạy trên trình duyệt web — dùng nút Tải file JSON để lưu thủ công.',
    };
  }
  try {
    const payload = JSON.stringify(buildBackupPayload(state), null, 2);
    const res = await Filesystem.writeFile({
      path: SYNCTHING_RELATIVE_PATH,
      data: payload,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return {
      ok: true,
      path: res.uri,
      message: `Đã lưu backup vào Documents/${SYNCTHING_RELATIVE_PATH}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Không ghi được file Documents/${SYNCTHING_RELATIVE_PATH}: ${msg}`,
    };
  }
}

export async function readBackupFromAndroidDocuments(): Promise<AppState> {
  const res = await Filesystem.readFile({
    path: SYNCTHING_RELATIVE_PATH,
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
  });
  const text = typeof res.data === 'string' ? res.data : await res.data.text();
  return parseBackupPayload(text);
}

export function triggerWebJsonDownload(state: AppState): void {
  const payload = JSON.stringify(buildBackupPayload(state), null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gym4me-backup-${toDateKey(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Generate 7 realistic sample days (ending yesterday) so user can inspect charts & recommender immediately */
export function buildSampleWeekLogs(): Record<string, DailyLog> {
  const today = toDateKey(new Date());
  const samplePlan: {
    offset: number;
    dayType: 'training' | 'rest';
    main: [string, number][];
    extra?: [string, number][];
    muscles: DailyLog['workout']['muscleGroups'];
    burn: number;
  }[] = [
    {
      offset: -6,
      dayType: 'training',
      main: [
        ['gao_trang', 200],
        ['uc_ga', 300],
        ['trung_ga', 110],
        ['rau_ngot', 200],
      ],
      muscles: ['Ngực', 'Tay sau'],
      burn: 380,
    },
    {
      offset: -5,
      dayType: 'training',
      main: [
        ['gao_trang', 190],
        ['thit_heo_nac', 250],
        ['dau_phu', 200],
        ['rau_den', 200],
      ],
      muscles: ['Lưng', 'Tay trước'],
      burn: 410,
    },
    {
      offset: -4,
      dayType: 'rest',
      main: [
        ['gao_trang', 150],
        ['ca_thu_dao', 180],
        ['uc_ga', 180],
        ['cai_thia', 250],
      ],
      muscles: [],
      burn: 0,
    },
    {
      offset: -3,
      dayType: 'training',
      main: [
        ['gao_trang', 210],
        ['uc_ga', 320],
        ['cai_be_xanh', 200],
        ['ca_rot', 100],
      ],
      extra: [['chuoi', 100]],
      muscles: ['Chân & Mông', 'Bụng / Core'],
      burn: 470,
    },
    {
      offset: -2,
      dayType: 'training',
      main: [
        ['gao_trang', 190],
        ['trung_ga', 165],
        ['ca_basa', 250],
        ['rau_ma', 150],
      ],
      muscles: ['Vai', 'Tay sau'],
      burn: 360,
    },
    {
      offset: -1,
      dayType: 'rest',
      main: [
        ['gao_trang', 150],
        ['dau_phu', 250],
        ['thit_heo_nac', 220],
        ['cai_ngot', 250],
      ],
      extra: [['khoai_lang', 120]],
      muscles: [],
      burn: 0,
    },
  ];

  const logs: Record<string, DailyLog> = {};
  for (const item of samplePlan) {
    const date = shiftDateKey(today, item.offset);
    let idx = 1;
    const entries: DailyLog['entries'] = [
      { id: `${date}-f1`, foodId: 'sua_dau_nanh', mealSlot: 'daily_fixed', grams: 220 },
      { id: `${date}-f2`, foodId: 'oi', mealSlot: 'daily_fixed', grams: 200 },
      { id: `${date}-f3`, foodId: 'dau_gao_lut', mealSlot: 'daily_fixed', grams: 15 },
      { id: `${date}-f4`, foodId: 'muoi_iot', mealSlot: 'daily_fixed', grams: 5 },
      ...item.main.map(([foodId, grams]) => ({
        id: `${date}-main-${idx++}`,
        foodId,
        mealSlot: 'main_daily' as const,
        grams,
      })),
      ...(item.extra ?? []).map(([foodId, grams]) => ({
        id: `${date}-extra-${idx++}`,
        foodId,
        mealSlot: 'extra' as const,
        grams,
      })),
    ];

    logs[date] = {
      date,
      dayType: item.dayType,
      entries,
      workout: {
        completed: item.dayType === 'training',
        muscleGroups: item.muscles,
        durationMinutes: item.dayType === 'training' ? 65 : 0,
        intensity: item.dayType === 'training' ? 'moderate' : 'light',
        estimatedBurnKcal: item.burn,
      },
    };
  }
  return logs;
}
