FROM python:3.13-slim

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY endpoints.py image_agent.py main.py ./

ENV PORT=8088
EXPOSE 8088

RUN useradd --create-home --uid 10001 agent
USER agent

CMD ["python", "main.py"]
