<div align="center">
  <svg width="72" height="72" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
    <rect width="64" height="64" rx="14" fill="#111318" stroke="#641E2B" stroke-width="2"/>
    <path d="M32 7L53 15.5V31.5C53 45.2 43.9 54.6 32 58.5C20.1 54.6 11 45.2 11 31.5V15.5L32 7Z" fill="#252932" stroke="#E32636" stroke-width="2.6"/>
    <rect x="21" y="18" width="22" height="5.5" rx="1.5" fill="#F8F9FC"/>
    <circle cx="24.5" cy="20.75" r="1.3" fill="#E32636"/>
    <path d="M15 35.5H22.5L26.5 26.5L31.5 43.5L36.5 31L39.5 35.5H49" fill="none" stroke="#E32636" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
  <h1>InfraWatch</h1>
  <p><strong>Enterprise Infrastructure Health Monitoring Platform</strong></p>
  <p>Built with HTML5, CSS3, JavaScript, Chart.js, Nginx, Python Flask, and Docker Compose</p>
</div>

---

## Project Overview

**InfraWatch** is a containerized infrastructure health monitoring dashboard designed with a **Crimson Tech** dark enterprise interface. It combines **live self-diagnostics** (real Flask API health probes, host disk/memory checks, and persistent log volume writing) with **realistic simulated fleet telemetry** (multi-region servers, microservices, network throughput, and incident alerts).

Every metric in the UI and JSON API is explicitly tagged as **`LIVE CHECK`** or **`SIMULATED`** so operators always know what is real versus sample telemetry.

---

## Core Features

- **Executive Overview Dashboard**: Total servers, active servers, offline servers, critical alerts, system uptime %, and live API health latency.
- **Resource & Network Telemetry**: CPU, memory, and disk utilization bars plus interactive **Chart.js** time-series and fleet distribution charts.
- **Server Fleet Monitor**: Searchable and status-filterable table covering 8 nodes (`online`, `warning`, `offline`).
- **Service & API Health**: Live probe cards for `/api/health`, `/nginx-health`, persistent log storage, and downstream microservices.
- **Persistent Activity Logs**: Reads real entries written to `./logs/infrawatch.log` inside a Docker bind-mounted volume alongside simulated infrastructure events.
- **Notifications & Alerts**: Critical incident banner, notification bell drawer, and toast alerts.
- **Responsive Crimson Tech UI**: Collapsible sidebar navigation, mobile drawer, and Operator Login screen preview.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript, Chart.js |
| **Web Server / Proxy** | Nginx (`nginx:1.27-alpine`) |
| **Backend API** | Python 3.12, Flask, Flask-CORS, Gunicorn |
| **Containerization** | Docker, Custom Dockerfiles, Docker Compose |
| **Networking & Storage** | Docker Bridge Network (`infrawatch-network`), Persistent Volume (`./logs:/app/logs`) |
| **Version Control & Registry** | Git, GitHub, Docker Hub |

---

## Architecture

```text
+-------------------------------------------------------------------+
|                        User Browser                               |
|             http://localhost:8080  (Dashboard UI)                 |
+---------------------------------+---------------------------------+
                                  | HTTP (Port 8080 -> 80)
                                  v
+-------------------------------------------------------------------+
|  Container: infrawatch-frontend (Nginx)                           |
|  - Serves index.html, style.css, script.js                        |
|  - Proxies /api/*  --->  http://backend:5000/api/*                |
+---------------------------------+---------------------------------+
                                  | Docker Bridge Network
                                  | (infrawatch-network)
                                  v
+-------------------------------------------------------------------+
|  Container: infrawatch-backend (Python Flask + Gunicorn)          |
|  - GET /api/health    GET /api/servers    GET /api/services       |
|  - GET /api/metrics   GET /api/logs                               |
+---------------------------------+---------------------------------+
                                  | Persistent Volume Mount
                                  v
                         ./logs/infrawatch.log
```

---

## Quick Start with Docker Compose

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running
- Git Bash (or PowerShell / Terminal)

### 1. Build and Start Both Containers
```bash
docker compose up --build -d
```

### 2. Verify Running Containers & Health Status
```bash
docker compose ps
```
Wait until both `infrawatch-backend` and `infrawatch-frontend` show `(healthy)`.

### 3. Open the Application
- **Dashboard UI**: [http://localhost:8080](http://localhost:8080)
- **Live Backend Health API (direct)**: [http://localhost:5000/api/health](http://localhost:5000/api/health)
- **Live Backend Health API (via Nginx proxy)**: [http://localhost:8080/api/health](http://localhost:8080/api/health)

### 4. Stop Containers (Logs Remain Saved in `./logs/`)
```bash
docker compose down
```

---

## Backend API Endpoints

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Live Flask health check, uptime, hostname, and log volume status |
| `/api/servers` | `GET` | Server fleet inventory and aggregate server counts |
| `/api/services` | `GET` | Microservice & API endpoint availability and latency |
| `/api/metrics` | `GET` | CPU, memory, disk, network throughput, time-series arrays, and alerts |
| `/api/logs` | `GET` | Persistent log lines from `infrawatch.log` + simulated events (`?severity=ALL\|INFO\|WARNING\|CRITICAL`) |

---

## Docker Hub Images

The InfraWatch application is published as two Docker images:

| Component | Docker Hub Image |
|---|---|
| Backend API | [infrawatch-backend](https://hub.docker.com/r/ashfakahamed/infrawatch-backend) |
| Frontend Dashboard | [infrawatch-frontend](https://hub.docker.com/r/ashfakahamed/infrawatch-frontend) |

### Pull the Images

```bash
docker pull ashfakahamed/infrawatch-backend:1.0
docker pull ashfakahamed/infrawatch-frontend:1.0
```

## Publishing Custom Images to Docker Hub

Replace `<your-dockerhub-username>` with your actual Docker Hub username:

```bash
# 1. Log in to Docker Hub (enter your username and password/access token when prompted)
docker login

# 2. Tag the locally built images
docker tag infrawatch-backend:1.0 <your-dockerhub-username>/infrawatch-backend:1.0
docker tag infrawatch-frontend:1.0 <your-dockerhub-username>/infrawatch-frontend:1.0

# 3. Push both images to Docker Hub
docker push <your-dockerhub-username>/infrawatch-backend:1.0
docker push <your-dockerhub-username>/infrawatch-frontend:1.0
```

---

## Publishing Source Code to GitHub

```bash
git init
git add .
git commit -m "Initial commit: InfraWatch infrastructure health monitoring platform"
git branch -M main
git remote add origin https://github.com/<your-github-username>/InfraWatch.git
git push -u origin main
```

---

## Screenshots

### 1. Infrastructure Overview Dashboard
![InfraWatch Dashboard](screenshots/01-infrastructure-overview.png)

### 2. System Performance & Network Telemetry
![System Performance](screenshots/02-system-performance.png)

### 3. Server Fleet Monitoring
![Server Monitoring](screenshots/03-server-monitoring.png)

### 4. Services & Alerts
![Services and Alerts](screenshots/04-services-and-alerts.png)

### 5. Docker Containers
![Docker Containers](screenshots/05-docker-containers.png)
---

## Future Improvements

- Real multi-node agent collection via Prometheus / Node Exporter
- Role-based authentication (JWT / OAuth2)
- Automated CI/CD pipeline with GitHub Actions
- Kubernetes Helm chart deployment