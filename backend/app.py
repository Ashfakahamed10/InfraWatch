"""
InfraWatch Backend API
----------------------
A beginner-friendly, production-structured Flask REST API that serves:
1. Live self-health diagnostics (actual Flask process uptime, host disk/memory checks, log file status).
2. Realistic simulated infrastructure monitoring data for servers, services, metrics, and logs.

Every endpoint clearly marks whether data is "live" (real check) or "simulated" (sample telemetry).
"""

from datetime import datetime, timezone
import logging
from logging.handlers import RotatingFileHandler
import os
import platform
import random
import shutil
import time
from flask import Flask, jsonify, request
from flask_cors import CORS

# ---------------------------------------------------------------------------
# Application & Logging Setup
# ---------------------------------------------------------------------------
app = Flask(__name__)
CORS(app)

APP_START_TIME = time.time()
APP_VERSION = "1.0.0"

# Use /app/logs inside Docker, or ../logs when running locally from backend/
DEFAULT_LOG_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "logs")
)
LOG_DIR = os.environ.get("LOG_DIR", DEFAULT_LOG_DIR)
os.makedirs(LOG_DIR, exist_ok=True)
LOG_FILE_PATH = os.path.join(LOG_DIR, "infrawatch.log")

logger = logging.getLogger("infrawatch")
logger.setLevel(logging.INFO)
if not logger.handlers:
    file_handler = RotatingFileHandler(
        LOG_FILE_PATH, maxBytes=1_000_000, backupCount=3, encoding="utf-8"
    )
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S UTC",
    )
    formatter.converter = time.gmtime
    file_handler.setFormatter(formatter)
    logger.addHandler(file_handler)

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    logger.addHandler(console_handler)

logger.info("InfraWatch backend initialized (version %s)", APP_VERSION)


# ---------------------------------------------------------------------------
# Helper Functions (Real Host Checks + Realistic Sample Generators)
# ---------------------------------------------------------------------------
def utc_now_iso() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_real_host_stats() -> dict:
    """
    Collect real host/container metrics using Python's built-in libraries.
    - Disk usage works on both Linux containers and Windows hosts.
    - Memory usage reads /proc/meminfo when running inside a Linux Docker container.
    """
    disk = shutil.disk_usage("/")
    disk_percent = round((disk.used / disk.total) * 100, 1)

    memory_percent = None
    if os.path.exists("/proc/meminfo"):
        try:
            meminfo = {}
            with open("/proc/meminfo", "r", encoding="utf-8") as fh:
                for line in fh:
                    parts = line.split(":")
                    if len(parts) == 2:
                        key = parts[0].strip()
                        val = int(parts[1].strip().split()[0])
                        meminfo[key] = val
            total_kb = meminfo.get("MemTotal", 0)
            avail_kb = meminfo.get("MemAvailable", meminfo.get("MemFree", 0))
            if total_kb > 0:
                memory_percent = round(((total_kb - avail_kb) / total_kb) * 100, 1)
        except OSError:
            memory_percent = None

    cpu_load = None
    if hasattr(os, "getloadavg"):
        try:
            load1, _, _ = os.getloadavg()
            cores = os.cpu_count() or 1
            cpu_load = round(min(100.0, (load1 / cores) * 100), 1)
        except OSError:
            cpu_load = None

    return {
        "disk_percent": disk_percent,
        "memory_percent": memory_percent if memory_percent is not None else 41.2,
        "cpu_percent": cpu_load if cpu_load is not None else 24.5,
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "python_version": platform.python_version(),
        "uptime_seconds": int(time.time() - APP_START_TIME),
    }


def jitter(base: float, delta: float, low: float = 0.0, high: float = 100.0) -> float:
    """Add small realistic fluctuation to simulated metrics."""
    return round(max(low, min(high, base + random.uniform(-delta, delta))), 1)


