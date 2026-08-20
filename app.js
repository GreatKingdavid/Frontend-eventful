// ============================================================
// EVENTFUL FRONTEND
// Production-oriented frontend client
// ============================================================

// ============================================================
// CONFIGURATION
// ============================================================

const LOCAL_API_BASE = "http://localhost:4000";
const PRODUCTION_API_BASE =
  "https://third-semester-exam-eventful.onrender.com";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const DEFAULT_API_BASE = isLocalhost
  ? LOCAL_API_BASE
  : PRODUCTION_API_BASE;

const API_TIMEOUT_MS = 45000;

const STORAGE_KEYS = {
  API_BASE: "eventful_api_base",
  TOKEN: "eventful_token",
  USER: "eventful_user",
};

// ============================================================
// STATE
// ============================================================

function normalizeApiBase(value) {
  if (!value) return DEFAULT_API_BASE;

  const trimmed = value.trim().replace(/\/+$/, "");

  try {
    const url = new URL(trimmed);

    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("API URL must use HTTP or HTTPS.");
    }

    return url.toString().replace(/\/+$/, "");
  } catch {
    return DEFAULT_API_BASE;
  }
}

let API_BASE = normalizeApiBase(
  localStorage.getItem(STORAGE_KEYS.API_BASE)
);

let token = localStorage.getItem(STORAGE_KEYS.TOKEN);

function loadStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);

    if (!raw) return null;

    return JSON.parse(raw);
  } catch {
    localStorage.removeItem(STORAGE_KEYS.USER);
    return null;
  }
}

let currentUser = loadStoredUser();

// ============================================================
// DOM HELPERS
// ============================================================

function getElement(id) {
  const element = document.getElementById(id);

  if (!element) {
    console.warn(`Element #${id} was not found.`);
  }

  return element;
}

function setText(element, value) {
  if (!element) return;

  element.textContent =
    value === null || value === undefined ? "" : String(value);
}

function clearElement(element) {
  if (!element) return;

  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

function createElement(tag, {
  className,
  text,
  attributes = {},
} = {}) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  Object.entries(attributes).forEach(([name, value]) => {
    if (value !== null && value !== undefined) {
      element.setAttribute(name, String(value));
    }
  });

  return element;
}

function showMessage(elementId, text, type = "success") {
  const element = getElement(elementId);

  if (!element) return;

  element.textContent = text;
  element.className = `message ${type}`;
}

function showLoading(element, text = "Loading...") {
  if (!element) return;

  clearElement(element);

  element.appendChild(
    createElement("p", {
      className: "loading",
      text,
    })
  );
}

function showError(element, error) {
  if (!element) return;

  clearElement(element);

  element.appendChild(
    createElement("p", {
      className: "message error",
      text: getErrorMessage(error),
    })
  );
}

function getErrorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong.";
}

// ============================================================
// STORAGE
// ============================================================

function saveAuth(tokenValue, user) {
  token = tokenValue;
  currentUser = user;

  if (tokenValue) {
    localStorage.setItem(STORAGE_KEYS.TOKEN, tokenValue);
  }

  if (user) {
    localStorage.setItem(
      STORAGE_KEYS.USER,
      JSON.stringify(user)
    );
  }
}

function clearAuth() {
  token = null;
  currentUser = null;

  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER);
}

function logout() {
  clearAuth();
  renderAuthState();
}

// ============================================================
// API BASE CONFIGURATION
// ============================================================

const apiBaseInput = getElement("apiBaseInput");
const apiBaseSaveBtn = getElement("apiBaseSaveBtn");
const apiBaseResetBtn = getElement("apiBaseResetBtn");

if (apiBaseInput) {
  apiBaseInput.value = API_BASE;
}

apiBaseSaveBtn?.addEventListener("click", () => {
  const value = apiBaseInput?.value?.trim();

  if (!value) {
    alert("API base URL cannot be empty.");
    return;
  }

  try {
    const url = new URL(value);

    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error();
    }

    API_BASE = normalizeApiBase(value);

    localStorage.setItem(
      STORAGE_KEYS.API_BASE,
      API_BASE
    );

    if (apiBaseInput) {
      apiBaseInput.value = API_BASE;
    }

    alert(`API base URL updated to ${API_BASE}`);
  } catch {
    alert("Please enter a valid HTTP or HTTPS URL.");
  }
});

apiBaseResetBtn?.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEYS.API_BASE);

  API_BASE = DEFAULT_API_BASE;

  if (apiBaseInput) {
    apiBaseInput.value = API_BASE;
  }

  alert(`API base URL reset to ${API_BASE}`);
});

