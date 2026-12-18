# Lebensmittelverwaltung – Home-Assistant-Add-on
# Schritt 1: Frontend bauen
FROM node:22-alpine AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx vite build

# Schritt 2: Laufzeit (Python + FastAPI)
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/app ./app
COPY --from=frontend /src/dist ./frontend
COPY run.sh /run.sh
RUN chmod a+x /run.sh
ENV LMV_FRONTEND_DIST=/app/frontend
CMD ["/run.sh"]
