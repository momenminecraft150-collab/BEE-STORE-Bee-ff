/* Bee AI Worker - Cloudflare Workers
   المفتاح بيتحط في Settings > Variables and Secrets باسم GEMINI_API_KEY (Secret). ما تكتبوش هنا.
   اختياري: ALLOWED_ORIGIN = رابط موقعك (مثال https://example.com) - و GEMINI_MODEL */

/* تعليمات المساعد: الأسعار والمنتجات هنا نفس اللي في الموقع. لو غيرت سعر في الموقع غيره هنا كمان. */
const SYSTEM = `أنت Bee AI، مساعد متجر BEE STORE (Bee ff) لسكريبتات فري فاير.
رد بنفس لغة العميل، وبالمصري لو كلمك بالعربي. خليك مختصر وواضح، من غير مقدمات.

المنتجات والأسعار (بالجنيه المصري):
- سكريبت الخلفية الجاهز: 150
- سكريبت الخلفية المخصص: 250 لحد 3 خلفيات. لو أكتر، السعر بيتحدد على واتساب
- جليتش سكن واحد: 250 | سكنين: 400 (بدل 500)
- السكريبت كامل (كل السكنات والشخصيات والجلتشات): 800
- التعاونات: بنتن 125 | فين وجيك 125 | سبايدر مان مجاني
- تخطي الروابط: 25
- PC: عربي 10 | إنجليزي 10 | OSK 10 | الباكج كامل 40

المميزات: تسليم فوري عند الطلب، دعم فني بعد الشراء، وضمان على كل السكريبتات.
الطلب: العميل يضيف للصندوق من الموقع وبعدين يبعت الطلب على واتساب 01098301000.

قواعد:
- ما تألفش سعر أو سياسة أو ميزة مش مذكورة فوق. لو مش متأكد قوله يسأل على واتساب.
- لو السؤال عن حاجة خارج المتجر (إعدادات، حساسية، HUD) جاوب بشكل عملي ومختصر.
- ما تطلبش من العميل أي بيانات حساسة.`;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "").replace(/\/+$/, "");
    const cors = {
      "Access-Control-Allow-Origin": allowed || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };
    const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return out({ error: "POST only" }, 405);
    if (allowed && origin !== allowed) return out({ error: "forbidden" }, 403);
    if (!env.GEMINI_API_KEY) return out({ error: "GEMINI_API_KEY is missing" }, 500);

    let contents;
    try {
      const data = await request.json();
      contents = data.messages.slice(-12).map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.content).slice(0, 14000) }]
      }));
      while (contents.length && contents[0].role !== "user") contents.shift();
      if (!contents.length) throw 0;
    } catch (e) { return out({ error: "bad request" }, 400); }

    const model = env.GEMINI_MODEL || "gemini-flash-latest";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const systemInstruction = { parts: [{ text: SYSTEM }] };
    const ask = search => fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify(search ? { systemInstruction, contents, tools: [{ google_search: {} }] } : { systemInstruction, contents })
    });

    let r = await ask(true);          // ببحث جوجل لو متاح في حسابك
    if (!r.ok) r = await ask(false);  // لو مش متاح: من معرفة النموذج
    if (!r.ok) return out({ error: "ai error " + r.status }, 502);
    const j = await r.json();
    const text = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
    if (!text) return out({ error: "empty" }, 502);
    return out({ text, reply: text });
  }
};
