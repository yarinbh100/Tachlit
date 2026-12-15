// Tachlit AI: one Supabase Edge Function that holds the Anthropic key server-side.
// The app sends { action, input } with the user's Supabase session; the key never reaches the device.
//
// Secrets (set in Supabase → Edge Functions → Secrets): ANTHROPIC_API_KEY
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const MODEL = "claude-opus-5-5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const WORLD = { type: "string", enum: ["work", "personal", "study", "dev"] };
const TASKS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["tasks"],
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "world", "priority", "minutes", "when"],
        properties: {
          title: { type: "string" },
          world: WORLD,
          priority: { type: "integer", enum: [0, 1, 2] },
          minutes: { type: "integer" },
          when: { type: "string", enum: ["today", "tomorrow", "this_week", "later"] },
          person: { type: "string" },
        },
      },
    },
  },
};
const TX_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["transactions"],
  properties: {
    transactions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "amount", "kind", "merchant", "category"],
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          amount: { type: "number" },
          kind: { type: "string", enum: ["expense", "income"] },
          merchant: { type: "string" },
          category: { type: "string" },
          installments: { type: "integer" },
        },
      },
    },
  },
};
const INSIGHTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["insights"],
  properties: {
    insights: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["level", "text"],
        properties: {
          level: { type: "string", enum: ["red", "yellow", "green"] },
          text: { type: "string" },
          task: { type: "string", description: "Suggested task title, if an action follows" },
        },
      },
    },
  },
};

const BASE = `אתה העוזר של אפליקציית Tachlit, מנהל משימות וכסף אישי בעברית למשתמש ישראלי.
שבוע עבודה ראשון–חמישי, תאריכים יום/חודש, מטבע ₪. ענה תמיד בעברית, קצר וברור.
עולמות משימות: work = עבודה (סניף רלף לורן, Juice Lab, תומר לנדאו, Shopify), personal = אישי, study = לימודים (תואר ראשון), dev = פיתוח אישי.
עדיפות: 0 נמוך, 1 גבוה, 2 גבוה מאוד. אל תמציא עובדות שלא נמסרו.`;

type Spec = { system: string; schema: Record<string, unknown>; build: (input: any) => Anthropic.MessageParam["content"] };

const ACTIONS: Record<string, Spec> = {
  // Brain dump: free text → tasks with world, priority, estimate.
  dump: {
    system: `${BASE}\nהמשימה: לפרק "שפיכת מוח" לרשימת משימות נפרדות וברורות, כל אחת פעולה אחת. העריך זמן בדקות.`,
    schema: TASKS_SCHEMA,
    build: (i) => `היום ${i.today}.\n\n${i.text}`,
  },
  // Break one task into steps with estimates.
  breakdown: {
    system: `${BASE}\nהמשימה: לפרק משימה אחת ל-3 עד 7 שלבים קטנים ומעשיים, בסדר ביצוע, עם הערכת זמן. השלבים שייכים לאותו עולם.`,
    schema: TASKS_SCHEMA,
    build: (i) => `המשימה: ${i.title}\nעולם: ${i.world}${i.note ? `\nהקשר: ${i.note}` : ""}`,
  },
  // Receipt or screenshot image → transactions.
  receipt: {
    system: `${BASE}\nהמשימה: לקרוא קבלה, חשבונית או צילום מסך של חיוב, ולהחזיר את התנועות. קטגוריה אחת מהרשימה: ${"{{CATS}}"}.`,
    schema: TX_SCHEMA,
    build: (i) => [
      { type: "image", source: { type: "base64", media_type: i.mediaType ?? "image/jpeg", data: i.image } },
      { type: "text", text: `היום ${i.today}. אם אין תאריך בקבלה, השתמש בהיום.` },
    ],
  },
  // Monthly credit card / bank file (already converted to CSV text on the device) → transactions.
  statement: {
    system: `${BASE}\nהמשימה: לקרוא פירוט חיובים חודשי מחברת אשראי או בנק ולהחזיר כל תנועה. זכות/זיכוי = income. בעסקת תשלומים החזר את סכום התשלום החודשי ואת מספר התשלומים. קטגוריה אחת מהרשימה: ${"{{CATS}}"}.`,
    schema: TX_SCHEMA,
    build: (i) => `השנה הנוכחית ${i.today.slice(0, 4)}.\n\n${i.csv}`,
  },
  // Weekly money analysis → insights, each optionally a task.
  money_insights: {
    system: `${BASE}\nהמשימה: לנתח תנועות כסף ולמצוא 3 עד 6 תובנות מעשיות: דפוסים, חריגות, מנויים מיותרים, הזדמנויות לחיסכון. לכל תובנה שיש לה פעולה, הצע כותרת משימה. אל תיתן ייעוץ השקעות ספציפי.`,
    schema: INSIGHTS_SCHEMA,
    build: (i) => `היום ${i.today}.\nקבועות: ${JSON.stringify(i.fixed)}\nתנועות 60 יום אחרונים: ${JSON.stringify(i.txs)}`,
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  // Only signed-in users of this project may spend tokens.
  const auth = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "unauthorized" }, 401);

  let body: { action?: string; input?: any; categories?: string[] };
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const spec = body.action ? ACTIONS[body.action] : undefined;
  if (!spec) return json({ error: "unknown action" }, 400);

  try {
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: spec.schema } },
      system: spec.system.replace("{{CATS}}", (body.categories ?? []).join(", ")),
      messages: [{ role: "user", content: spec.build(body.input ?? {}) as any }],
    });
    if (response.stop_reason === "refusal") return json({ error: "refused" }, 422);
    const text = response.content.find((b: any) => b.type === "text") as { text: string } | undefined;
    if (!text) return json({ error: "empty" }, 502);
    return json(JSON.parse(text.text));
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad_api_key" }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `api_${e.status}` }, 502);
    return json({ error: "failed" }, 500);
  }
});
