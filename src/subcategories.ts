import type { Category, Dish } from './types';
import { norm } from './util';

/**
 * Підкатегорії визначаються автоматично — за продуктами, тегами й назвою страви,
 * тому працюють і для страв, доданих користувачем. Страва може входити в кілька підкатегорій.
 */
export interface Sub {
  id: string;
  label: string;
  test: (x: Facts) => boolean;
}

interface Facts {
  d: Dish;
  name: string;
  tags: Set<string>;
  ings: string[];
  has: (...words: string[]) => boolean;
  tag: (...t: string[]) => boolean;
  nameHas: (...words: string[]) => boolean;
}

/* ---- групи продуктів (частини слів, без закінчень) ---- */
const CHICKEN = ['курк', 'куряч', 'курч', 'індич', 'качк'];
const PORK = ['свин', 'бекон', 'сало', 'шинк', 'прошуто', 'реберц', 'ковбас', 'сосиск'];
const BEEF = ['ялович', 'телятин', 'баранин', 'кролик'];
const MINCE = ['фарш'];
const FISH = ['риб', 'лосос', 'тунець', 'тунц', 'горбуш', 'сардин', 'шпрот', 'сьомг', 'форел', 'хек', 'минтай', 'короп', 'тріск', 'оселед', 'скумбрі', 'судак', 'карас', 'анчоус', 'креветк', 'кальмар', 'мідії', 'крабов', 'печінка тріски'];
const MEAT = [...CHICKEN, ...PORK, ...BEEF, ...MINCE, 'печінк', "м'яс", 'бульйон', 'кістк', 'ніжк', 'кишк'];
const SPICY = ['чилі', 'гочу', 'аджик', 'халапеньйо', 'кайєн', 'табаско', 'шрірача', 'сичуанськ', 'паста зелений каррі', 'хрін'];
const EGG_ONLY = ['яйц', 'яєць'];

/** Продукти, що лише схожі на м'ясо/рибу за написанням. */
const NOT_MEAT = new Set(['куркума', 'рибний соус', 'бульйонний кубик', 'овочевий бульйон']);

/** Збіг за початком слова: «риб» знайде «риба», але не «гриби». */
const anyIn = (ings: string[], words: string[]) =>
  ings.some((i) => !NOT_MEAT.has(i) && i.split(/[\s-]+/).some((part) => words.some((w) => part.startsWith(w) || (w.includes(' ') && i.includes(w)))));

const meatless = (x: Facts) => !anyIn(x.ings, MEAT) && !anyIn(x.ings, FISH);
const spicy = (x: Facts) => x.tag('гостре') || x.has(...SPICY);
const chicken = (x: Facts) => x.has(...CHICKEN);
const pork = (x: Facts) => x.has(...PORK);
const beef = (x: Facts) => x.has(...BEEF);
const fish = (x: Facts) => x.has(...FISH);
const mince = (x: Facts) => x.has(...MINCE);

