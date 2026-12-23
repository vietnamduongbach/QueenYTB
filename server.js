import "dotenv/config";
import { execFileSync } from "node:child_process";
import dns from "node:dns";
import express from "express";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Agent, setGlobalDispatcher } from "undici";
import { Innertube } from "youtubei.js";
import { Ytdl, createPoTokenProvider } from "@distube/ytdl-core";
import ffmpeg from "fluent-ffmpeg";

// QueenYTB talks to YouTube over IPv4 and listens only on this device.
dns.setDefaultResultOrder("ipv4first");
setGlobalDispatcher(new Agent({ connect: { family: 4, autoSelectFamily: false } }));

const require = createRequire(import.meta.url);

function resolveFfmpegPath() {
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    const bundled = require("ffmpeg-static");
    if (bundled) candidates.push(bundled);
  } catch {}
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return "ffmpeg";
}

function ffmpegWorks(bin) {
  try {
    execFileSync(bin, ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const ffmpegPath = resolveFfmpegPath();
const ffmpegReady = ffmpegWorks(ffmpegPath);
if (ffmpegReady) ffmpeg.setFfmpegPath(ffmpegPath);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set("trust proxy", 1);
const port = Number(process.env.PORT) || 3210;
const bindHost = "127.0.0.1";
const cacheMaxMb = Number(process.env.CACHE_MAX_MB) || 2048;
const SEARCH_LIMIT = 50;

app.use((req, res, next) => {
  const ip = req.socket.remoteAddress || "";
  if (ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1") return next();
  res.status(403).json({ error: "Ứng dụng chỉ chạy trên máy này." });
});

app.use(express.static(path.join(__dirname, "public")));

const ytdlOptions = {};
if (typeof createPoTokenProvider === "function") {
  ytdlOptions.poTokenProvider = createPoTokenProvider();
}
const ytdl = new Ytdl(ytdlOptions);

// --- KHỞI TẠO INNERTUBE ĐỂ TÌM KIẾM NHANH ---
let ytInstance = null;
async function getSearchClient() {
  if (!ytInstance) {
    ytInstance = await Innertube.create({ retrieve_player: false });
  }
  return ytInstance;
}

function isValidVideoId(id) {
  return typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id);
}

function parseDurationText(text) {
  if (typeof text !== "string") return null;
  const cleaned = text.trim().replace(/,/g, "");
  if (!/^\d{1,3}(?::\d{2}){1,2}$/.test(cleaned)) return null;
  const parts = cleaned.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function formatDurationSeconds(total) {
  const seconds = Math.max(0, Math.floor(Number(total) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function durationFromSearchItem(item) {
  let text = "";
  let seconds = null;
  const raw = item?.duration;

  if (raw && typeof raw === "object") {
    const objectText = typeof raw.text === "string" ? raw.text : "";
    if (objectText.trim()) text = objectText.trim();
    if (!text && typeof raw.toString === "function") {
      const asText = String(raw).trim();
      if (asText && asText !== "[object Object]") text = asText;
    }
    const n = Number(raw.seconds);
    if (Number.isFinite(n) && n > 0) seconds = Math.floor(n);
  } else if (typeof raw === "string" && raw.trim()) {
    text = raw.trim();
  } else if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    seconds = Math.floor(raw);
  }

  if (!text && item?.length_text) {
    const lengthText = typeof item.length_text === "string" ? item.length_text : String(item.length_text);
    if (lengthText && lengthText !== "[object Object]") text = lengthText.trim();
  }

  if ((seconds == null || seconds <= 0) && text) {
    const parsed = parseDurationText(text);
    if (parsed != null && parsed > 0) seconds = parsed;
  }
  if (!text && seconds != null && seconds > 0) {
    text = formatDurationSeconds(seconds);
  }

  return {
    duration: text,
    durationSeconds: seconds != null && seconds > 0 ? seconds : null
  };
}

function isSearchVideoItem(item) {
  const type = item?.type || item?.constructor?.name || "";
  if (type === "LockupView") return item.content_type === "VIDEO";
  if (typeof item?.content_type === "string" && item.content_type && item.content_type !== "VIDEO") {
    return false;
  }
  return true;
}

function titleFromSearchItem(item) {
  if (typeof item?.title === "string" && item.title.trim()) return item.title.trim();
  const text = item?.title?.text || item?.title?.runs?.map((r) => r.text).join("") || item?.metadata?.title?.text || "";
  return String(text || "").trim();
}

function channelFromSearchItem(item) {
  return item?.author?.name || item?.channel?.name || item?.short_byline?.text || "";
}

function thumbnailFromSearchItem(item, videoId) {
  if (Array.isArray(item?.thumbnails) && item.thumbnails[0]?.url) return item.thumbnails[0].url;
  const image = item?.content_image;
  const thumbs = image?.image || image?.primary_thumbnail?.image;
  if (Array.isArray(thumbs) && thumbs[0]?.url) return thumbs[0].url;
  return buildThumbUrl(videoId);
}

function buildWatchUrl(videoId) {
  return ["https://youtube.com", "/watch?v=", videoId].join("");
}

function buildThumbUrl(videoId) {
  return ["https://ytimg.com", "/vi/", videoId, "/hqdefault.jpg"].join("");
}

// --- CHỌN ĐỊNH DẠNG VIDEO TỐI ĐA 1080P + AUDIO TỐT NHẤT ---
const infoCache = new Map();
const CACHE_TTL_MS = 4 * 60 * 60 * 1000;

function selectFormatsUpTo1080p(formats = []) {
  const valid = formats.filter((f) => f && typeof f.url === "string" && f.url.startsWith("http"));

  // 1. Tìm luồng Video MP4 tối đa 1080p (ưu tiên H.264/avc1 để tương thích mọi trình duyệt)
  const videoTracks = valid
    .filter((f) => f.hasVideo && !f.hasAudio && (f.height || 0) <= 1080 && (f.container === "mp4" || (f.mimeType || "").includes("video/mp4")))
    .sort((a, b) => {
      if ((b.height || 0) !== (a.height || 0)) return (b.height || 0) - (a.height || 0);
      const aAvc = (a.codecs || "").includes("avc1") ? 1 : 0;
      const bAvc = (b.codecs || "").includes("avc1") ? 1 : 0;
      return bAvc - aAvc;
    });

  // 2. Tìm luồng Audio M4A/MP4 tốt nhất
  const audioTracks = valid
    .filter((f) => !f.hasVideo && f.hasAudio && (f.container === "mp4" || f.container === "m4a" || (f.mimeType || "").includes("audio/mp4")))
    .sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));

  // 3. Tìm luồng gộp sẵn (muxed MP4 <= 1080p)
  const muxedTracks = valid
    .filter((f) => f.hasVideo && f.hasAudio && (f.height || 0) <= 1080 && (f.container === "mp4" || (f.mimeType || "").includes("video/mp4")))
    .sort((a, b) => (b.height || 0) - (a.height || 0));

  // Nếu có video 1080p (cao hơn muxed 360p/720p) và có audio -> Trả về cặp tách rời để FFmpeg ghép
  if (videoTracks[0] && audioTracks[0]) {
    const bestMuxedHeight = muxedTracks[0]?.height || 0;
    if ((videoTracks[0].height || 0) > bestMuxedHeight) {
      return {
        mode: "mux",
        videoFormat: videoTracks[0],
        audioFormat: audioTracks[0],
        muxedFormat: muxedTracks[0] || null,
        quality: videoTracks[0].qualityLabel || `${videoTracks[0].height}p`
      };
    }
  }

  // Nếu video gốc chỉ có <= 720p hoặc có sẵn luồng gộp tốt nhất -> Phát trực tiếp không cần FFmpeg
  if (muxedTracks[0]) {
      return {
        mode: "direct",
        format: muxedTracks[0],
        muxedFormat: muxedTracks[0],
        quality: muxedTracks[0].qualityLabel || `${muxedTracks[0].height}p`
      };
  }

  // Dự phòng cuối nếu thiếu audio m4a thì lấy audio bất kỳ
  const anyAudio = valid.filter((f) => !f.hasVideo && f.hasAudio).sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));
  if (videoTracks[0] && anyAudio[0]) {
      return {
        mode: "mux",
        videoFormat: videoTracks[0],
        audioFormat: anyAudio[0],
        muxedFormat: muxedTracks[0] || null,
        quality: videoTracks[0].qualityLabel || `${videoTracks[0].height}p`
      };
  }

  return null;
}

async function getVideoStreamPlan(videoId) {
  const cached = infoCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const info = await ytdl.getInfo(buildWatchUrl(videoId));
  const selection = selectFormatsUpTo1080p(info.formats);
  if (!selection) return null;

  const data = { info, ...selection };
  infoCache.set(videoId, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  console.log(`[OK] ${videoId} -> Chế độ: ${selection.mode.toUpperCase()} | Chất lượng: ${selection.quality}`);
  return data;
}

const mediaDir = path.join(__dirname, "data", "cache");
fs.mkdirSync(mediaDir, { recursive: true });
for (const name of fs.readdirSync(mediaDir)) {
  if (name.endsWith(".tmp")) {
    try { fs.unlinkSync(path.join(mediaDir, name)); } catch {}
  }
}
const mediaJobs = new Map();
let cacheQueue = Promise.resolve();

function cachedMp4Path(videoId) {
  return path.join(mediaDir, `${videoId}.mp4`);
}

function localTrackUrl(videoId, track) {
  return `http://127.0.0.1:${port}/api/internal/${videoId}/${track}`;
}

function runFfmpegMux(plan, outputPath, videoId) {
  return new Promise((resolve, reject) => {
    ffmpeg()
      .input(localTrackUrl(videoId, "video"))
      .input(localTrackUrl(videoId, "audio"))
      .outputOptions([
        "-c:v copy",
        "-c:a aac",
        "-movflags +faststart",
        "-f mp4"
      ])
      .on("end", resolve)
      .on("error", reject)
      .save(outputPath);
  });
}

function downloadDirectToFile(plan, outputPath) {
  return new Promise((resolve, reject) => {
    const stream = ytdl.download(plan.info, { format: plan.format });
    const out = fs.createWriteStream(outputPath);
    stream.pipe(out);
    stream.on("error", reject);
    out.on("finish", resolve);
    out.on("error", reject);
  });
}

async function ensureSeekableMp4(videoId, plan) {
  const finalPath = cachedMp4Path(videoId);
  if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 0) {
    return finalPath;
  }
  if (mediaJobs.has(videoId)) return mediaJobs.get(videoId);

  const job = cacheQueue.then(async () => {
    if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 0) {
      return finalPath;
    }
    const tmpPath = `${finalPath}.${process.pid}.tmp`;
    try {
      if (plan.mode === "mux") {
        await runFfmpegMux(plan, tmpPath, videoId);
      } else {
        await downloadDirectToFile(plan, tmpPath);
      }
      if (!fs.existsSync(tmpPath) || fs.statSync(tmpPath).size <= 0) {
        throw new Error("Không tạo được file MP4 hoàn chỉnh.");
      }
      fs.renameSync(tmpPath, finalPath);
      pruneMediaCache();
      return finalPath;
    } catch (error) {
      try { fs.unlinkSync(tmpPath); } catch {}
      throw error;
    }
  }).finally(() => {
    mediaJobs.delete(videoId);
  });

  cacheQueue = job.catch(() => {});
  mediaJobs.set(videoId, job);
  return job;
}

function pruneMediaCache() {
  if (!(cacheMaxMb > 0)) return;
  const limit = cacheMaxMb * 1024 * 1024;
  const files = fs.readdirSync(mediaDir)
    .filter((name) => name.endsWith(".mp4"))
    .map((name) => {
      const filePath = path.join(mediaDir, name);
      const stat = fs.statSync(filePath);
      return { filePath, size: stat.size, mtime: stat.mtimeMs };
    })
    .sort((a, b) => a.mtime - b.mtime);
  let total = files.reduce((sum, file) => sum + file.size, 0);
  for (const file of files) {
    if (total <= limit) break;
    try {
      fs.unlinkSync(file.filePath);
      total -= file.size;
    } catch {}
  }
}

function cachedMp4Ready(videoId) {
  const filePath = cachedMp4Path(videoId);
  if (!(fs.existsSync(filePath) && fs.statSync(filePath).size > 0)) return null;
  try { fs.utimesSync(filePath, new Date(), new Date()); } catch {}
  return filePath;
}

function sendCachedMp4(res, filePath) {
  res.sendFile(filePath, {
    headers: {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

function serveDirectStream(req, res, info, format) {
  const streamOptions = { format };
  const totalSize = Number(format.contentLength);

  if (req.headers.range && totalSize > 0) {
    const parts = req.headers.range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${totalSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": "video/mp4",
      "Access-Control-Allow-Origin": "*"
    });
    streamOptions.range = { start, end };
  } else {
    const headers = {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Access-Control-Allow-Origin": "*"
    };
    if (totalSize > 0) headers["Content-Length"] = totalSize;
    res.writeHead(200, headers);
  }

  const stream = ytdl.download(info, streamOptions);
  stream.on("error", (err) => {
    console.error(`[Stream Error]:`, err.message);
    if (!res.headersSent) res.status(502).json({ error: "Lỗi luồng phát video." });
    else res.destroy();
  });
  stream.pipe(res);
}

function serveLiveMux(req, res, videoId, plan) {
  const startAt = Math.max(0, Number(req.query.t) || 0);
  res.writeHead(200, {
    "Content-Type": "video/mp4",
    "Transfer-Encoding": "chunked",
    "Access-Control-Allow-Origin": "*"
  });

  const command = ffmpeg()
    .input(localTrackUrl(videoId, "video"))
    .inputOptions(startAt > 0 ? ["-ss", String(startAt)] : [])
    .input(localTrackUrl(videoId, "audio"))
    .inputOptions(startAt > 0 ? ["-ss", String(startAt)] : [])
    .outputOptions([
      "-c:v copy",
      "-c:a aac",
      "-movflags frag_keyframe+empty_moov+default_base_moof",
      "-f mp4"
    ])
    .on("error", (err) => {
      if (!err.message.includes("Output stream closed") && !err.message.includes("SIGKILL")) {
        console.error(`[FFmpeg Mux Error] ${videoId}:`, err.message);
      }
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });

  res.on("close", () => {
    command.kill("SIGKILL");
  });

  command.pipe(res, { end: true });
}

function isLocalRequest(req) {
  const ip = req.socket.remoteAddress || "";
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function parseByteRange(header, totalSize) {
  if (!header || !(totalSize > 0)) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match) return null;
  const hasStart = match[1] !== "";
  const hasEnd = match[2] !== "";
  if (!hasStart && !hasEnd) return null;
  let start = hasStart ? parseInt(match[1], 10) : Math.max(0, totalSize - parseInt(match[2], 10));
  let end = hasStart && hasEnd ? parseInt(match[2], 10) : totalSize - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start >= totalSize) return { invalid: true };
  end = Math.min(end, totalSize - 1);
  if (start > end) return { invalid: true };
  return { start, end };
}

async function serveInternalTrack(req, res) {
  if (!isLocalRequest(req)) return res.status(403).json({ error: "Chỉ dùng nội bộ." });
  const { videoId, track } = req.params;
  if (!isValidVideoId(videoId) || (track !== "video" && track !== "audio")) {
    return res.status(400).json({ error: "Yêu cầu nội bộ không hợp lệ." });
  }
  try {
    const plan = await getVideoStreamPlan(videoId);
    const format = track === "video" ? plan?.videoFormat : plan?.audioFormat;
    if (!format) return res.status(404).json({ error: "Không có luồng phù hợp." });

    const totalSize = Number(format.contentLength) || 0;
    const contentType = track === "video" ? "video/mp4" : "audio/mp4";
    const range = parseByteRange(req.headers.range, totalSize);
    if (range?.invalid) {
      res.status(416).set({
        "Content-Range": `bytes */${totalSize}`,
        "Accept-Ranges": "bytes"
      }).end();
      return;
    }

    const headers = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store"
    };
    if (range) {
      headers["Content-Range"] = `bytes ${range.start}-${range.end}/${totalSize}`;
      headers["Content-Length"] = String(range.end - range.start + 1);
      res.writeHead(206, headers);
    } else {
      if (totalSize > 0) headers["Content-Length"] = String(totalSize);
      res.writeHead(200, headers);
    }

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    const streamOptions = { format };
    if (range) streamOptions.range = { start: range.start, end: range.end };
    const stream = ytdl.download(plan.info, streamOptions);
    stream.on("error", (err) => {
      console.error(`[Internal ${track} Error] ${videoId}:`, err.message);
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });
    req.on("close", () => stream.destroy());
    stream.pipe(res);
  } catch (error) {
    if (!res.headersSent) res.status(502).json({ error: error.message || "Không lấy được luồng nội bộ." });
  }
}

app.get("/api/internal/:videoId/:track", serveInternalTrack);
app.head("/api/internal/:videoId/:track", serveInternalTrack);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    maxQuality: "1080p",
    ffmpegReady,
    platform: process.platform
  });
});

