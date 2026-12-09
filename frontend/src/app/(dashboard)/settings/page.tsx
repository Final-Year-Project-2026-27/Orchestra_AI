"use client";
import { useState } from "react";
import { FirebaseError } from "firebase/app";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import { Contrast, Lock, Sun, User } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { useAuth } from "@/contexts/AuthContext";

const inputCls =
  "w-full rounded-sm border border-light-outline-variant bg-light-surface-container-high px-4 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-70";
const btnCls =
  "rounded-sm bg-light-primary px-4 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60";

type Notice = { kind: "ok" | "error"; text: string } | null;

function NoticeText({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.kind === "error" ? "alert" : "status"}
      className={`text-body-md ${notice.kind === "error" ? "text-bad" : "text-good"}`}
    >
      {notice.text}
    </p>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const [username, setUsername] = useState(user?.displayName ?? "");
  const [accountNotice, setAccountNotice] = useState<Notice>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwNotice, setPwNotice] = useState<Notice>(null);
  const [savingPw, setSavingPw] = useState(false);

  const saveAccount = async () => {
    if (!user) return;
    setSavingAccount(true);
    setAccountNotice(null);
    try {
      await updateProfile(user, { displayName: username.trim() || null });
      setAccountNotice({ kind: "ok", text: "Profile updated." });
    } catch (error) {
      console.error("Profile update failed", error);
      setAccountNotice({ kind: "error", text: "Could not update your profile. Please try again." });
    } finally {
      setSavingAccount(false);
    }
  };

  const changePassword = async () => {
    if (!user?.email) return;
    setPwNotice(null);
    if (newPw.length < 6) {
      setPwNotice({ kind: "error", text: "The new password must be at least 6 characters." });
      return;
    }
    setSavingPw(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPw));
      await updatePassword(user, newPw);
      setCurrentPw("");
      setNewPw("");
      setPwNotice({ kind: "ok", text: "Password updated." });
    } catch (error) {
      const code = error instanceof FirebaseError ? error.code : "";
      setPwNotice({
        kind: "error",
        text:
          code === "auth/invalid-credential" || code === "auth/wrong-password"
            ? "The current password is incorrect."
            : code === "auth/weak-password"
              ? "Choose a stronger password."
              : code === "auth/too-many-requests"
                ? "Too many attempts. Wait a moment and try again."
                : "Could not update your password. Please try again.",
      });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        title="Settings"
        subtitle="Manage your account preferences, appearance, and credentials."
      />

      <div className="flex max-w-3xl flex-col gap-6">
        <section
          aria-label="Account settings"
          className="flex flex-col gap-5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-6"
        >
          <SectionHeader icon={<User size={20} className="text-light-tertiary" />} title="Account Settings" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-username" className="font-label text-label-md text-light-on-surface-variant">Username</label>
              <input
                id="settings-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Your display name"
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-email" className="font-label text-label-md text-light-on-surface-variant">Email</label>
              <input id="settings-email" type="email" value={user?.email ?? ""} readOnly disabled className={inputCls} />
            </div>
          </div>
          <div className="flex items-center justify-end gap-4 pt-2">
            <NoticeText notice={accountNotice} />
            <button type="button" onClick={saveAccount} disabled={savingAccount || !user} className={btnCls}>
              {savingAccount ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </section>

        <section
          aria-label="Security settings"
          className="flex flex-col gap-5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-6"
        >
          <SectionHeader icon={<Lock size={20} className="text-good" />} title="Security" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-current-pw" className="font-label text-label-md text-light-on-surface-variant">Current Password</label>
              <input
                id="settings-current-pw"
                type="password"
                autoComplete="current-password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="••••••••••••"
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-new-pw" className="font-label text-label-md text-light-on-surface-variant">New Password</label>
              <input
                id="settings-new-pw"
                type="password"
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Minimum 6 characters"
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-4 pt-2">
            <NoticeText notice={pwNotice} />
            <button
              type="button"
              onClick={changePassword}
              disabled={savingPw || !currentPw || !newPw}
              className={btnCls}
            >
              {savingPw ? "Updating..." : "Update Password"}
            </button>
          </div>
        </section>

        <section
          aria-label="Appearance settings"
          className="flex flex-col gap-4 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-6"
        >
          <SectionHeader icon={<Sun size={20} className="text-warn" />} title="Appearance" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-title text-title-md text-light-on-surface">Theme Preference</p>
              <p className="text-body-md text-light-on-surface-variant">Orchestra AI currently uses the light theme.</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-sm border border-light-outline-variant bg-light-surface-container-high px-4 py-2.5 font-label text-label-lg text-light-on-surface">
              <Contrast size={16} aria-hidden="true" />
              Light Mode Active
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

function SectionHeader({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <header className="flex items-center gap-3 border-b border-light-outline-variant pb-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-light-surface-container-high">
        {icon}
      </div>
      <h2 className="font-title text-title-lg text-light-on-surface">{title}</h2>
    </header>
  );
}
