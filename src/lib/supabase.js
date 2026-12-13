import { createClient } from '@supabase/supabase-js';

// 他の店舗アプリと同じアドレス（aboutuscoffee.github.io）・同じSupabaseを使っているため、
// 既定のままだと別アプリのログイン情報（localStorage）を拾ってしまい、データが0件になったり保存が拒否されたりする。
// 発注表はログインを使わないので、ログイン情報は保存も読み込みもしない。通信もキャッシュさせない。
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (u, o = {}) => fetch(u, { ...o, cache: 'no-store' }) },
  }
);
