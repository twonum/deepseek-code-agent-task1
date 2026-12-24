FROM node:18-alpine

WORKDIR /app

# Copy application source.
COPY package.json ./
COPY main.js ./
COPY preload.js ./
COPY src ./src
COPY renderer ./renderer
COPY data ./data

# Install only the Electron development dependency (runtime has no npm deps).
RUN npm install --production=false

EXPOSE 8080

CMD ["npm", "start"]
