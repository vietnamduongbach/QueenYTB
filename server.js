import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetch } from "undici";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT) || 3210;
const bindHost = "127.0.0.1";
const apiBase = String(process.env.QUEENYTB_API || "https://youtubeapi.queensoft.me").replace(/\/$/, "");

app.use((req, res, next) => {
  const ip = req.socket.remoteAddress || "";
  if (ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1") return next();
  res.status(403).json({ error: "QueenYTB chỉ chạy trên thiết bị này." });
});

app.use(express.static(path.join(__dirname, "public")));

function copyHeader(upstream, res, name) {
  const value = upstream.headers.get(name);
  if (value) res.setHeader(name, value);
}

async function proxyApi(req, res) {
  const target = apiBase + req.originalUrl;
  try {
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      redirect: "follow"
    });

    res.status(upstream.status);
    copyHeader(upstream, res, "content-type");
    copyHeader(upstream, res, "content-length");
    copyHeader(upstream, res, "content-range");
    copyHeader(upstream, res, "accept-ranges");
    copyHeader(upstream, res, "cache-control");

    if (req.method === "HEAD" || !upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    req.on("close", () => reader.cancel().catch(() => {}));
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise((resolve) => res.once("drain", resolve));
      }
    }
    res.end();
  } catch (error) {
    if (!res.headersSent) {
      res.status(503).json({ error: "Không gọi được API QueenYTB.", detail: error.message });
    } else {
      res.destroy();
    }
  }
}

app.get("/api/health", async (_req, res) => {
  try {
    const upstream = await fetch(apiBase + "/api/health");
    const data = await upstream.json();
    res.status(upstream.status).json({
      ...data,
      client: "QueenYTB",
      apiBase
    });
  } catch (error) {
    res.status(503).json({ ok: false, error: "Không gọi được API.", detail: error.message, apiBase });
  }
});

app.get("/api/search", proxyApi);
app.get("/api/streams/:videoId", proxyApi);
app.get("/api/mp4/:videoId", proxyApi);
app.get("/api/stream/:videoId", proxyApi);
app.head("/api/stream/:videoId", proxyApi);
app.get("/api/media/:videoId/:itag", proxyApi);
app.head("/api/media/:videoId/:itag", proxyApi);

app.listen(port, bindHost, () => {
  console.log(`QueenYTB đang chạy tại http://127.0.0.1:${port}`);
  console.log(`API: ${apiBase}`);
});
