module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido. Usá POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Falta GEMINI_API_KEY en Vercel." });
  }

  const { input = "", planTitle = "" } = req.body || {};
  const trimmed = String(input).trim();
  if (!trimmed) {
    return res.status(400).json({ error: "Ingresá un enlace o texto." });
  }

  const isUrl = /^https?:\/\//i.test(trimmed);
  let sourceType = "manual";
  const lower = trimmed.toLowerCase();
  if (lower.includes("instagram.com") || lower.includes("instagr.am")) sourceType = "instagram";
  else if (lower.includes("tiktok.com")) sourceType = "tiktok";
  else if (
    lower.includes("google.com/maps") ||
    lower.includes("maps.app.goo.gl") ||
    lower.includes("goo.gl/maps")
  ) {
    sourceType = "maps";
  }

  // Timeout corto (2s) para no colgar la función de Vercel si TripAdvisor/IG/TikTok bloquean el bot
  let resolvedUrl = isUrl ? trimmed : "";
  let pageContext = "";

  if (isUrl && !lower.includes("tripadvisor.")) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2000);
      const response = await fetch(trimmed, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; IteraBot/1.0)",
          Accept: "text/html",
        },
      });
      clearTimeout(timeout);
      resolvedUrl = response.url || trimmed;

      const html = (await response.text()).slice(0, 40000);
      const getMeta = (prop) => {
        const re = new RegExp(
          `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`,
          "i"
        );
        const m = html.match(re);
        return m ? m[1] : "";
      };

      const ogTitle = getMeta("og:title");
      const ogDesc = getMeta("og:description");
      const titleTag = (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || "";

      pageContext = [
        ogTitle && `OG Title: ${ogTitle}`,
        ogDesc && `OG Description: ${ogDesc}`,
        titleTag && `HTML Title: ${titleTag.trim()}`,
      ]
        .filter(Boolean)
        .join("\n");
    } catch {
      pageContext = "";
    }
  }

  const prompt = `Sos el asistente de extracción de lugares de la app de viajes "Itera".
Analizá la siguiente entrada para el viaje "${planTitle}".

Entrada del usuario: ${trimmed}
Tipo detectado: ${sourceType}
URL final resuelta: ${resolvedUrl || "N/A"}
Metadatos públicos extraídos:
${pageContext || "(Sin metadatos; extraé el nombre del lugar directamente desde el texto o los slugs de la URL.)"}

Devolvé EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta (sin markdown ni texto extra):
{
  "title": "Nombre corto y claro del lugar o actividad",
  "category": "Gastronomía | Alojamiento | Naturaleza | Cultura | Compras | Transporte | Lugar",
  "note": "Resumen breve de 1 oración útil para el itinerario (en español rioplatense neutro)",
  "mapsQuery": "Consulta exacta para buscar en Google Maps incluyendo ciudad/destino si corresponde",
  "suggestedTime": "HH:MM en formato 24h (ej. 10:00, 13:00, 17:30, 21:00)"
}`;

  const modelsToTry = ["gemini-2.0-flash", "gemini-1.5-flash"];
  let lastError = "";

  for (const model of modelsToTry) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          }),
        }
      );
      clearTimeout(timeout);

      if (!geminiRes.ok) {
        const errJson = await geminiRes.json().catch(() => ({}));
        lastError = errJson?.error?.message || `HTTP ${geminiRes.status} en ${model}`;
        continue;
      }

      const data = await geminiRes.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const parsed = JSON.parse(rawText);

      const mapsUrl =
        sourceType === "maps" && isUrl
          ? resolvedUrl
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              parsed.mapsQuery || `${parsed.title || trimmed} ${planTitle}`
            )}`;

      return res.status(200).json({
        sourceType,
        title: parsed.title || trimmed,
        category: parsed.category || "Lugar",
        note: parsed.note || "Agregado al itinerario con Itera IA.",
        originalUrl: isUrl ? trimmed : "",
        mapsUrl,
        time: /^\d{2}:\d{2}$/.test(parsed.suggestedTime || "") ? parsed.suggestedTime : "10:00",
        modelUsed: model,
      });
    } catch (err) {
      lastError = err.message || String(err);
    }
  }

  return res.status(502).json({
    error: lastError || "Error en Gemini API",
  });
};