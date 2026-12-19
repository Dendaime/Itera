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

  // Timeout corto (2s) para no colgar Vercel si el sitio bloquea bots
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

  // 1) Preguntar dinámicamente a Gemini qué modelos tiene disponibles esta API key
  let selectedModel = null;
  try {
    const listRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
    );
    if (!listRes.ok) {
      const errJson = await listRes.json().catch(() => ({}));
      return res.status(502).json({
        error: errJson?.error?.message || `ListModels HTTP ${listRes.status}`,
      });
    }
    const listData = await listRes.json();
    const usable = (listData.models || []).filter((m) =>
      (m.supportedGenerationMethods || []).includes("generateContent")
    );
    // Priorizar cualquier modelo flash, sino el primero disponible
    const flash =
      usable.find((m) => m.name.includes("2.5-flash") && !m.name.includes("preview")) ||
      usable.find((m) => m.name.includes("flash")) ||
      usable[0];

    if (!flash) {
      return res.status(502).json({ error: "No hay modelos generateContent disponibles para esta API key." });
    }
    selectedModel = flash.name; // ya incluye el prefijo "models/"
  } catch (err) {
    return res.status(502).json({ error: `Error al listar modelos: ${err.message || err}` });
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

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${selectedModel}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errJson = await geminiRes.json().catch(() => ({}));
      return res.status(502).json({
        error: errJson?.error?.message || `HTTP ${geminiRes.status} en ${selectedModel}`,
      });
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
      modelUsed: selectedModel,
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || String(err),
    });
  }
};