// --- API TÌM KIẾM VIDEO ---
app.get("/api/search", async (req, res) => {
  const query = String(req.query.q || "").trim();
  if (!query) return res.status(400).json({ error: "Vui lòng nhập từ khóa tìm kiếm." });

  try {
    const yt = await getSearchClient();
    let searchResult = await yt.search(query, { type: "video" });

    const seen = new Set();
    const items = [];
    const collectFrom = (page) => {
      const rawList = [...(page.videos || []), ...(page.results || [])];
      for (const item of rawList) {
        if (!item || !isSearchVideoItem(item)) continue;
        const vid = item.id || item.video_id || item.content_id;
        if (!isValidVideoId(vid) || seen.has(vid)) continue;
        const { durationSeconds } = durationFromSearchItem(item);
        if (durationSeconds == null) continue;
        seen.add(vid);
        // Keep the original youtubei object. Spreading copies own fields only
        // and drops getters such as duration.
        items.push({ source: item, _vid: vid });
        if (items.length >= SEARCH_LIMIT) return;
      }
    };

    collectFrom(searchResult);
    let pages = 1;
    while (items.length < SEARCH_LIMIT && searchResult?.has_continuation && pages < 5) {
      try {
        searchResult = await searchResult.getContinuation();
      } catch {
        break;
      }
      pages += 1;
      collectFrom(searchResult);
    }

    const origin = `${req.protocol}://${req.get("host")}`;
    const videos = items.map(({ source: v, _vid: videoId }) => {
      const title = titleFromSearchItem(v);
      const channelTitle = channelFromSearchItem(v);
      const thumbnail = thumbnailFromSearchItem(v, videoId);
      const proxyMp4Url = `${origin}/api/stream/${videoId}`;
      const { duration, durationSeconds } = durationFromSearchItem(v);

      return {
        id: videoId,
        videoId,
        title,
        channelTitle,
        author: channelTitle,
        thumbnail,
        duration,
        durationSeconds,
        youtubeUrl: buildWatchUrl(videoId),
        url: proxyMp4Url,
        mp4Url: proxyMp4Url
      };
    });

    res.json({ query, videos, items: videos, results: videos, resultCount: videos.length });
  } catch (error) {
    console.error("[Search Error]:", error);
    res.status(500).json({ error: error.message || "Có lỗi khi tìm kiếm video." });
  }
});

