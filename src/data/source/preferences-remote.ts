import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/data/source/db.types";
import { supabase } from "@/lib/supabase";
import type { PreferenceValues } from "@/store/preferences";

type PreferencesClient = Pick<SupabaseClient<Database>, "from">;

/** 빈 객체는 조회한 설정이 없는 프로필, null은 프로필을 확인하지 못한 경우다. */
export async function fetchRemotePreferences(
  userId: string,
  client: PreferencesClient | null = supabase,
): Promise<PreferenceValues | null> {
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("profiles")
      .select("preferences")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const prefs = data.preferences;
    return prefs && typeof prefs === "object" && !Array.isArray(prefs)
      ? prefs
      : null;
  } catch {
    return null;
  }
}

export async function saveRemotePreferences(
  userId: string,
  prefs: PreferenceValues,
  client: PreferencesClient | null = supabase,
): Promise<boolean> {
  if (!client) return false;
  try {
    // 로컬 설정을 JSONB에 보낼 수 있는 값으로 변환한다.
    const preferences: Json = JSON.parse(JSON.stringify(prefs));
    const { data, error } = await client
      .from("profiles")
      .update({ preferences })
      .eq("id", userId)
      .select("id")
      .maybeSingle();
    return !error && data != null;
  } catch {
    return false;
  }
}
