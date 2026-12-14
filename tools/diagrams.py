#!/usr/bin/env python3
"""Генератор схем: одна спецификация -> .drawio (редактируется в draw.io) + .svg (смотрится в браузере).
Запуск: python3 tools/diagrams.py   (без зависимостей)
Схемы описаны в DIAGRAMS ниже: узлы (x, y, w, h в пикселях) и рёбра.
"""
import json, pathlib, html

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'diagrams'

STY = {  # kind: (fill, stroke, font, drawio style)
    'svc':   ('#e7f0ff', '#3b5bdb', '#1b1f2a', 'rounded=1;whiteSpace=wrap;html=1;fillColor=#e7f0ff;strokeColor=#3b5bdb;'),
    'db':    ('#e6f6ea', '#2b8a3e', '#1b1f2a', 'shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;size=8;fillColor=#e6f6ea;strokeColor=#2b8a3e;'),
    'queue': ('#fff4e0', '#e8590c', '#1b1f2a', 'shape=process;whiteSpace=wrap;html=1;fillColor=#fff4e0;strokeColor=#e8590c;'),
    'ext':   ('#f1f3f5', '#868e96', '#343a40', 'rounded=1;dashed=1;whiteSpace=wrap;html=1;fillColor=#f1f3f5;strokeColor=#868e96;'),
    'actor': ('#f3f0ff', '#7048e8', '#1b1f2a', 'rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#f3f0ff;strokeColor=#7048e8;'),
    'warn':  ('#fdecec', '#c92a2a', '#1b1f2a', 'rounded=1;whiteSpace=wrap;html=1;fillColor=#fdecec;strokeColor=#c92a2a;'),
    'zone':  ('#fafbfd', '#adb5bd', '#495057', 'rounded=1;dashed=1;whiteSpace=wrap;html=1;fillColor=#fafbfd;strokeColor=#adb5bd;verticalAlign=top;align=left;spacingLeft=8;fontStyle=1;'),
}

def N(id, label, x, y, w=150, h=56, kind='svc'): return dict(id=id, label=label, x=x, y=y, w=w, h=h, kind=kind)
def Z(id, label, x, y, w, h): return dict(id=id, label=label, x=x, y=y, w=w, h=h, kind='zone')
def E(a, b, label='', dashed=False): return dict(a=a, b=b, label=label, dashed=dashed)

