import { motion } from "framer-motion";
import { Bell, Monitor, Palette, Target } from "lucide-react";
import { useSettingsStore } from "@/stores/settingsStore";
import { GlassCard } from "@/components/ui/GlassCard";
import { cn } from "@/utils/cn";

function SettingRow({ label, description, children }: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-white/[0.05] last:border-0">
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
      </div>
      <div className="flex-shrink-0 ml-6">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 rounded-full transition-colors duration-200",
        checked ? "bg-indigo-600" : "bg-white/10"
      )}
    >
      <motion.span
        layout
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm"
        animate={{ x: checked ? 20 : 2 }}
        transition={{ type: "spring", stiffness: 400, damping: 30 }}
      />
    </button>
  );
}

const ACCENT_COLORS = [
  { name: "Indigo", value: "#6366F1" },
  { name: "Violet", value: "#7C3AED" },
  { name: "Blue", value: "#3B82F6" },
  { name: "Cyan", value: "#06B6D4" },
  { name: "Emerald", value: "#10B981" },
  { name: "Rose", value: "#F43F5E" },
  { name: "Amber", value: "#F59E0B" },
];

const isTauri = () => "__TAURI_INTERNALS__" in window;

function applyAutoStart(enabled: boolean) {
  if (!isTauri()) return;
  import("@tauri-apps/plugin-autostart").then(({ enable, disable }) => {
    (enabled ? enable() : disable()).catch(() => {});
  }).catch(() => {});
}

function applyAlwaysOnTop(value: boolean) {
  if (!isTauri()) return;
  import("@tauri-apps/api/window").then(({ getAllWindows }) => {
    getAllWindows().then((wins) => {
      for (const w of wins) {
        if (w.label === "widget") {
          w.setAlwaysOnTop(value).catch(() => {});
        }
      }
    }).catch(() => {});
  }).catch(() => {});
}

export function SettingsView() {
  const settings = useSettingsStore();

  return (
    <div className="space-y-6 max-w-2xl">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-black text-white">Settings</h1>
        <p className="text-slate-500 text-sm mt-1">Customize your mission control</p>
      </motion.div>

      {/* Appearance */}
      <GlassCard className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Palette className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Appearance</h2>
        </div>

        <SettingRow label="Accent Color" description="Primary brand color throughout the app">
          <div className="flex gap-2">
            {ACCENT_COLORS.map((c) => (
              <button
                key={c.value}
                onClick={() => settings.update({ accentColor: c.value })}
                className={cn(
                  "h-6 w-6 rounded-full transition-all",
                  settings.accentColor === c.value ? "ring-2 ring-white ring-offset-2 ring-offset-transparent scale-110" : "opacity-60 hover:opacity-100"
                )}
                style={{ background: c.value }}
                title={c.name}
              />
            ))}
          </div>
        </SettingRow>

        <SettingRow label="Font Size" description="Text size throughout the app">
          <select
            value={settings.fontSize}
            onChange={(e) => settings.update({ fontSize: e.target.value as any })}
            className="rounded-lg bg-white/[0.07] border border-white/[0.1] px-3 py-1.5 text-sm text-white outline-none"
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </SettingRow>
      </GlassCard>

      {/* Notifications */}
      <GlassCard className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Notifications</h2>
        </div>

        <SettingRow label="Reminder Frequency" description="How often to remind you of pending tasks">
          <select
            value={settings.notificationFrequency}
            onChange={(e) => settings.update({ notificationFrequency: Number(e.target.value) })}
            className="rounded-lg bg-white/[0.07] border border-white/[0.1] px-3 py-1.5 text-sm text-white outline-none"
          >
            <option value={15}>Every 15 min</option>
            <option value={30}>Every 30 min</option>
            <option value={60}>Every hour</option>
            <option value={120}>Every 2 hours</option>
            <option value={0}>Disabled</option>
          </select>
        </SettingRow>
      </GlassCard>

      {/* Window */}
      <GlassCard className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Monitor className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Window</h2>
        </div>

        <SettingRow label="Auto Start" description="Launch with Windows and minimize to tray">
          <Toggle
            checked={settings.autoStart}
            onChange={(v) => {
              settings.update({ autoStart: v });
              applyAutoStart(v);
            }}
          />
        </SettingRow>

        <SettingRow label="Always On Top" description="Widget stays above all other windows">
          <Toggle
            checked={settings.alwaysOnTop}
            onChange={(v) => {
              settings.update({ alwaysOnTop: v });
              applyAlwaysOnTop(v);
            }}
          />
        </SettingRow>

        <SettingRow label="Widget Opacity" description={`${settings.widgetOpacity}%`}>
          <input
            type="range"
            min={40}
            max={100}
            value={settings.widgetOpacity}
            onChange={(e) => settings.update({ widgetOpacity: Number(e.target.value) })}
            className="w-32 accent-indigo-500"
          />
        </SettingRow>
      </GlassCard>

      {/* Productivity */}
      <GlassCard className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Target className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Productivity</h2>
        </div>

        <SettingRow label="Daily Goal" description="Target number of tasks per day">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={20}
              value={settings.productivityGoal}
              onChange={(e) => settings.update({ productivityGoal: Number(e.target.value) })}
              className="w-16 rounded-lg bg-white/[0.07] border border-white/[0.1] px-2 py-1.5 text-sm text-white text-center outline-none"
            />
            <span className="text-xs text-slate-500">tasks</span>
          </div>
        </SettingRow>

        <SettingRow label="Working Hours" description="Your productive window">
          <div className="flex items-center gap-2">
            <input
              type="time"
              value={settings.workingHoursStart}
              onChange={(e) => settings.update({ workingHoursStart: e.target.value })}
              className="rounded-lg bg-white/[0.07] border border-white/[0.1] px-2 py-1.5 text-sm text-white outline-none"
            />
            <span className="text-slate-500 text-xs">to</span>
            <input
              type="time"
              value={settings.workingHoursEnd}
              onChange={(e) => settings.update({ workingHoursEnd: e.target.value })}
              className="rounded-lg bg-white/[0.07] border border-white/[0.1] px-2 py-1.5 text-sm text-white outline-none"
            />
          </div>
        </SettingRow>
      </GlassCard>

      {/* Reset */}
      <div className="flex justify-end pt-2">
        <button
          onClick={settings.reset}
          className="rounded-xl border border-rose-500/30 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/10 transition-colors"
        >
          Reset to Defaults
        </button>
      </div>
    </div>
  );
}
