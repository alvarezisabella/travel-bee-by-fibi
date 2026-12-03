import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

// Permanently deletes the signed-in user's account.
// The user is identified from their session cookie, never from the request body.
export async function DELETE() {
  const cookieStore = await cookies()
  const supabase = await createClient(cookieStore)

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 })
  }

  const admin = createAdminClient()

  const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id)
  if (deleteErr) {
    console.error("Account deletion error:", deleteErr)
    return NextResponse.json(
      { error: "Could not delete account. Please try again." },
      { status: 500 }
    )
  }

  // Clean up the profile row and avatar in case they aren't cascaded.
  await admin.from("profiles").delete().eq("id", user.id)
  await admin.storage.from("profile-photos").remove([`${user.id}/avatar`])

  await supabase.auth.signOut()

  return NextResponse.json({ success: true })
}