DIAGRAMS = [
 dict(file='sa-loyalty', title='Программа лояльности: касса ↔ процессинг лояльности', caseId='sa-loyalty', desc='Синхронный расчёт скидки на кассе, офлайн-режим, асинхронная выгрузка в CRM.',
  nodes=[Z('z1','Магазин',20,40,360,330), N('pos','Касса (POS)',40,90), N('ss','Сервер магазина\n(кэш правил, буфер)',210,90,150,60), N('buf','Офлайн-буфер\nтранзакций',210,200,150,56,'db'),
         N('buyer','Покупатель\n(карта/телефон/QR)',40,220,150,56,'actor'),
         Z('z2','Центр (ЦОД)',420,40,560,330), N('gw','API Gateway\n(mTLS, rate limit)',440,90), N('lc','Loyalty Core\n(расчёт, баланс)',620,90), N('ldb','БД лояльности\n(ledger баллов)',800,90,150,56,'db'),
         N('rules','Rules / Promo\nсправочник',620,200), N('bus','Kafka: transactions,\nbalance-changed',620,290,170,56,'queue'), N('crm','CRM / аналитика / BI',820,290,150,56,'ext'),
         N('app','Мобильное приложение',820,200,150,56,'ext')],
  edges=[E('buyer','pos','идентификация'),E('pos','ss','чек, расчёт'),E('ss','gw','calculate / commit\n(idempotency key)'),E('gw','lc'),E('lc','ldb'),E('lc','rules'),E('ss','buf','нет связи',True),E('buf','gw','досылка',True),E('lc','bus','outbox'),E('bus','crm'),E('app','gw','баланс',True)]),
 dict(file='sa-fiscal', title='Фискализация интернет-заказа (54-ФЗ)', caseId='sa-fiscal', desc='Предоплата 100% → полный расчёт при выдаче; облачная касса, ОФД, ФНС, чек покупателю.',
  nodes=[N('cust','Покупатель',20,60,130,56,'actor'), N('shop','Checkout / Order\nService',190,60), N('acq','Эквайер / PSP',190,180,150,56,'ext'), N('fis','Fiscal Service\n(очередь чеков,\nидемпотентность)',390,60,160,70),
         N('out','Outbox / очередь\nчеков',390,180,160,56,'queue'), N('kkt','Облачная ККТ + ФН\n(«касса как сервис»)',600,60,170,60,'ext'), N('ofd','ОФД',820,60,110,56,'ext'), N('fns','ФНС',820,180,110,56,'ext'),
         N('ret','Чек (e-mail/SMS)\nпокупателю',600,180,170,56,'actor'), N('rec','Сверка: заказы ↔\nоплаты ↔ чеки',390,290,160,56,'warn')],
  edges=[E('cust','shop','оплата'),E('shop','acq','платёж'),E('acq','shop','статус',True),E('shop','fis','событие «оплачено»'),E('fis','out'),E('out','kkt','чек: предоплата 100%'),E('kkt','ofd','ФД'),E('ofd','fns'),E('kkt','ret'),E('fis','rec','',True)]),
 dict(file='sa-sbp', title='Оплата по СБП (C2B, QR)', caseId='sa-sbp', desc='Динамический QR, статусы, callback и опрос статуса, таймауты.',
  nodes=[N('app','Приложение\nмагазина',20,60,140,56,'actor'), N('mb','Merchant Backend\n(Payment Service)',200,60,160,56), N('db','Платежи\n(state machine)',200,190,160,56,'db'),
         N('bank','Банк-эквайер\n(API СБП)',420,60,150,56,'ext'), N('nspk','НСПК (ОПКЦ СБП)',620,60,150,56,'ext'), N('pb','Банк плательщика\n(приложение)',820,60,150,56,'ext'),
         N('cb','Webhook / callback\nendpoint',420,190,150,56), N('poll','Reconciliation job\n(опрос статуса, реестры)',620,190,170,56,'warn')],
  edges=[E('app','mb','создать оплату'),E('mb','bank','регистрация QR'),E('bank','nspk'),E('nspk','pb','QR-ссылка'),E('pb','nspk','подтверждение',True),E('bank','cb','статус',True),E('cb','db'),E('mb','db'),E('poll','bank','статус по таймауту',True),E('poll','db')]),
 dict(file='arch-payments', title='Платёжная платформа: оркестрация и ledger', caseId='arch-payments', desc='Idempotency, state machine, PSP-адаптеры, double-entry ledger, outbox, сверка.',
  nodes=[N('cl','Клиенты\n(web, mobile, POS)',20,60,140,56,'actor'), N('gw','API Gateway\n(auth, rate limit)',190,60), N('po','Payment Orchestrator\n(state machine,\nidempotency)',420,50,170,76),
         N('rt','Routing / Smart\nretry',420,170,170,56), N('a1','PSP adapter A',660,40,140,44,'ext'), N('a2','PSP adapter B',660,100,140,44,'ext'), N('a3','СБП adapter',660,160,140,44,'ext'),
         N('pdb','Payments DB\n+ outbox',190,190,150,56,'db'), N('led','Ledger\n(double-entry)',420,290,170,56,'db'), N('k','Kafka',660,290,140,56,'queue'),
         N('rec','Reconciliation\n(реестры PSP)',850,180,150,56,'warn'), N('nt','Notifications,\nAnalytics, Antifraud',850,290,150,56,'ext'), N('vault','Token Vault\n(PCI scope)',190,300,150,56,'warn')],
  edges=[E('cl','gw'),E('gw','po','Idempotency-Key'),E('po','rt'),E('rt','a1'),E('rt','a2'),E('rt','a3'),E('po','pdb'),E('po','led','проводки'),E('pdb','k','CDC / relay'),E('k','nt'),E('rec','led','',True),E('po','vault','токен вместо PAN',True)]),
 dict(file='arch-transfer-saga', title='Перевод между счетами: saga + outbox', caseId='arch-transfer', desc='Оркестрируемая сага, компенсации, транзакционный outbox, идемпотентные потребители.',
  nodes=[N('api','Transfer API',20,60,140,56), N('orc','Saga Orchestrator\n(transfer state)',200,60,170,56), N('odb','Transfers DB\n+ outbox',200,180,170,56,'db'),
         N('k','Kafka (commands/\nevents)',420,180,160,56,'queue'), N('acc1','Accounts A\n(hold / debit)',640,60,150,56), N('acc2','Accounts B / внешний\nбанк (credit)',640,180,170,56), N('af','Antifraud /\nлимиты',640,290,150,56,'warn'),
         N('dlq','DLQ + ручной\nразбор',420,290,160,56,'warn')],
  edges=[E('api','orc','POST /transfers\nIdempotency-Key'),E('orc','odb'),E('odb','k','relay'),E('k','acc1','Reserve'),E('k','acc2','Credit'),E('k','af','Check'),E('acc2','k','Credited / Failed',True),E('k','dlq','poison',True)]),
 dict(file='arch-pos', title='Кассовый контур сети магазинов', caseId='arch-pos', desc='Касса автономна; сервер магазина; центр; справочники вниз, продажи вверх; фискализация на месте.',
  nodes=[Z('z1','Магазин (×20 000)',20,30,420,340), N('pos','Касса (POS app)\n+ ФН',40,80,150,56), N('pin','PIN-pad /\nэквайринг',40,190,150,56,'ext'), N('sco','Кассы самообслуживания',40,290,150,56),
         N('ss','Сервер магазина\n(локальная БД,\nочередь)',250,120,170,70,'db'),
         Z('z2','Центр',480,30,500,340), N('mdm','Master data / цены /\nпромо (публикация)',500,80,170,56), N('ing','Ingestion API\n(продажи, чеки)',500,200,170,56), N('k','Kafka',710,200,120,56,'queue'),
         N('dwh','DWH / Data Lake',850,140,120,56,'db'), N('erp','ERP / учёт / запасы',850,260,120,56,'ext'), N('ofd','ОФД → ФНС',710,80,120,56,'ext'), N('mon','Мониторинг\nпарка касс',710,300,120,56,'warn')],
  edges=[E('pos','ss','продажи'),E('pin','pos','',True),E('sco','ss'),E('mdm','ss','delta-пакеты\nцен/промо'),E('ss','ing','store & forward'),E('ing','k'),E('k','dwh'),E('k','erp'),E('pos','ofd','ФД',True),E('ss','mon','heartbeat',True)]),
 dict(file='arch-notify', title='Платформа уведомлений', caseId='arch-notify', desc='Приоритеты, дедупликация, предпочтения, провайдеры с failover, rate limiting.',
  nodes=[N('pr','Продюсеры\n(сервисы)',20,120,130,56,'actor'), N('api','Notify API\n(idempotency)',180,120,150,56), N('tpl','Шаблоны +\nпредпочтения',180,240,150,56,'db'),
         N('q1','Очередь: critical\n(OTP, платежи)',380,50,170,50,'queue'), N('q2','Очередь: transactional',380,120,170,50,'queue'), N('q3','Очередь: marketing',380,190,170,50,'queue'),
         N('w','Workers\n(rate limit, dedup,\nquiet hours)',600,110,160,70), N('p1','Push (APNs/FCM)',820,40,140,44,'ext'), N('p2','SMS провайдеры\nA/B (failover)',820,100,140,50,'ext'), N('p3','E-mail',820,165,140,44,'ext'),
         N('st','Статусы доставки\n(DLR, webhooks)',600,250,160,56,'db')],
  edges=[E('pr','api'),E('api','tpl'),E('api','q1'),E('api','q2'),E('api','q3'),E('q1','w'),E('q2','w'),E('q3','w'),E('w','p1'),E('w','p2'),E('w','p3'),E('p2','st','DLR',True),E('w','st')]),
 dict(file='arch-flash', title='Флеш-распродажа: высокая нагрузка на каталог и резерв', caseId='arch-flash', desc='CDN, кэш, виртуальная очередь, атомарный резерв стока, асинхронное оформление.',
  nodes=[N('u','Пользователи\n(пик ×50)',20,120,130,56,'actor'), N('cdn','CDN / edge\n(статика, каталог)',180,40,150,56,'ext'), N('wr','Waiting room /\nвиртуальная очередь',180,200,150,56,'warn'),
         N('gw','API Gateway\n(rate limit, bot-защита)',370,120,170,56), N('cat','Catalog\n(read-only, кэш)',590,40,150,56), N('rc','Redis: сток\n(атомарный DECR / Lua)',590,140,170,56,'db'),
         N('ord','Order Service',590,250,150,56), N('k','Kafka',800,250,120,56,'queue'), N('odb','Orders DB',800,140,120,56,'db'), N('pay','Payment',800,40,120,56,'ext')],
  edges=[E('u','cdn'),E('u','wr'),E('wr','gw','токен очереди'),E('gw','cat'),E('gw','rc','reserve'),E('rc','ord','резерв с TTL'),E('ord','k'),E('k','odb'),E('ord','pay',''),E('k','rc','отмена → возврат стока',True)]),
 dict(file='ai-rag', title='RAG-ассистент для поддержки / базы знаний', caseId='ai-rag-support', desc='Ingestion, chunking, hybrid search, reranking, генерация с цитатами, guardrails, eval.',
  nodes=[Z('z1','Индексация (offline)',20,30,330,330), N('src','Confluence, регламенты,\nтикеты',40,70,170,56,'ext'), N('ch','Парсинг, chunking,\nметаданные, ACL',40,170,170,56), N('emb','Embedding model',40,270,170,56),
         N('vs','Vector + BM25 индекс\n(hybrid)',380,270,170,56,'db'),
         Z('z2','Запрос (online)',380,30,600,220), N('u','Оператор / клиент',400,70,140,56,'actor'), N('gi','Input guardrails\n(PII, injection)',560,70,150,56,'warn'), N('ret','Retriever + reranker\n(фильтр по ACL)',560,170,170,56),
         N('llm','LLM: ответ с\nцитатами',780,70,150,56), N('go','Output guardrails\n+ «не знаю»',780,170,150,56,'warn'), N('ev','Eval + логи + feedback\n(faithfulness, recall)',780,290,170,56,'db')],
  edges=[E('src','ch'),E('ch','emb'),E('emb','vs'),E('u','gi'),E('gi','ret'),E('ret','vs','top-k'),E('ret','llm','контекст'),E('llm','go'),E('go','u','ответ',True),E('go','ev','',True)]),
 dict(file='ai-agent', title='LLM-агент с инструментами и guardrails', caseId='ai-agent-ops', desc='Оркестратор, tool calling (MCP), политики доступа, human-in-the-loop, аудит.',
  nodes=[N('u','Пользователь',20,120,120,56,'actor'), N('or','Agent orchestrator\n(план → действие →\nнаблюдение)',170,110,170,76), N('llm','LLM',380,40,120,56), N('pol','Policy engine\n(allowlist, лимиты,\nRBAC)',380,150,150,70,'warn'),
         N('hitl','Human approval\n(для write-действий)',380,270,150,56,'actor'), N('t1','MCP: CRM (read)',590,60,150,44,'ext'), N('t2','MCP: заказы (read)',590,120,150,44,'ext'), N('t3','MCP: возвраты (write)',590,180,150,44,'ext'),
         N('aud','Аудит-лог, трейсы,\nстоимость',800,120,150,56,'db'), N('mem','Состояние сессии /\nпамять',170,270,150,56,'db')],
  edges=[E('u','or'),E('or','llm'),E('or','pol','tool call'),E('pol','t1'),E('pol','t2'),E('pol','hitl','write'),E('hitl','t3','approve'),E('or','mem'),E('pol','aud','',True)]),
 dict(file='ai-sdlc', title='AI в работе аналитика: от встречи до спецификации', caseId='ai-analyst-pipeline', desc='Транскрипт → черновик требований → проверка → спецификация/API → тест-кейсы; человек в контуре.',
  nodes=[N('m','Встреча / интервью\n(запись, согласие)',20,80,150,56,'actor'), N('t','Транскрибация\n(on-prem при ПДн)',200,80,150,56), N('s','LLM: резюме, вопросы,\nчерновик user stories',380,80,170,56),
         N('k','Контекст: глоссарий,\nшаблоны, NFR-чеклист',380,200,170,56,'db'), N('r','Аналитик: ревью,\nуточнения',600,80,150,56,'actor'), N('sp','LLM: OpenAPI,\nGherkin, edge cases',780,80,160,56),
         N('v','Валидация: линтер\nспеки, ревью QA/dev',780,200,160,56,'warn'), N('c','Confluence / Jira\n(трассировка)',600,200,150,56,'ext')],
  edges=[E('m','t'),E('t','s'),E('k','s','',True),E('s','r'),E('r','sp'),E('sp','v'),E('v','c'),E('r','c','',True)]),
 dict(file='ai-app-layers', title='Архитектура LLM-приложения по слоям', caseId='ai-rag-support', desc='От прямого вызова модели к полной системе: контекст, guardrails, шлюз и роутер, кэш, агентные действия, наблюдаемость (по C. Huyen, AI Engineering, гл. 10).',
  nodes=[N('u','Пользователь /\nсистема',20,150,130,56,'actor'), N('gi','Input guardrails\n(ПДн, секреты,\ninjection)',180,140,150,76,'warn'), N('rt','Router\n(намерение →\nмодель/путь)',360,140,140,76),
         N('cache','Кэш (точный /\nсемантический)',360,270,140,56,'db'), N('ctx','Контекст: RAG,\nинструменты, память',530,40,160,56), N('gw','AI Gateway\n(ключи, лимиты,\nстоимость, fallback)',530,140,160,76),
         N('m1','Малая модель',730,100,120,44,'ext'), N('m2','Большая модель',730,160,120,44,'ext'), N('go','Output guardrails\n(формат, факты,\nтоксичность)',880,140,150,76,'warn'),
         N('act','Действия (tools,\nwrite с подтверждением)',530,270,160,56), N('obs','Наблюдаемость: трейсы,\nevals, feedback, стоимость',730,270,200,56,'db')],
  edges=[E('u','gi'),E('gi','rt'),E('rt','cache','',True),E('rt','gw'),E('ctx','gw','',True),E('gw','m1'),E('gw','m2'),E('m2','go'),E('m1','go','',True),E('gw','act','',True),E('gw','obs','',True)]),
 dict(file='ai-workflow-patterns', title='Паттерны workflow и агентов (Anthropic, Building effective agents)', caseId='ai-agent-ops', desc='Цепочка промптов, маршрутизация, параллелизация, оркестратор-исполнители, оценщик-оптимизатор, агент.',
  nodes=[Z('z1','1. Prompt chaining',20,20,310,110), N('a1','LLM шаг 1',35,60,80,44), N('g1','Проверка\n(gate)',130,60,80,44,'warn'), N('a2','LLM шаг 2',225,60,90,44),
         Z('z2','2. Routing',350,20,310,110), N('r','Классификатор',365,60,100,44), N('r1','Путь A',490,45,70,32), N('r2','Путь B',490,90,70,32), N('r3','Путь C',580,65,70,32),
         Z('z3','3. Parallelization',680,20,310,110), N('p0','Вход',695,60,60,44), N('p1','LLM ×3\n(части/голоса)',775,55,110,54), N('p2','Агрегатор',900,60,80,44),
         Z('z4','4. Orchestrator-workers',20,150,310,120), N('o','Оркестратор\n(план)',35,195,100,50), N('w1','Исполнитель 1',175,170,120,36), N('w2','Исполнитель 2',175,225,120,36),
         Z('z5','5. Evaluator-optimizer',350,150,310,120), N('ge','Генератор',365,195,100,50), N('ev','Оценщик\n(критерии)',530,195,110,50,'warn'),
         Z('z6','6. Агент',680,150,310,120), N('ag','LLM: план →\nдействие',695,195,110,50), N('env','Инструменты /\nсреда',850,195,120,50,'ext')],
  edges=[E('a1','g1'),E('g1','a2'),E('r','r1'),E('r','r2'),E('r','r3'),E('p0','p1'),E('p1','p2'),E('o','w1'),E('o','w2'),E('ge','ev'),E('ev','ge','',True),E('ag','env'),E('env','ag','',True)]),
 dict(file='ai-analyst-loop', title='Цикл работы аналитика с LLM', caseId='ai-analyst-pipeline', desc='Контекст → задача → черновик → проверка по чек-листу → исправление → человек принимает решение; данные классифицируются до отправки.',
  nodes=[N('d','Данные: можно ли\nотправлять? (ПДн,\nтайна)',20,100,160,70,'warn'), N('c','Контекст: глоссарий,\nшаблоны, первоисточники',210,30,170,56,'db'), N('p','Промпт: роль, задача,\nформат, «НЕТ ДАННЫХ»',210,150,170,56),
         N('l','LLM: черновик',420,100,130,56), N('ch','Проверка: факты по\nисточникам, чек-лист,\nлинтер',590,90,170,76,'warn'), N('fx','Правка промпта /\nконтекста',590,230,170,56),
         N('h','Аналитик: решение\nи ответственность',800,100,160,56,'actor'), N('lib','Библиотека промптов\nкоманды',800,230,160,56,'db')],
  edges=[E('d','c'),E('d','p'),E('c','l'),E('p','l'),E('l','ch'),E('ch','fx','ошибки',True),E('fx','p','',True),E('ch','h','ок'),E('h','lib','удачный шаблон',True)]),
 dict(file='basics-url-journey', title='Что происходит, когда вы вводите адрес и нажимаете Enter', caseId='', desc='Кэши и DNS, TCP-рукопожатие, TLS, HTTP-запрос через CDN и балансировщик к приложению.',
  nodes=[N('b','Браузер\n(кэш страниц и DNS)',20,60,150,56,'actor'), N('dns','DNS-резолвер\n(рекурсивный, кэш TTL)',20,190,150,56,'ext'), N('auth','Авторитетный\nDNS сервера',20,300,150,56,'ext'),
         N('tcp','TCP: SYN → SYN-ACK\n→ ACK',220,60,150,56), N('tls','TLS: сертификат,\nключи сессии',400,60,150,56,'warn'), N('cdn','CDN\n(статика из кэша)',580,60,140,56,'ext'),
         N('lb','Балансировщик\n(L4 / L7)',580,190,140,56), N('app','Приложение\n(HTTP-ответ)',760,190,140,56), N('db','БД / кэш',760,300,140,56,'db'), N('r','Рендер страницы\n(HTML, CSS, JS)',760,60,140,56,'actor')],
  edges=[E('b','dns','1. IP?'),E('dns','auth','',True),E('b','tcp','2'),E('tcp','tls','3'),E('tls','cdn','4. GET'),E('cdn','lb','промах кэша',True),E('lb','app'),E('app','db'),E('cdn','r','5. ответ')]),
 dict(file='basics-kafka', title='Kafka: топик, партиции, группы потребителей', caseId='', desc='Сообщения с одним ключом попадают в одну партицию и читаются по порядку; в группе каждая партиция у одного потребителя.',
  nodes=[N('p1','Producer\n(ключ = store_id)',20,120,150,56,'actor'),
         Z('z','Топик «sales» (retention 7 дней)',200,30,330,300), N('pa','Партиция 0\noffset 0..1203',220,70,150,50,'queue'), N('pb','Партиция 1\noffset 0..998',220,150,150,50,'queue'), N('pc','Партиция 2\noffset 0..1110',220,230,150,50,'queue'),
         Z('g1','Группа «dwh»',580,30,200,150), N('c1','Consumer 1',600,70,150,40), N('c2','Consumer 2',600,125,150,40),
         Z('g2','Группа «loyalty»',580,200,200,130), N('c3','Consumer A\n(все партиции)',600,245,150,56)],
  edges=[E('p1','pa'),E('p1','pb'),E('p1','pc'),E('pa','c1'),E('pb','c1'),E('pc','c2'),E('pa','c3','',True),E('pb','c3','',True),E('pc','c3','',True)]),
 dict(file='arch-cb-states', title='Circuit breaker: состояния', caseId='', desc='Closed → Open при превышении порога ошибок; после паузы Half-open пропускает пробные запросы; если пробный запрос упал — снова Open.',
  nodes=[N('cl','CLOSED\nзапросы идут,\nсчитаем ошибки',40,120,170,70), N('op','OPEN\nсразу отказ /\nfallback',380,40,170,70,'warn'), N('ho','HALF-OPEN\nпропускаем\nпробные запросы',380,200,170,70)],
  edges=[E('cl','op','ошибок > порога'),E('op','ho','пауза'),E('ho','cl','пробные успешны'),E('ho','op','',True)]),
]