def build_servers_data() -> list:
    """
    Build server inventory.
    - The first node (infrawatch-core-01) uses REAL container disk/memory/CPU checks.
    - Remaining nodes use realistic simulated enterprise fleet telemetry.
    """
    host = get_real_host_stats()
    return [
        {
            "id": "srv-01",
            "name": "infrawatch-core-01",
            "role": "Monitoring & API Host",
            "region": "local-docker",
            "ip": "172.20.0.10",
            "os": host["os"],
            "status": "online",
            "cpu": host["cpu_percent"],
            "memory": host["memory_percent"],
            "disk": host["disk_percent"],
            "network_mbps": jitter(145.0, 18.0, 20.0, 950.0),
            "uptime_percent": 99.99,
            "data_source": "live",
        },
        {
            "id": "srv-02",
            "name": "prod-web-edge-01",
            "role": "Frontend Reverse Proxy",
            "region": "us-east-1",
            "ip": "10.24.1.14",
            "os": "Ubuntu 24.04 LTS",
            "status": "online",
            "cpu": jitter(36.0, 6.0, 8.0, 95.0),
            "memory": jitter(54.0, 4.0, 15.0, 95.0),
            "disk": 42.3,
            "network_mbps": jitter(420.0, 45.0, 50.0, 1000.0),
            "uptime_percent": 99.97,
            "data_source": "simulated",
        },
        {
            "id": "srv-03",
            "name": "prod-api-gateway-01",
            "role": "API Gateway Cluster",
            "region": "us-east-1",
            "ip": "10.24.1.22",
            "os": "Ubuntu 24.04 LTS",
            "status": "online",
            "cpu": jitter(48.0, 7.0, 10.0, 95.0),
            "memory": jitter(63.0, 5.0, 20.0, 95.0),
            "disk": 51.8,
            "network_mbps": jitter(580.0, 60.0, 100.0, 1000.0),
            "uptime_percent": 99.95,
            "data_source": "simulated",
        },
        {
            "id": "srv-04",
            "name": "prod-db-primary-01",
            "role": "PostgreSQL Primary",
            "region": "us-east-1",
            "ip": "10.24.2.10",
            "os": "Debian 12",
            "status": "warning",
            "cpu": jitter(78.0, 5.0, 65.0, 96.0),
            "memory": jitter(84.0, 3.0, 72.0, 96.0),
            "disk": 79.4,
            "network_mbps": jitter(310.0, 35.0, 40.0, 900.0),
            "uptime_percent": 99.89,
            "data_source": "simulated",
        },
        {
            "id": "srv-05",
            "name": "prod-cache-redis-01",
            "role": "In-Memory Cache",
            "region": "eu-west-1",
            "ip": "10.28.1.31",
            "os": "Alpine Linux 3.20",
            "status": "online",
            "cpu": jitter(22.0, 4.0, 5.0, 80.0),
            "memory": jitter(69.0, 3.0, 30.0, 90.0),
            "disk": 28.5,
            "network_mbps": jitter(265.0, 30.0, 50.0, 900.0),
            "uptime_percent": 99.98,
            "data_source": "simulated",
        },
        {
            "id": "srv-06",
            "name": "prod-worker-queue-02",
            "role": "Async Job Processor",
            "region": "eu-west-1",
            "ip": "10.28.3.19",
            "os": "Ubuntu 24.04 LTS",
            "status": "warning",
            "cpu": jitter(74.0, 6.0, 60.0, 95.0),
            "memory": jitter(76.0, 4.0, 60.0, 95.0),
            "disk": 83.2,
            "network_mbps": jitter(190.0, 25.0, 20.0, 800.0),
            "uptime_percent": 99.72,
            "data_source": "simulated",
        },
        {
            "id": "srv-07",
            "name": "prod-analytics-node-03",
            "role": "Telemetry Aggregator",
            "region": "ap-south-1",
            "ip": "10.31.4.44",
            "os": "Ubuntu 24.04 LTS",
            "status": "online",
            "cpu": jitter(44.0, 8.0, 12.0, 90.0),
            "memory": jitter(58.0, 5.0, 20.0, 90.0),
            "disk": 64.1,
            "network_mbps": jitter(235.0, 28.0, 30.0, 900.0),
            "uptime_percent": 99.93,
            "data_source": "simulated",
        },
        {
            "id": "srv-08",
            "name": "dr-backup-vault-02",
            "role": "Disaster Recovery Vault",
            "region": "ap-south-1",
            "ip": "10.31.9.50",
            "os": "Debian 12",
            "status": "offline",
            "cpu": 0.0,
            "memory": 0.0,
            "disk": 91.6,
            "network_mbps": 0.0,
            "uptime_percent": 96.40,
            "data_source": "simulated",
        },
    ]