// ============================================================
// API CLIENT
// ============================================================

async function api(
  path,
  {
    method = "GET",
    body,
    auth = true,
    timeout = API_TIMEOUT_MS,
  } = {}
) {
  const controller = new AbortController();

  const timeoutId = setTimeout(
    () => controller.abort(),
    timeout
  );

  const headers = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined
        ? JSON.stringify(body)
        : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "The request timed out. Please try again."
      );
    }

    throw new Error(
      "Unable to connect to the server. Please check your connection."
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const contentType =
    response.headers.get("content-type") || "";

  let data = null;

  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    try {
      const text = await response.text();

      data = text ? { message: text } : null;
    } catch {
      data = null;
    }
  }

  // Authentication expired/invalid.
  if (response.status === 401) {
    clearAuth();
    renderAuthState();

    throw new Error(
      data?.message ||
      "Your session has expired. Please log in again."
    );
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.error ||
      `Request failed (${response.status})`
    );
  }

  return data;
}

// ============================================================
// GENERAL HELPERS
// ============================================================

function formatDate(value) {
  if (!value) return "Unknown date";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return date.toLocaleString();
}

function formatMoney(value, currency = "NGN") {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return `${currency} 0`;
  }

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
  }).format(amount);
}

function createBadge(text) {
  return createElement("span", {
    className: `badge ${String(text || "").toUpperCase()}`,
    text: text || "",
  });
}

function isValidExternalUrl(value) {
  try {
    const url = new URL(value);

    return ["http:", "https:"].includes(url.protocol);
  } catch {
    return false;
  }
}

function createExternalLink(text, url) {
  if (!isValidExternalUrl(url)) {
    return null;
  }

  return createElement("a", {
    text,
    attributes: {
      href: url,
      target: "_blank",
      rel: "noopener noreferrer",
    },
  });
}

function setButtonLoading(button, loading, loadingText = "Loading...") {
  if (!button) return;

  if (loading) {
    button.dataset.originalText =
      button.textContent;

    button.disabled = true;
    button.textContent = loadingText;
  } else {
    button.disabled = false;

    if (button.dataset.originalText) {
      button.textContent =
        button.dataset.originalText;

      delete button.dataset.originalText;
    }
  }
}

// ============================================================
// TABS
// ============================================================

function switchTab(container, tabId) {
  if (!container) return;

  container
    .querySelectorAll(".tabBtn")
    .forEach((button) => {
      button.classList.remove("active");
    });

  container
    .querySelectorAll(".tabPane")
    .forEach((pane) => {
      pane.classList.remove("active");
    });

  const button =
    container.querySelector(`[data-tab="${tabId}"]`);

  const pane =
    document.getElementById(tabId);

  button?.classList.add("active");
  pane?.classList.add("active");
}

document.querySelectorAll(".tabs").forEach((tabsElement) => {
  tabsElement.addEventListener("click", (event) => {
    const button = event.target.closest(".tabBtn");

    if (!button || !tabsElement.contains(button)) {
      return;
    }

    const tab = button.dataset.tab;

    switchTab(tabsElement, tab);

    switch (tab) {
      case "myTicketsTab":
        loadMyTickets();
        break;

      case "myRemindersTab":
        loadMyReminders();
        break;

      case "myEventsTab":
        loadMyEvents();
        break;

      case "scanTab":
        loadScanEventOptions();
        break;

      case "analyticsTab":
        loadGlobalStats();
        loadAnalyticsEventOptions();
        break;

      case "paymentsTab":
        loadPayments();
        break;
    }
  });
});

// ============================================================
// AUTH
// ============================================================

function renderAuthState() {
  const authSection = getElement("authSection");
  const eventeeSection = getElement("eventeeSection");
  const creatorSection = getElement("creatorSection");
  const userInfo = getElement("userInfo");

  if (!token || !currentUser) {
    authSection?.classList.remove("hidden");
    eventeeSection?.classList.add("hidden");
    creatorSection?.classList.add("hidden");
    userInfo?.classList.add("hidden");

    return;
  }

  authSection?.classList.add("hidden");
  userInfo?.classList.remove("hidden");

  setText(
    getElement("userLabel"),
    `${currentUser.name} (${currentUser.role})`
  );

  switch (currentUser.role) {
    case "EVENTEE":
      eventeeSection?.classList.remove("hidden");
      creatorSection?.classList.add("hidden");
      loadEvents();
      break;

    case "CREATOR":
      creatorSection?.classList.remove("hidden");
      eventeeSection?.classList.add("hidden");
      loadMyEvents();
      break;

    default:
      console.error(
        "Unsupported user role:",
        currentUser.role
      );

      clearAuth();
      authSection?.classList.remove("hidden");
      eventeeSection?.classList.add("hidden");
      creatorSection?.classList.add("hidden");
      userInfo?.classList.add("hidden");
  }
}

