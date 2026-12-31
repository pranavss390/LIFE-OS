/** Kept apart from the Supabase library itself, so the public page can ask about accounts without loading it. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Where the login library keeps the sign-in on this device. */
export const AUTH_KEY = "lifeos-auth";

/** Accounts are switched on. */
export const CLOUD = Boolean(SUPABASE_URL && SUPABASE_KEY);