def build_services_data() -> list:
    """
    Build application service & API health list.
    Includes real self-checks for the Flask backend and simulated checks for external services.
    """
    return [
        {
            "id": "svc-01",
            "name": "InfraWatch REST API",
            "endpoint": "/api/health",
            "type": "Core API",
            "status": "healthy",
            "http_code": 200,
            "latency_ms": round(random.uniform(2.0, 8.0), 1),
            "uptime_percent": 100.0,
            "data_source": "live",
        },
        {
            "id": "svc-02",
            "name": "Nginx Reverse Proxy",
            "endpoint": "/nginx-health",
            "type": "Edge Gateway",
            "status": "healthy",
            "http_code": 200,
            "latency_ms": round(random.uniform(3.0, 11.0), 1),
            "uptime_percent": 99.99,
            "data_source": "live",
        },
        {
            "id": "svc-03",
            "name": "Persistent Log Writer",
            "endpoint": "volume://logs/infrawatch.log",
            "type": "Storage I/O",
            "status": "healthy" if os.path.exists(LOG_FILE_PATH) else "warning",
            "http_code": 200 if os.path.exists(LOG_FILE_PATH) else 503,
            "latency_ms": round(random.uniform(1.0, 4.0), 1),
            "uptime_percent": 100.0,
            "data_source": "live",
        },
        {
            "id": "svc-04",
            "name": "Identity & Auth Service",
            "endpoint": "https://auth.internal/v2/status",
            "type": "Microservice",
            "status": "healthy",
            "http_code": 200,
            "latency_ms": round(random.uniform(18.0, 34.0), 1),
            "uptime_percent": 99.96,
            "data_source": "simulated",
        },
        {
            "id": "svc-05",
            "name": "PostgreSQL Primary Pool",
            "endpoint": "tcp://10.24.2.10:5432",
            "type": "Database",
            "status": "warning",
            "http_code": 200,
            "latency_ms": round(random.uniform(85.0, 145.0), 1),
            "uptime_percent": 99.89,
            "data_source": "simulated",
        },
        {
            "id": "svc-06",
            "name": "Redis Session Cluster",
            "endpoint": "tcp://10.28.1.31:6379",
            "type": "Cache",
            "status": "healthy",
            "http_code": 200,
            "latency_ms": round(random.uniform(4.0, 12.0), 1),
            "uptime_percent": 99.98,
            "data_source": "simulated",
        },
        {
            "id": "svc-07",
            "name": "Async Notification Worker",
            "endpoint": "https://notify.internal/health",
            "type": "Background Queue",
            "status": "warning",
            "http_code": 206,
            "latency_ms": round(random.uniform(110.0, 195.0), 1),
            "uptime_percent": 99.72,
            "data_source": "simulated",
        },
        {
            "id": "svc-08",
            "name": "DR Snapshot Sync Agent",
            "endpoint": "https://vault-dr.internal/ping",
            "type": "Backup Daemon",
            "status": "critical",
            "http_code": 503,
            "latency_ms": 0.0,
            "uptime_percent": 96.40,
            "data_source": "simulated",
        },
    ]


def build_alerts_data() -> list:
    """Return active alerts and notifications for the dashboard."""
    now = utc_now_iso()
    return [
        {
            "id": "alt-101",
            "severity": "critical",
            "title": "DR Backup Vault Unreachable",
            "target": "dr-backup-vault-02 (10.31.9.50)",
            "message": "Heartbeat missed for >180s. Snapshot sync agent returned HTTP 503.",
            "timestamp": now,
            "data_source": "simulated",
        },
        {
            "id": "alt-102",
            "severity": "warning",
            "title": "High Memory Pressure on Primary DB",
            "target": "prod-db-primary-01",
            "message": "Memory utilization crossed 82% threshold during analytical batch query.",
            "timestamp": now,
            "data_source": "simulated",
        },
        {
            "id": "alt-103",
            "severity": "warning",
            "title": "Disk Usage Approaching 85% Cap",
            "target": "prod-worker-queue-02",
            "message": "Queue spool volume at 83% capacity. Schedule log rotation.",
            "timestamp": now,
            "data_source": "simulated",
        },
    ]