getElement("loginForm")?.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    const form = new FormData(event.target);
    const submitButton =
      event.target.querySelector("button[type='submit']");

    setButtonLoading(
      submitButton,
      true,
      "Logging in..."
    );

    try {
      const data = await api("/api/auth/login", {
        method: "POST",
        auth: false,
        body: {
          email: String(form.get("email") || "").trim(),
          password: String(form.get("password") || ""),
        },
      });

      if (!data?.token || !data?.user) {
        throw new Error(
          "Invalid login response from server."
        );
      }

      saveAuth(data.token, data.user);

      showMessage(
        "authMessage",
        "Logged in successfully.",
        "success"
      );

      event.target.reset();

      renderAuthState();
    } catch (error) {
      showMessage(
        "authMessage",
        getErrorMessage(error),
        "error"
      );
    } finally {
      setButtonLoading(submitButton, false);
    }
  }
);

getElement("registerForm")?.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    const form = new FormData(event.target);
    const submitButton =
      event.target.querySelector("button[type='submit']");

    setButtonLoading(
      submitButton,
      true,
      "Creating account..."
    );

    try {
      const data = await api("/api/auth/register", {
        method: "POST",
        auth: false,
        body: {
          name: String(form.get("name") || "").trim(),
          email: String(form.get("email") || "")
            .trim()
            .toLowerCase(),
          password: String(form.get("password") || ""),
          role: form.get("role"),
        },
      });

      if (!data?.token || !data?.user) {
        throw new Error(
          "Invalid registration response from server."
        );
      }

      saveAuth(data.token, data.user);

      showMessage(
        "authMessage",
        "Registered and logged in successfully.",
        "success"
      );

      event.target.reset();

      renderAuthState();
    } catch (error) {
      showMessage(
        "authMessage",
        getErrorMessage(error),
        "error"
      );
    } finally {
      setButtonLoading(submitButton, false);
    }
  }
);

getElement("logoutBtn")?.addEventListener(
  "click",
  logout
);

// ============================================================
// EVENTEE — BROWSE EVENTS
// ============================================================

async function loadEvents() {
  const container = getElement("eventsList");

  if (!container) return;

  showLoading(container);

  try {
    const data = await api(
      "/api/events",
      { auth: false }
    );

    clearElement(container);

    const events = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
        ? data.items
        : [];

    if (!events.length) {
      container.appendChild(
        createElement("p", {
          text: "No events available.",
        })
      );

      return;
    }

    events.forEach((event) => {
      container.appendChild(
        renderEventCard(event)
      );
    });
  } catch (error) {
    showError(container, error);
  }
}

function renderEventCard(event) {
  const card = createElement("div", {
    className: "card",
  });

  const title = createElement("h3", {
    text: event.title,
  });

  const description = createElement("p", {
    text: event.description,
  });

  const location = createElement("p", {
    text: `📍 ${event.location}`,
  });

  const date = createElement("p", {
    text: `🗓 ${formatDate(event.date)}`,
  });

  const price = createElement("p", {
    text:
      Number(event.price) > 0
        ? `💰 ${formatMoney(event.price)}`
        : "💰 Free",
  });

  const button = createElement("button", {
    text: "View / Buy ticket",
    attributes: {
      type: "button",
    },
  });

  button.addEventListener("click", () => {
    openEventModal(event.id);
  });

  card.append(
    title,
    description,
    location,
    date,
    price,
    button
  );

  return card;
}

// ============================================================
// EVENT DETAILS / PAYMENT / REMINDER
// ============================================================

