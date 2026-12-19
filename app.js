const STORAGE_KEY = "itera_plans_v1";
const USER_KEY = "itera_user_v1";

// Pegá acá tu OAuth Client ID de Google Cloud Console para activar el botón real
const GOOGLE_CLIENT_ID = "";

const $ = (id) => document.getElementById(id);

let plans = loadPlans();
let currentUser = loadUser();
let activePlanId = null;
let draggedItemId = null;
let toastTimer = null;

function loadUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveUser(user) {
  currentUser = user;
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
  renderUserHeader();
}

function renderUserHeader() {
  const chip = $("userChip");
  const loginBtn = $("googleLoginBtn");
  if (currentUser) {
    chip.hidden = false;
    loginBtn.hidden = true;
    $("userName").textContent = currentUser.name || currentUser.email;
    $("userAvatar").src = currentUser.picture || "";
    $("userAvatar").hidden = !currentUser.picture;
  } else {
    chip.hidden = true;
    loginBtn.hidden = false;
  }
}

function decodeJwtPayload(token) {
  const part = token.split(".")[1] || "";
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(decodeURIComponent(escape(atob(base64))));
}

function openGoogleAuthModal() {
  openModal("authModal");
  const container = $("googleBtnContainer");
  const note = $("authSetupNote");
  container.innerHTML = "";

  if (!GOOGLE_CLIENT_ID || !window.google?.accounts?.id) {
    note.hidden = false;
    return;
  }

  note.hidden = true;
  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (response) => {
      try {
        const data = decodeJwtPayload(response.credential);
        saveUser({
          name: data.given_name || data.name,
          email: data.email,
          picture: data.picture,
        });
        closeModal("authModal");
        showToast(`Hola, ${data.given_name || data.email}`);
      } catch {
        showToast("No se pudo iniciar sesión con Google");
      }
    },
  });
  window.google.accounts.id.renderButton(container, {
    theme: "outline",
    size: "large",
    shape: "pill",
    text: "continue_with",
    locale: "es",
  });
}

function loadPlans() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn("No se pudo leer localStorage:", e);
  }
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

