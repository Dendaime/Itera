const STORAGE_KEY = "itera_plans_v1";

const $ = (id) => document.getElementById(id);

let plans = loadPlans();
let activePlanId = null;
let toastTimer = null;

function loadPlans() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn("No se pudo leer localStorage:", e);
  }
  // Plan de ejemplo para probar la interfaz desde el primer minuto
  return [
    {
      id: "demo-1",
      title: "Fin de semana en Cafayate",
      startDate: getFutureDate(14),
      daysCount: 3,
      members: ["Vos", "Sofi"],
      inviteCode: "cafayate-2026",
      items: [
        {
          id: "i-1",
          sourceType: "instagram",
          title: "Bodega El Esteco — Degustación al atardecer",
          category: "Experiencias",
          note: "Extraído de reel de Instagram · Conviene reservar antes.",
          originalUrl: "https://www.instagram.com/",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Bodega+El+Esteco+Cafayate",
          day: 1,
          time: "17:30",
        },
        {
          id: "i-2",
          sourceType: "tiktok",
          title: "Bad Brothers Wine Experience",
          category: "Gastronomía",
          note: "Recomendado en TikTok para cenar tapas y vinos locales.",
          originalUrl: "https://www.tiktok.com/",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Bad+Brothers+Cafayate",
          day: 1,
          time: "21:00",
        },
        {
          id: "i-3",
          sourceType: "maps",
          title: "Quebrada de las Conchas — Garganta del Diablo",
          category: "Naturaleza",
          note: "Parada clásica en la ruta con mirador.",
          originalUrl: "https://www.google.com/maps/search/?api=1&query=Garganta+del+Diablo+Cafayate",
          mapsUrl: "https://www.google.com/maps/search/?api=1&query=Garganta+del+Diablo+Cafayate",
          day: null,
          time: "10:00",
        },
      ],
    },
  ];
}

function savePlans() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
}

function getFutureDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDate(iso, offsetDays = 0) {
  if (!iso) return "";
  const [y, m, day] = iso.split("-").map(Number);
  const d = new Date(y, m - 1, day + offsetDays);
  return d.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidden = true;
  }, 2400);
}

function detectSource(input) {
  const s = input.toLowerCase();
  if (s.includes("instagram.com") || s.includes("instagr.am")) return "instagram";
  if (s.includes("tiktok.com")) return "tiktok";
  if (s.includes("google.com/maps") || s.includes("maps.app.goo.gl") || s.includes("goo.gl/maps")) {
    return "maps";
  }
  return "manual";
}

function sourceLabel(type) {
  return (
    {
      instagram: "Instagram",
      tiktok: "TikTok",
      maps: "Google Maps",
      manual: "Idea",
    }[type] || "Idea"
  );
}

