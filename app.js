// ===================== STATE =====================
// Default depends on where THIS page is running: if you're testing locally,
// default to your local backend; if deployed, default to the deployed backend.
// Still fully overridable via the input field below, and saved in localStorage.
const DEFAULT_API_BASE =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:4000"
    : "https://third-semester-exam-eventful.onrender.com";

let API_BASE = localStorage.getItem("eventful_api_base") || DEFAULT_API_BASE;
let token = localStorage.getItem("eventful_token") || null;
let currentUser = JSON.parse(localStorage.getItem("eventful_user") || "null");

document.getElementById("apiBaseInput").value = API_BASE;

document.getElementById("apiBaseSaveBtn").addEventListener("click", () => {
  API_BASE = document.getElementById("apiBaseInput").value.trim();
  localStorage.setItem("eventful_api_base", API_BASE);
  alert("API base URL updated to " + API_BASE);
});

document.getElementById("apiBaseResetBtn").addEventListener("click", () => {
  localStorage.removeItem("eventful_api_base");
  API_BASE = DEFAULT_API_BASE;
  document.getElementById("apiBaseInput").value = API_BASE;
  alert("API base URL reset to default: " + API_BASE);
});

// ===================== HELPERS =====================
async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth && token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.message || `Request failed (${res.status})`);
  }
  return data;
}

function showMessage(elId, text, type = "success") {
  const el = document.getElementById(elId);
  el.textContent = text;
  el.className = `message ${type}`;
}

function formatDate(iso) {
  return new Date(iso).toLocaleString();
}

function switchTab(container, tabId) {
  container.querySelectorAll(".tabBtn").forEach((b) => b.classList.remove("active"));
  container.querySelectorAll(".tabPane").forEach((p) => p.classList.remove("active"));
  container.querySelector(`[data-tab="${tabId}"]`).classList.add("active");
  document.getElementById(tabId).classList.add("active");
}

document.querySelectorAll(".tabs").forEach((tabsEl) => {
  tabsEl.addEventListener("click", (e) => {
    if (!e.target.classList.contains("tabBtn")) return;
    switchTab(tabsEl, e.target.dataset.tab);
    // lazy-load data when a tab is opened
    const tab = e.target.dataset.tab;
    if (tab === "myTicketsTab") loadMyTickets();
    if (tab === "myRemindersTab") loadMyReminders();
    if (tab === "myEventsTab") loadMyEvents();
    if (tab === "scanTab") loadScanEventOptions();
    if (tab === "analyticsTab") { loadGlobalStats(); loadAnalyticsEventOptions(); }
    if (tab === "paymentsTab") loadPayments();
  });
});

// ===================== AUTH =====================
function renderAuthState() {
  const authSection = document.getElementById("authSection");
  const eventeeSection = document.getElementById("eventeeSection");
  const creatorSection = document.getElementById("creatorSection");
  const userInfo = document.getElementById("userInfo");

  if (!token || !currentUser) {
    authSection.classList.remove("hidden");
    eventeeSection.classList.add("hidden");
    creatorSection.classList.add("hidden");
    userInfo.classList.add("hidden");
    return;
  }

  authSection.classList.add("hidden");
  userInfo.classList.remove("hidden");
  document.getElementById("userLabel").textContent = `${currentUser.name} (${currentUser.role})`;

  if (currentUser.role === "EVENTEE") {
    eventeeSection.classList.remove("hidden");
    creatorSection.classList.add("hidden");
    loadEvents();
  } else {
    creatorSection.classList.remove("hidden");
    eventeeSection.classList.add("hidden");
    loadMyEvents();
  }
}

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      auth: false,
      body: { email: form.get("email"), password: form.get("password") },
    });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem("eventful_token", token);
    localStorage.setItem("eventful_user", JSON.stringify(currentUser));
    showMessage("authMessage", "Logged in!", "success");
    renderAuthState();
  } catch (err) {
    showMessage("authMessage", err.message, "error");
  }
});

document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const data = await api("/api/auth/register", {
      method: "POST",
      auth: false,
      body: {
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        role: form.get("role"),
      },
    });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem("eventful_token", token);
    localStorage.setItem("eventful_user", JSON.stringify(currentUser));
    showMessage("authMessage", "Registered and logged in!", "success");
    renderAuthState();
  } catch (err) {
    showMessage("authMessage", err.message, "error");
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  token = null;
  currentUser = null;
  localStorage.removeItem("eventful_token");
  localStorage.removeItem("eventful_user");
  renderAuthState();
});

