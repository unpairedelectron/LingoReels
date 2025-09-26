# Production Dockerfile for LingoReels
# Includes ffmpeg for media processing

FROM node:20-alpine AS base

# ffmpeg for processing
RUN apk add --no-cache ffmpeg

WORKDIR /app
COPY package*.json ./

# Install deps
RUN npm ci

# Copy source
COPY . .

# Build
RUN npm run build

# Runtime image
FROM node:20-alpine AS runtime
RUN apk add --no-cache ffmpeg
WORKDIR /app
ENV NODE_ENV=production

# Copy node_modules and build
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/.next ./.next
COPY --from=base /app/public ./public
COPY --from=base /app/package*.json ./

# Output and uploads directories (mounted as volumes in production if needed)
RUN mkdir -p /app/output /app/uploads

EXPOSE 3000
CMD ["npm", "start"]