function buildSimulatedAiItem(rawInput, planTitle, day) {
  const trimmed = rawInput.trim();
  const isUrl = /^https?:\/\//i.test(trimmed);
  const sourceType = detectSource(trimmed);

  let title = trimmed;
  let note = "Agregado manualmente al itinerario.";
  let category = "Lugar";
  let mapsQuery = `${trimmed} ${planTitle}`;

  if (isUrl) {
    if (sourceType === "instagram") {
      title = "Lugar extraído de Reel / Post";
      note = "Listo para procesar con IA (Gemini) al conectar el backend.";
      category = "Instagram";
      mapsQuery = planTitle;
    } else if (sourceType === "tiktok") {
      title = "Lugar extraído de TikTok";
      note = "Listo para procesar con IA (Gemini) al conectar el backend.";
      category = "TikTok";
      mapsQuery = planTitle;
    } else if (sourceType === "maps") {
      title = "Ubicación de Google Maps";
      note = "Enlace guardado directo para abrir en el mapa.";
      category = "Mapa";
    } else {
      title = "Enlace guardado";
      note = trimmed;
      category = "Enlace";
    }
  }

  return {
    id: "item-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    sourceType,
    title,
    category,
    note,
    originalUrl: isUrl ? trimmed : "",
    mapsUrl:
      sourceType === "maps" && isUrl
        ? trimmed
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`,
    day: day ? Number(day) : null,
    time: "10:00",
  };
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function renderHome() {
  activePlanId = null;
  $("homeView").hidden = false;
  $("planView").hidden = true;
  $("inviteHeaderBtn").hidden = true;

  $("plansCount").textContent = `${plans.length} ${plans.length === 1 ? "plan" : "planes"}`;
  $("plansEmpty").hidden = plans.length > 0;

  $("plansGrid").innerHTML = plans
    .map((p) => {
      const end = formatDate(p.startDate, p.daysCount - 1);
      const start = formatDate(p.startDate, 0);
      return `
        <article class="plan-card" data-open-plan="${escapeHtml(p.id)}">
          <div class="plan-card-title">${escapeHtml(p.title)}</div>
          <div class="plan-card-meta">${start} – ${end} · ${p.daysCount} días</div>
          <div class="plan-card-foot">
            <span>${p.items.length} ${p.items.length === 1 ? "lugar" : "lugares"}</span>
            <span>${p.members.length} ${p.members.length === 1 ? "persona" : "personas"}</span>
          </div>
        </article>
      `;
    })
    .join("");

  document.querySelectorAll("[data-open-plan]").forEach((el) => {
    el.addEventListener("click", () => openPlan(el.dataset.openPlan));
  });
}

function getActivePlan() {
  return plans.find((p) => p.id === activePlanId) || null;
}

function openPlan(id) {
  const plan = plans.find((p) => p.id === id);
  if (!plan) return;
  activePlanId = id;

  $("homeView").hidden = true;
  $("planView").hidden = false;
  $("inviteHeaderBtn").hidden = false;

  renderPlan();
}

function renderPlan() {
  const plan = getActivePlan();
  if (!plan) return renderHome();

  $("planTitle").textContent = plan.title;
  $("planMeta").innerHTML = `
    <span>${formatDate(plan.startDate, 0)} – ${formatDate(plan.startDate, plan.daysCount - 1)}</span>
    <span>·</span>
    <span>${plan.daysCount} días</span>
    <span>·</span>
    <span>${plan.members.length} participantes</span>
  `;

  // Opciones del selector de día en la barra de captura
  const captureSelect = $("captureDaySelect");
  const prevCaptureVal = captureSelect.value;
  captureSelect.innerHTML =
    `<option value="">Guardar en Ideas sin fecha</option>` +
    Array.from({ length: plan.daysCount }, (_, i) => {
      const dayNum = i + 1;
      return `<option value="${dayNum}">Día ${dayNum} · ${formatDate(plan.startDate, i)}</option>`;
    }).join("");
  captureSelect.value = prevCaptureVal;

  // Bandeja de ideas
  const inboxItems = plan.items.filter((it) => it.day === null);
  $("inboxCount").textContent = inboxItems.length;
  $("inboxWrap").hidden = inboxItems.length === 0;
  $("inboxGrid").innerHTML = inboxItems.map((it) => renderItemCard(it, plan)).join("");

  // Línea de tiempo por días
  const daysHtml = Array.from({ length: plan.daysCount }, (_, i) => {
    const dayNum = i + 1;
    const dayItems = plan.items
      .filter((it) => it.day === dayNum)
      .sort((a, b) => (a.time || "23:59").localeCompare(b.time || "23:59"));

    return `
      <div class="day-block">
        <div class="day-head">
          <span class="day-title">Día ${dayNum}</span>
          <span class="day-date">${formatDate(plan.startDate, i)}</span>
        </div>
        <div class="day-items">
          ${
            dayItems.length
              ? dayItems.map((it) => renderItemCard(it, plan)).join("")
              : `<div class="day-empty">Sin actividades todavía. Asigná una idea o pegá un link arriba.</div>`
          }
        </div>
      </div>
    `;
  }).join("");

  $("timelineDays").innerHTML = daysHtml;

  // Eventos de los ítems
  document.querySelectorAll("[data-move-item]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const item = plan.items.find((x) => x.id === sel.dataset.moveItem);
      if (!item) return;
      item.day = sel.value ? Number(sel.value) : null;
      savePlans();
      renderPlan();
      showToast(item.day ? `Movido al Día ${item.day}` : "Movido a Ideas sin fecha");
    });
  });

  document.querySelectorAll("[data-time-item]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const item = plan.items.find((x) => x.id === inp.dataset.timeItem);
      if (!item) return;
      item.time = inp.value || "10:00";
      savePlans();
      renderPlan();
    });
  });

  document.querySelectorAll("[data-delete-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      plan.items = plan.items.filter((x) => x.id !== btn.dataset.deleteItem);
      savePlans();
      renderPlan();
      showToast("Lugar eliminado");
    });
  });
}

function renderItemCard(it, plan) {
  const dayOptions =
    `<option value="" ${it.day === null ? "selected" : ""}>Sin fecha</option>` +
    Array.from({ length: plan.daysCount }, (_, i) => {
      const d = i + 1;
      return `<option value="${d}" ${it.day === d ? "selected" : ""}>Día ${d}</option>`;
    }).join("");

  return `
    <article class="item-card">
      <div class="item-top">
        <div class="item-badges">
          <span class="badge badge-sage">${escapeHtml(sourceLabel(it.sourceType))}</span>
          <span class="badge">${escapeHtml(it.category || "Lugar")}</span>
        </div>
        <button type="button" class="icon-btn" data-delete-item="${escapeHtml(it.id)}" title="Quitar">✕</button>
      </div>
      <h3 class="item-title">${escapeHtml(it.title)}</h3>
      <p class="item-desc">${escapeHtml(it.note)}</p>
      <div class="item-actions">
        <div class="item-links">
          <a href="${escapeHtml(it.mapsUrl)}" target="_blank" rel="noopener">Ver en Google Maps ↗</a>
          ${
            it.originalUrl && it.originalUrl !== it.mapsUrl
              ? `<a href="${escapeHtml(it.originalUrl)}" target="_blank" rel="noopener">Fuente ↗</a>`
              : ""
          }
        </div>
        <div class="item-controls">
          ${
            it.day !== null
              ? `<input type="time" value="${escapeHtml(it.time || "10:00")}" data-time-item="${escapeHtml(it.id)}" aria-label="Hora" />`
              : ""
          }
          <select data-move-item="${escapeHtml(it.id)}" aria-label="Mover a día">${dayOptions}</select>
        </div>
      </div>
    </article>
  `;
}

// Modales
function openModal(id) {
  $(id).hidden = false;
}
function closeModal(id) {
  $(id).hidden = true;
}

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.dataset.close));
});

document.querySelectorAll(".modal-backdrop").forEach((bd) => {
  bd.addEventListener("click", (e) => {
    if (e.target === bd) bd.hidden = true;
  });
});

// Botones "Crear nuevo plan"
["newPlanTopBtn", "newPlanHeroBtn", "newPlanEmptyBtn"].forEach((id) => {
  $(id).addEventListener("click", () => {
    $("planStartInput").value = getFutureDate(7);
    openModal("newPlanModal");
    setTimeout(() => $("planNameInput").focus(), 40);
  });
});

$("newPlanForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("planNameInput").value.trim();
  const startDate = $("planStartInput").value;
  const daysCount = Math.max(1, Math.min(30, Number($("planDaysInput").value) || 3));
  const rawInvites = $("planInvitesInput").value.trim();

  const members = ["Vos"];
  if (rawInvites) {
    rawInvites
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((m) => members.push(m));
  }

  const newPlan = {
    id: "plan-" + Date.now(),
    title,
    startDate,
    daysCount,
    members,
    inviteCode: Math.random().toString(36).slice(2, 10),
    items: [],
  };

  plans.unshift(newPlan);
  savePlans();
  $("newPlanForm").reset();
  closeModal("newPlanModal");
  openPlan(newPlan.id);
  showToast("Plan creado");
});

// Navegación
$("goHomeBtn").addEventListener("click", renderHome);
$("backToPlansBtn").addEventListener("click", renderHome);

// Captura de links con IA real (/api/extract)
$("captureForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const plan = getActivePlan();
  if (!plan) return;

  const val = $("linkInput").value.trim();
  if (!val) return;

  const dayVal = $("captureDaySelect").value;
  const btn = $("addLinkBtn");
  const prevText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Analizando…";

  try {
    const res = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: val, planTitle: plan.title }),
    });

    let itemData;
    if (res.ok) {
      itemData = await res.json();
    } else {
      throw new Error("Fallback local");
    }

    const item = {
      id: "item-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      sourceType: itemData.sourceType || detectSource(val),
      title: itemData.title || val,
      category: itemData.category || "Lugar",
      note: itemData.note || "Agregado al itinerario.",
      originalUrl: itemData.originalUrl || "",
      mapsUrl: itemData.mapsUrl,
      day: dayVal ? Number(dayVal) : null,
      time: itemData.time || "10:00",
    };

    plan.items.push(item);
    savePlans();
    $("linkInput").value = "";
    renderPlan();
    showToast(dayVal ? `Agregado al Día ${dayVal}` : "Agregado a Ideas sin fecha");
  } catch {
    // Si estás abriendo local sin Vercel o falla la red, usa el fallback local
    const item = buildSimulatedAiItem(val, plan.title, dayVal);
    plan.items.push(item);
    savePlans();
    $("linkInput").value = "";
    renderPlan();
    showToast("Guardado en modo local (sin conexión a IA)");
  } finally {
    btn.disabled = false;
    btn.textContent = prevText;
  }
});

// Agregar día
$("addDayBtn").addEventListener("click", () => {
  const plan = getActivePlan();
  if (!plan) return;
  plan.daysCount += 1;
  savePlans();
  renderPlan();
  showToast(`Día ${plan.daysCount} agregado`);
});

// Eliminar plan
$("deletePlanBtn").addEventListener("click", () => {
  const plan = getActivePlan();
  if (!plan) return;
  plans = plans.filter((p) => p.id !== plan.id);
  savePlans();
  renderHome();
  showToast("Plan eliminado");
});

// Invitar
function openInviteModal() {
  const plan = getActivePlan();
  if (!plan) return;
  const url = `${location.origin}${location.pathname}?invite=${plan.inviteCode}`;
  $("inviteLinkInput").value = url;
  openModal("inviteModal");
}

$("inviteBtn").addEventListener("click", openInviteModal);
$("inviteHeaderBtn").addEventListener("click", openInviteModal);

$("copyInviteBtn").addEventListener("click", async () => {
  const val = $("inviteLinkInput").value;
  try {
    await navigator.clipboard.writeText(val);
    showToast("Enlace de invitación copiado");
  } catch {
    $("inviteLinkInput").select();
    showToast("Copiá el enlace seleccionado");
  }
});

// Init
renderHome();