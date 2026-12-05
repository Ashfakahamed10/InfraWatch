# Official lightweight Nginx Alpine image
FROM nginx:1.27-alpine

# Replace default Nginx config with InfraWatch reverse-proxy config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy static frontend assets into Nginx web root
COPY index.html style.css script.js /usr/share/nginx/html/

# Expose HTTP port 80 inside the container
EXPOSE 80

# Built-in Docker health check for the frontend web server
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1/nginx-health || exit 1

# Run Nginx in the foreground so the container stays alive
CMD ["nginx", "-g", "daemon off;"]