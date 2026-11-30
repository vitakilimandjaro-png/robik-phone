"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// ---- 1. Настройки окружения ДО require server.js ----
process.env.HOST = "127.0.0.1";
process.env.PORT = "8787";
process.env.NODE_ENV = "development";
process.env.APP_ORIGIN = "http://127.0.0.1:0";
process.env.ROBIK_ACCESS_PASSWORD = "test-password-1234567890";
process.env.ROBIK_SESSION_SECRET = "test-secret-1234567890-abcdefghijklmnop";
process.env.ROBOFLOW_API_KEY = "rf-test-key";
process.env.ROBOFLOW_MODEL_ID = "test-model/1";
process.env.ROBOFLOW_API_URL = "https://serverless.roboflow.com";
process.env.OPENAI_API_KEY = "oai-test-key";
process.env.OPENAI_MODEL = "test-model";
process.env.OPENAI_SEND_IMAGE = "false";

// ---- 2. Сохраняем настоящий fetch и подменяем его мок-роутером ----
const originalFetch = global.fetch;
const mockState = { roboflow: null, openai: null };

function mockResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

global.fetch = async (url, opts) => {
  const u = typeof url === "string" ? url : String(url);
  if (u.startsWith("https://serverless.roboflow.com")) {
    const h = mockState.roboflow;
    if (h instanceof Error) throw h;
    return typeof h === "function" ? h(opts) : h;
  }
  if (u.startsWith("https://api.openai.com")) {
    const h = mockState.openai;
    if (h instanceof Error) throw h;
    return typeof h === "function" ? h(opts) : h;
  }
  throw new Error(`Unexpected fetch to: ${u}`);
};

// ---- 3. Загружаем сервер (без автозапуска) ----
const { server, config } = require("./server.js");

const VALID_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const ORIGIN = config.origin;
let baseUrl;
let sessionCookie;

function httpJson(url, body, extraHeaders = {}) {
  return originalFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, ...extraHeaders },
    body: JSON.stringify(body),
  });
}

function analyze(body, extraHeaders = {}) {
  return httpJson(`${baseUrl}/api/analyze`, body, { Cookie: sessionCookie, ...extraHeaders });
}

test.before(async () => {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const login = await httpJson(`${baseUrl}/api/session`, { password: process.env.ROBIK_ACCESS_PASSWORD });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie");
  assert.ok(setCookie && setCookie.includes("robik_session="));
  sessionCookie = setCookie.split(";")[0];
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("GET /api/config возвращает режим OPENAI_SEND_IMAGE", async () => {
  const res = await originalFetch(`${baseUrl}/api/config`, { headers: { Origin: ORIGIN } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, { openAIImageEnabled: false });
});

test("GET /api/session без cookie → authenticated:false", async () => {
  const res = await originalFetch(`${baseUrl}/api/session`, { headers: { Origin: ORIGIN } });
  const body = await res.json();
  assert.equal(body.authenticated, false);
});

test("POST /api/analyze без сессии → 401", async () => {
  mockState.roboflow = () => mockResponse({ predictions: [] });
  mockState.openai = () => mockResponse({ output_text: "x" });
  const res = await httpJson(`${baseUrl}/api/analyze`, {
    imageDataUrl: VALID_PNG, question: "", consent: true,
  });
  assert.equal(res.status, 401);
});

test("POST /api/analyze с сессией, но без consent → 400", async () => {
  const res = await analyze({ imageDataUrl: VALID_PNG, question: "", consent: false });
  assert.equal(res.status, 400);
});

test("POST /api/analyze с невалидным imageDataUrl → 415", async () => {
  const res = await analyze({
    imageDataUrl: "data:text/plain;base64,aGVsbG8=", question: "", consent: true,
  });
  assert.equal(res.status, 415);
});

test("P1: Roboflow получает base64 form-urlencoded, а не multipart", async () => {
  let captured;
  mockState.roboflow = (opts) => {
    captured = opts;
    return mockResponse({ predictions: [] });
  };
  mockState.openai = () => mockResponse({ output_text: "ok" });

  const res = await analyze({ imageDataUrl: VALID_PNG, question: "?", consent: true });
  assert.equal(res.status, 200);

  assert.equal(captured.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.equal(captured.headers.Authorization, `Bearer ${process.env.ROBOFLOW_API_KEY}`);
  assert.equal(typeof captured.body, "string");
  assert.ok(!captured.body.startsWith("--"), "тело не должно быть multipart");
  const decoded = Buffer.from(captured.body, "base64");
  assert.deepEqual(decoded.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});

test("Roboflow OK + OpenAI OK → 200 с detections и interpretation", async () => {
  mockState.roboflow = () => mockResponse({
    predictions: [{ class: "chair", confidence: 0.92, x: 100, y: 80, width: 40, height: 40 }],
  });
  mockState.openai = () => mockResponse({ output_text: "На фото стул." });

  const res = await analyze({ imageDataUrl: VALID_PNG, question: "что тут?", consent: true });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.detections.length, 1);
  assert.equal(body.detections[0].class, "chair");
  assert.equal(body.interpretation, "На фото стул.");
  assert.equal(body.interpretationError, null);
});

test("P2 (ключевой): Roboflow OK + OpenAI падает → 200 с detections и interpretationError", async () => {
  mockState.roboflow = () => mockResponse({
    predictions: [
      { class: "chair", confidence: 0.92, x: 100, y: 80, width: 40, height: 40 },
      { class: "table", confidence: 0.85, x: 200, y: 100, width: 80, height: 50 },
    ],
  });
  mockState.openai = () => mockResponse({ error: { message: "boom" } }, 500);

  const res = await analyze({ imageDataUrl: VALID_PNG, question: "что тут?", consent: true });
  assert.equal(res.status, 200, "сервер должен вернуть 200, а не 502");
  const body = await res.json();
  assert.equal(body.detections.length, 2);
  assert.equal(body.detections[0].class, "chair");
  assert.equal(body.interpretation, null);
  assert.equal(typeof body.interpretationError, "string");
  assert.match(body.interpretationError, /OpenAI could not interpret/);
});

test("Roboflow падает → 502 (интерпретировать нечего)", async () => {
  mockState.roboflow = () => mockResponse({ error: "bad" }, 500);
  mockState.openai = () => mockResponse({ output_text: "x" });

  const res = await analyze({ imageDataUrl: VALID_PNG, question: "", consent: true });
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.match(body.error, /Roboflow could not analyze/);
});
