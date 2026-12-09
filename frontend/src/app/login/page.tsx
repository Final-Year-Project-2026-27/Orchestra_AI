"use client";

import { useEffect, useState } from "react";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getFirebaseAuth } from "@/lib/firebase";

function getAuthErrorMessage(error: unknown) {
  if (!(error instanceof FirebaseError)) {
    return error instanceof Error ? error.message : "Authentication failed. Please try again.";
  }

  switch (error.code) {
    case "auth/email-already-in-use":
      return "An account already exists for this email.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/weak-password":
      return "Choose a stronger password with at least 6 characters.";
    case "auth/invalid-credential":
      return "The email or password is incorrect.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    case "auth/network-request-failed":
      return "Could not connect to Firebase. Check your internet connection.";
    case "auth/operation-not-allowed":
      return "Email/password sign-in is not enabled for this Firebase project.";
    default:
      return "Authentication failed. Please try again.";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured, authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace("/overview");
    }
  }, [authLoading, router, user]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (isCreatingAccount && password !== confirmPassword) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = getFirebaseAuth();
      if (isResettingPassword) {
        await sendPasswordResetEmail(auth, email);
        setSuccessMessage("If an account exists for this email, a password reset link has been sent.");
      } else if (isCreatingAccount) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      if (!isResettingPassword) {
        router.replace("/overview");
      }
    } catch (error) {
        if (!(error instanceof FirebaseError) || error.code !== "auth/invalid-credential") {
        console.error("Firebase authentication failed", error);
      }
      setErrorMessage(getAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleAccountMode = () => {
    setIsCreatingAccount((creating) => !creating);
    setIsResettingPassword(false);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const inputCls =
    "w-full rounded-sm border border-light-outline-variant bg-light-surface-container-high px-4 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary";
  const labelCls = "font-label text-label-md text-light-on-surface";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 overflow-y-auto bg-light-surface px-6 py-12 text-light-on-surface">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-sm bg-light-primary text-light-on-primary">
          <ShieldCheck size={24} aria-hidden="true" />
        </div>
        <h1 className="text-balance font-display text-display-lg-mobile text-light-on-surface">
          {isResettingPassword ? "Reset your password" : isCreatingAccount ? "Create your account" : "Sign in to Orchestra AI"}
        </h1>
        <p className="text-pretty text-body-md text-light-on-surface-variant">
          {isResettingPassword
            ? "Enter your email and we will send you a reset link."
            : isCreatingAccount
              ? "Create an account to start using Orchestra AI."
              : "Sign in to continue to your research workspace."}
        </p>
      </div>

      <section
        aria-label="Authentication"
        className="flex w-full max-w-md flex-col gap-6 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-8"
      >
        {!isConfigured && (
          <p role="alert" className="rounded-sm bg-warn/10 p-3 text-body-md text-warn">
            Firebase is not configured yet. Add the Firebase web app settings to
            <code className="mx-1 font-mono">frontend/.env.local</code>, then restart the frontend.
          </p>
        )}
        {authError && (
          <p role="alert" className="rounded-sm bg-light-error-container p-3 text-body-md text-light-on-error-container">
            {authError}
          </p>
        )}

        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className={labelCls}>Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputCls}
            />
          </div>

          {!isResettingPassword && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className={labelCls}>Password</label>
              <div className="relative flex items-center">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isCreatingAccount ? "new-password" : "current-password"}
                  minLength={6}
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={`${inputCls} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 text-light-on-surface-variant hover:text-light-on-surface"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}

          {isCreatingAccount && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirm-password" className={labelCls}>Confirm password</label>
              <input
                id="confirm-password"
                name="confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={6}
                required
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className={inputCls}
              />
            </div>
          )}

          {errorMessage && (
            <p role="alert" className="text-body-md text-bad">{errorMessage}</p>
          )}
          {successMessage && (
            <p role="status" className="text-body-md text-good">{successMessage}</p>
          )}

          <button
            type="submit"
            disabled={!isConfigured || authLoading || isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-4 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting && <LoaderCircle size={16} className="animate-spin" />}
            {isResettingPassword
              ? "Send reset link"
              : isCreatingAccount
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        {isConfigured && !isCreatingAccount && !isResettingPassword && (
          <button
            type="button"
            onClick={() => {
              setIsResettingPassword(true);
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            disabled={isSubmitting}
            className="text-center font-label text-label-md text-light-tertiary hover:underline disabled:opacity-50"
          >
            Forgot password?
          </button>
        )}

        <div className="flex items-center justify-center gap-1.5 border-t border-light-outline-variant pt-5 text-center">
          {isResettingPassword ? (
            <button
              type="button"
              onClick={() => {
                setIsResettingPassword(false);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className="font-label text-label-md text-light-tertiary hover:underline"
            >
              Back to sign in
            </button>
          ) : (
            <>
              <span className="text-body-md text-light-on-surface-variant">
                {isCreatingAccount ? "Already have an account?" : "New to Orchestra?"}
              </span>
              <button
                type="button"
                onClick={toggleAccountMode}
                className="font-label text-label-md text-light-tertiary hover:underline"
              >
                {isCreatingAccount ? "Sign in" : "Create account"}
              </button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
