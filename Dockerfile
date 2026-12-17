FROM python:3.12-slim
WORKDIR /app
COPY app.py rubric.py sessions.py debate.py index.html style.css app.js panel3d.js ./
ENV PYTHONUNBUFFERED=1 RAPID_PITCH_DATA=/data/sessions.sqlite3
RUN mkdir /data && chown 65534:65534 /data
USER 65534:65534
EXPOSE 8765
CMD ["python", "app.py", "--no-browser", "--bind", "0.0.0.0"]