async function openEventModal(eventId) {
  const modal = getElement("eventModal");
  const body = getElement("eventModalBody");

  if (!modal || !body) return;

  clearElement(body);

  body.appendChild(
    createElement("p", {
      text: "Loading event...",
    })
  );

  modal.classList.remove("hidden");

  try {
    const [event, shareLinks] = await Promise.all([
      api(`/api/events/${eventId}`, {
        auth: false,
      }),

      api(`/api/events/${eventId}/share`, {
        auth: false,
      }),
    ]);

    clearElement(body);

    const title = createElement("h2", {
      text: event.title,
    });

    const description = createElement("p", {
      text: event.description,
    });

    const meta = createElement("p", {
      text:
        `📍 ${event.location}   ` +
        `🗓 ${formatDate(event.date)}`,
    });

    const price = createElement("p", {
      text:
        Number(event.price) > 0
          ? `💰 ${formatMoney(event.price)}`
          : "💰 Free",
    });

    // Share section
    const shareSection = createElement("div", {
      className: "shareLinks",
    });

    shareSection.appendChild(
      createElement("strong", {
        text: "Share:",
      })
    );

    shareSection.appendChild(
      document.createElement("br")
    );

    const shareProviders = [
      ["Twitter", shareLinks?.twitter],
      ["Facebook", shareLinks?.facebook],
      ["WhatsApp", shareLinks?.whatsapp],
      ["LinkedIn", shareLinks?.linkedin],
      ["Telegram", shareLinks?.telegram],
    ];

    shareProviders.forEach(([name, url]) => {
      const link = createExternalLink(name, url);

      if (link) {
        shareSection.appendChild(link);
      }
    });

    // Payment
    // Payment
const paymentSection = document.createElement("div");

paymentSection.appendChild(
  document.createElement("hr")
);

const isFreeEvent = Number(event.price) <= 0;

const buyButton = createElement("button", {
  text: isFreeEvent
    ? "Get free ticket"
    : "Buy ticket (Paystack)",
  attributes: {
    type: "button",
  },
});

const buyMessage = createElement("p", {
  className: "message",
});

buyMessage.id = "buyMessage";

paymentSection.append(
  buyButton,
  buyMessage
);

buyButton.addEventListener(
  "click",
  async () => {
    let popup = null;

    // Only open Paystack popup for paid events.
    if (!isFreeEvent) {
      popup = window.open(
        "",
        "_blank",
        "noopener,noreferrer"
      );
    }

    setButtonLoading(
      buyButton,
      true,
      isFreeEvent
        ? "Getting ticket..."
        : "Preparing payment..."
    );

    try {
      const result = await api(
        "/api/payments/initialize",
        {
          method: "POST",
          body: {
            eventId: event.id,
          },
        }
      );

      // ================================
      // FREE EVENT
      // ================================
      if (result?.free === true) {
        popup?.close();

        showMessage(
          "buyMessage",
          "Free ticket issued successfully!",
          "success"
        );

        buyButton.textContent = "Ticket Issued";
        buyButton.disabled = true;

        // Show QR code returned by backend.
        if (result.qrCodeImage) {
          const qrContainer =
            document.createElement("div");

          const qrTitle =
            document.createElement("h4");

          qrTitle.textContent =
            "Your Ticket QR Code";

          const qrImage =
            document.createElement("img");

          qrImage.src = result.qrCodeImage;
          qrImage.alt = "Event ticket QR code";

          qrImage.style.maxWidth = "250px";
          qrImage.style.display = "block";
          qrImage.style.margin = "10px auto";

          qrContainer.append(
            qrTitle,
            qrImage
          );

          paymentSection.appendChild(
            qrContainer
          );
        }

        return;
      }

      // ================================
      // PAID EVENT
      // ================================
      if (
        !result?.authorizationUrl ||
        !isValidExternalUrl(
          result.authorizationUrl
        )
      ) {
        popup?.close();

        throw new Error(
          "Invalid payment URL returned by server."
        );
      }

      if (popup) {
        popup.location.href =
          result.authorizationUrl;
      } else {
        window.location.href =
          result.authorizationUrl;
      }

      showMessage(
        "buyMessage",
        "Payment checkout opened.",
        "success"
      );
    } catch (error) {
      popup?.close();

      showMessage(
        "buyMessage",
        getErrorMessage(error),
        "error"
      );
    } finally {
      setButtonLoading(
        buyButton,
        false
      );
    }
  }
);
    // Reminder
    const reminderSection =
      document.createElement("div");

    reminderSection.appendChild(
      document.createElement("hr")
    );

    reminderSection.appendChild(
      createElement("h4", {
        text: "Set a personal reminder",
      })
    );

    const select = document.createElement("select");

    select.id = "reminderSelect";

    [
      [15, "15 minutes before"],
      [60, "1 hour before"],
      [1440, "1 day before"],
      [10080, "1 week before"],
    ].forEach(([value, label]) => {
      select.appendChild(
        createElement("option", {
          text: label,
          attributes: {
            value,
          },
        })
      );
    });

    const reminderButton = createElement(
      "button",
      {
        text: "Set reminder",
        attributes: {
          type: "button",
        },
      }
    );

    const reminderMessage = createElement(
      "p",
      {
        className: "message",
      }
    );

    reminderMessage.id =
      "reminderMessage";

    reminderSection.append(
      select,
      reminderButton,
      reminderMessage
    );

    reminderButton.addEventListener(
      "click",
      async () => {
        const minutes = Number(select.value);

        setButtonLoading(
          reminderButton,
          true,
          "Saving..."
        );

        try {
          await api(
            "/api/notifications/reminders",
            {
              method: "POST",
              body: {
                eventId: event.id,
                minutesBeforeEvent: minutes,
              },
            }
          );

          showMessage(
            "reminderMessage",
            "Reminder set successfully.",
            "success"
          );
        } catch (error) {
          showMessage(
            "reminderMessage",
            getErrorMessage(error),
            "error"
          );
        } finally {
          setButtonLoading(
            reminderButton,
            false
          );
        }
      }
    );

    body.append(
      title,
      description,
      meta,
      price,
      shareSection,
      paymentSection,
      reminderSection
    );
  } catch (error) {
    clearElement(body);

    body.appendChild(
      createElement("p", {
        className: "message error",
        text: getErrorMessage(error),
      })
    );
  }
}

