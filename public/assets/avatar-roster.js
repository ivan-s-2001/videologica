// Стабильные ID 0–15 Open Peeps; 16–27 — оригинальные бумажные герои.
export const AVATARS=Object.freeze([
  {
    "name": "Профи",
    "asset": "0"
  },
  {
    "name": "Мечтатель",
    "asset": "1"
  },
  {
    "name": "Озорник",
    "asset": "2"
  },
  {
    "name": "Стиляга",
    "asset": "3"
  },
  {
    "name": "Умник",
    "asset": "4"
  },
  {
    "name": "Артист",
    "asset": "5"
  },
  {
    "name": "Рокер",
    "asset": "6"
  },
  {
    "name": "Сосед",
    "asset": "7"
  },
  {
    "name": "Мастер",
    "asset": "8"
  },
  {
    "name": "Философ",
    "asset": "9"
  },
  {
    "name": "Звезда",
    "asset": "10"
  },
  {
    "name": "Спутник",
    "asset": "11"
  },
  {
    "name": "Дэнди",
    "asset": "12"
  },
  {
    "name": "Везунчик",
    "asset": "13"
  },
  {
    "name": "Капитан",
    "asset": "14"
  },
  {
    "name": "Легенда",
    "asset": "15"
  },
  {"name": "Книжник", "asset": "16", "style": "paper"},
  {"name": "Луна", "asset": "17", "style": "paper"},
  {"name": "Фокусник", "asset": "18", "style": "paper"},
  {"name": "Непоседа", "asset": "19", "style": "paper"},
  {"name": "Лис", "asset": "20", "style": "paper"},
  {"name": "Сова", "asset": "21", "style": "paper"},
  {"name": "Меломан", "asset": "22", "style": "paper"},
  {"name": "Лучик", "asset": "23", "style": "paper"},
  {"name": "Знаток", "asset": "24", "style": "paper"},
  {"name": "Путешественник", "asset": "25", "style": "paper"},
  {"name": "Тихоня", "asset": "26", "style": "paper"},
  {"name": "Искра", "asset": "27", "style": "paper"}
]);
export const answerLetter=i=>"АБВГДЕ"[i]??String(i+1);

export const PAPER_AVATAR_FIRST=16;
export const PAPER_AVATAR_LAST=27;
export const isPaperAvatar=id=>Number.isInteger(id)&&id>=PAPER_AVATAR_FIRST&&id<=PAPER_AVATAR_LAST;
export const AVATAR_ORDER=Object.freeze([...Array.from({length:12},(_,i)=>16+i),...Array.from({length:16},(_,i)=>i)]);
