# RiceFlow Admin

[![CI](https://github.com/microxxd300/rice_flow_admin/actions/workflows/ci.yml/badge.svg)](https://github.com/microxxd300/rice_flow_admin/actions/workflows/ci.yml)
[![CodeQL](https://github.com/microxxd300/rice_flow_admin/actions/workflows/codeql.yml/badge.svg)](https://github.com/microxxd300/rice_flow_admin/actions/workflows/codeql.yml)

The website for the administrators and validators of RiceFlow, a rice farming system for Panabo City, Davao del Norte. It shows the farms, crops and problems of the season, and keeps the accounts, rice varieties and suitability rules correct. It talks to the [RiceFlow backend](https://github.com/microxxd300/rice_flow_backend) API.

Capstone project: *GIS-Based Land Suitability Analysis and Mobile Application for Rice Farming in Panabo City, Davao del Norte*.

## Live system

| Part | URL |
|---|---|
| Admin website | https://admin.riceflow.me |
| Landing page, APK download, demo video and user manual | https://riceflow.me |
| Backend API | https://api.riceflow.me/api/ |

Related repositories: [backend](https://github.com/microxxd300/rice_flow_backend), [mobile app](https://github.com/microxxd300/rice_flow_frontend_app), [landing page](https://github.com/microxxd300/riceflow-landing).

## Features

| Page | What it does | Administrator | Validator |
|---|---|---|---|
| Sign in | Staff accounts only. A temporary password must be replaced before anything else opens | Yes | Yes |
| Dashboard | Crops at each stage, farms that need attention, harvest totals, the yield model and service status | Yes | Yes |
| Farm Map | All pinned farms as pins, a heatmap or clusters, with search | View, delete | View |
| Farm Cycles | Every crop with its variety, stage, dates and harvest | View, delete | View |
| Users | Add accounts (RiceFlow emails a temporary password), edit, turn off or remove them | Yes | No |
| Rice Varieties | The varieties RiceFlow can recommend, with CSV export | Add, edit, hide, import | Edit |
| Suitability Rules | The ranges and weights behind the Rice Suitability Index score | Edit | View |
| Activity Log | Who did what, when, and if it worked, with search and filters. Entries cannot be changed | Yes | No |
| Notifications | The bell and its unread count update by themselves every 15 seconds | Yes | Yes |
| Change password | Signs out the other devices of the account | Yes | Yes |

## Technologies

React 19, Vite 8, React Router 7, Tailwind CSS 4, Leaflet (maps), Vitest, ESLint, Docker and nginx.

## System requirements

| To | Needs |
|---|---|
| Use the website | A current Chrome, Edge or Firefox, and a staff account |
| Develop | Node.js 22 or newer, npm, Git, and a running backend |

## Run it locally

```bash
git clone https://github.com/microxxd300/rice_flow_admin.git
cd rice_flow_admin
npm ci
npm run dev        # http://localhost:5173
```

By default it calls the Django server at `http://localhost:8000/api`. To run the backend and its database, follow the [backend README](https://github.com/microxxd300/rice_flow_backend#local-setup).

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `VITE_API_URL` | No | Address of the backend API. Copy `.env.example` to `.env` to set it. Empty uses `http://localhost:8000/api` in development and `/api` in the Docker build |

## Checks

CI runs on every push and pull request: lint, tests (Vitest), build, Docker image build, `npm audit`, gitleaks, and CodeQL. Run the same checks locally with `npm run lint && npm test && npm run build`.

Branching, commit messages, and releases follow the [backend strategy](https://github.com/microxxd300/rice_flow_backend#branching-strategy): `main` (production), `develop` (integration), and `feature/`, `fix/`, `hotfix/` branches merged by pull request.

## Docker

The [Dockerfile](Dockerfile) is a multi-stage build: Node builds the app, then nginx serves the static files. [nginx.conf](nginx.conf) sends unknown paths to `index.html` so React Router routes survive a refresh, and proxies `/api`, `/admin`, and `/static` to the `backend` service.

The full stack (this frontend, backend, PostgreSQL, Redis) runs from the backend repo's `docker-compose.yml`. Clone both repos side by side, then follow "Run the full stack with Docker" in the backend README.

## Team

Bachelor of Science in Information Technology, Institute of Computing, Davao del Norte State College (DNSC), Panabo City, Davao del Norte.

| Name | Role |
|---|---|
| Chenybabes Dalogdug | Systems Analyst |
| Kurt Lumpayao | System Developer |
| Laiza Pueblo | Documentarian |
| Jonilyn Dabalos | Project Adviser |