getElement("closeModalBtn")?.addEventListener(
  "click",
  () => {
    getElement("eventModal")
      ?.classList.add("hidden");
  }
);

// ============================================================
// EVENTEE — MY TICKETS
// ============================================================

async function loadMyTickets() {
  const container = getElement("ticketsList");

  if (!container) return;

  showLoading(container);

  try {
    const tickets = await api(
      "/api/tickets/mine"
    );

    clearElement(container);

    if (!Array.isArray(tickets) || !tickets.length) {
      container.appendChild(
        createElement("p", {
          text: "No tickets yet.",
        })
      );

      return;
    }

    tickets.forEach((ticket) => {
      const card = createElement("div", {
        className: "card",
      });

      card.appendChild(
        createElement("h3", {
          text: ticket.event?.title || "Event",
        })
      );

      card.appendChild(
        createElement("p", {
          text:
            `🗓 ${formatDate(ticket.event?.date)}`,
        })
      );

      card.appendChild(
        createBadge(ticket.status)
      );

      if (ticket.qrCodeImage) {
        const image = createElement("img", {
          className: "qrImage",
          attributes: {
            src: ticket.qrCodeImage,
            alt: "Ticket QR code",
            loading: "lazy",
          },
        });

        card.appendChild(image);

        const copyButton = createElement(
          "button",
          {
            text: "Copy QR data",
            attributes: {
              type: "button",
            },
          }
        );

        copyButton.addEventListener(
          "click",
          async () => {
            try {
              await navigator.clipboard.writeText(
                ticket.qrCodeData || ""
              );

              copyButton.textContent =
                "Copied!";

              setTimeout(() => {
                copyButton.textContent =
                  "Copy QR data";
              }, 1500);
            } catch {
              showMessage(
                "ticketsMessage",
                "Unable to copy QR data.",
                "error"
              );
            }
          }
        );

        card.appendChild(copyButton);
      }

      container.appendChild(card);
    });
  } catch (error) {
    showError(container, error);
  }
}

getElement("refreshTicketsBtn")
  ?.addEventListener(
    "click",
    loadMyTickets
  );

// ============================================================
// EVENTEE — REMINDERS
// ============================================================

async function loadMyReminders() {
  const container =
    getElement("remindersList");

  if (!container) return;

  showLoading(container);

  try {
    const reminders = await api(
      "/api/notifications/reminders"
    );

    clearElement(container);

    if (
      !Array.isArray(reminders) ||
      !reminders.length
    ) {
      container.appendChild(
        createElement("p", {
          text: "No reminders set.",
        })
      );

      return;
    }

    reminders.forEach((reminder) => {
      const card = createElement("div", {
        className: "card",
      });

      card.appendChild(
        createElement("h3", {
          text:
            reminder.event?.title ||
            "Event",
        })
      );

      card.appendChild(
        createElement("p", {
          text:
            `🗓 ${formatDate(
              reminder.event?.date
            )}`,
        })
      );

      card.appendChild(
        createElement("p", {
          text:
            `⏰ ${reminder.minutesBeforeEvent} minutes before`,
        })
      );

      card.appendChild(
        createBadge(
          reminder.sent
            ? "Sent"
            : "Scheduled"
        )
      );

      const deleteButton =
        createElement("button", {
          text: "Cancel",
          attributes: {
            type: "button",
          },
        });

      deleteButton.addEventListener(
        "click",
        async () => {
          setButtonLoading(
            deleteButton,
            true,
            "Cancelling..."
          );

          try {
            await api(
              `/api/notifications/reminders/${reminder.id}`,
              {
                method: "DELETE",
              }
            );

            await loadMyReminders();
          } catch (error) {
            alert(
              getErrorMessage(error)
            );

            setButtonLoading(
              deleteButton,
              false
            );
          }
        }
      );

      card.appendChild(deleteButton);

      container.appendChild(card);
    });
  } catch (error) {
    showError(container, error);
  }
}

