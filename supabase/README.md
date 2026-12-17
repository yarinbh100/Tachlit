# הקמת הענן של Tachlit (Supabase)

1. פותחים פרויקט חינמי ב-https://supabase.com (אזור: Frankfurt, הכי קרוב לישראל).
2. **SQL Editor** → New query → מדביקים את `migrations/0001_init.sql` → Run.
3. **Edge Functions** → Deploy a new function → Via editor → שם: `ai` → מדביקים את `functions/ai/index.ts` → Deploy.
4. **Edge Functions → Secrets** → Add: `ANTHROPIC_API_KEY` = מפתח מ-https://console.anthropic.com (Settings → API Keys).
5. **Authentication → Sign In / Providers → Email**: אפשר לכבות "Confirm email" כדי להתחבר בלי אישור במייל.
6. **Project Settings → API**: מעתיקים את Project URL ואת anon public key.
7. באפליקציה: הגדרות → ענן ו-AI → מדביקים את שניהם → הרשמה.

המפתח של Anthropic נשאר רק ב-Supabase. הערות אישיות על אנשים לא עולות לענן.

