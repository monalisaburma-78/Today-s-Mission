import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Settings } from "@/types";

interface SettingsState extends Settings {
  update: (partial: Partial<Settings>) => void;
  reset: () => void;
}

const defaultSettings: Settings = {
  theme: "dark",
  notificationFrequency: 60,
  alwaysOnTop: false,
  autoStart: true,
  widgetOpacity: 95,
  accentColor: "#6366F1",
  fontSize: "medium",
  productivityGoal: 8,
  workingHoursStart: "09:00",
  workingHoursEnd: "18:00",
  showWeather: false,
  weatherCity: "",
  firstDayOfWeek: "monday",
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaultSettings,
      update: (partial) => set((state) => ({ ...state, ...partial })),
      reset: () => set({ ...defaultSettings }),
    }),
    {
      name: "todays-mission-settings",
    }
  )
);
