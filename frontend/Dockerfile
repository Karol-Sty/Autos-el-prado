# ── Etapa 1: Build de React ──────────────────────────────────
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci --silent

COPY . .
RUN npm run build

# ── Etapa 2: Nginx sirve el build estático ───────────────────
FROM nginx:1.25-alpine

# Eliminar configuración por defecto de Nginx
RUN rm /etc/nginx/conf.d/default.conf

# El archivo nginx.conf se monta como volumen en docker-compose
# para facilitar cambios sin reconstruir la imagen.
# Aquí se incluye una copia de respaldo para uso standalone.
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
