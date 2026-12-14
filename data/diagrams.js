/* СГЕНЕРИРОВАНО tools/diagrams.py */
ACADEMY.addDiagrams([
 {
  "file": "sa-loyalty",
  "title": "Программа лояльности: касса ↔ процессинг лояльности",
  "desc": "Синхронный расчёт скидки на кассе, офлайн-режим, асинхронная выгрузка в CRM.",
  "caseId": "sa-loyalty"
 },
 {
  "file": "sa-fiscal",
  "title": "Фискализация интернет-заказа (54-ФЗ)",
  "desc": "Предоплата 100% → полный расчёт при выдаче; облачная касса, ОФД, ФНС, чек покупателю.",
  "caseId": "sa-fiscal"
 },
 {
  "file": "sa-sbp",
  "title": "Оплата по СБП (C2B, QR)",
  "desc": "Динамический QR, статусы, callback и опрос статуса, таймауты.",
  "caseId": "sa-sbp"
 },
 {
  "file": "arch-payments",
  "title": "Платёжная платформа: оркестрация и ledger",
  "desc": "Idempotency, state machine, PSP-адаптеры, double-entry ledger, outbox, сверка.",
  "caseId": "arch-payments"
 },
 {
  "file": "arch-transfer-saga",
  "title": "Перевод между счетами: saga + outbox",
  "desc": "Оркестрируемая сага, компенсации, транзакционный outbox, идемпотентные потребители.",
  "caseId": "arch-transfer"
 },
 {
  "file": "arch-pos",
  "title": "Кассовый контур сети магазинов",
  "desc": "Касса автономна; сервер магазина; центр; справочники вниз, продажи вверх; фискализация на месте.",
  "caseId": "arch-pos"
 },
 {
  "file": "arch-notify",
  "title": "Платформа уведомлений",
  "desc": "Приоритеты, дедупликация, предпочтения, провайдеры с failover, rate limiting.",
  "caseId": "arch-notify"
 },
 {
  "file": "arch-flash",
  "title": "Флеш-распродажа: высокая нагрузка на каталог и резерв",
  "desc": "CDN, кэш, виртуальная очередь, атомарный резерв стока, асинхронное оформление.",
  "caseId": "arch-flash"
 },
 {
  "file": "ai-rag",
  "title": "RAG-ассистент для поддержки / базы знаний",
  "desc": "Ingestion, chunking, hybrid search, reranking, генерация с цитатами, guardrails, eval.",
  "caseId": "ai-rag-support"
 },
 {
  "file": "ai-agent",
  "title": "LLM-агент с инструментами и guardrails",
  "desc": "Оркестратор, tool calling (MCP), политики доступа, human-in-the-loop, аудит.",
  "caseId": "ai-agent-ops"
 },
 {
  "file": "ai-sdlc",
  "title": "AI в работе аналитика: от встречи до спецификации",
  "desc": "Транскрипт → черновик требований → проверка → спецификация/API → тест-кейсы; человек в контуре.",
  "caseId": "ai-analyst-pipeline"
 },
 {
  "file": "ai-app-layers",
  "title": "Архитектура LLM-приложения по слоям",
  "desc": "От прямого вызова модели к полной системе: контекст, guardrails, шлюз и роутер, кэш, агентные действия, наблюдаемость (по C. Huyen, AI Engineering, гл. 10).",
  "caseId": "ai-rag-support"
 },
 {
  "file": "ai-workflow-patterns",
  "title": "Паттерны workflow и агентов (Anthropic, Building effective agents)",
  "desc": "Цепочка промптов, маршрутизация, параллелизация, оркестратор-исполнители, оценщик-оптимизатор, агент.",
  "caseId": "ai-agent-ops"
 },
 {
  "file": "ai-analyst-loop",
  "title": "Цикл работы аналитика с LLM",
  "desc": "Контекст → задача → черновик → проверка по чек-листу → исправление → человек принимает решение; данные классифицируются до отправки.",
  "caseId": "ai-analyst-pipeline"
 },
 {
  "file": "basics-url-journey",
  "title": "Что происходит, когда вы вводите адрес и нажимаете Enter",
  "desc": "Кэши и DNS, TCP-рукопожатие, TLS, HTTP-запрос через CDN и балансировщик к приложению.",
  "caseId": ""
 },
 {
  "file": "basics-kafka",
  "title": "Kafka: топик, партиции, группы потребителей",
  "desc": "Сообщения с одним ключом попадают в одну партицию и читаются по порядку; в группе каждая партиция у одного потребителя.",
  "caseId": ""
 },
 {
  "file": "arch-cb-states",
  "title": "Circuit breaker: состояния",
  "desc": "Closed → Open при превышении порога ошибок; после паузы Half-open пропускает пробные запросы; если пробный запрос упал — снова Open.",
  "caseId": ""
 }
]);
