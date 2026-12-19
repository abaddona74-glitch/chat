import { FormEvent, useState } from "react";
import toast from "react-hot-toast";
import { Message } from "iconsax-react";
import { api } from "../../lib/api";
import { isNativeMobileRuntime, isWailsRuntime } from "../../platform/bridge";
import { PublicUser } from "../../types";
import { readAxiosMessage } from "../../utils/formatters";

const isWails = isWailsRuntime;

export type AuthStep =
  | "login"
  | "register"
  | "verify"
  | "login2fa"
  | "forgot"
  | "reset";

const GoogleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
    <path fill="none" d="M0 0h48v48H0z"/>
  </svg>
);

interface AuthScreenProps {
  token: string | null;
  isSessionBootstrapping: boolean;
  sessionBootstrapError: string | null;
  onRetryBootstrap: () => void;
  onAuthSuccess: (token: string, user: PublicUser) => void;
  startGoogleLogin: () => void;
  googleAuthLoading: boolean;
  appVersion: string;
  onCheckForUpdate: () => void | Promise<void>;
}

export function AuthScreen({
  token,
  isSessionBootstrapping,
  sessionBootstrapError,
  onRetryBootstrap,
  onAuthSuccess,
  startGoogleLogin,
  googleAuthLoading,
  appVersion,
  onCheckForUpdate,
}: AuthScreenProps) {
  const [authStep, setAuthStep] = useState<AuthStep>("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerDisplayName, setRegisterDisplayName] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [tempTwoFAToken, setTempTwoFAToken] = useState("");
  const [twoFALoginCode, setTwoFALoginCode] = useState("");
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  // If bootstrapping session from stored token
  if (token && (isSessionBootstrapping || sessionBootstrapError)) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="session-loader-mark" aria-hidden="true">
            <div className="session-loader-ring" />
            <div className="session-loader-core">CD</div>
          </div>
          <h1>Hisob tiklanmoqda</h1>
          <p>
            {isSessionBootstrapping
              ? "Avvalgi kirish ma'lumotlari tekshirilmoqda..."
              : sessionBootstrapError}
          </p>
          {!isSessionBootstrapping && (
            <button
              className="btn-primary"
              type="button"
              onClick={onRetryBootstrap}
            >
              Qayta urinish
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmittingAuth(true);
    try {
      await api.post("/auth/register", {
        email: registerEmail.trim().toLowerCase(),
        password: registerPassword,
        displayName: registerDisplayName.trim(),
      });
      setVerifyEmail(registerEmail.trim().toLowerCase());
      setAuthStep("verify");
      toast.success("Tasdiqlash kodi emailingizga yuborildi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Ro'yxatdan o'tib bo'lmadi."));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleVerifyEmail = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmittingAuth(true);
    try {
      const response = await api.post<{ token: string; user: PublicUser }>(
        "/auth/verify-email",
        {
          email: verifyEmail.trim().toLowerCase(),
          code: verifyCode.trim(),
        },
      );
      onAuthSuccess(response.data.token, response.data.user);
      toast.success("Email tasdiqlandi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Tasdiqlab bo'lmadi."));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmittingAuth(true);
    try {
      const response = await api.post<
        | { token: string; user: PublicUser; requiresTwoFA?: false }
        | { requiresTwoFA: true; tempToken: string }
      >("/auth/login", {
        email: loginEmail.trim().toLowerCase(),
        password: loginPassword,
      });

      if ("requiresTwoFA" in response.data && response.data.requiresTwoFA) {
        setTempTwoFAToken(response.data.tempToken);
        setAuthStep("login2fa");
        toast("2FA kodini kiriting.");
        return;
      }

      onAuthSuccess(response.data.token, response.data.user);
      toast.success("Xush kelibsiz.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Kirib bo'lmadi."));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handle2FALogin = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmittingAuth(true);
    try {
      const response = await api.post<{ token: string; user: PublicUser }>(
        "/auth/login/2fa",
        {
          tempToken: tempTwoFAToken,
          code: twoFALoginCode.trim(),
        },
      );
      onAuthSuccess(response.data.token, response.data.user);
      toast.success("2FA tasdiqlandi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "2FA bilan kirib bo'lmadi."));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleForgotPassword = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmittingAuth(true);
    try {
      await api.post("/auth/forgot-password", {
        email: forgotEmail.trim().toLowerCase(),
      });
      setVerifyEmail(forgotEmail.trim().toLowerCase());
      setAuthStep("reset");
      toast.success("Parolni tiklash kodi yuborildi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Tiklash kodini yuborib bo'lmadi."));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleResetPassword = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmittingAuth(true);
    try {
      await api.post("/auth/reset-password", {
        email: verifyEmail.trim().toLowerCase(),
        code: resetCode.trim(),
        newPassword: resetPassword,
      });
      setAuthStep("login");
      toast.success("Parol yangilandi.");
    } catch (error) {
      toast.error(readAxiosMessage(error, "Parolni yangilab bo'lmadi."));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo" style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
          <Message size={42} color="var(--accent, #0e7c66)" variant="Linear" />
        </div>
        <h1>Chat Desktop</h1>
        <p>Xavfsiz va tezkor yozishmalar</p>

        {authStep === "login" && (
          <form className="form" onSubmit={handleLogin}>
            <input
              type="email"
              placeholder="Email manzil"
              value={loginEmail}
              onChange={(event) => setLoginEmail(event.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Parol"
              value={loginPassword}
              onChange={(event) => setLoginPassword(event.target.value)}
              required
            />
            <button
              className="btn-primary"
              disabled={isSubmittingAuth}
              type="submit"
            >
              Kirish
            </button>
            <button
              className="btn-secondary"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => setAuthStep("register")}
            >
              Hisob yaratish
            </button>
            <button
              className="btn-link"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => setAuthStep("forgot")}
            >
              Parolni unutdingizmi?
            </button>
            <div className="auth-divider">
              <span>yoki</span>
            </div>
            <button
              type="button"
              className="google-desktop-btn"
              onClick={startGoogleLogin}
              disabled={googleAuthLoading}
            >
              {googleAuthLoading ? (
                <span>Brauzerda kiring...</span>
              ) : (
                <>
                  <GoogleIcon />
                  <span>Google bilan kirish</span>
                </>
              )}
            </button>
          </form>
        )}

        {authStep === "register" && (
          <form className="form" onSubmit={handleRegister}>
            <input
              type="text"
              placeholder="Ism"
              value={registerDisplayName}
              onChange={(event) => setRegisterDisplayName(event.target.value)}
              required
            />
            <input
              type="email"
              placeholder="Email manzil"
              value={registerEmail}
              onChange={(event) => setRegisterEmail(event.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Parol"
              value={registerPassword}
              onChange={(event) => setRegisterPassword(event.target.value)}
              required
            />
            <button
              className="btn-primary"
              disabled={isSubmittingAuth}
              type="submit"
            >
              Ro'yxatdan o'tish
            </button>
            <button
              className="btn-link"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => setAuthStep("login")}
            >
              ← Kirishga qaytish
            </button>
          </form>
        )}

        {authStep === "verify" && (
          <form className="form" onSubmit={handleVerifyEmail}>
            <input
              type="email"
              placeholder="Email manzil"
              value={verifyEmail}
              onChange={(event) => setVerifyEmail(event.target.value)}
              required
            />
            <input
              type="text"
              placeholder="6 xonali tasdiqlash kodi"
              value={verifyCode}
              onChange={(event) => setVerifyCode(event.target.value)}
              required
            />
            <button
              className="btn-primary"
              disabled={isSubmittingAuth}
              type="submit"
            >
              Tasdiqlash va kirish
            </button>
            <button
              className="btn-link"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => setAuthStep("login")}
            >
              ← Kirishga qaytish
            </button>
          </form>
        )}

        {authStep === "login2fa" && (
          <form className="form" onSubmit={handle2FALogin}>
            <input
              type="text"
              placeholder="Autentifikator kodi"
              value={twoFALoginCode}
              onChange={(event) => setTwoFALoginCode(event.target.value)}
              required
            />
            <button
              className="btn-primary"
              disabled={isSubmittingAuth}
              type="submit"
            >
              2FA ni tasdiqlash
            </button>
            <button
              className="btn-link"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => {
                setAuthStep("login");
                setTempTwoFAToken("");
              }}
            >
              ← Orqaga
            </button>
          </form>
        )}

        {authStep === "forgot" && (
          <form className="form" onSubmit={handleForgotPassword}>
            <input
              type="email"
              placeholder="Email manzil"
              value={forgotEmail}
              onChange={(event) => setForgotEmail(event.target.value)}
              required
            />
            <button
              className="btn-primary"
              disabled={isSubmittingAuth}
              type="submit"
            >
              Tiklash kodini yuborish
            </button>
            <button
              className="btn-link"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => setAuthStep("login")}
            >
              ← Kirishga qaytish
            </button>
          </form>
        )}

        {authStep === "reset" && (
          <form className="form" onSubmit={handleResetPassword}>
            <input
              type="email"
              placeholder="Email manzil"
              value={verifyEmail}
              onChange={(event) => setVerifyEmail(event.target.value)}
              required
            />
            <input
              type="text"
              placeholder="Tiklash kodi"
              value={resetCode}
              onChange={(event) => setResetCode(event.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Yangi parol"
              value={resetPassword}
              onChange={(event) => setResetPassword(event.target.value)}
              required
            />
            <button
              className="btn-primary"
              disabled={isSubmittingAuth}
              type="submit"
            >
              Parolni tiklash
            </button>
            <button
              className="btn-link"
              disabled={isSubmittingAuth}
              type="button"
              onClick={() => setAuthStep("login")}
            >
              ← Kirishga qaytish
            </button>
          </form>
        )}

        {/* Login Page Update Check */}
        {(isWails || isNativeMobileRuntime) && (
          <div
            style={{
              marginTop: 20,
              textAlign: "center",
              borderTop: "1px solid var(--border)",
              paddingTop: 15,
            }}
          >
            <div
              style={{ fontSize: 13, color: "var(--muted)", marginBottom: 8 }}
            >
              Versiya: <strong>v{appVersion}</strong>
            </div>
            <button
              className="btn-link"
              type="button"
              disabled={isSubmittingAuth}
              onClick={() => void onCheckForUpdate()}
            >
              Yangilanishni tekshirish
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
