/* ==========================================================================
   InfraWatch Frontend Controller
   Connects to Flask REST API via Nginx reverse proxy (/api/*)
   ========================================================================== */

const API_BASE = "/api";

const state = {
  currentView: "overview",
  servers: [],
  services: [],
  logs: [],
  alerts: [],
  metrics: null,
  health: null,
  autoRefreshTimer: null,
  charts: {
    resource: null,
    network: null,
    fleet: null,
  },
};

const VIEW_HEADERS = {
  overview: {
    title: "Infrastructure Overview",
    subtitle: "Live backend health checks & simulated multi-region fleet telemetry",
  },
  servers: {
    title: "Managed Server Fleet",
    subtitle: "Inspect node CPU, memory, disk utilization, and uptime",
  },
  services: {
    title: "Service & API Health",
    subtitle: "Real-time API probe status, latency, and microservice uptime",
  },
  metrics: {
    title: "System Performance & Network",
    subtitle: "Historical telemetry trends, throughput, and packet diagnostics",
  },
  logs: {
    title: "Activity & Volume Logs",
    subtitle: "Persistent container logs combined with infrastructure events",
  },
  alerts: {
    title: "Alerts & Incidents",
    subtitle: "Critical outages and threshold warnings across your fleet",
  },
};

// --------------------------------------------------------------------------
// Initialization
// --------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  bindNavigation();
  bindControls();
  fetchAllMonitoringData(false);
  startAutoRefresh();
});

function bindNavigation() {
  const navButtons = document.querySelectorAll(".nav-item[data-view]");
  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      switchView(btn.dataset.view);
      closeMobileSidebar();
    });
  });

  document.querySelector(".brand-lockup")?.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("overview");
    closeMobileSidebar();
  });

  document.getElementById("openSidebarBtn")?.addEventListener("click", openMobileSidebar);
  document.getElementById("closeSidebarBtn")?.addEventListener("click", closeMobileSidebar);
  document.getElementById("sidebarBackdrop")?.addEventListener("click", closeMobileSidebar);
}

function switchView(viewName) {
  state.currentView = viewName;

  document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  const meta = VIEW_HEADERS[viewName] || VIEW_HEADERS.overview;
  document.getElementById("pageTitle").textContent = meta.title;
  document.getElementById("pageSubtitle").textContent = meta.subtitle;

  document.querySelectorAll(".view-section").forEach((section) => {
    const allowedViews = (section.dataset.sections || "").split(" ");
    section.classList.toggle("hidden", !allowedViews.includes(viewName));
  });
}

function openMobileSidebar() {
  document.getElementById("sidebar")?.classList.add("open");
  document.getElementById("sidebarBackdrop")?.classList.add("visible");
}

function closeMobileSidebar() {
  document.getElementById("sidebar")?.classList.remove("open");
  document.getElementById("sidebarBackdrop")?.classList.remove("visible");
}

function bindControls() {
  document.getElementById("refreshBtn")?.addEventListener("click", () => {
    fetchAllMonitoringData(true);
  });

  document.getElementById("autoRefreshToggle")?.addEventListener("change", (e) => {
    if (e.target.checked) {
      startAutoRefresh();
      showToast("Auto-refresh enabled (every 15 seconds).");
    } else {
      stopAutoRefresh();
      showToast("Auto-refresh paused.");
    }
  });

  document.getElementById("serverSearchInput")?.addEventListener("input", renderServersTable);
  document.getElementById("serverStatusFilter")?.addEventListener("change", renderServersTable);
  document.getElementById("logSeverityFilter")?.addEventListener("change", () => {
    fetchLogsOnly();
  });

  document.getElementById("dismissBannerBtn")?.addEventListener("click", () => {
    document.getElementById("criticalBanner")?.classList.add("hidden");
  });

  // Notification Bell Dropdown
  const bellBtn = document.getElementById("notifBellBtn");
  const dropdown = document.getElementById("notifDropdown");
  bellBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    dropdown?.classList.toggle("hidden");
  });
  document.addEventListener("click", () => dropdown?.classList.add("hidden"));
  dropdown?.addEventListener("click", (e) => e.stopPropagation());

  document.getElementById("clearNotifBtn")?.addEventListener("click", () => {
    document.getElementById("notifCountBadge").textContent = "0";
    dropdown?.classList.add("hidden");
    showToast("Notifications acknowledged.");
  });

  // Operator Login Preview Modal
  const loginModal = document.getElementById("loginModal");
  document.getElementById("openLoginModalBtn")?.addEventListener("click", () => {
    loginModal?.classList.remove("hidden");
  });
  document.getElementById("closeLoginModalBtn")?.addEventListener("click", () => {
    loginModal?.classList.add("hidden");
  });
  document.getElementById("loginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    loginModal?.classList.add("hidden");
    showToast("Operator session verified.");
  });
}