export const SUBCATEGORIES: Partial<Record<Category, Sub[]>> = {
  soup: [
    { id: 'borscht', label: 'Борщі', test: (x) => x.nameHas('борщ') },
    { id: 'chicken', label: 'Курячі', test: chicken },
    { id: 'pork', label: 'Зі свининою', test: pork },
    { id: 'beef', label: "З яловичиною та ін. м'ясом", test: beef },
    { id: 'meatballs', label: 'З фрикадельками', test: (x) => mince(x) || x.nameHas('фрикадел') },
    { id: 'fish', label: 'Рибні', test: fish },
    { id: 'meatless', label: "Пісні (без м'яса)", test: meatless },
    { id: 'cream', label: 'Крем-супи', test: (x) => x.nameHas('крем-суп', 'суп-пюре') },
    { id: 'cold', label: 'Холодні', test: (x) => x.nameHas('холодник', 'окрошк', 'гаспачо') || x.tag('холодний суп') },
    { id: 'spicy', label: 'Гострі', test: spicy },
  ],
  main: [
    { id: 'chicken', label: 'З куркою', test: chicken },
    { id: 'pork', label: 'Зі свининою', test: pork },
    { id: 'beef', label: 'З яловичиною', test: beef },
    { id: 'mince', label: 'З фаршу', test: mince },
    { id: 'fish', label: 'Риба й морепродукти', test: fish },
    { id: 'veg', label: "Без м'яса", test: meatless },
    { id: 'grains', label: 'Каші, крупи й паста', test: (x) => x.nameHas('каш', 'мамалиг', 'кулеш') || x.has('крупа', 'кукурудзяна крупа', 'рис', 'гречк', 'пшон', 'булгур', 'кускус', 'перлов', 'кіноа', 'паста', 'спагеті', 'локшин', 'макарон') },
    { id: 'dough', label: 'Вареники й тісто', test: (x) => x.nameHas('вареник', 'пельмен', 'манти', 'хінкал', 'галушк', 'піца', 'хачапурі', 'гьоза') },
    { id: 'spicy', label: 'Гострі', test: spicy },
  ],
  salad: [
    { id: 'veg', label: 'Овочеві', test: (x) => meatless(x) && !x.has('майонез', 'сир', ...EGG_ONLY) },
    { id: 'meat', label: "З м'ясом і куркою", test: (x) => anyIn(x.ings, MEAT) },
    { id: 'fish', label: 'З рибою й морепродуктами', test: fish },
    { id: 'mayo', label: 'З майонезом', test: (x) => x.has('майонез') },
    { id: 'light', label: 'Легкі (до 250 ккал)', test: (x) => x.d.calories <= 250 },
    { id: 'festive', label: 'Святкові', test: (x) => x.tag('святкове') },
  ],
  sauce: [
    { id: 'plating', label: 'Для подачі', test: (x) => x.tag('для подачі') || x.d.id === 'r-chimichurri-sauce' },
    { id: 'meat', label: "До м'яса", test: (x) => x.tag("до м'яса", 'до шашлику', 'до курки', 'гриль', 'маринад', 'до холодцю') },
    { id: 'fish', label: 'До риби', test: (x) => x.tag('до риби', 'до морепродуктів') },
    { id: 'salad', label: 'Заправки до салату', test: (x) => x.tag('до салату', 'заправка') },
    { id: 'side', label: 'Підливи до гарніру', test: (x) => x.tag('підлива', 'до гарніру') },
    { id: 'fries', label: 'До картоплі фрі й закусок', test: (x) => x.tag('до картоплі', 'до картоплі фрі', 'закуска', 'дип', 'до нагетсів') || /кетчуп|тартар|сирний|часников|барбекю|ранч|майонез/.test(x.name) },
    { id: 'pasta', label: 'До пасти', test: (x) => x.tag('до пасти') },
    { id: 'spicy', label: 'Гострі', test: spicy },
  ],
  breakfast: [
    { id: 'eggs', label: 'Зі яйцями', test: (x) => x.nameHas('омлет', 'яєчн', 'скрембл', 'фритат', 'шакшук', 'яйц', 'менемен', 'тамагоякі', 'уевос') },
    { id: 'porridge', label: 'Каші', test: (x) => x.nameHas('каш', 'вівсян', 'гранол', 'гречка з молоком') },
    { id: 'pancakes', label: 'Млинці й оладки', test: (x) => x.nameHas('млинц', 'оладк', 'панкейк', 'вафл', 'тост') },
    { id: 'curd', label: 'Із сиру', test: (x) => x.has('кисломолочний сир') },
    { id: 'savory', label: 'Ситні й бутерброди', test: (x) => anyIn(x.ings, MEAT) || fish(x) || x.nameHas('бутерброд', 'бейгл', 'кіш', 'крок', 'арепи', 'тортиль', 'сніданок') },
    { id: 'sweet', label: 'Солодкі', test: (x) => meatless(x) && x.has('цукор', 'мед', 'варення', 'родзинки', 'банан', 'ягоди') },
  ],
  snack: [
    { id: 'meat', label: "М'ясні", test: (x) => anyIn(x.ings, MEAT) || fish(x) },
    { id: 'veg', label: 'Вегетаріанські', test: meatless },
    { id: 'baked', label: 'Випічка', test: (x) => x.has('борошно', 'тісто', 'листкове тісто') },
    { id: 'spread', label: 'Намазки й ікра', test: (x) => x.nameHas('хумус', 'паштет', 'ікра', 'гуакамоле', 'гануш', 'цацикі', 'пхалі') },
    { id: 'pickles', label: 'Соління й заготовки', test: (x) => x.nameHas('квашен', 'мариноване', 'мариновані', 'малосольн', 'кімчі', 'сало') },
    { id: 'spicy', label: 'Гострі', test: spicy },
  ],
  dessert: [
    { id: 'cakes', label: 'Торти', test: (x) => x.nameHas('торт', 'наполеон', 'медовик', 'чізкейк') },
    { id: 'baked', label: 'Пироги й випічка', test: (x) => x.nameHas('пиріг', 'шарлотк', 'бісквіт', 'рулет', 'кекс', 'штрудель', 'маківник', 'паляниц', 'лимонник', 'брауні', 'мафін', 'хліб', 'тарт', 'пончик', 'сконі', 'еклер', 'чурос', 'пахлав', 'медівник', 'клафуті', 'зебра') },
    { id: 'curd', label: 'Сирні', test: (x) => x.has('кисломолочний сир', 'вершковий сир', 'маскарпоне') },
    { id: 'nobake', label: 'Без випічки', test: (x) => x.tag('без випічки') || x.nameHas('без випічки', 'желе', 'панакота', 'тірамісу', 'кисіль', 'пудинг', 'кутя', 'манго') },
    { id: 'pancakes', label: 'Млинці й вареники', test: (x) => x.nameHas('млинц', 'вафл', 'вареник', 'налисник', 'кайзершмаррн') },
    { id: 'cookies', label: 'Печиво', test: (x) => x.nameHas('печиво', 'вергун', 'тістечк') },
  ],
  drink: [
    { id: 'hot', label: 'Гарячі', test: (x) => x.nameHas('какао', 'чай', 'глінтвейн', 'лате', 'кава') && !x.nameHas('холодний') },
    { id: 'cold', label: 'Холодні', test: (x) => !x.nameHas('какао', 'глінтвейн', 'масала', 'імбирний чай', 'матча лате') },
  ],
};

function facts(d: Dish): Facts {
  const ings = d.ingredients.map((i) => norm(i.name));
  const tags = new Set(d.tags.map(norm));
  const name = norm(d.name);
  return {
    d,
    name,
    tags,
    ings,
    has: (...w) => anyIn(ings, w),
    tag: (...t) => t.some((x) => tags.has(x)),
    nameHas: (...w) => w.some((x) => name.includes(x)),
  };
}

const cache = new WeakMap<Dish, Set<string>>();

/** id підкатегорій, до яких належить страва (у межах її категорії). */
export function subsOf(d: Dish): Set<string> {
  let s = cache.get(d);
  if (!s) {
    const f = facts(d);
    s = new Set((SUBCATEGORIES[d.category] ?? []).filter((x) => x.test(f)).map((x) => x.id));
    cache.set(d, s);
  }
  return s;
}