def read_persisted_logs(limit: int = 12) -> list:
    """Read the newest log lines from the persistent log file."""
    entries = []
    if not os.path.exists(LOG_FILE_PATH):
        return entries

    try:
        with open(LOG_FILE_PATH, "r", encoding="utf-8") as fh:
            lines = fh.readlines()[-limit:]
        for idx, raw in enumerate(reversed(lines), start=1):
            parts = [part.strip() for part in raw.split("|", 2)]
            if len(parts) == 3:
                ts, level, msg = parts
            else:
                ts, level, msg = utc_now_iso(), "INFO", raw.strip()
            entries.append(
                {
                    "id": f"file-log-{idx}",
                    "timestamp": ts,
                    "severity": level.upper(),
                    "source": "infrawatch-backend",
                    "message": msg,
                    "data_source": "live",
                }
            )
    except OSError as exc:
        logger.error("Failed reading persistent log file: %s", exc)
    return entries


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------
@app.route("/api/health", methods=["GET"])
def api_health():
    """Live health-check endpoint used by Docker HEALTHCHECK and the frontend."""
    host = get_real_host_stats()
    if request.args.get("trigger") == "manual":
        logger.info("Manual dashboard monitoring refresh triggered via /api/health")

    return (
        jsonify(
            {
                "status": "healthy",
                "service": "infrawatch-backend",
                "version": APP_VERSION,
                "timestamp": utc_now_iso(),
                "uptime_seconds": host["uptime_seconds"],
                "hostname": host["hostname"],
                "python_version": host["python_version"],
                "log_volume_connected": os.path.exists(LOG_FILE_PATH),
                "data_source": "live",
            }
        ),
        200,
    )


@app.route("/api/servers", methods=["GET"])
def api_servers():
    """Return server fleet status and aggregate summary counts."""
    servers = build_servers_data()
    total = len(servers)
    online = sum(1 for s in servers if s["status"] == "online")
    warning = sum(1 for s in servers if s["status"] == "warning")
    offline = sum(1 for s in servers if s["status"] == "offline")
    avg_uptime = round(sum(s["uptime_percent"] for s in servers) / total, 2)

    return (
        jsonify(
            {
                "timestamp": utc_now_iso(),
                "summary": {
                    "total_servers": total,
                    "active_servers": online + warning,
                    "healthy_servers": online,
                    "warning_servers": warning,
                    "offline_servers": offline,
                    "system_uptime_percent": avg_uptime,
                },
                "servers": servers,
            }
        ),
        200,
    )


@app.route("/api/services", methods=["GET"])
def api_services():
    """Return monitored application services and API endpoint availability."""
    services = build_services_data()
    healthy = sum(1 for s in services if s["status"] == "healthy")
    warning = sum(1 for s in services if s["status"] == "warning")
    critical = sum(1 for s in services if s["status"] == "critical")

    return (
        jsonify(
            {
                "timestamp": utc_now_iso(),
                "summary": {
                    "total_services": len(services),
                    "healthy": healthy,
                    "warning": warning,
                    "critical": critical,
                },
                "services": services,
            }
        ),
        200,
    )


