# LiveKit Cloud worker for Clara. Do not copy .env files; secrets are injected at runtime.
FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

RUN adduser --disabled-password --gecos "" --home /app --shell /sbin/nologin --uid 10001 appuser

COPY requirements.txt livekit_plugins_mazed-0.1.0-py3-none-any.whl ./
COPY agent.py call_translate.py deal_state.py seller_bridge.py tools.py translate.py ./

RUN pip install --no-cache-dir -r requirements.txt \
    && chown -R appuser:appuser /app

USER appuser

CMD ["python", "agent.py", "start"]