def lines(s): return s.split('\n')

def svg(d):
    W = max(n['x'] + n['w'] for n in d['nodes']) + 30
    H = max(n['y'] + n['h'] for n in d['nodes']) + 30
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H + 40}" width="{W}" height="{H + 40}" font-family="Helvetica, Arial, sans-serif">',
         '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#495057"/></marker></defs>',
         f'<rect width="{W}" height="{H + 40}" fill="#ffffff"/>',
         f'<text x="16" y="24" font-size="15" font-weight="700" fill="#1b1f2a">{html.escape(d["title"])}</text><g transform="translate(0,20)">']
    by = {n['id']: n for n in d['nodes']}
    for n in [n for n in d['nodes'] if n['kind'] == 'zone']:
        f, s, t, _ = STY['zone']
        o.append(f'<rect x="{n["x"]}" y="{n["y"]}" width="{n["w"]}" height="{n["h"]}" rx="10" fill="{f}" stroke="{s}" stroke-dasharray="6 4"/>'
                 f'<text x="{n["x"] + 10}" y="{n["y"] + 18}" font-size="12" font-weight="700" fill="{t}">{html.escape(n["label"])}</text>')
    def anchor(n, tx, ty):
        cx, cy = n['x'] + n['w'] / 2, n['y'] + n['h'] / 2
        dx, dy = tx - cx, ty - cy
        if dx == 0 and dy == 0: return cx, cy
        sx = (n['w'] / 2) / abs(dx) if dx else 1e9
        sy = (n['h'] / 2) / abs(dy) if dy else 1e9
        k = min(sx, sy)
        return cx + dx * k, cy + dy * k
    for e in d['edges']:
        a, b = by[e['a']], by[e['b']]
        ac = (a['x'] + a['w'] / 2, a['y'] + a['h'] / 2); bc = (b['x'] + b['w'] / 2, b['y'] + b['h'] / 2)
        x1, y1 = anchor(a, *bc); x2, y2 = anchor(b, *ac)
        dash = ' stroke-dasharray="5 4"' if e['dashed'] else ''
        o.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="#495057" stroke-width="1.4"{dash} marker-end="url(#a)"/>')
        if e['label']:
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2
            ls = lines(e['label'])
            for i, l in enumerate(ls):
                yy = my - (len(ls) - 1) * 6 + i * 12
                o.append(f'<text x="{mx:.1f}" y="{yy:.1f}" font-size="10" text-anchor="middle" fill="#343a40" stroke="#ffffff" stroke-width="3" paint-order="stroke">{html.escape(l)}</text>')
    for n in [n for n in d['nodes'] if n['kind'] != 'zone']:
        f, s, t, _ = STY[n['kind']]
        x, y, w, hh = n['x'], n['y'], n['w'], n['h']
        if n['kind'] == 'db':
            o.append(f'<path d="M{x},{y + 7} a{w / 2},7 0 0,0 {w},0 v{hh - 14} a{w / 2},7 0 0,1 -{w},0 z" fill="{f}" stroke="{s}" stroke-width="1.5"/>'
                     f'<ellipse cx="{x + w / 2}" cy="{y + 7}" rx="{w / 2}" ry="7" fill="{f}" stroke="{s}" stroke-width="1.5"/>')
        elif n['kind'] == 'queue':
            o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{hh}" fill="{f}" stroke="{s}" stroke-width="1.5"/><line x1="{x + 10}" y1="{y}" x2="{x + 10}" y2="{y + hh}" stroke="{s}"/><line x1="{x + w - 10}" y1="{y}" x2="{x + w - 10}" y2="{y + hh}" stroke="{s}"/>')
        else:
            rx = hh / 2 if n['kind'] == 'actor' else 8
            dash = ' stroke-dasharray="5 3"' if n['kind'] == 'ext' else ''
            o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{hh}" rx="{rx}" fill="{f}" stroke="{s}" stroke-width="1.5"{dash}/>')
        ls = lines(n['label'])
        for i, l in enumerate(ls):
            yy = y + hh / 2 + 4 - (len(ls) - 1) * 6.5 + i * 13 + (3 if n['kind'] == 'db' else 0)
            o.append(f'<text x="{x + w / 2}" y="{yy:.1f}" font-size="11.5" text-anchor="middle" fill="{t}">{html.escape(l)}</text>')
    o.append('</g>')
    leg = [('svc', 'сервис'), ('db', 'хранилище'), ('queue', 'очередь/шина'), ('ext', 'внешняя система'), ('warn', 'риск/контроль'), ('actor', 'актор')]
    lx = 16
    for k, t in leg:
        f, s, _, _ = STY[k]
        o.append(f'<rect x="{lx}" y="{H + 22}" width="14" height="10" fill="{f}" stroke="{s}"/><text x="{lx + 18}" y="{H + 31}" font-size="10" fill="#495057">{t}</text>')
        lx += 30 + len(t) * 6
    o.append('</svg>')
    return '\n'.join(o)