function showToast(msg, ms = 2800) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidden = true;
  }, ms);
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
  return {
    id: "item-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
    sourceType,
    title: isUrl ? "Enlace guardado" : trimmed,
    category: isUrl ? "Enlace" : "Lugar",
    note: isUrl ? trimmed : "Agregado manualmente al itinerario.",
    originalUrl: isUrl ? trimmed : "",
    mapsUrl:
      sourceType === "maps" && isUrl
        ? trimmed
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${trimmed} ${planTitle}`)}`,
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

function moveItemToDay(plan, itemId, targetDayRaw) {
  const item = plan.items.find((x) => x.id === itemId);
  if (!item) return;
  const nextDay = targetDayRaw === "" || targetDayRaw === null ? null : Number(targetDayRaw);
  if (item.day === nextDay) return;
  item.day = nextDay;
  savePlans();
  renderPlan();
  showToast(nextDay ? `Movido al Día ${nextDay}` : "Movido a Ideas sin fecha");
}

function bindDragAndDrop(plan) {
  document.querySelectorAll(".item-card[data-item-id]").forEach((card) => {
    card.addEventListener("dragstart", (e) => {
      draggedItemId = card.dataset.itemId;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", draggedItemId);
    });
    card.addEventListener("dragend", () => {
      draggedItemId = null;
      card.classList.remove("dragging");
      document.querySelectorAll(".drop-zone").forEach((z) => z.classList.remove("drag-over"));
    });
  });

  document.querySelectorAll(".drop-zone").forEach((zone) => {
    zone.addEventListener("dragover", (e) => {
      e.preventDefault();
      zone.classList.add("drag-over");
    });
    zone.addEventListener("dragleave", () => {
      zone.classList.remove("drag-over");
    });
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      zone.classList.remove("drag-over");
      const id = draggedItemId || e.dataTransfer.getData("text/plain");
      if (!id) return;
      moveItemToDay(plan, id, zone.dataset.dropDay);
    });
  });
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

  const captureSelect = $("captureDaySelect");
  const prevCaptureVal = captureSelect.value;
  captureSelect.innerHTML =
    `<option value="">Guardar en Ideas sin fecha</option>` +
    Array.from({ length: plan.daysCount }, (_, i) => {
      const dayNum = i + 1;
      return `<option value="${dayNum}">Día ${dayNum} · ${formatDate(plan.startDate, i)}</option>`;
    }).join("");
  captureSelect.value = prevCaptureVal;

  const inboxItems = plan.items.filter((it) => it.day === null);
  $("inboxCount").textContent = inboxItems.length;
  $("inboxWrap").hidden = false;
  $("inboxGrid").innerHTML = inboxItems.length
    ? inboxItems.map((it) => renderItemCard(it, plan)).join("")
    : `<div class="day-empty">Sin ideas sueltas. Arrastrá una tarjeta acá si querés quitarla de un día.</div>`;

  const daysHtml = Array.from({ length: plan.daysCount }, (_, i) => {
    const dayNum = i + 1;
    const dayItems = plan.items
      .filter((it) => it.day === dayNum)
      .sort((a, b) => (a.time || "23:59").localeCompare(b.time || "23:59"));

    return `
      <div class="day-block drop-zone" data-drop-day="${dayNum}">
        <div class="day-head">
          <span class="day-title">Día ${dayNum}</span>
          <span class="day-date">${formatDate(plan.startDate, i)}</span>
        </div>
        <div class="day-items">
          ${
            dayItems.length
              ? dayItems.map((it) => renderItemCard(it, plan)).join("")
              : `<div class="day-empty">Arrastrá una tarjeta hasta acá para sumarla al Día ${dayNum}.</div>`
          }
        </div>
      </div>
    `;
  }).join("");

  $("timelineDays").innerHTML = daysHtml;

  document.querySelectorAll("[data-move-item]").forEach((sel) => {
    sel.addEventListener("change", () => {
      moveItemToDay(plan, sel.dataset.moveItem, sel.value);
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

  bindDragAndDrop(plan);
}

function renderItemCard(it, plan) {
  const dayOptions =
    `<option value="" ${it.day === null ? "selected" : ""}>Sin fecha</option>` +
    Array.from({ length: plan.daysCount }, (_, i) => {
      const d = i + 1;
      return `<option value="${d}" ${it.day === d ? "selected" : ""}>Día ${d}</option>`;
    }).join("");

  return `
    <article class="item-card" draggable="true" data-item-id="${escapeHtml(it.id)}">
      <div class="item-top">
        <div class="item-badges">
          <span class="drag-handle" title="Arrastrar para mover">⋮⋮</span>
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

$("googleLoginBtn").addEventListener("click", openGoogleAuthModal);
$("logoutBtn").addEventListener("click", () => {
  saveUser(null);
  showToast("Sesión cerrada");
});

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

  const members = [currentUser?.email || "Vos"];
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

$("goHomeBtn").addEventListener("click", renderHome);
$("backToPlansBtn").addEventListener("click", renderHome);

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

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }

    const itemData = await res.json();
    plan.items.push({
      id: "item-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      sourceType: itemData.sourceType || detectSource(val),
      title: itemData.title || val,
      category: itemData.category || "Lugar",
      note: itemData.note || "Agregado al itinerario.",
      originalUrl: itemData.originalUrl || "",
      mapsUrl: itemData.mapsUrl,
      day: dayVal ? Number(dayVal) : null,
      time: itemData.time || "10:00",
    });

    savePlans();
    $("linkInput").value = "";
    renderPlan();
    showToast(dayVal ? `Agregado al Día ${dayVal}` : "Agregado a Ideas sin fecha");
  } catch (err) {
    plan.items.push(buildSimulatedAiItem(val, plan.title, dayVal));
    savePlans();
    $("linkInput").value = "";
    renderPlan();
    showToast(`Modo local: ${err.message || "sin conexión a IA"}`, 5000);
  } finally {
    btn.disabled = false;
    btn.textContent = prevText;
  }
});

$("addDayBtn").addEventListener("click", () => {
  const plan = getActivePlan();
  if (!plan) return;
  plan.daysCount += 1;
  savePlans();
  renderPlan();
  showToast(`Día ${plan.daysCount} agregado`);
});

$("deletePlanBtn").addEventListener("click", () => {
  const plan = getActivePlan();
  if (!plan) return;
  plans = plans.filter((p) => p.id !== plan.id);
  savePlans();
  renderHome();
  showToast("Plan eliminado");
});

function renderMembersList(plan) {
  $("membersList").innerHTML = (plan.members || [])
    .map((m) => `<span class="member-pill">${escapeHtml(m)}</span>`)
    .join("");
}

function openInviteModal() {
  const plan = getActivePlan();
  if (!plan) return;
  renderMembersList(plan);
  $("inviteLinkInput").value = `${location.origin}${location.pathname}?invite=${plan.inviteCode}`;
  openModal("inviteModal");
}

$("inviteBtn").addEventListener("click", openInviteModal);
$("inviteHeaderBtn").addEventListener("click", openInviteModal);

$("inviteEmailForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const plan = getActivePlan();
  if (!plan) return;
  const email = $("inviteEmailInput").value.trim().toLowerCase();
  if (!email) return;
  if (!plan.members.includes(email)) {
    plan.members.push(email);
    savePlans();
    renderMembersList(plan);
    renderPlan();
    showToast(`Invitado ${email}`);
  } else {
    showToast("Ese correo ya está en el plan");
  }
  $("inviteEmailInput").value = "";
});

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

renderUserHeader();
renderHome();