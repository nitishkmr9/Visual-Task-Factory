FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

COPY . /tmp/env_context
RUN if [ -f /tmp/env_context/repo/pyproject.toml ]; then \
      cp -a /tmp/env_context/repo/. /app/; \
    else \
      git clone --depth 1 https://github.com/pallets/click.git /app; \
    fi \
    && rm -rf /tmp/env_context \
    && pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -e . pytest