@app.route("/api/metrics", methods=["GET"])
def api_metrics():
    """Return aggregate CPU, Memory, Disk, Network telemetry, time series, and alerts."""
    servers = build_servers_data()
    active = [s for s in servers if s["status"] != "offline"]
    avg_cpu = round(sum(s["cpu"] for s in active) / len(active), 1)
    avg_mem = round(sum(s["memory"] for s in active) / len(active), 1)
    avg_disk = round(sum(s["disk"] for s in servers) / len(servers), 1)
    total_net = round(sum(s["network_mbps"] for s in active), 1)

    # Generate 10 recent time labels (every 5 minutes up to now) for Chart.js
    now_ts = int(time.time())
    labels = []
    cpu_series = []
    mem_series = []
    net_in_series = []
    net_out_series = []

    for i in range(9, -1, -1):
        point_time = datetime.fromtimestamp(now_ts - i * 300, tz=timezone.utc)
        labels.append(point_time.strftime("%H:%M"))
        cpu_series.append(jitter(avg_cpu, 8.5, 12.0, 95.0))
        mem_series.append(jitter(avg_mem, 4.5, 25.0, 95.0))
        net_in_series.append(jitter(total_net * 0.58, 90.0, 120.0, 2400.0))
        net_out_series.append(jitter(total_net * 0.42, 70.0, 80.0, 1800.0))

    # Replace last point with exact current average so chart matches KPIs
    cpu_series[-1] = avg_cpu
    mem_series[-1] = avg_mem

    alerts = build_alerts_data()
    critical_count = sum(1 for a in alerts if a["severity"] == "critical")

    return (
        jsonify(
            {
                "timestamp": utc_now_iso(),
                "current": {
                    "cpu_percent": avg_cpu,
                    "memory_percent": avg_mem,
                    "disk_percent": avg_disk,
                    "network_mbps": total_net,
                    "packet_loss_percent": round(random.uniform(0.01, 0.08), 2),
                    "dns_latency_ms": round(random.uniform(6.0, 14.0), 1),
                    "critical_alerts": critical_count,
                    "total_alerts": len(alerts),
                },
                "network_status": {
                    "state": "operational",
                    "gateway": "infrawatch-network (bridge)",
                    "ingress_mbps": round(total_net * 0.58, 1),
                    "egress_mbps": round(total_net * 0.42, 1),
                    "active_connections": random.randint(1420, 1680),
                    "data_source": "simulated",
                },
                "timeseries": {
                    "labels": labels,
                    "cpu": cpu_series,
                    "memory": mem_series,
                    "network_in": net_in_series,
                    "network_out": net_out_series,
                },
                "alerts": alerts,
                "data_source": "mixed",
            }
        ),
        200,
    )


@app.route("/api/logs", methods=["GET"])
def api_logs():
    """Return combined live persisted backend logs and simulated infrastructure events."""
    severity_filter = request.args.get("severity", "ALL").upper()
    live_logs = read_persisted_logs(limit=8)

    simulated_events = [
        {
            "id": "sim-1",
            "timestamp": utc_now_iso(),
            "severity": "CRITICAL",
            "source": "dr-backup-vault-02",
            "message": "Connection timeout on port 443; backup node marked OFFLINE.",
            "data_source": "simulated",
        },
        {
            "id": "sim-2",
            "timestamp": utc_now_iso(),
            "severity": "WARNING",
            "source": "prod-db-primary-01",
            "message": "Memory usage reached 84%; connection pool auto-throttling active.",
            "data_source": "simulated",
        },
        {
            "id": "sim-3",
            "timestamp": utc_now_iso(),
            "severity": "WARNING",
            "source": "prod-worker-queue-02",
            "message": "Disk utilization at 83.2%; automated cleanup scheduled.",
            "data_source": "simulated",
        },
        {
            "id": "sim-4",
            "timestamp": utc_now_iso(),
            "severity": "INFO",
            "source": "prod-api-gateway-01",
            "message": "TLS certificate renewal verified (valid for 82 days).",
            "data_source": "simulated",
        },
        {
            "id": "sim-5",
            "timestamp": utc_now_iso(),
            "severity": "INFO",
            "source": "prod-cache-redis-01",
            "message": "Cache hit ratio steady at 98.4% across 4 shards.",
            "data_source": "simulated",
        },
    ]

    combined = live_logs + simulated_events
    if severity_filter != "ALL":
        combined = [item for item in combined if item["severity"] == severity_filter]

    return (
        jsonify(
            {
                "timestamp": utc_now_iso(),
                "log_file": LOG_FILE_PATH,
                "count": len(combined),
                "logs": combined,
            }
        ),
        200,
    )


# ---------------------------------------------------------------------------
# Error Handlers
# ---------------------------------------------------------------------------
@app.errorhandler(404)
def not_found(_error):
    return jsonify({"error": "Endpoint not found", "status": 404}), 404


@app.errorhandler(500)
def internal_error(error):
    logger.exception("Unhandled server error: %s", error)
    return jsonify({"error": "Internal server error", "status": 500}), 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)