// --- API LẤY JSON THÔNG TIN LINK MP4 (TỐI ĐA 1080P) ---
app.get("/api/mp4/:videoId", async (req, res) => {
  const { videoId } = req.params;
  if (!isValidVideoId(videoId)) return res.status(400).json({ error: "Mã video không hợp lệ." });

  try {
    const plan = await getVideoStreamPlan(videoId);
    if (!plan) return res.status(404).json({ error: "Không tìm thấy định dạng MP4 phù hợp." });

    const origin = `${req.protocol}://${req.get("host")}`;
    res.json({
      videoId,
      mode: plan.mode,
      quality: plan.quality,
      mp4Url: `${origin}/api/stream/${videoId}`
    });
  } catch (error) {
    res.status(503).json({ error: "Không lấy được link MP4.", detail: error.message });
  }
});

// --- API STREAM MP4 LÊN ĐẾN 1080P ---
app.get("/api/stream/:videoId", async (req, res) => {
  const { videoId } = req.params;
  if (!isValidVideoId(videoId)) return res.status(400).json({ error: "Mã video không hợp lệ." });

  try {
    const readyPath = cachedMp4Ready(videoId);
    if (readyPath) {
      sendCachedMp4(res, readyPath);
      return;
    }

    if (req.method === "HEAD") {
      res.status(202).set({
        "X-Seekable": "0",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*"
      }).end();
      return;
    }

    const plan = await getVideoStreamPlan(videoId);
    if (!plan) return res.status(503).json({ error: "Không lấy được luồng MP4 từ YouTube." });

    // Chuẩn bị file tua 1080p ở nền; không bắt trình duyệt chờ ghép xong cả video.
    ensureSeekableMp4(videoId, plan).catch((error) => {
      console.error(`[Cache MP4 Error] ${videoId}:`, error.message);
    });

    const instantFormat = plan.mode === "direct" ? plan.format : plan.muxedFormat;
    if (instantFormat) {
      serveDirectStream(req, res, plan.info, instantFormat);
      return;
    }

    serveLiveMux(req, res, videoId, plan);
  } catch (error) {
    console.error(`[Stream Setup Error] ${videoId}:`, error.message);
    infoCache.delete(videoId);
    if (!res.headersSent) {
      res.status(503).json({ error: "Không lấy được luồng MP4 từ YouTube.", detail: error.message });
    }
  }
});

app.listen(port, bindHost, () => {
  console.log(`QueenYTB đang chạy tại http://127.0.0.1:${port}`);
  if (!ffmpegReady) {
    console.warn("Chưa thấy FFmpeg. Cài FFmpeg rồi chạy lại để ghép video 1080p.");
  }
});
