import { useState, useEffect, useRef, Component, ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sidebar } from "@/components/layout/Sidebar";
import { DashboardPage } from "@/pages/Dashboard";
import { AnalyticsView } from "@/components/analytics/Analytics";
import { SettingsView } from "@/components/settings/Settings";
import { TaskList } from "@/components/dashboard/TaskList";
import { FloatingWidget } from "@/components/widget/FloatingWidget";
import { LoginPage } from "@/pages/LoginPage";
import { OAuthCallbackPage } from "@/pages/OAuthCallbackPage";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { OfflineBanner } from "@/components/pwa/OfflineBanner";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AppView } from "@/types";
import { useTasks } from "@/hooks/useTasks";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTaskStore } from "@/stores/taskStore";
import {
  startReminderScheduler,
  stopReminderScheduler,
  requestNotificationPermission,
} from "@/services/notifications";

const isTauri = () => "__TAURI_INTERNALS__" in window;
const WEB_AUTH = !!import.meta.env.VITE_API_URL && !isTauri();

async function getWindowLabel(): Promise<string> {
  if (!isTauri()) return "main";
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    return getCurrentWindow().label;
  } catch {
    return "main";
  }
}

// ─── Error boundary ────────────────────────────────────────────────────────────
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen items-center justify-center bg-[#09090F]">
          <div className="text-center max-w-md px-8">
            <div className="text-5xl mb-4">⚡</div>
            <h1 className="text-2xl font-bold text-white mb-2">Something went wrong</h1>
            <p className="text-slate-400 text-sm mb-6 font-mono">{this.state.error.message}</p>
            <button
              onClick={() => this.setState({ error: null })}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Main app ─────────────────────────────────────────────────────────────────
function MainApp() {
  const [view, setView] = useState<AppView>("dashboard");
  const { notificationFrequency, accentColor, fontSize } = useSettingsStore();
  const { getNextTask, loadTasks } = useTaskStore();

  useEffect(() => {
    document.documentElement.style.setProperty("--accent-color", accentColor);
  }, [accentColor]);

  useEffect(() => {
    const sizeMap: Record<string, string> = { small: "14px", medium: "16px", large: "18px" };
    document.documentElement.style.fontSize = sizeMap[fontSize] ?? "16px";
    return () => { document.documentElement.style.fontSize = ""; };
  }, [fontSize]);

  useEffect(() => {
    requestNotificationPermission();
  }, []);

  useEffect(() => {
    startReminderScheduler(notificationFrequency, () => {
      const task = getNextTask();
      return task?.title ?? null;
    });
    return stopReminderScheduler;
  }, [notificationFrequency]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    import("@tauri-apps/api/event").then(({ listen }) => {
      listen<void>("tasks-changed", () => { loadTasks(); }).then((fn) => { unlisten = fn; });
    });
    return () => { unlisten?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pageVariants = {
    initial: { opacity: 0, x: 20 },
    enter: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  };

  return (
    <div className="flex h-screen bg-[#09090F] font-sans">
      <Sidebar view={view} onViewChange={setView} />
      <main className="flex-1 overflow-hidden" role="main">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            variants={pageVariants}
            initial="initial"
            animate="enter"
            exit="exit"
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="h-full"
          >
            {view === "dashboard" && <DashboardPage />}
            {view === "tasks" && (
              <div className="h-full overflow-y-auto px-8 py-6">
                <h1 className="text-3xl font-black text-white mb-6">All Tasks</h1>
                <TaskList />
              </div>
            )}
            {view === "analytics" && (
              <div className="h-full overflow-y-auto px-8 py-6">
                <AnalyticsView />
              </div>
            )}
            {view === "settings" && (
              <div className="h-full overflow-y-auto px-8 py-6">
                <SettingsView />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <InstallPrompt />
      <OfflineBanner />
    </div>
  );
}

// ─── OAuth error page ─────────────────────────────────────────────────────────
function OAuthErrorPage({ error }: { error: string }) {
  return (
    <div className="flex h-screen items-center justify-center bg-[#09090F]">
      <div className="text-center max-w-md px-8">
        <div className="text-5xl mb-4">🔐</div>
        <h1 className="text-2xl font-bold text-white mb-2">Sign-in failed</h1>
        <p className="text-slate-400 text-sm mb-6 capitalize">
          {decodeURIComponent(error).replace(/_/g, " ")}
        </p>
        <button
          onClick={() => window.history.replaceState({}, "", "/")}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
        >
          Back to sign in
        </button>
      </div>
    </div>
  );
}

// ─── App content (inside AuthProvider) ───────────────────────────────────────
function AppContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const [windowLabel, setWindowLabel] = useState<string | null>(null);
  const oauthHandled = useRef(false);

  useTasks();

  useEffect(() => {
    getWindowLabel().then(setWindowLabel);
  }, []);

  const searchParams = new URLSearchParams(window.location.search);
  const oauthAccessToken = searchParams.get("access_token");
  const oauthRefreshToken = searchParams.get("refresh_token");
  const oauthError = searchParams.get("error");

  if (windowLabel === null) return null;

  if (windowLabel === "widget") {
    return (
      <ErrorBoundary>
        <div className="flex items-start justify-start bg-transparent font-sans">
          <FloatingWidget />
        </div>
      </ErrorBoundary>
    );
  }

  if (oauthError) {
    return <OAuthErrorPage error={oauthError} />;
  }

  if (oauthAccessToken && oauthRefreshToken && !oauthHandled.current) {
    oauthHandled.current = true;
    return (
      <OAuthCallbackPage
        accessToken={oauthAccessToken}
        refreshToken={oauthRefreshToken}
      />
    );
  }

  if (WEB_AUTH) {
    if (isLoading) {
      return (
        <div className="flex h-screen items-center justify-center bg-[#09090F]">
          <div
            className="h-8 w-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin"
            role="status"
            aria-label="Loading"
          />
        </div>
      );
    }
    if (!isAuthenticated) {
      return <LoginPage />;
    }
  }

  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
