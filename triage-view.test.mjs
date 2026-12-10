import { test } from "node:test";
import assert from "node:assert/strict";
import { triageView } from "./triage-view.mjs";

test("показывает тему и черновик при успешном разборе", () => {
  const topicLabels = [
    ["delivery", "Доставка"],
    ["pricing", "Цены"],
    ["other", "Другое"],
  ];
  for (const [topic, label] of topicLabels) {
    const view = triageView(200, { status: "ready", topic, draft: "Спасибо за обращение." });
    assert.equal(view.topicLabel, label);
    assert.equal(view.draft, "Спасибо за обращение.");
    assert.equal(view.notice, "");
  }
});

test("при manual_review показывает сообщение и очищает черновик", () => {
  const view = triageView(200, { status: "manual_review", topic: null, draft: null });
  assert.equal(view.topicLabel, "");
  assert.equal(view.draft, "");
  assert.ok(view.notice.includes("вручную"));
});

test("при invalid_input просит ввести текст заявки", () => {
  const view = triageView(400, { status: "invalid_input" });
  assert.equal(view.topicLabel, "");
  assert.equal(view.draft, "");
  assert.ok(view.notice.includes("Введите текст"));
});

test("при неожиданном ответе сервера показывает запасное сообщение", () => {
  const view = triageView(500, { status: "server_error" });
  assert.equal(view.topicLabel, "");
  assert.equal(view.draft, "");
  assert.ok(view.notice.length > 0);
});