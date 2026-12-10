const TOPIC_LABELS = { delivery: "Доставка", pricing: "Цены", other: "Другое" };
const MANUAL_REVIEW_NOTICE = "Не удалось подготовить ответ автоматически. Обработайте заявку вручную.";
const INVALID_INPUT_NOTICE = "Введите текст заявки.";
const FALLBACK_NOTICE = "Сервер не смог разобрать заявку. Попробуйте ещё раз.";

export function triageView(httpStatus, body) {
  if (httpStatus === 200 && body.status === "ready") {
    return { topicLabel: TOPIC_LABELS[body.topic], draft: body.draft, notice: "" };
  }
  if (body.status === "manual_review") {
    return { topicLabel: "", draft: "", notice: MANUAL_REVIEW_NOTICE };
  }
  if (body.status === "invalid_input") {
    return { topicLabel: "", draft: "", notice: INVALID_INPUT_NOTICE };
  }
  return { topicLabel: "", draft: "", notice: FALLBACK_NOTICE };
}