"use client";

import { useEffect, useState } from "react";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { useRouter } from "next/navigation";
import { LoaderCircle, ShieldCheck } from "lucide-react";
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

  return (
    <main className="min-h-screen bg-[#06080C] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center flex-col items-center gap-4">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(79,70,229,0.5)]">
            <ShieldCheck size={28} className="text-white" />
          </div>
          <h1 className="text-center text-3xl font-extrabold text-white">
            {isCreatingAccount ? "Create your account" : "Sign in to Orchestra AI"}
          </h1>
          <p className="text-slate-400 text-sm">
            {isCreatingAccount
              ? "Create an account to start using Orchestra AI."
              : "Sign in to continue to your research workspace."}
          </p>
        </div>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[#10131E] py-8 px-4 shadow sm:rounded-xl sm:px-10 border border-[#1e2330]">
          {!isConfigured && (
            <p role="alert" className="mb-6 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
              Firebase is not configured yet. Add the Firebase web app settings to
              <code className="mx-1">frontend/.env.local</code>, then restart the frontend.
            </p>
          )}
          {authError && (
            <p role="alert" className="mb-6 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
              {authError}
            </p>
          )}

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-300">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 appearance-none block w-full px-3 py-2 border border-[#212638] rounded-md shadow-sm placeholder-slate-500 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-[#131622] text-white"
              />
            </div>

            {!isResettingPassword && (
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-300">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={isCreatingAccount ? "new-password" : "current-password"}
                  minLength={6}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 appearance-none block w-full px-3 py-2 border border-[#212638] rounded-md shadow-sm placeholder-slate-500 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-[#131622] text-white"
                />
              </div>
            )}

            {isCreatingAccount && (
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-300">
                  Confirm password
                </label>
                <input
                  id="confirm-password"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="mt-1 appearance-none block w-full px-3 py-2 border border-[#212638] rounded-md shadow-sm placeholder-slate-500 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-[#131622] text-white"
                />
              </div>
            )}

            {errorMessage && (
              <p role="alert" className="text-sm text-rose-400">{errorMessage}</p>
            )}
            {successMessage && (
              <p role="status" className="text-sm text-emerald-400">{successMessage}</p>
            )}

            <button
              type="submit"
              disabled={!isConfigured || authLoading || isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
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
              className="mt-4 w-full text-center text-sm text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
            >
              Forgot password?
            </button>
          )}

          <div className="mt-6 border-t border-[#212638] pt-5 text-center text-sm text-slate-500">
            {isResettingPassword ? (
              <button
                type="button"
                onClick={() => {
                  setIsResettingPassword(false);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="text-indigo-400 hover:text-indigo-300"
              >
                Back to sign in
              </button>
            ) : (
              <>
                {isCreatingAccount ? "Already have an account? " : "New to Orchestra? "}
                <button
                  type="button"
                  onClick={toggleAccountMode}
                  className="text-indigo-400 hover:text-indigo-300"
                >
                  {isCreatingAccount ? "Sign in" : "Create account"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
