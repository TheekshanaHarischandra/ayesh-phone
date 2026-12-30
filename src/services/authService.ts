import { supabase, isLiveSupabaseConfigured } from '../lib/supabase';
import { Profile } from '../types/database';

export interface AuthResult {
  profile: Profile | null;
  error?: string;
}

/**
 * Fetches the authenticated user's profile from `public.profiles`.
 * Signs out immediately if the profile is missing or inactive.
 */
export async function fetchActiveProfile(userId: string): Promise<AuthResult> {
  if (!isLiveSupabaseConfigured || !supabase) {
    return { profile: null, error: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, phone, commission_type, commission_rate, active, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return { profile: null, error: error.message };
  }

  if (!data) {
    await supabase.auth.signOut();
    return {
      profile: null,
      error: 'No user profile found for this account. Contact the shop owner.',
    };
  }

  if (!data.active) {
    await supabase.auth.signOut();
    return {
      profile: null,
      error: 'Your account is currently inactive. Contact the shop owner.',
    };
  }

  return { profile: data as Profile };
}

/**
 * Signs in with Supabase Auth (email & password) and loads the database profile.
 * Never trusts any frontend-supplied role.
 */
export async function signInWithSupabase(email: string, password: string): Promise<AuthResult> {
  if (!isLiveSupabaseConfigured || !supabase) {
    return { profile: null, error: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { profile: null, error: error.message };
  }

  if (!data.user) {
    return { profile: null, error: 'Authentication failed. Please try again.' };
  }

  return fetchActiveProfile(data.user.id);
}

/**
 * Restores the current Supabase session and validates the user's profile.
 */
export async function getCurrentSessionProfile(): Promise<AuthResult> {
  if (!isLiveSupabaseConfigured || !supabase) {
    return { profile: null };
  }

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) {
    return { profile: null, error: error?.message };
  }

  return fetchActiveProfile(data.session.user.id);
}

/**
 * Signs out of Supabase Auth.
 */
export async function signOutFromSupabase(): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut();
}
