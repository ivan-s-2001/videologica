// Один универсальный набор героев из лицензированной библиотеки Fluent UI Emoji.
// Стабильные ID: индекс в списке. Новая художественная серия сохранит эти ID.
export const AVATARS=Object.freeze([
 {name:"Кот",asset:"cat"},{name:"Пёс",asset:"dog"},{name:"Лиса",asset:"fox"},{name:"Панда",asset:"panda"},
 {name:"Кролик",asset:"rabbit"},{name:"Сова",asset:"owl"},{name:"Ёжик",asset:"hedgehog"},{name:"Коала",asset:"koala"},
 {name:"Слон",asset:"elephant"},{name:"Цыплёнок",asset:"chicken"},{name:"Голубь",asset:"dove"},{name:"Рыбка",asset:"fish"},
 {name:"Муха",asset:"fly"},{name:"Мышь",asset:"mouse"},{name:"Пингвин",asset:"penguin"},{name:"Черепаха",asset:"turtle"}
]);
export const answerLetter=i=>"АБВГДЕ"[i]??String(i+1);