getElement("refreshRemindersBtn")
  ?.addEventListener(
    "click",
    loadMyReminders
  );

// ============================================================
// CREATOR — MY EVENTS
// ============================================================

async function loadMyEvents() {
  const container =
    getElement("myEventsList");

  if (!container) return;

  showLoading(container);

  try {
    const events = await api(
      "/api/events/mine"
    );

    clearElement(container);

    if (
      !Array.isArray(events) ||
      !events.length
    ) {
      container.appendChild(
        createElement("p", {
          text:
            "You haven't created any events yet.",
        })
      );

      return;
    }

    events.forEach((event) => {
      const card = createElement("div", {
        className: "card",
      });

      card.appendChild(
        createElement("h3", {
          text: event.title,
        })
      );

      card.appendChild(
        createElement("p", {
          text:
            `🗓 ${formatDate(event.date)}`,
        })
      );

      card.appendChild(
        createElement("p", {
          text:
            Number(event.price) > 0
              ? `💰 ${formatMoney(event.price)}`
              : "💰 Free",
        })
      );

      const attendeesButton =
        createElement("button", {
          text: "View attendees",
          attributes: {
            type: "button",
          },
        });

      attendeesButton.addEventListener(
        "click",
        () => {
          viewAttendees(
            event.id,
            event.title
          );
        }
      );

      card.appendChild(
        attendeesButton
      );

      container.appendChild(card);
    });
  } catch (error) {
    showError(container, error);
  }
}

// ============================================================
// CREATOR — ATTENDEES
// ============================================================

async function viewAttendees(
  eventId,
  title
) {
  const modal =
    getElement("eventModal");

  const body =
    getElement("eventModalBody");

  if (!modal || !body) return;

  clearElement(body);

  body.appendChild(
    createElement("p", {
      text: "Loading attendees...",
    })
  );

  modal.classList.remove("hidden");

  try {
    const attendees = await api(
      `/api/tickets/event/${eventId}/attendees`
    );

    clearElement(body);

    body.appendChild(
      createElement("h2", {
        text: `Attendees: ${title}`,
      })
    );

    if (
      !Array.isArray(attendees) ||
      !attendees.length
    ) {
      body.appendChild(
        createElement("p", {
          text: "No attendees yet.",
        })
      );

      return;
    }

    attendees.forEach((ticket) => {
      const card = createElement("div", {
        className: "card",
      });

      const userName =
        ticket.user?.name ||
        "Unknown user";

      const userEmail =
        ticket.user?.email ||
        "Unknown email";

      const userInfo =
        createElement("p");

      const strong =
        createElement("strong", {
          text: userName,
        });

      userInfo.append(
        strong,
        document.createTextNode(
          ` (${userEmail})`
        )
      );

      card.appendChild(userInfo);

      card.appendChild(
        createBadge(ticket.status)
      );

      if (ticket.status === "PAID") {
        const verifyButton =
          createElement("button", {
            text:
              "✅ Verify / check in",
            attributes: {
              type: "button",
            },
          });

        const message =
          createElement("p", {
            className:
              "message verifyMsg",
          });

        verifyButton.addEventListener(
          "click",
          async () => {
            setButtonLoading(
              verifyButton,
              true,
              "Checking..."
            );

            try {
              const result =
                await api(
                  `/api/tickets/event/${eventId}/scan`,
                  {
                    method: "POST",
                    body: {
                      qrCodeData:
                        ticket.qrCodeData,
                    },
                  }
                );

              verifyButton.replaceWith(
                createElement("span", {
                  className:
                    "message success",
                  text:
                    result?.message ||
                    "Checked in!",
                })
              );
            } catch (error) {
              message.textContent =
                getErrorMessage(error);

              message.className =
                "message verifyMsg error";

              setButtonLoading(
                verifyButton,
                false
              );
            }
          }
        );

        card.appendChild(
          verifyButton
        );

        card.appendChild(message);
      }

      if (
        ticket.status === "SCANNED" &&
        ticket.scannedAt
      ) {
        card.appendChild(
          createElement("p", {
            className: "muted",
            text:
              `Checked in at ${formatDate(
                ticket.scannedAt
              )}`,
          })
        );
      }

      body.appendChild(card);
    });
  } catch (error) {
    clearElement(body);

    body.appendChild(
      createElement("p", {
        className:
          "message error",
        text: getErrorMessage(error),
      })
    );
  }
}

