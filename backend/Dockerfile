# Official lightweight Python base image
FROM python:3.12-slim

# Prevent Python from buffering stdout/stderr so logs appear immediately in Docker
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    LOG_DIR=/app/logs \
    PORT=5000

# Set the working directory inside the container
WORKDIR /app

# Install Python dependencies first (improves Docker build layer caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend source code
COPY app.py .

# Create persistent log directory inside the container
RUN mkdir -p /app/logs

# Document the port Flask/Gunicorn listens on
EXPOSE 5000

# Built-in Docker health check calling our live /api/health endpoint
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:5000/api/health', timeout=3)" || exit 1

# Start the Flask app with Gunicorn production WSGI server
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "--threads", "4", "app:app"]