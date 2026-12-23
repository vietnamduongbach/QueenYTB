import express from "express";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { fetch } from "undici";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3210;
const bindHost = "127.0.0.1";
const apiBase = String(process.env.QUEENYTB_API || "https://youtubeapi.queensoft.me").replace(/\/$/, "");
const ffmpegBin = process.env.FFMPEG || "ffmpeg";
const sessions = new Map();
const playDir = path.join(os.tmpdir(), "queenytb-sessions");
const mediaAgent = "Mozilla/5.0";

fs.mkdirSync(playDir, { recursive: true });

app.use((req, res, next) => {
  const ip = req.socket.remoteAddress || "";
  if (ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1") return next();
  res.status(403).json({ error: "QueenYTB chỉ chạy trên thiết bị này." });
});

app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

function copyHeader(upstream, res, name) {
  const value = upstream.headers.get(name);
  if (value) res.setHeader(name, value);
}

function timeoutFor(url) {
  if (url.includes("/api/health")) return 8000;
  if (url.includes("/api/search")) return 15000;
  if (url.includes("/api/streams/")) return 20000;
  return 15000;
}

async function proxyApi(req, res) {
  const target = apiBase + req.originalUrl;
  try {
    const upstream = await fetch(target, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutFor(req.originalUrl))
    });
    res.status(upstream.status);
    copyHeader(upstream, res, "content-type");
    copyHeader(upstream, res, "cache-control");
    const text = await upstream.text();
    res.send(text);
  } catch (error) {
    const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
    res.status(503).json({
      error: timedOut ? "Hết thời gian chờ." : "Không gọi được máy chủ.",
      code: timedOut ? "STREAM_TIMEOUT" : "PROXY_CONNECTION"
    });
  }
}

function allowedMediaUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (
      url.hostname === "googlevideo.com" ||
      url.hostname.endsWith(".googlevideo.com")
    );
  } catch {
    return false;
  }
}

function fileSize(file) {
  try { return fs.statSync(file).size; } catch { return 0; }
}

function removeFile(file) {
  if (!file) return;
  const remove = (attempt) => {
    fs.unlink(file, (error) => {
      if (error && attempt < 8) setTimeout(() => remove(attempt + 1), 150);
    });
  };
  remove(0);
}

function stopSession(session) {
  if (!session) return;
  if (session.proc && !session.proc.killed) session.proc.kill("SIGKILL");
  session.proc = null;
  removeFile(session.file);
}

function startMux(session, startAt) {
  if (session.proc && !session.proc.killed) session.proc.kill("SIGKILL");
  session.proc = null;
  removeFile(session.file);
  session.startAt = startAt;
  session.muxDone = false;
  session.muxError = "";
  session.file = path.join(playDir, session.id + ".mp4");
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-user_agent", mediaAgent];
  if (startAt > 0.25) args.push("-ss", startAt.toFixed(3));
  args.push("-i", session.videoUrl);
  if (startAt > 0.25) args.push("-ss", startAt.toFixed(3));
  args.push(
    "-i", session.audioUrl,
    "-map", "0:v:0", "-map", "1:a:0",
    "-c", "copy",
    "-f", "mp4",
    "-movflags", "frag_keyframe+empty_moov+default_base_moof",
    session.file
  );
  const proc = spawn(ffmpegBin, args, { stdio: ["ignore", "ignore", "pipe"] });
  session.proc = proc;
  proc.stderr.on("data", () => {});
  proc.on("close", (code) => {
    if (session.proc === proc) session.proc = null;
    session.muxDone = true;
    if (code || fileSize(session.file) < 1024) session.muxError = "Không ghép được luồng trên máy này.";
  });
  proc.on("error", () => {
    if (session.proc === proc) session.proc = null;
    session.muxDone = true;
    session.muxError = "Không mở được trình ghép luồng trên máy này.";
  });
}

function waitFor(session, minSize, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const size = fileSize(session.file);
      if (size >= minSize) return resolve(size);
      if (session.muxDone) {
        if (size >= 1024 && !session.muxError) return resolve(size);
        return reject(new Error(session.muxError || "Không ghép được luồng trên máy này."));
      }
      if (Date.now() - started > timeoutMs) return reject(new Error("Hết thời gian chờ luồng."));
      setTimeout(tick, 80);
    };
    tick();
  });
}

function parseRange(header, size) {
  if (!header) return { start: 0, end: Math.max(0, size - 1), ranged: false };
  const match = /bytes=(\d*)-(\d*)/.exec(header);
  if (!match) return { start: 0, end: Math.max(0, size - 1), ranged: false };
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : Math.max(0, size - 1);
  return { start, end, ranged: true };
}

