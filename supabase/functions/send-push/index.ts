import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const { type, table, record } = payload;

    if (type !== "INSERT" || !record?.institute_id) {
      return Response.json({ ok: true, skipped: true });
    }

    let title = "New Notification";
    let body = "";
    let data: Record<string, string> = { instituteId: record.institute_id };
    let targetUserIds: string[] = [];

    if (table === "notices") {
      title = record.title || "New Notice";
      body = record.message || "You have a new notice.";
      data = {
        ...data,
        screen: "notices",
        noticeId: String(record.id),
      };

      const { data: tokens, error } = await supabase
        .from("push_tokens")
        .select("expo_push_token")
        .eq("institute_id", record.institute_id);

      if (error) throw error;
      targetUserIds = (tokens ?? []).map((t) => t.expo_push_token);
    } else if (table === "chat_messages") {
      title = "New Message";
      body = record.body || (record.image_url ? "Sent an image" : "New message");
      data = {
        ...data,
        screen: "chat",
        threadId: String(record.thread_id),
      };

      const { data: tokens, error } = await supabase
        .from("push_tokens")
        .select("expo_push_token, user_id")
        .eq("institute_id", record.institute_id)
        .neq("user_id", record.sender_id);

      if (error) throw error;
      targetUserIds = (tokens ?? []).map((t) => t.expo_push_token);
    }

    const validTokens = [...new Set(targetUserIds)].filter((t) =>
      typeof t === "string" && t.startsWith("ExponentPushToken[")
    );

    if (validTokens.length === 0) {
      return Response.json({ ok: true, sent: 0, reason: "no_tokens" });
    }

    const messages = validTokens.map((to) => ({
      to,
      sound: "default",
      title,
      body,
      data,
    }));

    const expoRes = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(messages),
    });

    const result = await expoRes.json();
    console.log("expo push result:", JSON.stringify({ validTokensCount: validTokens.length, result }));
    return Response.json({ ok: true, sent: messages.length, result });
  } catch (err) {
    console.error("send-push error:", err);
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
});