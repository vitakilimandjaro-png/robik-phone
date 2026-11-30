"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.resolve(__dirname, "..");
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_JSON_BYTES = Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 64 * 1024;
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function loadEnvFile() {
  const filename = path.join(ROOT, ".env");
  if (!fs.existsSync(filename)) return;
  for (const line of fs.readFileSync(filename, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

loadEnvFile();

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required configuration: ${name}`);
  return value;
}

function getConfig() {
  const config = {
    host: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT || 8787),
    origin: required("APP_ORIGIN"),
    password: required("ROBIK_ACCESS_PASSWORD"),
    sessionSecret: required("ROBIK_SESSION_SECRET"),
    roboflowKey: required("ROBOFLOW_API_KEY"),
    roboflowModel: required("ROBOFLOW_MODEL_ID"),
    roboflowUrl: (process.env.ROBOFLOW_API_URL || "https://serverless.roboflow.com").replace(/\/+$/, ""),
    openaiKey: required("OPENAI_API_KEY"),
    openaiModel: required("OPENAI_MODEL"),
    openaiSendImage: process.env.OPENAI_SEND_IMAGE === "true",
    production: process.env.NODE_ENV === "production",
  };
  let origin;
  try { origin = new URL(config.origin); } catch { throw new Error("APP_ORIGIN must be an absolute URL"); }
  if (!/^https?:$/.test(origin.protocol) || origin.origin !== config.origin.replace(/\/$/, "")) throw new Error("APP_ORIGIN must contain only scheme, host, and optional port");
  config.origin = origin.origin;
  if (config.production && origin.protocol !== "https:") throw new Error("APP_ORIGIN must use HTTPS in production");
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error("PORT must be a valid TCP port");
  if (config.password.length < 16) throw new Error("ROBIK_ACCESS_PASSWORD must contain at least 16 characters");
  if (config.sessionSecret.length < 32) throw new Error("ROBIK_SESSION_SECRET must contain at least 32 characters");
  if (!/^[A-Za-z0-9_-]+\/\d+$/.test(config.roboflowModel)) throw new Error("ROBOFLOW_MODEL_ID must use the project-slug/version format");
  return config;
}

const config = getConfig();
const sessions = new Map();
const rateBuckets = new Map();

function send(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), "Cache-Control": "no-store", ...headers });
  res.end(body);
}

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  if (config.production) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
}

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function parseCookies(header = "") {
  const result = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0) {
      try { result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); }
      catch { /* Ignore malformed cookie values. */ }
    }
  }
  return result;
}

function makeSessionCookie(id, expires) {
  const payload = `${id}.${expires}`;
  const signature = crypto.createHmac("sha256", config.sessionSecret).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

function validSession(req) {
  const cookie = parseCookies(req.headers.cookie).robik_session || "";
  const match = cookie.match(/^([a-f0-9]{32})\.(\d{10})\.([a-f0-9]{64})$/);
  if (!match || Number(match[2]) < Math.floor(Date.now() / 1000)) return null;
  const expected = crypto.createHmac("sha256", config.sessionSecret).update(`${match[1]}.${match[2]}`).digest("hex");
  if (!constantTimeEqual(match[3], expected)) return null;
  const storedExpiry = sessions.get(match[1]);
  return storedExpiry === Number(match[2]) ? match[1] : null;
}

function checkOrigin(req, res) {
  if (req.headers.origin !== config.origin) {
    send(res, 403, { error: "Request origin is not allowed." });
    return false;
  }
  return true;
}

function rateLimit(req, res, name, max, windowMs) {
  const now = Date.now();
  const ip = req.socket.remoteAddress || "unknown";
  const key = `${name}:${ip}`;
  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + windowMs };
  bucket.count += 1;
  rateBuckets.set(key, bucket);
  if (rateBuckets.size > 5000) for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k);
  if (bucket.count > max) {
    send(res, 429, { error: "Too many requests. Try again later." }, { "Retry-After": String(Math.ceil((bucket.resetAt - now) / 1000)) });
    return false;
  }
  return true;
}

async function readJson(req, maxBytes) {
  const declared = Number(req.headers["content-length"] || 0);
  if (declared > maxBytes) throw Object.assign(new Error("Request is too large."), { status: 413 });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error("Request is too large."), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Request body must be valid JSON."), { status: 400 }); }
}

function parseImage(dataUrl) {
  if (typeof dataUrl !== "string") throw Object.assign(new Error("Select a photo first."), { status: 400 });
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw Object.assign(new Error("Use a JPEG, PNG, or WebP image."), { status: 415 });
  const mime = match[1];
  const image = Buffer.from(match[2], "base64");
  if (!image.length || image.length > MAX_IMAGE_BYTES) throw Object.assign(new Error("Image must be smaller than 5 MB."), { status: 413 });
  const valid = mime === "image/jpeg" ? image[0] === 0xff && image[1] === 0xd8 && image.at(-2) === 0xff && image.at(-1) === 0xd9
    : mime === "image/png" ? image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw Object.assign(new Error("Image content does not match its declared file type."), { status: 415 });
  return { mime, image, dataUrl };
}

async function callRoboflow(photo) {
  const base64 = photo.image.toString("base64");
  const response = await fetch(`${config.roboflowUrl}/${config.roboflowModel}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.roboflowKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: base64,
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error(`Roboflow request failed with HTTP ${response.status}`);
    throw Object.assign(new Error("Roboflow could not analyze this photo. Check server configuration and model access."), { status: 502 });
  }
  return data;
}

function safeDetections(result) {
  if (!result || typeof result !== "object") return [];
  const entries = Array.isArray(result.predictions) ? result.predictions : Array.isArray(result.outputs) ? result.outputs.flatMap(output => output?.predictions || []) : [];
  return entries.slice(0, 500).map(item => ({
    class: String(item.class || item.label || item.class_name || "object").slice(0, 120),
    confidence: Number.isFinite(Number(item.confidence)) ? Math.max(0, Math.min(1, Number(item.confidence))) : null,
    x: finiteOrNull(item.x), y: finiteOrNull(item.y), width: finiteOrNull(item.width), height: finiteOrNull(item.height),
  }));
}

function finiteOrNull(value) { return Number.isFinite(Number(value)) ? Number(value) : null; }

async function callOpenAI(question, detections, photo) {
  const inputText = `Пользователь спрашивает: ${question || "Что видно на фотографии?"}\n\nРаспознавание Roboflow (JSON): ${JSON.stringify(detections)}\n\nОпиши только то, что обосновано снимком и результатами модели. Отметь неопределённость. Не делай выводов о безопасности, здоровье или действиях людей и животных.`;
  const content = [{ type: "input_text", text: inputText }];
  if (config.openaiSendImage) content.push({ type: "input_image", image_url: photo.dataUrl, detail: "auto" });
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.openaiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.openaiModel,
      store: false,
      max_output_tokens: 500,
      input: [
        { role: "developer", content: "Ты — Робик, домашний помощник. Кратко и по-русски интерпретируй результаты обнаружения объектов. Не утверждай, что объект точно есть, если уверенность низкая. Если входных данных недостаточно, скажи об этом." },
        { role: "user", content },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error(`OpenAI request failed with HTTP ${response.status}`);
    throw Object.assign(new Error("OpenAI could not interpret the results. Check server configuration and selected model."), { status: 502 });
  }
  const text = typeof data?.output_text === "string" ? data.output_text.trim() : (data?.output || []).flatMap(item => item.content || []).filter(item => item.type === "output_text").map(item => item.text).join("\n").trim();
  if (!text) throw Object.assign(new Error("OpenAI returned no text."), { status: 502 });
  return text;
}

function serveStatic(req, res, pathname) {
  const publicFiles = new Map([["/", "index.html"], ["/index.html", "index.html"], ["/manifest.json", "manifest.json"], ["/icon.svg", "icon.svg"]]);
  const filename = publicFiles.get(pathname);
  if (!filename) return false;
  const fullPath = path.join(ROOT, filename);
  const contentTypes = { ".html": "text/html; charset=utf-8", ".json": "application/manifest+json; charset=utf-8", ".svg": "image/svg+xml" };
  res.writeHead(200, { "Content-Type": contentTypes[path.extname(fullPath)], "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  let pathname;
  try { pathname = new URL(req.url, config.origin).pathname; }
  catch { send(res, 400, { error: "Invalid URL." }); return; }

  if (req.method === "GET" && pathname === "/api/config") {
    send(res, 200, { openAIImageEnabled: config.openaiSendImage });
    return;
  }
  if (req.method === "GET" && pathname === "/api/session") {
    send(res, 200, { authenticated: Boolean(validSession(req)) });
    return;
  }
  if (req.method === "POST" && pathname === "/api/session") {
    if (!checkOrigin(req, res) || !rateLimit(req, res, "login", 5, 15 * 60 * 1000)) return;
    if (!(req.headers["content-type"] || "").startsWith("application/json")) { send(res, 415, { error: "Send JSON." }); return; }
    try {
      const body = await readJson(req, 4096);
      if (!constantTimeEqual(body.password || "", config.password)) { send(res, 401, { error: "Incorrect password." }); return; }
      const id = crypto.randomBytes(16).toString("hex");
      const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
      sessions.set(id, expires);
      send(res, 200, { authenticated: true }, { "Set-Cookie": `robik_session=${makeSessionCookie(id, expires)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_SECONDS}${config.production ? "; Secure" : ""}` });
    } catch (error) { send(res, error.status || 400, { error: error.message }); }
    return;
  }
  if (req.method === "DELETE" && pathname === "/api/session") {
    if (!checkOrigin(req, res)) return;
    const id = validSession(req);
    if (id) sessions.delete(id);
    send(res, 200, { authenticated: false }, { "Set-Cookie": `robik_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${config.production ? "; Secure" : ""}` });
    return;
  }
  if (req.method === "POST" && pathname === "/api/analyze") {
    if (!checkOrigin(req, res)) return;
    if (!validSession(req)) { send(res, 401, { error: "Sign in before analyzing photos." }); return; }
    if (!rateLimit(req, res, "analyze", 20, 60 * 60 * 1000)) return;
    if (!(req.headers["content-type"] || "").startsWith("application/json")) { send(res, 415, { error: "Send JSON." }); return; }
    try {
      const body = await readJson(req, MAX_JSON_BYTES);
      if (body.consent !== true) { send(res, 400, { error: "Confirm photo sharing before analysis." }); return; }
      const photo = parseImage(body.imageDataUrl);
      const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
      const roboflow = await callRoboflow(photo);
      const detections = safeDetections(roboflow);
      let interpretation = null;
      let interpretationError = null;
      try {
        interpretation = await callOpenAI(question, detections, photo);
      } catch (error) {
        interpretationError = error.message || "OpenAI request failed.";
        console.error(`OpenAI step failed: ${error.status ? `HTTP ${error.status}` : error.name || "Error"}`);
      }
      send(res, 200, { detections, interpretation, interpretationError, openAIImageEnabled: config.openaiSendImage });
    } catch (error) {
      console.error(`Analyze request failed: ${error.status ? `HTTP ${error.status}` : error.name || "Error"}`);
      send(res, error.status || 502, { error: error.status ? error.message : "Analysis failed. Check server logs for a request-safe diagnostic." });
    }
    return;
  }

  if (req.method === "GET" && serveStatic(req, res, pathname)) return;
  send(res, 404, { error: "Not found." });
});

server.headersTimeout = 15000;
server.requestTimeout = 70000;

if (require.main === module) {
  function shutdown() { server.close(() => process.exit(0)); }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  server.listen(config.port, config.host, () => console.log(`Robik server listening at ${config.origin}`));
}

module.exports = { server, config };
