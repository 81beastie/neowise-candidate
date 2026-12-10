import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { classify } from "./mock-ai.mjs";

const html = await readFile(new URL("./index.html", import.meta.url));
const viewModule = await readFile(new URL("./triage-view.mjs", import.meta.url));
const MODEL_TIMEOUT_MS = 300;
const ALLOWED_TOPICS = ["delivery", "pricing", "other"];

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function invalidInput(response) {
  return json(response, 400, { status: "invalid_input" });
}

function manualReview(response) {
  return json(response, 200, { status: "manual_review", topic: null, draft: null });
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function extractText(rawBody) {
  try {
    const { text } = JSON.parse(rawBody);
    return typeof text === "string" && text.trim() !== "" ? text : null;
  } catch {
    return null;
  }
}

async function askModel(text) {
  try {
    return JSON.parse(await classify(text, { signal: AbortSignal.timeout(MODEL_TIMEOUT_MS) }));
  } catch {
    return null;
  }
}

function isUsableResult(result) {
  return result !== null
    && ALLOWED_TOPICS.includes(result.topic)
    && typeof result.draft === "string"
    && result.draft.trim() !== "";
}

async function handleTriage(request, response) {
  const text = extractText(await readBody(request));
  if (text === null) return invalidInput(response);
  const result = await askModel(text);
  if (!isUsableResult(result)) return manualReview(response);
  return json(response, 200, { status: "ready", topic: result.topic, draft: result.draft });
}

createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(html);
    return;
  }
  if (request.method === "GET" && request.url === "/triage-view.mjs") {
    response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    response.end(viewModule);
    return;
  }
  if (request.method !== "POST" || request.url !== "/api/triage") {
    return json(response, 404, { status: "not_found" });
  }
  try {
    await handleTriage(request, response);
  } catch {
    json(response, 500, { status: "server_error" });
  }
}).listen(Number(process.env.PORT || 3000), "127.0.0.1");