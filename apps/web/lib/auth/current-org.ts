import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireOrgAdmin() {
  const supabase = await createClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    redirect("/sign-in");
  }

  const { data: appUser } = await supabase
    .from("users")
    .select("id")
    .eq("auth_user_id", authUser.id)
    .single();

  if (!appUser) {
    redirect("/sign-in");
  }

  const { data: adminRows } = await supabase
    .from("org_admins")
    .select("organization_id")
    .eq("user_id", appUser.id);

  const organizationId = adminRows?.[0]?.organization_id;

  if (!organizationId) {
    redirect("/admin");
  }

  return { supabase, appUserId: appUser.id, organizationId };
}

export async function requireConferenceAccess(conferenceId: string) {
  const supabase = await createClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    redirect("/sign-in");
  }

  const { data: appUser } = await supabase
    .from("users")
    .select("id")
    .eq("auth_user_id", authUser.id)
    .single();

  if (!appUser) {
    redirect("/sign-in");
  }

  const { data: conference } = await supabase
    .from("conferences")
    .select("*")
    .eq("id", conferenceId)
    .single();

  if (!conference) {
    notFound();
  }

  // Resolved from the conference's own organization_id rather than through
  // requireOrgAdmin()'s "first admin row" — an admin of more than one
  // organization would otherwise get incorrectly 404'd out of a real
  // conference just because a different org happened to come back first.
  const { data: adminRow } = await supabase
    .from("org_admins")
    .select("organization_id")
    .eq("user_id", appUser.id)
    .eq("organization_id", conference.organization_id)
    .maybeSingle();

  if (!adminRow) {
    notFound();
  }

  return { supabase, appUserId: appUser.id, organizationId: conference.organization_id, conference };
}
