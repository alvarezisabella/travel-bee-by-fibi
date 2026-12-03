"use client"

import { useState, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Loader2, Camera, X, Settings, Eye, EyeOff } from "lucide-react"

interface Props {
  userId: string
  email: string | null
  currentFirstName: string | null
  currentLastName: string | null
  currentUsername: string | null
  currentAvatarUrl: string | null
}

type Tab = "profile" | "account"
type Status = { type: "success" | "error"; message: string } | null

const USERNAME_PATTERN = /^[a-zA-Z0-9_.]{3,20}$/
const MIN_PASSWORD_LENGTH = 8

const inputClass =
  "w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder:text-gray-300 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-100"
const labelClass = "text-xs font-medium text-gray-500"
const primaryBtn =
  "py-2.5 text-sm font-semibold text-gray-900 bg-[#F5C842] hover:bg-[#e6b93a] rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"

function StatusMessage({ status }: { status: Status }) {
  if (!status) return null
  return (
    <p className={`text-xs ${status.type === "error" ? "text-red-500" : "text-green-600"}`}>
      {status.message}
    </p>
  )
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-gray-800">{title}</p>
      {description && <p className="text-xs text-gray-400">{description}</p>}
    </div>
  )
}

export default function ProfileForm({
  userId,
  email,
  currentFirstName,
  currentLastName,
  currentUsername,
  currentAvatarUrl,
}: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>("profile")

  // Profile tab
  const [avatarUrl, setAvatarUrl] = useState<string | null>(currentAvatarUrl)
  const [firstName, setFirstName] = useState(currentFirstName ?? "")
  const [lastName, setLastName] = useState(currentLastName ?? "")
  const [username, setUsername] = useState(currentUsername ?? "")
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [profileStatus, setProfileStatus] = useState<Status>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Recovery email
  const [newEmail, setNewEmail] = useState("")
  const [emailSaving, setEmailSaving] = useState(false)
  const [emailStatus, setEmailStatus] = useState<Status>(null)

  // Password
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPasswords, setShowPasswords] = useState(false)
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordStatus, setPasswordStatus] = useState<Status>(null)

  // Delete account
  const [deleteConfirm, setDeleteConfirm] = useState("")
  const [showDelete, setShowDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteStatus, setDeleteStatus] = useState<Status>(null)

  const initials =
    [firstName[0], lastName[0]].filter(Boolean).join("").toUpperCase() || "?"
  const displayName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ")

  const openModal = () => {
    setFirstName(currentFirstName ?? "")
    setLastName(currentLastName ?? "")
    setUsername(currentUsername ?? "")
    setAvatarUrl(currentAvatarUrl)
    setProfileStatus(null)
    setEmailStatus(null)
    setPasswordStatus(null)
    setDeleteStatus(null)
    setShowDelete(false)
    setDeleteConfirm("")
    setTab("profile")
    setOpen(true)
  }

  const closeModal = () => {
    setOpen(false)
    setCurrentPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setNewEmail("")
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    e.target.value = ""
    setUploading(true)
    setProfileStatus(null)

    try {
      const supabase = createClient()
      const filePath = `${userId}/avatar`

      const { error: uploadErr } = await supabase.storage
        .from("profile-photos")
        .upload(filePath, file, { upsert: true })

      if (uploadErr) throw uploadErr

      const { data: { publicUrl } } = supabase.storage
        .from("profile-photos")
        .getPublicUrl(filePath)

      setAvatarUrl(`${publicUrl}?t=${Date.now()}`)
    } catch {
      setProfileStatus({ type: "error", message: "Failed to upload photo. Please try again." })
    } finally {
      setUploading(false)
    }
  }

  const handleSaveProfile = async () => {
    setProfileStatus(null)

    const trimmedFirst = firstName.trim()
    const trimmedLast = lastName.trim()
    const trimmedUsername = username.trim()

    if (!trimmedFirst) {
      setProfileStatus({ type: "error", message: "First name is required." })
      return
    }
    if (!USERNAME_PATTERN.test(trimmedUsername)) {
      setProfileStatus({
        type: "error",
        message: "Username must be 3–20 characters: letters, numbers, _ or .",
      })
      return
    }

    setSaving(true)
    try {
      const supabase = createClient()

      if (trimmedUsername.toLowerCase() !== (currentUsername ?? "").toLowerCase()) {
        const { data: taken } = await supabase
          .from("profiles")
          .select("id")
          .ilike("username", trimmedUsername)
          .neq("id", userId)
          .limit(1)

        if (taken && taken.length > 0) {
          setProfileStatus({ type: "error", message: "That username is already taken." })
          return
        }
      }

      const { error: dbErr } = await supabase
        .from("profiles")
        .update({
          avatar_url: avatarUrl?.split("?")[0] ?? null,
          first_name: trimmedFirst,
          last_name: trimmedLast || null,
          username: trimmedUsername,
        })
        .eq("id", userId)

      if (dbErr) {
        if (dbErr.code === "23505") {
          setProfileStatus({ type: "error", message: "That username is already taken." })
          return
        }
        throw dbErr
      }

      setProfileStatus({ type: "success", message: "Profile saved." })
      router.refresh()
    } catch {
      setProfileStatus({ type: "error", message: "Failed to save. Please try again." })
    } finally {
      setSaving(false)
    }
  }

  const handleChangeEmail = async () => {
    setEmailStatus(null)
    const trimmed = newEmail.trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailStatus({ type: "error", message: "Enter a valid email address." })
      return
    }
    if (trimmed.toLowerCase() === email?.toLowerCase()) {
      setEmailStatus({ type: "error", message: "That's already your email." })
      return
    }

    setEmailSaving(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.updateUser(
        { email: trimmed },
        { emailRedirectTo: `${window.location.origin}/profile` }
      )
      if (error) throw error

      setNewEmail("")
      setEmailStatus({
        type: "success",
        message: `Check ${trimmed} for a confirmation link to finish the change.`,
      })
    } catch (err) {
      setEmailStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Could not update email.",
      })
    } finally {
      setEmailSaving(false)
    }
  }

  const handleChangePassword = async () => {
    setPasswordStatus(null)

    if (!currentPassword) {
      setPasswordStatus({ type: "error", message: "Enter your current password." })
      return
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordStatus({
        type: "error",
        message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: "error", message: "New passwords don't match." })
      return
    }
    if (newPassword === currentPassword) {
      setPasswordStatus({ type: "error", message: "New password must be different." })
      return
    }

    setPasswordSaving(true)
    try {
      const supabase = createClient()

      // Re-verify the current password before allowing a change.
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: email ?? "",
        password: currentPassword,
      })
      if (verifyErr) {
        setPasswordStatus({ type: "error", message: "Current password is incorrect." })
        return
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error

      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setPasswordStatus({ type: "success", message: "Password updated." })
    } catch (err) {
      setPasswordStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Could not update password.",
      })
    } finally {
      setPasswordSaving(false)
    }
  }

  const handleDeleteAccount = async () => {
    setDeleteStatus(null)
    setDeleting(true)
    try {
      const res = await fetch("/api/account", { method: "DELETE" })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? "Could not delete account.")

      await createClient().auth.signOut()
      router.push("/")
      router.refresh()
    } catch (err) {
      setDeleteStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Could not delete account.",
      })
      setDeleting(false)
    }
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/")
    router.refresh()
  }

  return (
    <>
      <button
        onClick={openModal}
        className="flex items-center gap-1.5 w-24 h-9 justify-center bg-yellow-400 hover:bg-yellow-500 rounded-full text-sm font-semibold text-gray-900 transition-all"
      >
        <Settings size={14} />
        Settings
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) closeModal() }}
        >
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col">

            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 sm:px-8">
              <h2 className="text-lg font-bold text-gray-900">Settings</h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X size={20} />
              </button>
            </div>

            {/* Tabs */}
            <div className="mx-6 mt-4 flex gap-1 rounded-xl bg-gray-100 p-1 sm:mx-8">
              {(["profile", "account"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`flex-1 rounded-lg py-1.5 text-sm font-medium capitalize transition-all ${
                    tab === t ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-8 flex flex-col gap-6">
              {tab === "profile" && (
                <>
                  {/* Avatar upload */}
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative group">
                      <div className="w-24 h-24 rounded-full overflow-hidden bg-yellow-100 flex items-center justify-center">
                        {uploading ? (
                          <Loader2 size={24} className="animate-spin text-yellow-500" />
                        ) : avatarUrl ? (
                          <img src={avatarUrl} className="w-full h-full object-cover" alt="Avatar" />
                        ) : (
                          <span className="text-3xl font-bold text-yellow-600">{initials}</span>
                        )}
                      </div>

                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Camera size={20} className="text-white" />
                      </button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleAvatarUpload}
                      />
                    </div>

                    <p className="text-xs text-gray-400">
                      {uploading ? "Uploading..." : "Click photo to change"}
                    </p>
                  </div>

                  {/* Display name */}
                  <div className="flex flex-col gap-3">
                    <SectionHeading title="Display name" description="How your name appears to other travelers" />
                    <div className="flex gap-3">
                      <label className="flex-1 flex flex-col gap-1">
                        <span className={labelClass}>First name</span>
                        <input
                          className={inputClass}
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          maxLength={50}
                        />
                      </label>
                      <label className="flex-1 flex flex-col gap-1">
                        <span className={labelClass}>Last name</span>
                        <input
                          className={inputClass}
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          maxLength={50}
                        />
                      </label>
                    </div>
                    <p className="text-xs text-gray-400">
                      Displays as <span className="font-medium text-gray-600">{displayName || "—"}</span>
                    </p>
                  </div>

                  {/* Username */}
                  <label className="flex flex-col gap-1">
                    <SectionHeading title="Username" />
                    <div className="relative mt-2">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">@</span>
                      <input
                        className={`${inputClass} pl-7`}
                        value={username}
                        onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                        maxLength={20}
                        autoCapitalize="none"
                        autoCorrect="off"
                      />
                    </div>
                    <span className="text-xs text-gray-400">3–20 characters: letters, numbers, _ or .</span>
                  </label>

                  <StatusMessage status={profileStatus} />

                  <div className="flex gap-3">
                    <button
                      onClick={closeModal}
                      className="flex-1 py-2.5 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveProfile}
                      disabled={saving || uploading}
                      className={`flex-1 ${primaryBtn}`}
                    >
                      {saving ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : "Save"}
                    </button>
                  </div>
                </>
              )}

              {tab === "account" && (
                <>
                  {/* Recovery email */}
                  <div className="flex flex-col gap-3">
                    <SectionHeading
                      title="Recovery email"
                    />
                    <p className="text-sm text-gray-600">
                      Current: <span className="font-medium">{email ?? "—"}</span>
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        className={inputClass}
                        placeholder="New email address"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                      />
                      <button
                        onClick={handleChangeEmail}
                        disabled={emailSaving || !newEmail}
                        className={`px-4 shrink-0 ${primaryBtn}`}
                      >
                        {emailSaving ? <Loader2 size={14} className="animate-spin" /> : "Update"}
                      </button>
                    </div>
                    <StatusMessage status={emailStatus} />
                  </div>

                  <hr className="border-gray-100" />

                  {/* Change password */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between">
                      <SectionHeading title="Change password" />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((s) => !s)}
                        className="text-gray-400 hover:text-gray-600"
                        aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                      >
                        {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <input
                      type={showPasswords ? "text" : "password"}
                      className={inputClass}
                      placeholder="Current password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                    <input
                      type={showPasswords ? "text" : "password"}
                      className={inputClass}
                      placeholder={`New password (min ${MIN_PASSWORD_LENGTH} characters)`}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <input
                      type={showPasswords ? "text" : "password"}
                      className={inputClass}
                      placeholder="Confirm new password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <StatusMessage status={passwordStatus} />
                    <button
                      onClick={handleChangePassword}
                      disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword}
                      className={primaryBtn}
                    >
                      {passwordSaving ? <><Loader2 size={14} className="animate-spin" /> Updating...</> : "Update password"}
                    </button>
                  </div>

                  <hr className="border-gray-100" />

                  {/* Delete account */}
                  <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <SectionHeading
                      title="Delete account"
                      description="Permanently removes your account and profile. This can't be undone."
                    />
                    {!showDelete ? (
                      <button
                        onClick={() => setShowDelete(true)}
                        className="w-full py-2 text-sm font-medium text-red-600 border border-red-200 bg-white hover:bg-red-50 rounded-xl transition-all"
                      >
                        Delete my account
                      </button>
                    ) : (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className={labelClass}>
                            Type <span className="font-mono font-semibold text-red-600">DELETE</span> to confirm
                          </span>
                          <input
                            className={inputClass}
                            value={deleteConfirm}
                            onChange={(e) => setDeleteConfirm(e.target.value)}
                            autoCapitalize="characters"
                          />
                        </label>
                        <StatusMessage status={deleteStatus} />
                        <div className="flex gap-3">
                          <button
                            onClick={() => { setShowDelete(false); setDeleteConfirm("") }}
                            className="flex-1 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-all"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={handleDeleteAccount}
                            disabled={deleteConfirm !== "DELETE" || deleting}
                            className="flex-1 py-2 text-sm font-semibold text-white bg-red-500 hover:bg-red-600 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                          >
                            {deleting ? <><Loader2 size={14} className="animate-spin" /> Deleting...</> : "Delete forever"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Logout */}
            <div className="border-t border-gray-100 px-6 py-3 sm:px-8">
              <button
                onClick={handleLogout}
                className="w-full py-2 text-sm font-medium text-red-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
              >
                Log Out
              </button>
            </div>

          </div>
        </div>
      )}
    </>
  )
}