function sendFileRange(req, res, session) {
  const size = fileSize(session.file);
  const range = parseRange(req.headers.range, size);
  if (range.start >= size || range.start < 0) {
    res.status(416).setHeader("Content-Range", "bytes */" + size);
    res.end();
    return;
  }
  const end = Math.min(range.end, size - 1);
  res.status(range.ranged ? 206 : 200);
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Length", String(end - range.start + 1));
  if (range.ranged) res.setHeader("Content-Range", "bytes " + range.start + "-" + end + "/" + size);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(session.file, { start: range.start, end }).pipe(res);
}

function streamGrowing(req, res, session) {
  res.status(200);
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Accept-Ranges", "none");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  let offset = 0;
  let closed = false;
  req.on("close", () => { closed = true; });
  const pump = () => {
    if (closed) return;
    const size = fileSize(session.file);
    if (size > offset) {
      const stream = fs.createReadStream(session.file, { start: offset, end: size - 1 });
      offset = size;
      stream.on("end", pump);
      stream.on("error", () => { if (!res.writableEnded) res.end(); });
      stream.pipe(res, { end: false });
      return;
    }
    if (session.muxDone) {
      res.end();
      return;
    }
    setTimeout(pump, 80);
  };
  pump();
}

app.get("/api/health", proxyApi);
app.get("/api/search", proxyApi);
app.get("/api/streams/:videoId", proxyApi);

app.post("/local/session", (req, res) => {
  const videoUrl = String(req.body?.videoUrl || "");
  const audioUrl = String(req.body?.audioUrl || "");
  const videoId = String(req.body?.videoId || "");
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || !allowedMediaUrl(videoUrl) || !allowedMediaUrl(audioUrl)) {
    return res.status(400).json({ error: "Thiếu cặp luồng hình và tiếng." });
  }
  const id = randomBytes(8).toString("hex");
  const session = {
    id, videoId, videoUrl, audioUrl, proc: null, file: "",
    startAt: 0, muxDone: false, muxError: "", created: Date.now()
  };
  sessions.set(id, session);
  startMux(session, 0);
  res.json({ id, playUrl: "/local/play/" + id });
});

async function handlePlay(req, res) {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: "Phiên phát không còn." });
  const startAt = Math.max(0, Number(req.query.t) || 0);
  if (startAt > 0.25 && Math.abs((session.startAt || 0) - startAt) > 0.2) startMux(session, startAt);
  else if (!session.proc && !session.muxDone) startMux(session, session.startAt || 0);
  try {
    if (session.muxDone) {
      if (session.muxError || fileSize(session.file) < 1024) {
        return res.status(503).json({ error: session.muxError || "Không ghép được luồng trên máy này.", code: "STREAM_LOOKUP_FAILED" });
      }
      return sendFileRange(req, res, session);
    }
    const rangeStart = parseRange(req.headers.range, 0).start;
    if (rangeStart > 0) {
      await waitFor(session, rangeStart + 1, 30000).catch(() => {});
      if (session.muxDone && !session.muxError) return sendFileRange(req, res, session);
    }
    await waitFor(session, 96 * 1024, 25000);
    if (session.muxDone) {
      if (session.muxError || fileSize(session.file) < 1024) {
        return res.status(503).json({ error: session.muxError || "Không ghép được luồng trên máy này.", code: "STREAM_LOOKUP_FAILED" });
      }
      return sendFileRange(req, res, session);
    }
    streamGrowing(req, res, session);
  } catch (error) {
    if (!res.headersSent) {
      res.status(503).json({ error: error.message || "Không phát được.", code: "STREAM_LOOKUP_FAILED" });
    }
  }
}

app.get("/local/play/:id", handlePlay);
app.head("/local/play/:id", handlePlay);

app.post("/local/session/:id/stop", (req, res) => {
  const session = sessions.get(req.params.id);
  stopSession(session);
  sessions.delete(req.params.id);
  res.json({ ok: true });
});

setInterval(() => {
  const expireBefore = Date.now() - 30 * 60 * 1000;
  for (const [id, session] of sessions) {
    if (session.created < expireBefore) {
      stopSession(session);
      sessions.delete(id);
    }
  }
}, 60000).unref();

app.listen(port, bindHost, () => {
  console.log(`QueenYTB đang chạy tại http://127.0.0.1:${port}`);
});
