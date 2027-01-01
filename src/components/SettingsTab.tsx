import { useRef, useState } from 'react';
import {
  Download,
  FolderSync,
  RotateCcw,
  Settings,
  Trash2,
  Upload,
  Database,
} from 'lucide-react';
import type { MacroTargets, PriorityMicroKey, UserSettings } from '../types';
import { PRIORITY_MICROS } from '../data/foods';
import {
  SYNCTHING_RELATIVE_PATH,
  parseBackupPayload,
  readBackupFromAndroidDocuments,
  syncBackupToAndroidDocuments,
  triggerWebJsonDownload,
  type AppState,
} from '../storage/storage';

interface SettingsTabProps {
  state: AppState;
  onUpdateSettings: (updater: (prev: UserSettings) => UserSettings) => void;
  onRestoreState: (nextState: AppState) => void;
  onSeedSampleData: () => void;
  onClearAllLogs: () => void;
}

export function SettingsTab({
  state,
  onUpdateSettings,
  onRestoreState,
  onSeedSampleData,
  onClearAllLogs,
}: SettingsTabProps) {
  const [statusMsg, setStatusMsg] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateMacro = (
    which: 'trainingTargets' | 'restTargets',
    field: keyof MacroTargets,
    value: number
  ) => {
    const safe = Math.max(0, value);
    onUpdateSettings((prev) => {
      const nextGroup = { ...prev[which], [field]: safe };
      // If user edits TDEE, automatically recalculate cut eating target = TDEE - deficitKcal
      if (field === 'tdee') {
        nextGroup.calories = Math.max(1000, safe - prev.deficitKcal);
      }
      return {
        ...prev,
        [which]: nextGroup,
      };
    });
  };

  const updateDeficit = (deficitKcal: number) => {
    const safe = Math.max(0, Math.min(1200, deficitKcal));
    onUpdateSettings((prev) => ({
      ...prev,
      deficitKcal: safe,
      trainingTargets: {
        ...prev.trainingTargets,
        calories: Math.max(1000, prev.trainingTargets.tdee - safe),
      },
      restTargets: {
        ...prev.restTargets,
        calories: Math.max(1000, prev.restTargets.tdee - safe),
      },
    }));
  };

  const updateRda = (key: PriorityMicroKey, value: number) => {
    onUpdateSettings((prev) => ({
      ...prev,
      microRda: {
        ...prev.microRda,
        [key]: Math.max(1, value),
      },
    }));
  };

  const handleManualAndroidSync = async () => {
    const res = await syncBackupToAndroidDocuments(state);
    setStatusMsg(res.message);
  };

  const handleRestoreAndroid = async () => {
    try {
      const restored = await readBackupFromAndroidDocuments();
      onRestoreState(restored);
      setStatusMsg(`Đã khôi phục thành công từ Documents/${SYNCTHING_RELATIVE_PATH}`);
    } catch (err) {
      setStatusMsg(
        `Không đọc được file backup Android: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const restored = parseBackupPayload(String(reader.result));
        onRestoreState(restored);
        setStatusMsg(`Đã nhập thành công file ${file.name}`);
      } catch (err) {
        setStatusMsg(`Lỗi đọc file JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderTargetEditor = (
    title: string,
    accent: string,
    which: 'trainingTargets' | 'restTargets'
  ) => {
    const t = state.settings[which];
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className={`mb-3 text-sm font-bold ${accent}`}>{title}</h3>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          {(
            [
              ['tdee', 'TDEE duy trì (kcal)'],
              ['calories', 'Mục tiêu ăn cắt mỡ (kcal)'],
              ['protein', 'Protein (g)'],
              ['carbs', 'Carb (g)'],
              ['fat', 'Fat (g)'],
              ['fiber', 'Chất xơ (g)'],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="block">
              <span className="text-slate-400">{label}</span>
              <input
                type="number"
                value={t[field]}
                onChange={(e) => updateMacro(which, field, Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white ring-1 ring-slate-800 focus:outline-none focus:ring-emerald-500"
              />
            </label>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center gap-2">
        <Settings className="h-4 w-4 text-emerald-400" />
        <h2 className="text-base font-bold text-white">Cài đặt &amp; Syncthing Backup</h2>
      </div>

      {/* Syncthing Backup Card */}
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderSync className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Đồng bộ Syncthing (PC ↔ Android)</h3>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={state.settings.autoSyncthingBackup}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  autoSyncthingBackup: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-emerald-500"
            />
            Tự lưu
          </label>
        </div>

        <p className="mt-1.5 text-xs text-slate-400">
          Trên Android, app tự ghi file backup vào{' '}
          <code className="rounded bg-slate-900 px-1 py-0.5 text-emerald-300">
            Documents/{SYNCTHING_RELATIVE_PATH}
          </code>
          . Bạn chỉ cần thêm thư mục <code className="text-slate-200">Documents/Gym4Me</code> vào
          Syncthing trên điện thoại để đồng bộ tự động sang PC.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={handleManualAndroidSync}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 active:scale-95"
          >
            <FolderSync className="h-3.5 w-3.5" />
            Lưu ra Documents
          </button>
          <button
            onClick={handleRestoreAndroid}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 py-2 text-xs font-semibold text-slate-200 active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Đọc từ Documents
          </button>
          <button
            onClick={() => triggerWebJsonDownload(state)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 py-2 text-xs font-semibold text-slate-200 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            Tải file JSON
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 py-2 text-xs font-semibold text-slate-200 active:scale-95"
          >
            <Upload className="h-3.5 w-3.5" />
            Nhập file JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>

        {statusMsg && (
          <div className="mt-2.5 rounded-xl bg-slate-950/80 px-3 py-2 text-xs text-emerald-300 ring-1 ring-slate-800">
            {statusMsg}
          </div>
        )}
      </div>

      {/* Cutting Deficit Setting */}
      <div className="rounded-2xl border border-amber-500/30 bg-amber-950/15 p-4">
        <h3 className="text-sm font-bold text-amber-300">Chế độ thâm hụt giảm mỡ</h3>
        <p className="mt-1 text-xs text-slate-400">
          Mục tiêu ăn = TDEE − Thâm hụt. Đổi mức thâm hụt sẽ tự cập nhật cả Ngày tập &amp; Ngày nghỉ.
        </p>
        <div className="mt-2.5 flex items-center gap-3 text-xs">
          <label className="flex-1">
            <span className="text-slate-300">Mức thâm hụt (kcal/ngày)</span>
            <input
              type="number"
              value={state.settings.deficitKcal}
              onChange={(e) => updateDeficit(Number(e.target.value))}
              className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-bold text-amber-300 ring-1 ring-amber-500/40 focus:outline-none focus:ring-amber-400"
            />
          </label>
          <div className="rounded-xl bg-slate-950/70 px-3 py-2 text-right ring-1 ring-slate-800">
            <div className="text-[10px] text-slate-400">Tập / Nghỉ</div>
            <div className="font-bold text-white">
              {state.settings.trainingTargets.calories} / {state.settings.restTargets.calories}
            </div>
          </div>
        </div>
      </div>

      {renderTargetEditor('Mục tiêu Ngày tập (TDEE 2400)', 'text-orange-400', 'trainingTargets')}
      {renderTargetEditor('Mục tiêu Ngày nghỉ (TDEE 2200)', 'text-sky-400', 'restTargets')}

      {/* Body weight & Fixed Daily Defaults */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="mb-3 text-sm font-bold text-white">Cân nặng &amp; Mục cố định hằng ngày</h3>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="block">
            <span className="text-slate-400">Cân nặng (kg, tính calo tập)</span>
            <input
              type="number"
              value={state.settings.bodyWeightKg}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  bodyWeightKg: Math.max(35, Number(e.target.value) || 68),
                }))
              }
              className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white ring-1 ring-slate-800"
            />
          </label>
          <label className="block">
            <span className="text-slate-400">Sữa đậu nành (ml/ngày)</span>
            <input
              type="number"
              value={state.settings.dailyFixedDefaults.sua_dau_nanh ?? 220}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  dailyFixedDefaults: {
                    ...prev.dailyFixedDefaults,
                    sua_dau_nanh: Math.max(0, Number(e.target.value)),
                  },
                }))
              }
              className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white ring-1 ring-slate-800"
            />
          </label>
          <label className="block">
            <span className="text-slate-400">Ổi (g/ngày)</span>
            <input
              type="number"
              value={state.settings.dailyFixedDefaults.oi ?? 200}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  dailyFixedDefaults: {
                    ...prev.dailyFixedDefaults,
                    oi: Math.max(0, Number(e.target.value)),
                  },
                }))
              }
              className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white ring-1 ring-slate-800"
            />
          </label>
          <label className="block">
            <span className="text-slate-400">Dầu gạo lứt (g/ngày)</span>
            <input
              type="number"
              value={state.settings.dailyFixedDefaults.dau_gao_lut ?? 15}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  dailyFixedDefaults: {
                    ...prev.dailyFixedDefaults,
                    dau_gao_lut: Math.max(0, Number(e.target.value)),
                  },
                }))
              }
              className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white ring-1 ring-slate-800"
            />
          </label>
        </div>
      </div>

      {/* 6 Priority Micronutrients RDA */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="mb-3 text-sm font-bold text-white">Định mức 6 vi chất ưu tiên / ngày</h3>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          {PRIORITY_MICROS.map((m) => (
            <label key={m.key} className="block">
              <span className="text-slate-400">
                {m.label} ({m.unit})
              </span>
              <input
                type="number"
                value={state.settings.microRda[m.key]}
                onChange={(e) => updateRda(m.key, Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 font-semibold text-white ring-1 ring-slate-800"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Demo & Reset Tools */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
          <Database className="h-4 w-4 text-slate-400" />
          Dữ liệu thử nghiệm
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              onSeedSampleData();
              setStatusMsg('Đã nạp dữ liệu mẫu 6 ngày gần nhất để xem biểu đồ & đề xuất.');
            }}
            className="rounded-xl bg-slate-800 py-2 text-xs font-semibold text-slate-200 active:scale-95"
          >
            Nạp dữ liệu mẫu 6 ngày
          </button>
          <button
            onClick={() => {
              if (window.confirm('Xóa toàn bộ nhật ký ăn uống & tập luyện?')) {
                onClearAllLogs();
                setStatusMsg('Đã xóa toàn bộ nhật ký.');
              }
            }}
            className="flex items-center justify-center gap-1 rounded-xl bg-rose-500/15 py-2 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/30 active:scale-95"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Xóa hết nhật ký
          </button>
        </div>
      </div>
    </div>
  );
}
