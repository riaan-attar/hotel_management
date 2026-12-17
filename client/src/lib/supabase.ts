import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

export const HOTEL_ID = process.env.NEXT_PUBLIC_HOTEL_ID!;
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";