// ============================================================
// CREATOR — CREATE EVENT
// ============================================================

getElement("createEventForm")
  ?.addEventListener(
    "submit",
    async (event) => {
      event.preventDefault();

      const form =
        new FormData(event.target);

      const submitButton =
        event.target.querySelector(
          "button[type='submit']"
        );

      const reminder =
        form.get(
          "defaultReminderMinutesBefore"
        );

      const priceValue =
        Number(form.get("price"));

      const capacityValue =
        form.get("capacity");

      setButtonLoading(
        submitButton,
        true,
        "Creating..."
      );

      try {
        await api(
          "/api/events",
          {
            method: "POST",
            body: {
              title:
                String(
                  form.get("title") || ""
                ).trim(),

              description:
                String(
                  form.get(
                    "description"
                  ) || ""
                ).trim(),

              location:
                String(
                  form.get(
                    "location"
                  ) || ""
                ).trim(),

              date:
                new Date(
                  form.get("date")
                ).toISOString(),

              price:
                Number.isFinite(
                  priceValue
                )
                  ? priceValue
                  : 0,

              capacity:
                capacityValue
                  ? Number(
                      capacityValue
                    )
                  : undefined,

              defaultReminderMinutesBefore:
                reminder
                  ? Number(reminder)
                  : undefined,
            },
          }
        );

        showMessage(
          "createEventMessage",
          "Event created successfully.",
          "success"
        );

        event.target.reset();

        await loadMyEvents();
      } catch (error) {
        showMessage(
          "createEventMessage",
          getErrorMessage(error),
          "error"
        );
      } finally {
        setButtonLoading(
          submitButton,
          false
        );
      }
    }
  );

// ============================================================
// CREATOR — SCAN TICKET
// ============================================================

async function loadScanEventOptions() {
  const select =
    getElement("scanEventSelect");

  if (!select) return;

  select.disabled = true;

  try {
    const events =
      await api("/api/events/mine");

    clearElement(select);

    if (
      !Array.isArray(events) ||
      !events.length
    ) {
      select.appendChild(
        createElement("option", {
          text:
            "No events available",
        })
      );

      return;
    }

    events.forEach((event) => {
      select.appendChild(
        createElement("option", {
          text: event.title,
          attributes: {
            value: event.id,
          },
        })
      );
    });
  } catch (error) {
    clearElement(select);

    select.appendChild(
      createElement("option", {
        text: getErrorMessage(error),
      })
    );
  } finally {
    select.disabled = false;
  }
}

getElement("scanForm")
  ?.addEventListener(
    "submit",
    async (event) => {
      event.preventDefault();

      const form =
        new FormData(event.target);

      const submitButton =
        event.target.querySelector(
          "button[type='submit']"
        );

      setButtonLoading(
        submitButton,
        true,
        "Verifying..."
      );

      try {
        const result =
          await api(
            `/api/tickets/event/${form.get(
              "eventId"
            )}/scan`,
            {
              method: "POST",
              body: {
                qrCodeData:
                  String(
                    form.get(
                      "qrCodeData"
                    ) || ""
                  ).trim(),
              },
            }
          );

        showMessage(
          "scanMessage",
          `✅ ${
            result?.message ||
            "Ticket verified."
          } - ${
            result?.ticket?.status ||
            "UPDATED"
          }`,
          "success"
        );

        event.target.reset();
      } catch (error) {
        showMessage(
          "scanMessage",
          getErrorMessage(error),
          "error"
        );
      } finally {
        setButtonLoading(
          submitButton,
          false
        );
      }
    }
  );

// ============================================================
// CREATOR — ANALYTICS
// ============================================================