def drawio(d):
    cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
    def lab(s): return html.escape(s.replace('\n', '<br>'), quote=True)
    for n in sorted(d['nodes'], key=lambda n: n['kind'] != 'zone'):
        cells.append(f'<mxCell id="{n["id"]}" value="{lab(n["label"])}" style="{STY[n["kind"]][3]}fontSize=11;" vertex="1" parent="1"><mxGeometry x="{n["x"]}" y="{n["y"] + 40}" width="{n["w"]}" height="{n["h"]}" as="geometry"/></mxCell>')
    for i, e in enumerate(d['edges']):
        st = 'edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;fontSize=10;endArrow=block;' + ('dashed=1;' if e['dashed'] else '')
        cells.append(f'<mxCell id="e{i}" value="{lab(e["label"])}" style="{st}" edge="1" parent="1" source="{e["a"]}" target="{e["b"]}"><mxGeometry relative="1" as="geometry"/></mxCell>')
    cells.append(f'<mxCell id="title" value="{lab(d["title"])}" style="text;html=1;fontSize=15;fontStyle=1;align=left;" vertex="1" parent="1"><mxGeometry x="16" y="0" width="700" height="30" as="geometry"/></mxCell>')
    return ('<mxfile host="interview-academy"><diagram id="' + d['file'] + '" name="' + html.escape(d['title'], quote=True) + '"><mxGraphModel dx="1000" dy="600" grid="1" gridSize="10" guides="1" page="1" pageWidth="1100" pageHeight="500"><root>'
            + ''.join(cells) + '</root></mxGraphModel></diagram></mxfile>\n')

def main():
    OUT.mkdir(exist_ok=True)
    meta = []
    for d in DIAGRAMS:
        (OUT / (d['file'] + '.svg')).write_text(svg(d), encoding='utf-8')
        (OUT / (d['file'] + '.drawio')).write_text(drawio(d), encoding='utf-8')
        meta.append({k: d[k] for k in ('file', 'title', 'desc', 'caseId') if k in d})
    (ROOT / 'data' / 'diagrams.js').write_text('/* СГЕНЕРИРОВАНО tools/diagrams.py */\nACADEMY.addDiagrams(' + json.dumps(meta, ensure_ascii=False, indent=1) + ');\n', encoding='utf-8')
    print('Схем:', len(DIAGRAMS))

if __name__ == '__main__':
    main()
