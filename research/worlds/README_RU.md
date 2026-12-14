# Worlds Preview 0.2

Исследовательский слой над G2. Скалярный язык, G2 и Alpha 3 не изменены. Контракт и ограничения — `REPORT_RU.md`. Откройте `Flow-Worlds.html` в браузере. Примеры резервуара и калибровки намеренно содержат FAIL.

Из корня `companion-flow`:

```sh
node research/worlds/run.mjs research/worlds/examples/reservoir.json --full > evidence.json
node research/worlds/verify.mjs evidence.json research/worlds/examples/reservoir.json
```

Первая команда возвращает 0 при pass, 2 при fail, 3 при inconclusive, 1 при ошибке постановки/экспорта. Верификатор возвращает 0 для согласованного документа, в том числе содержащего честно зарегистрированный FAIL; 1 при несовпадении/недопустимом документе. `summary.status` в выводе верификатора — результат требований, `status: verified` — результат проверки согласованности. Не путать их. Без `--full` первая команда печатает только производную сводку, не документ для верификации. Старый формат не принимается; заново исполните доверенный spec. Формат входной спецификации и значения checks unchanged: 2–4 мира, максимум 32 скалярных проверки final/commits, ограниченный план. Полный контракт исходного ветвления и checks см. исторический отчёт и код. Новая coverage показывает состояние обязательств отдельно от статуса проверок. Ошибка выполненного общего префикса доступна как evidence с пустым worlds, а не разрешение ветвления.

```sh
npm test
node --test research/g1/g12.test.mjs
node --test research/g2/tests/session.test.mjs
tsc -p research/worlds/tsconfig.json
node --test research/worlds/tests/*.test.mjs
node research/worlds/studio/bundle.mjs
python research/worlds/tests/browser_smoke.py
```

Браузерные тесты требуют Python Playwright и Chromium; приложение — нет. Для первого фиксированного задания evaluator:

```sh
node research/worlds/benchmark/evaluate.mjs research/worlds/benchmark/reference-flow.json
node research/worlds/benchmark/evaluate.mjs research/worlds/benchmark/reference-ir.json
```

Задание и условия в `benchmark/evaluate.mjs`; кандидат — только JSON с format/program. `--public-only` запускает три случая. Остальные двадцать — опубликованные fixtures, не настоящие секретные тесты. Ручные эталоны не означают, что проверен ИИ. Внешние ИИ и пользовательские эксперименты не проведены. Использовать только малые доверенные модели. Не запускать произвольные недоверенные программы без внешней изоляции. Версии `flow-worlds-result-2-preview` и `flow-worlds-document-2-preview` отделены от неизменённой версии входного плана `flow-worlds-1-preview`.
