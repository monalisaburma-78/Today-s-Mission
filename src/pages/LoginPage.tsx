import { useState, FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, Lock, User, AlertCircle, Chrome, Github } from "lucide-react";
import { cn } from "@/utils/cn";
import { useAuth } from "@/contexts/AuthContext";
import { getGoogleAuthUrl, getGitHubAuthUrl } from "@/services/auth";

interface Props {
  errorMessage?: string;
}

export function LoginPage({ errorMessage }: Props) {
  const { login, register } = useAuth();
  const [tab, setTab] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState(errorMessage ?? "");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (tab === "signin") {
        await login(email, password);
      } else {
        await register(email, password, displayName || undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-full items-center justify-center bg-[#09090F] p-4">
      {/* Background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative w-full max-w-sm"
      >
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-600/30">
            <span className="text-2xl font-black text-white">M</span>
          </div>
          <h1 className="text-xl font-bold text-white">Today's Mission</h1>
          <p className="mt-1 text-sm text-slate-500">Your personal command centre</p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-6 backdrop-blur-sm shadow-2xl">
          {/* Tabs */}
          <div className="mb-6 flex rounded-xl border border-white/[0.06] bg-white/[0.03] p-1">
            {(["signin", "register"] as const).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setError(""); }}
                className={cn(
                  "flex-1 rounded-lg py-2 text-xs font-semibold transition-all",
                  tab === t
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-300"
                )}
              >
                {t === "signin" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>

          {/* OAuth buttons */}
          <div className="mb-5 space-y-2.5">
            <a
              href={getGoogleAuthUrl()}
              className={cn(
                "flex w-full items-center justify-center gap-3 rounded-xl border border-white/[0.08]",
                "bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-300",
                "hover:bg-white/[0.07] hover:border-white/[0.12] transition-all"
              )}
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </a>

            <a
              href={getGitHubAuthUrl()}
              className={cn(
                "flex w-full items-center justify-center gap-3 rounded-xl border border-white/[0.08]",
                "bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-300",
                "hover:bg-white/[0.07] hover:border-white/[0.12] transition-all"
              )}
            >
              <Github className="h-4 w-4" />
              Continue with GitHub
            </a>
          </div>

          {/* Divider */}
          <div className="mb-5 flex items-center gap-3">
            <div className="flex-1 h-px bg-white/[0.06]" />
            <span className="text-[11px] text-slate-600">or</span>
            <div className="flex-1 h-px bg-white/[0.06]" />
          </div>

          {/* Email/password form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <AnimatePresence initial={false}>
              {tab === "register" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <InputField
                    icon={<User className="h-4 w-4" />}
                    type="text"
                    placeholder="Display name (optional)"
                    value={displayName}
                    onChange={setDisplayName}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <InputField
              icon={<Mail className="h-4 w-4" />}
              type="email"
              placeholder="Email address"
              value={email}
              onChange={setEmail}
              required
            />
            <InputField
              icon={<Lock className="h-4 w-4" />}
              type="password"
              placeholder={tab === "register" ? "Password (min 8 characters)" : "Password"}
              value={password}
              onChange={setPassword}
              required
            />

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2.5"
                >
                  <AlertCircle className="h-3.5 w-3.5 text-rose-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-rose-300">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={loading || !email || !password}
              className={cn(
                "w-full rounded-xl py-2.5 text-sm font-semibold transition-all",
                loading || !email || !password
                  ? "bg-white/[0.05] text-slate-600 cursor-not-allowed"
                  : "bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-600/20"
              )}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  {tab === "signin" ? "Signing in…" : "Creating account…"}
                </span>
              ) : (
                tab === "signin" ? "Sign In" : "Create Account"
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-700">
          Your workspace syncs across all devices
        </p>
      </motion.div>
    </div>
  );
}

function InputField({
  icon,
  type,
  placeholder,
  value,
  onChange,
  required,
}: {
  icon: React.ReactNode;
  type: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div className={cn(
      "flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04]",
      "px-3.5 py-2.5 focus-within:border-indigo-500/50 focus-within:bg-white/[0.06] transition-colors"
    )}>
      <span className="text-slate-600 flex-shrink-0">{icon}</span>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-600 outline-none"
      />
    </div>
  );
}