// ===================== EVENTEE: BROWSE EVENTS =====================
async function loadEvents() {
  const container = document.getElementById("eventsList");
  container.innerHTML = "Loading...";
  try {
    const data = await api("/api/events", { auth: false });
    container.innerHTML = "";
    data.items.forEach((event) => container.appendChild(renderEventCard(event)));
  } catch (err) {
    container.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}

function renderEventCard(event) {
  const div = document.createElement("div");
  div.className = "card";
  div.innerHTML = `
    <h3>${event.title}</h3>
    <p>${event.description}</p>
    <p>📍 ${event.location}</p>
    <p>🗓 ${formatDate(event.date)}</p>
    <p>💰 ${event.price > 0 ? "NGN " + event.price : "Free"}</p>
    <button class="viewEventBtn">View / Buy ticket</button>
  `;
  div.querySelector(".viewEventBtn").addEventListener("click", () => openEventModal(event.id));
  return div;
}

async function openEventModal(eventId) {
  const modal = document.getElementById("eventModal");
  const body = document.getElementById("eventModalBody");
  body.innerHTML = "Loading...";
  modal.classList.remove("hidden");

  try {
    const event = await api(`/api/events/${eventId}`, { auth: false });
    const shareLinks = await api(`/api/events/${eventId}/share`, { auth: false });

    body.innerHTML = `
      <h2>${event.title}</h2>
      <p>${event.description}</p>
      <p>📍 ${event.location} &nbsp; 🗓 ${formatDate(event.date)}</p>
      <p>💰 ${event.price > 0 ? "NGN " + event.price : "Free"}</p>

      <div class="shareLinks">
        <strong>Share:</strong><br/>
        <a href="${shareLinks.twitter}" target="_blank">Twitter</a>
        <a href="${shareLinks.facebook}" target="_blank">Facebook</a>
        <a href="${shareLinks.whatsapp}" target="_blank">WhatsApp</a>
        <a href="${shareLinks.linkedin}" target="_blank">LinkedIn</a>
        <a href="${shareLinks.telegram}" target="_blank">Telegram</a>
      </div>

      <hr/>
      <button id="buyTicketBtn">Buy ticket (Paystack)</button>
      <p id="buyMessage" class="message"></p>

      <hr/>
      <h4>Set a personal reminder</h4>
      <select id="reminderSelect">
        <option value="15">15 minutes before</option>
        <option value="60">1 hour before</option>
        <option value="1440">1 day before</option>
        <option value="10080">1 week before</option>
      </select>
      <button id="setReminderBtn">Set reminder</button>
      <p id="reminderMessage" class="message"></p>
    `;

    document.getElementById("buyTicketBtn").addEventListener("click", async () => {
      try {
        const result = await api("/api/payments/initialize", {
          method: "POST",
          body: { eventId: event.id },
        });
        showMessage("buyMessage", "Redirecting to Paystack checkout...", "success");
        window.open(result.authorizationUrl, "_blank");
      } catch (err) {
        showMessage("buyMessage", err.message, "error");
      }
    });

    document.getElementById("setReminderBtn").addEventListener("click", async () => {
      const minutes = Number(document.getElementById("reminderSelect").value);
      try {
        await api("/api/notifications/reminders", {
          method: "POST",
          body: { eventId: event.id, minutesBeforeEvent: minutes },
        });
        showMessage("reminderMessage", "Reminder set!", "success");
      } catch (err) {
        showMessage("reminderMessage", err.message, "error");
      }
    });
  } catch (err) {
    body.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}

document.getElementById("closeModalBtn").addEventListener("click", () => {
  document.getElementById("eventModal").classList.add("hidden");
});

// ===================== EVENTEE: MY TICKETS =====================
async function loadMyTickets() {
  const container = document.getElementById("ticketsList");
  container.innerHTML = "Loading...";
  try {
    const tickets = await api("/api/tickets/mine");
    container.innerHTML = "";
    if (!tickets.length) container.innerHTML = "<p>No tickets yet.</p>";
    tickets.forEach((ticket) => {
      const div = document.createElement("div");
      div.className = "card";
      div.innerHTML = `
        <h3>${ticket.event.title}</h3>
        <p>🗓 ${formatDate(ticket.event.date)}</p>
        <span class="badge ${ticket.status}">${ticket.status}</span>
        ${ticket.qrCodeImage ? `
          <img class="qrImage" src="${ticket.qrCodeImage}" alt="QR code" />
          <button class="copyQrBtn" data-qr="${encodeURIComponent(ticket.qrCodeData)}">Copy QR data (to hand to the event scanner)</button>
        ` : ""}
      `;
      if (ticket.qrCodeImage) {
        div.querySelector(".copyQrBtn").addEventListener("click", (e) => {
          const qrData = decodeURIComponent(e.target.dataset.qr);
          navigator.clipboard.writeText(qrData);
          e.target.textContent = "Copied!";
          setTimeout(() => (e.target.textContent = "Copy QR data (to hand to the event scanner)"), 1500);
        });
      }
      container.appendChild(div);
    });
  } catch (err) {
    container.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}
document.getElementById("refreshTicketsBtn").addEventListener("click", loadMyTickets);

// ===================== EVENTEE: MY REMINDERS =====================
async function loadMyReminders() {
  const container = document.getElementById("remindersList");
  container.innerHTML = "Loading...";
  try {
    const reminders = await api("/api/notifications/reminders");
    container.innerHTML = "";
    if (!reminders.length) container.innerHTML = "<p>No reminders set.</p>";
    reminders.forEach((r) => {
      const div = document.createElement("div");
      div.className = "card";
      div.innerHTML = `
        <h3>${r.event.title}</h3>
        <p>🗓 ${formatDate(r.event.date)}</p>
        <p>⏰ ${r.minutesBeforeEvent} minutes before</p>
        <span class="badge ${r.sent ? "SCANNED" : "PENDING"}">${r.sent ? "Sent" : "Scheduled"}</span><br/>
        <button class="deleteReminderBtn">Cancel</button>
      `;
      div.querySelector(".deleteReminderBtn").addEventListener("click", async () => {
        await api(`/api/notifications/reminders/${r.id}`, { method: "DELETE" });
        loadMyReminders();
      });
      container.appendChild(div);
    });
  } catch (err) {
    container.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}
document.getElementById("refreshRemindersBtn").addEventListener("click", loadMyReminders);

// ===================== CREATOR: MY EVENTS =====================
async function loadMyEvents() {
  const container = document.getElementById("myEventsList");
  container.innerHTML = "Loading...";
  try {
    const events = await api("/api/events/mine");
    container.innerHTML = "";
    if (!events.length) container.innerHTML = "<p>You haven't created any events yet.</p>";
    events.forEach((event) => {
      const div = document.createElement("div");
      div.className = "card";
      div.innerHTML = `
        <h3>${event.title}</h3>
        <p>🗓 ${formatDate(event.date)}</p>
        <p>💰 ${event.price > 0 ? "NGN " + event.price : "Free"}</p>
        <button class="viewAttendeesBtn">View attendees</button>
      `;
      div.querySelector(".viewAttendeesBtn").addEventListener("click", () => viewAttendees(event.id, event.title));
      container.appendChild(div);
    });
  } catch (err) {
    container.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}

async function viewAttendees(eventId, title) {
  const modal = document.getElementById("eventModal");
  const body = document.getElementById("eventModalBody");
  body.innerHTML = "Loading...";
  modal.classList.remove("hidden");
  try {
    const attendees = await api(`/api/tickets/event/${eventId}/attendees`);
    body.innerHTML = `<h2>Attendees: ${title}</h2>`;
    if (!attendees.length) body.innerHTML += "<p>No one has applied yet.</p>";
    attendees.forEach((t) => {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <p><strong>${t.user.name}</strong> (${t.user.email})</p>
        <span class="badge ${t.status}">${t.status}</span>
        ${t.status === "PAID" ? `<br/><button class="verifyNowBtn">✅ Verify / check in</button>` : ""}
        ${t.status === "SCANNED" ? `<p style="font-size:12px;color:var(--muted)">Checked in at ${formatDate(t.scannedAt)}</p>` : ""}
        <p class="message verifyMsg"></p>
      `;
      if (t.status === "PAID") {
        card.querySelector(".verifyNowBtn").addEventListener("click", async (e) => {
          try {
            await api(`/api/tickets/event/${eventId}/scan`, {
              method: "POST",
              body: { qrCodeData: t.qrCodeData },
            });
            e.target.replaceWith("Checked in!");
          } catch (err) {
            const msg = card.querySelector(".verifyMsg");
            msg.textContent = err.message;
            msg.className = "message verifyMsg error";
          }
        });
      }
      body.appendChild(card);
    });
  } catch (err) {
    body.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}

// ===================== CREATOR: CREATE EVENT =====================
document.getElementById("createEventForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const reminder = form.get("defaultReminderMinutesBefore");

  try {
    await api("/api/events", {
      method: "POST",
      body: {
        title: form.get("title"),
        description: form.get("description"),
        location: form.get("location"),
        date: new Date(form.get("date")).toISOString(),
        price: Number(form.get("price")),
        capacity: form.get("capacity") ? Number(form.get("capacity")) : undefined,
        defaultReminderMinutesBefore: reminder ? Number(reminder) : undefined,
      },
    });
    showMessage("createEventMessage", "Event created!", "success");
    e.target.reset();
    loadMyEvents();
  } catch (err) {
    showMessage("createEventMessage", err.message, "error");
  }
});

// ===================== CREATOR: SCAN TICKET =====================
async function loadScanEventOptions() {
  const select = document.getElementById("scanEventSelect");
  try {
    const events = await api("/api/events/mine");
    select.innerHTML = events.map((e) => `<option value="${e.id}">${e.title}</option>`).join("");
  } catch (err) {
    select.innerHTML = `<option>${err.message}</option>`;
  }
}

document.getElementById("scanForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const result = await api(`/api/tickets/event/${form.get("eventId")}/scan`, {
      method: "POST",
      body: { qrCodeData: form.get("qrCodeData") },
    });
    showMessage("scanMessage", `✅ ${result.message} - ${result.ticket.status}`, "success");
  } catch (err) {
    showMessage("scanMessage", err.message, "error");
  }
});

// ===================== CREATOR: ANALYTICS =====================
function renderStats(container, stats) {
  container.innerHTML = "";
  Object.entries(stats).forEach(([key, value]) => {
    if (key === "eventId") return;
    const box = document.createElement("div");
    box.className = "statBox";
    const displayValue = typeof value === "number" && key.toLowerCase().includes("rate")
      ? `${Math.round(value * 100)}%`
      : value;
    box.innerHTML = `<div class="value">${displayValue}</div><div class="label">${key}</div>`;
    container.appendChild(box);
  });
}

async function loadGlobalStats() {
  const container = document.getElementById("globalStats");
  container.innerHTML = "Loading...";
  try {
    const stats = await api("/api/analytics/global");
    renderStats(container, stats);
  } catch (err) {
    container.innerHTML = `<p class="message error">${err.message}</p>`;
  }
}
document.getElementById("refreshAnalyticsBtn").addEventListener("click", loadGlobalStats);

async function loadAnalyticsEventOptions() {
  const select = document.getElementById("analyticsEventSelect");
  try {
    const events = await api("/api/events/mine");
    select.innerHTML = events.map((e) => `<option value="${e.id}">${e.title}</option>`).join("");
  } catch (err) {
    select.innerHTML = `<option>${err.message}</option>`;
  }
}

document.getElementById("loadEventStatsBtn").addEventListener("click", async () => {
  const eventId = document.getElementById("analyticsEventSelect").value;
  const container = document.getElementById("eventStats");
  container.innerHTML = "Loading...";
  try {
    const stats = await api(`/api/analytics/event/${eventId}`);
    renderStats(container, stats);
  } catch (err) {
    container.innerHTML = `<p class="message error">${err.message}</p>`;
  }
});

// ===================== CREATOR: PAYMENTS =====================
async function loadPayments() {
  const tbody = document.querySelector("#paymentsTable tbody");
  tbody.innerHTML = `<tr><td colspan="6">Loading...</td></tr>`;
  try {
    const payments = await api("/api/payments/mine");
    tbody.innerHTML = "";
    if (!payments.length) tbody.innerHTML = `<tr><td colspan="6">No payments yet.</td></tr>`;
    payments.forEach((p) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${p.ticket.event.title}</td>
        <td>${p.ticket.user.name}</td>
        <td>${p.currency} ${p.amount}</td>
        <td><span class="badge ${p.status}">${p.status}</span></td>
        <td>${p.paystackRef}</td>
        <td>${p.paidAt ? formatDate(p.paidAt) : "-"}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="message error">${err.message}</td></tr>`;
  }
}
document.getElementById("refreshPaymentsBtn").addEventListener("click", loadPayments);

// ===================== INIT =====================
renderAuthState();