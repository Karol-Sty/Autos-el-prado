# ── Build stage ───────────────────────────────────────────────
FROM python:3.12.3-slim AS builder

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --break-system-packages -r requirements.txt

# ── Runtime stage ─────────────────────────────────────────────
FROM python:3.12.3-slim

# Crear usuario no-root para seguridad
RUN addgroup --system appgroup && adduser --system --ingroup appgroup appuser

WORKDIR /app

# Copiar dependencias instaladas desde builder
COPY --from=builder /usr/local/lib/python3.12 /usr/local/lib/python3.12
COPY --from=builder /usr/local/bin /usr/local/bin

# Copiar código fuente
COPY --chown=appuser:appgroup . .

USER appuser

EXPOSE 8000

# --workers 2: dos workers para atender requests mientras uno hace entrenamiento LSTM
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
