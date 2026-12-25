# Художественный комплект Видеологики — Эфир

Кандидат на согласовании: векторная версия без эмодзи. Изображения старой версии присутствуют в истории репозитория, но не используются в текущем кандидате.

- `public/assets/characters/` — 16 разных персонажей, 5 состояний на героя: ожидание, размышление, ответ принят, радость, огорчение. 80 SVG из авторского набора [Open Peeps](https://www.openpeeps.com/), художник Pablo Stanley, CC0; DiceBear Open Peeps 9.4.3. Сохраняются ID игроков при переходе между фазами; цвет и силуэт не прыгают. Дополнительный локальный конструктор Open Peeps собирает образы через DiceBear 9.4.3 из ограниченного каталога причёсок, головных уборов, цветов кожи/волос/одежды, очков и бород. Пять выражений сохраняют один и тот же образ; сетевых вызовов к генератору нет. Лицензии кода и дизайна: LICENSES/open-peeps-dicebear.txt и LICENSES/dicebear-core-MIT.txt, в EXE — assets/characters/NOTICE.txt.
- `public/assets/logic/` — 105 локальных векторных предметов для загадок, исходные ID сохранены. IconPark (Apache-2.0), Lucide (ISC), Tabler (MIT); оригинальные простые SVG для точно обозначенных предметов и цветов. Источник каждого изображения — `catalog.json`. Иллюстрации и подписи не превращаются в таблички, а содержимое вопроса остаётся редактируемым.
- `public/assets/type/` — Podkova, Golos Text, Oswald и резервный Onest, кириллица и латиница, SIL OFL.
- `public/assets/logo.svg` — векторный знак Видеологики. `icons.svg` — Phosphor Regular, MIT (версия 2.1.1; исходные SVG системных действий из npm-пакета @phosphor-icons/core). Сцена собирается из живых компонентов, а не растрового фона.
- `scripts/create-show-art.mjs` и `scripts/art-tools/package-lock.json` — генерация SVG из лицензированных исходных векторных форм без нейросети; версии закреплены. Установка: `npm ci --prefix scripts/art-tools`; запуск `node scripts/create-show-art.mjs` из корня проекта.

Тематические наборы (кандидат): `public/assets/scenery/` — 10 сцен на утверждённых палитрах, 30 оригинальных редактируемых SVG: 10 широкоформатных фоновых композиций и 20 прозрачных вырезок для боковых слоёв. Исходные контуры сделаны для Видеологики, не используют иллюстрации сторонних игр и не содержат растровой генерации. Распространяются с проектом по его лицензии MIT. [Реестр и подключение](../docs/scenery-assets.md). Декоративные слои не перекрывают область задания, не меняют героев и не загружаются на телефон.

Звук пока не включён. Предусмотрены будущие короткие звуковые отбивки (подключение, вопрос, предупреждение таймера, ответ, очки, финал) и опциональная музыка; использовать только разрешённые оригинальные ресурсы. Игра остаётся понятной без звука.

- Podkova, авторы проекта Cyreal, SIL OFL 1.1: https://github.com/cyrealtype/Podkova. Файлы WOFF2 из `@fontsource-variable/podkova@5.3.1`, кириллица/латиница и расширения, лицензия `LICENSES/Podkova-OFL.txt`.
- Golos Text, авторы проекта Golos Text, SIL OFL 1.1: https://github.com/googlefonts/golos-text. Файлы WOFF2 из `@fontsource-variable/golos-text@5.3.1`, те же наборы символов, лицензия `LICENSES/GolosText-OFL.txt`.

## Новая графика: печатные игровые рисунки
- [Game-icons.net](https://game-icons.net/) — авторские векторные рисунки Lorc, Delapouite и других авторов; CC BY 3.0. Использован пакет `@iconify-json/game-icons@1.2.4`, цвет чернил адаптирован. Авторы и исходники для каждого файла указаны в [ILLUSTRATIONS.json](ILLUSTRATIONS.json); лицензия `LICENSES/game-icons-CC-BY-3.0.txt`.
- [Mulberry Symbols](https://github.com/mulberrysymbols/mulberry-symbols) — точные предметы, отсутствующие в первой коллекции, Steve Lee / Garry Paxton, CC BY-SA 4.0; исходные формы сохранены, цвета адаптированы, производные рисунки остаются CC BY-SA 4.0. Ссылки по каждому файлу в том же реестре.
- Реестр источников также копируется в `public/assets/logic/illustrations-sources.json` для локального дистрибутива и Pages.
- Цветовые фигуры и специальные авторские символы сохранены там, где их вид важен для логики задания.
- [Rubik](https://github.com/googlefonts/rubik) и [Dela Gothic One](https://github.com/syakuzen/DelaGothic) — открытые шрифты SIL OFL. Файлы Fontsource 5.3.1; лицензии `LICENSES/Rubik-OFL.txt` и `LICENSES/DelaGothicOne-OFL.txt`.
- [Nunito](https://github.com/googlefonts/nunito) — SIL OFL 1.1, Fontsource 5.3.1, кириллица/латиница и расширения. Лицензия `LICENSES/Nunito-OFL.txt`.
- [Shantell Sans](https://github.com/arrowtype/shantell-sans) — SIL OFL 1.1, кириллица Ани Даниловой. Оригинальный variable font проекта Google Fonts упакован в WOFF2 без изменения контуров. `LICENSES/ShantellSans-OFL.txt`. Акцидентный, вопросы.

### Звуковые эффекты

Kenney, UI Audio: немелодические щелчки и переключения (`click1.ogg`, `click2.ogg`, `rollover1.ogg`, `switch1.ogg`, `switch5.ogg`), CC0 1.0, [оригинальная коллекция](https://kenney.nl/assets/ui-audio). Оригинальные файлы и текст лицензии получены из [зеркала](https://github.com/GeorgeQLe/assets-sfx-ui/tree/760afd035e8fc3cd7fb5bc58d49a967649875e3e); лицензия `LICENSES/kenney-ui-audio-cc0.txt`. Звуки не музыкальные, без фоновой музыки.

Kenney Interface Sounds 1.0: дополнительные немелодические эффекты `open_001.ogg`, `close_001.ogg`, `drop_001.ogg`, `bong_001.ogg`, `tick_001.ogg` (CC0), [исходная коллекция](https://kenney.nl/assets/interface-sounds), получены из того же зеркала 760afd035e8fc3cd7fb5bc58d49a967649875e3e. Оригинальный текст лицензии: `LICENSES/kenney-interface-sounds-cc0.txt`. Системные эффекты включаются вручную. Музыка не поставляется: пользователь может выбрать свой локальный аудиофайл; проигрывается исключительно в браузере ведущего, не отправляется по сети.

Звуковые события шоу взяты из [PartyGame, ATTRIBUTIONS.md](https://github.com/jaagupku/partygame/blob/ac2536c0b4503ef808efbb02e8be42323deb854a/ATTRIBUTIONS.md): восемь явно перечисленных немелодических Kenney CC0-эффектов. Проверены Git blob SHA исходников; WAV перекодированы в Ogg. Финальные аплодисменты — [Applause #1, Joseph Sardin, CC0](https://bigsoundbank.com/applause-1-s1765.html), отдельная запись людей, отрезок 4,5 секунды с затуханием. Подробный перечень и лицензии — `LICENSES/partygame-sfx-cc0.txt`. Сторонние музыкальные записи не поставляются.