function renderStats(
  container,
  stats
) {
  if (!container) return;

  clearElement(container);

  if (
    !stats ||
    typeof stats !== "object"
  ) {
    container.appendChild(
      createElement("p", {
        text: "No statistics available.",
      })
    );

    return;
  }

  Object.entries(stats).forEach(
    ([key, value]) => {
      if (key === "eventId") return;

      const box =
        createElement("div", {
          className: "statBox",
        });

      let displayValue = value;

      if (
        typeof value === "number" &&
        key.toLowerCase().includes("rate")
      ) {
        displayValue =
          `${Math.round(
            value * 100
          )}%`;
      }

      box.append(
        createElement("div", {
          className: "value",
          text: displayValue,
        }),

        createElement("div", {
          className: "label",
          text: key,
        })
      );

      container.appendChild(box);
    }
  );
}

async function loadGlobalStats() {
  const container =
    getElement("globalStats");

  if (!container) return;

  showLoading(container);

  try {
    const stats =
      await api(
        "/api/analytics/global"
      );

    renderStats(
      container,
      stats
    );
  } catch (error) {
    showError(container, error);
  }
}

getElement("refreshAnalyticsBtn")
  ?.addEventListener(
    "click",
    loadGlobalStats
  );

async function loadAnalyticsEventOptions() {
  const select =
    getElement(
      "analyticsEventSelect"
    );

  if (!select) return;

  select.disabled = true;

  try {
    const events =
      await api(
        "/api/events/mine"
      );

    clearElement(select);

    if (
      !Array.isArray(events) ||
      !events.length
    ) {
      select.appendChild(
        createElement("option", {
          text:
            "No events available",
        })
      );

      return;
    }

    events.forEach((event) => {
      select.appendChild(
        createElement("option", {
          text: event.title,
          attributes: {
            value: event.id,
          },
        })
      );
    });
  } catch (error) {
    clearElement(select);

    select.appendChild(
      createElement("option", {
        text: getErrorMessage(error),
      })
    );
  } finally {
    select.disabled = false;
  }
}

getElement("loadEventStatsBtn")
  ?.addEventListener(
    "click",
    async () => {
      const select =
        getElement(
          "analyticsEventSelect"
        );

      const container =
        getElement("eventStats");

      const eventId =
        select?.value;

      if (!eventId) {
        showError(
          container,
          new Error(
            "Please select an event."
          )
        );

        return;
      }

      showLoading(container);

      try {
        const stats =
          await api(
            `/api/analytics/event/${eventId}`
          );

        renderStats(
          container,
          stats
        );
      } catch (error) {
        showError(
          container,
          error
        );
      }
    }
  );

// ============================================================
// CREATOR — PAYMENTS
// ============================================================

async function loadPayments() {
  const tbody =
    document.querySelector(
      "#paymentsTable tbody"
    );

  if (!tbody) return;

  clearElement(tbody);

  const loadingRow =
    document.createElement("tr");

  const loadingCell =
    createElement("td", {
      text: "Loading...",
      attributes: {
        colspan: 6,
      },
    });

  loadingRow.appendChild(
    loadingCell
  );

  tbody.appendChild(
    loadingRow
  );

  try {
    const payments =
      await api(
        "/api/payments/mine"
      );

    clearElement(tbody);

    if (
      !Array.isArray(payments) ||
      !payments.length
    ) {
      const row =
        document.createElement("tr");

      row.appendChild(
        createElement("td", {
          text: "No payments yet.",
          attributes: {
            colspan: 6,
          },
        })
      );

      tbody.appendChild(row);

      return;
    }

    payments.forEach((payment) => {
      const row =
        document.createElement("tr");

      const values = [
        payment.ticket?.event?.title ||
          "Unknown event",

        payment.ticket?.user?.name ||
          "Unknown user",

        `${payment.currency || "NGN"} ${
          payment.amount ?? 0
        }`,

        payment.status || "UNKNOWN",

        payment.paystackRef ||
          "-",

        payment.paidAt
          ? formatDate(
              payment.paidAt
            )
          : "-",
      ];

      values.forEach(
        (value, index) => {
          const cell =
            document.createElement(
              "td"
            );

          if (index === 3) {
            cell.appendChild(
              createBadge(value)
            );
          } else {
            cell.textContent =
              String(value);
          }

          row.appendChild(cell);
        }
      );

      tbody.appendChild(row);
    });
  } catch (error) {
    clearElement(tbody);

    const row =
      document.createElement("tr");

    row.appendChild(
      createElement("td", {
        className:
          "message error",
        text:
          getErrorMessage(error),
        attributes: {
          colspan: 6,
        },
      })
    );

    tbody.appendChild(row);
  }
}

getElement("refreshPaymentsBtn")
  ?.addEventListener(
    "click",
    loadPayments
  );

// ============================================================
// INIT
// ============================================================

renderAuthState();