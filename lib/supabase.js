import { createClient } from '@supabase/supabase-js';

// Next.js: only env vars starting with NEXT_PUBLIC_ are copied into browser code at build time.
// These two are safe to publish: the anon key can only do what the RLS policies allow.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// No keys yet? The app runs in demo mode on sample data (see lib/data.js).
export const supabase = url && key ? createClient(url, key) : null;
