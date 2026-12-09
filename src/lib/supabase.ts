import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hdlrmryktemmebqkcgjk.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_esbuvzxcNPFCFOsicG28yg_3VQQEsxc';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Student {
  sid: number;
  sname: string;
  Phone: string;
  image?: string | null;
  created_at: string;
}
