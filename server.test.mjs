import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const projectDir = fileURLToPath(new URL(".", import.meta.url));
const manualReviewBody = { status: "manual_review", topic: null, draft: null };

let serverProcess;
let baseUrl;

async function findFreePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function waitUntilServerAnswers() {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      await fetch(baseUrl);
      return;
    } catch {
      await delay(50);
    }
  }
  throw new Error("server did not start in time");
}

before(async () => {
  const port = await findFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, ["server.mjs"], {
    cwd: projectDir,
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });
  await waitUntilServerAnswers();
});

after(() => {
  serverProcess.kill();
});

async function triage(rawBody) {
  const response = await fetch(`${baseUrl}/api/triage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawBody,
  });
  return { status: response.status, body: await response.json() };
}

function triageText(text) {
  return triage(JSON.stringify({ text }));
}

test("отклоняет невалидный ввод статусом 400 invalid_input", async () => {
  const invalidBodies = [
    "{text:",
    "",
    "null",
    JSON.stringify({ foo: 1 }),
    JSON.stringify({ text: null }),
    JSON.stringify({ text: 42 }),
    JSON.stringify({ text: "" }),
    JSON.stringify({ text: "   " }),
  ];
  for (const rawBody of invalidBodies) {
    const { status, body } = await triage(rawBody);
    assert.equal(status, 400, `ожидался 400 для тела: ${rawBody}`);
    assert.deepEqual(body, { status: "invalid_input" });
  }
});

test("возвращает тему и черновик для корректной заявки", async () => {
  const { status, body } = await triageText("Где моя доставка?");
  assert.equal(status, 200);
  assert.equal(body.status, "ready");
  assert.equal(body.topic, "delivery");
  assert.ok(body.draft.trim().length > 0);
});

test("переводит заявку в manual_review при таймауте модели", async () => {
  const startedAt = performance.now();
  const { status, body } = await triageText("[timeout] где доставка?");
  const elapsedMs = performance.now() - startedAt;
  assert.equal(status, 200);
  assert.deepEqual(body, manualReviewBody);
  assert.ok(elapsedMs < 900, `ответ должен прийти за ~300 мс, а пришёл за ${elapsedMs.toFixed(0)} мс`);
});

test("переводит заявку в manual_review при ошибке модели", async () => {
  const { status, body } = await triageText("[error] уточните стоимость");
  assert.equal(status, 200);
  assert.deepEqual(body, manualReviewBody);
});

test("переводит заявку в manual_review при битом JSON от модели", async () => {
  const { status, body } = await triageText("[bad-json] где доставка?");
  assert.equal(status, 200);
  assert.deepEqual(body, manualReviewBody);
});

test("переводит заявку в manual_review при недопустимой теме", async () => {
  const { status, body } = await triageText("[bad-topic] где доставка?");
  assert.equal(status, 200);
  assert.deepEqual(body, manualReviewBody);
});

test("переводит заявку в manual_review при пустом черновике", async () => {
  const { status, body } = await triageText("[empty-draft] где доставка?");
  assert.equal(status, 200);
  assert.deepEqual(body, manualReviewBody);
});

test("отдаёт странице модуль представления", async () => {
  const response = await fetch(`${baseUrl}/triage-view.mjs`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /javascript/);
  assert.match(await response.text(), /triageView/);
});