function startAutoRefresh() {
  stopAutoRefresh();
  state.autoRefreshTimer = setInterval(() => {
    fetchAllMonitoringData(false);
  }, 15000);
}

function stopAutoRefresh() {
  if (state.autoRefreshTimer) {
    clearInterval(state.autoRefreshTimer);
    state.autoRefreshTimer = null;
  }
}

// --------------------------------------------------------------------------
// API Fetching
// --------------------------------------------------------------------------
async function fetchJson(path) {
  const started = performance.now();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} on ${path}`);
  }
  const data = await response.json();
  const latencyMs = Math.round(performance.now() - started);
  return { data, latencyMs };
}

async function fetchAllMonitoringData(isManual) {
  const refreshIcon = document.getElementById("refreshIcon");
  refreshIcon?.classList.add("spinning");

  try {
    const healthPath = isManual ? "/health?trigger=manual" : "/health";
    const severity = document.getElementById("logSeverityFilter")?.value || "ALL";

    const [healthRes, serversRes, servicesRes, metricsRes, logsRes] = await Promise.all([
      fetchJson(healthPath),
      fetchJson("/servers"),
      fetchJson("/services"),
      fetchJson("/metrics"),
      fetchJson(`/logs?severity=${encodeURIComponent(severity)}`),
    ]);

    state.health = { ...healthRes.data, client_latency_ms: healthRes.latencyMs };
    state.servers = serversRes.data.servers || [];
    state.services = servicesRes.data.services || [];
    state.metrics = metricsRes.data;
    state.logs = logsRes.data.logs || [];
    state.alerts = metricsRes.data.alerts || [];

    renderApiHealth(state.health);
    renderSummaryKpis(serversRes.data.summary, state.metrics, state.health);
    renderResourceCards(state.metrics);
    renderCharts(serversRes.data.summary, state.metrics);
    renderServersTable();
    renderServicesGrid();
    renderAlerts();
    renderLogsTable();

    document.getElementById("lastUpdatedText").textContent = new Date().toLocaleTimeString();

    if (isManual) {
      showToast("Monitoring telemetry refreshed and logged.");
    }
  } catch (err) {
    console.error("Monitoring refresh failed:", err);
    renderApiDisconnected(err.message);
    showToast("Unable to reach backend API. Check Docker containers.");
  } finally {
    refreshIcon?.classList.remove("spinning");
  }
}

async function fetchLogsOnly() {
  const severity = document.getElementById("logSeverityFilter")?.value || "ALL";
  try {
    const { data } = await fetchJson(`/logs?severity=${encodeURIComponent(severity)}`);
    state.logs = data.logs || [];
    renderLogsTable();
  } catch (err) {
    console.error("Log fetch failed:", err);
  }
}

// --------------------------------------------------------------------------
// Rendering Functions
// --------------------------------------------------------------------------
function renderApiHealth(health) {
  const pill = document.getElementById("apiStatusPill");
  const statusText = document.getElementById("apiStatusText");

  pill.classList.remove("status-critical");
  pill.classList.add("status-healthy");
  statusText.textContent = `API: ${health.status.toUpperCase()} (${health.client_latency_ms}ms)`;

  document.getElementById("backendHostText").textContent = health.hostname || "infrawatch-backend";
  document.getElementById("logVolumeText").textContent = health.log_volume_connected
    ? "Connected (/app/logs)"
    : "Initializing";

  const kpiApi = document.getElementById("kpiApiHealth");
  kpiApi.textContent = "HEALTHY";
  kpiApi.className = "kpi-value text-green";
  document.getElementById("kpiApiLatency").textContent =
    `Live HTTP 200 • ${health.client_latency_ms} ms • Uptime ${health.uptime_seconds}s`;
}

function renderApiDisconnected(reason) {
  const pill = document.getElementById("apiStatusPill");
  pill.classList.remove("status-healthy");
  pill.classList.add("status-critical");
  document.getElementById("apiStatusText").textContent = "API: OFFLINE";

  const kpiApi = document.getElementById("kpiApiHealth");
  kpiApi.textContent = "OFFLINE";
  kpiApi.className = "kpi-value text-red";
  document.getElementById("kpiApiLatency").textContent = reason;
}

function renderSummaryKpis(serverSummary, metrics) {
  document.getElementById("kpiTotalServers").textContent = serverSummary.total_servers;
  document.getElementById("kpiActiveServers").textContent = serverSummary.active_servers;
  document.getElementById("kpiHealthySub").textContent =
    `${serverSummary.healthy_servers} healthy, ${serverSummary.warning_servers} warning`;
  document.getElementById("kpiOfflineServers").textContent = serverSummary.offline_servers;
  document.getElementById("kpiCriticalAlerts").textContent = metrics.current.critical_alerts;
  document.getElementById("kpiTotalAlertsSub").textContent =
    `${metrics.current.total_alerts} total active incidents`;
  document.getElementById("kpiUptime").textContent = `${serverSummary.system_uptime_percent}%`;

  document.getElementById("navServersBadge").textContent = serverSummary.total_servers;
  document.getElementById("navAlertsBadge").textContent = metrics.current.total_alerts;
}

function getBarColorClass(percent) {
  if (percent >= 80) return "bar-red";
  if (percent >= 65) return "bar-yellow";
  return "bar-green";
}

function renderResourceCards(metrics) {
  const { cpu_percent, memory_percent, disk_percent, network_mbps, packet_loss_percent, dns_latency_ms } =
    metrics.current;

  updateProgress("cpuAvgValue", "cpuAvgBar", cpu_percent);
  updateProgress("memAvgValue", "memAvgBar", memory_percent);
  updateProgress("diskAvgValue", "diskAvgBar", disk_percent);

  document.getElementById("netThroughputVal").textContent = `${network_mbps} Mbps`;
  document.getElementById("netLossVal").textContent = `${packet_loss_percent}%`;
  document.getElementById("netDnsVal").textContent = `${dns_latency_ms} ms`;
  document.getElementById("networkGatewayLabel").textContent =
    metrics.network_status?.gateway || "infrawatch-network";
}

function updateProgress(labelId, barId, value) {
  const label = document.getElementById(labelId);
  const bar = document.getElementById(barId);
  if (!label || !bar) return;

  label.textContent = `${value}%`;
  bar.style.width = `${Math.min(100, Math.max(0, value))}%`;
  bar.className = `progress-fill ${getBarColorClass(value)}`;
}

function renderCharts(serverSummary, metrics) {
  if (typeof Chart === "undefined") {
    return;
  }

  Chart.defaults.color = "#A7ADB7";
  Chart.defaults.borderColor = "rgba(167, 173, 183, 0.14)";
  Chart.defaults.font.family = '"Inter", sans-serif';

  const ts = metrics.timeseries;

  // 1. CPU & Memory Utilization Chart
  const resCtx = document.getElementById("resourceChart");
  if (resCtx) {
    if (state.charts.resource) state.charts.resource.destroy();
    state.charts.resource = new Chart(resCtx, {
      type: "line",
      data: {
        labels: ts.labels,
        datasets: [
          {
            label: "CPU %",
            data: ts.cpu,
            borderColor: "#E32636",
            backgroundColor: "rgba(227, 38, 54, 0.18)",
            fill: true,
            tension: 0.35,
            pointRadius: 3,
          },
          {
            label: "Memory %",
            data: ts.memory,
            borderColor: "#F8F9FC",
            backgroundColor: "rgba(248, 249, 252, 0.08)",
            fill: true,
            tension: 0.35,
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
        scales: { y: { min: 0, max: 100, ticks: { callback: (v) => `${v}%` } } },
      },
    });
  }

  // 2. Network Ingress vs Egress Chart
  const netCtx = document.getElementById("networkChart");
  if (netCtx) {
    if (state.charts.network) state.charts.network.destroy();
    state.charts.network = new Chart(netCtx, {
      type: "bar",
      data: {
        labels: ts.labels,
        datasets: [
          {
            label: "Ingress (Mbps)",
            data: ts.network_in,
            backgroundColor: "#E32636",
            borderRadius: 4,
          },
          {
            label: "Egress (Mbps)",
            data: ts.network_out,
            backgroundColor: "#641E2B",
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
        scales: { y: { beginAtZero: true } },
      },
    });
  }

  // 3. Fleet Status Doughnut
  const fleetCtx = document.getElementById("fleetChart");
  if (fleetCtx) {
    if (state.charts.fleet) state.charts.fleet.destroy();
    state.charts.fleet = new Chart(fleetCtx, {
      type: "doughnut",
      data: {
        labels: ["Healthy", "Warning", "Offline"],
        datasets: [
          {
            data: [
              serverSummary.healthy_servers,
              serverSummary.warning_servers,
              serverSummary.offline_servers,
            ],
            backgroundColor: ["#22C55E", "#F59E0B", "#E32636"],
            borderColor: "#252932",
            borderWidth: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: { legend: { position: "bottom" } },
      },
    });
  }
}

function renderServersTable() {
  const tbody = document.getElementById("serversTableBody");
  if (!tbody) return;

  const query = (document.getElementById("serverSearchInput")?.value || "").toLowerCase().trim();
  const statusFilter = document.getElementById("serverStatusFilter")?.value || "all";

  const filtered = state.servers.filter((srv) => {
    const matchesStatus = statusFilter === "all" || srv.status === statusFilter;
    const haystack = `${srv.name} ${srv.role} ${srv.region} ${srv.ip} ${srv.os}`.toLowerCase();
    const matchesSearch = !query || haystack.includes(query);
    return matchesStatus && matchesSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="muted">No servers match your filter criteria.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((srv) => {
      const badgeClass =
        srv.status === "online"
          ? "badge-healthy"
          : srv.status === "warning"
            ? "badge-warning"
            : "badge-critical";
      const sourceBadge =
        srv.data_source === "live"
          ? `<span class="source-badge source-live">LIVE</span>`
          : `<span class="source-badge source-sim">SIMULATED</span>`;

      return `
        <tr>
          <td>
            <strong>${escapeHtml(srv.name)}</strong>
            <div class="muted">${escapeHtml(srv.role)} • ${escapeHtml(srv.os)}</div>
          </td>
          <td><span class="status-badge ${badgeClass}">${escapeHtml(srv.status)}</span></td>
          <td class="mono">
            ${escapeHtml(srv.ip)}
            <div class="muted">${escapeHtml(srv.region)}</div>
          </td>
          <td>${renderMiniBar(srv.cpu)}</td>
          <td>${renderMiniBar(srv.memory)}</td>
          <td>${renderMiniBar(srv.disk)}</td>
          <td class="mono">${srv.uptime_percent}%</td>
          <td>${sourceBadge}</td>
        </tr>
      `;
    })
    .join("");
}

function renderMiniBar(val) {
  return `
    <div class="mini-bar-wrap">
      <div class="mini-track">
        <div class="progress-fill ${getBarColorClass(val)}" style="width: ${val}%"></div>
      </div>
      <span class="mono">${val}%</span>
    </div>
  `;
}

function renderServicesGrid() {
  const grid = document.getElementById("servicesGrid");
  if (!grid) return;

  grid.innerHTML = state.services
    .map((svc) => {
      const badgeClass =
        svc.status === "healthy"
          ? "badge-healthy"
          : svc.status === "warning"
            ? "badge-warning"
            : "badge-critical";
      const sourceBadge =
        svc.data_source === "live"
          ? `<span class="source-badge source-live">LIVE CHECK</span>`
          : `<span class="source-badge source-sim">SIMULATED</span>`;

      return `
        <article class="service-card">
          <div class="service-top">
            <div>
              <div class="service-name">${escapeHtml(svc.name)}</div>
              <div class="muted">${escapeHtml(svc.type)}</div>
            </div>
            <span class="status-badge ${badgeClass}">${escapeHtml(svc.status)}</span>
          </div>
          <div class="service-endpoint">${escapeHtml(svc.endpoint)}</div>
          <div class="service-metrics">
            <span>HTTP ${svc.http_code} • ${svc.latency_ms} ms</span>
            ${sourceBadge}
          </div>
        </article>
      `;
    })
    .join("");
}

function renderAlerts() {
  const container = document.getElementById("alertsContainer");
  const notifList = document.getElementById("notifList");
  const banner = document.getElementById("criticalBanner");
  const bannerText = document.getElementById("criticalBannerText");
  const notifBadge = document.getElementById("notifCountBadge");

  if (notifBadge) notifBadge.textContent = String(state.alerts.length);

  const criticalAlert = state.alerts.find((a) => a.severity === "critical");
  if (criticalAlert && banner && bannerText) {
    bannerText.textContent = `${criticalAlert.title} — ${criticalAlert.message}`;
    banner.classList.remove("hidden");
  }

  if (container) {
    container.innerHTML = state.alerts
      .map((alt) => {
        const isCrit = alt.severity === "critical";
        return `
          <article class="alert-card ${isCrit ? "" : "alert-warning"}">
            <div class="alert-card-head">
              <span class="status-badge ${isCrit ? "badge-critical" : "badge-warning"}">
                ${escapeHtml(alt.severity)}
              </span>
              <span class="source-badge source-sim">SIMULATED</span>
            </div>
            <div class="alert-title">${escapeHtml(alt.title)}</div>
            <div class="mono muted">${escapeHtml(alt.target)}</div>
            <p class="alert-msg">${escapeHtml(alt.message)}</p>
          </article>
        `;
      })
      .join("");
  }

  if (notifList) {
    notifList.innerHTML = state.alerts
      .map(
        (alt) => `
        <div class="notif-item">
          <strong>${escapeHtml(alt.severity.toUpperCase())}: ${escapeHtml(alt.title)}</strong>
          <span>${escapeHtml(alt.target)}</span>
        </div>
      `,
      )
      .join("");
  }
}

function renderLogsTable() {
  const tbody = document.getElementById("logsTableBody");
  if (!tbody) return;

  if (!state.logs.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="muted">No log entries match the selected severity.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.logs
    .map((entry) => {
      const badgeClass =
        entry.severity === "CRITICAL"
          ? "badge-critical"
          : entry.severity === "WARNING"
            ? "badge-warning"
            : "badge-healthy";
      const sourceBadge =
        entry.data_source === "live"
          ? `<span class="source-badge source-live">LIVE LOG</span>`
          : `<span class="source-badge source-sim">SIMULATED</span>`;

      return `
        <tr>
          <td class="mono muted">${escapeHtml(entry.timestamp)}</td>
          <td><span class="status-badge ${badgeClass}">${escapeHtml(entry.severity)}</span></td>
          <td class="mono">${escapeHtml(entry.source)}</td>
          <td>${escapeHtml(entry.message)}</td>
          <td>${sourceBadge}</td>
        </tr>
      `;
    })
    .join("");
}

// --------------------------------------------------------------------------
// Utilities
// --------------------------------------------------------------------------
function showToast(message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}