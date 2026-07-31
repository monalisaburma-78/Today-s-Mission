import { useEffect, useRef } from "react";
import * as authService from "@/services/auth";
import { useAuth } from "@/contexts/AuthContext";

interface Props {
  accessToken: string;
  refreshToken: string;
}

export function OAuthCallbackPage({ accessToken, refreshToken }: Props) {
  const { setTokensAndUser } = useAuth();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const handleCallback = async () => {
      try {
        // Store tokens so getCurrentUser can attach the Bearer header
        authService.setTokens({ accessToken, refreshToken });
        const user = await authService.getCurrentUser();
        setTokensAndUser({ accessToken, refreshToken }, user);
      } catch {
        authService.clearTokens();
      } finally {
        // Remove the token query params from the URL and stay on the page
        // (React state now drives routing — AuthContext will show MainApp)
        window.history.replaceState({}, "", "/");
      }
    };

    handleCallback();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex h-screen items-center justify-center bg-[#09090F]">
      <div className="text-center">
        <div className="mx-auto mb-4 h-8 w-8 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
        <p className="text-sm text-slate-400">Signing you in…</p>
      </div>
    </div>
  );
}
