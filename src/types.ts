export type Category =
  | 'breakfast'
  | 'soup'
  | 'main'
  | 'salad'
  | 'snack'
  | 'dessert'
  | 'sauce'
  | 'drink';

export const CATEGORIES: Record<Category, { label: string; plural: string; hue: number }> = {
  breakfast: { label: 'Сніданок', plural: 'Сніданки', hue: 38 },
  soup: { label: 'Суп', plural: 'Супи', hue: 14 },
  main: { label: 'Основна страва', plural: 'Основні', hue: 24 },
  salad: { label: 'Салат', plural: 'Салати', hue: 95 },
  snack: { label: 'Перекус', plural: 'Перекуси', hue: 48 },
  dessert: { label: 'Десерт', plural: 'Десерти', hue: 340 },
  sauce: { label: 'Соус', plural: 'Соуси', hue: 160 },
  drink: { label: 'Напій', plural: 'Напої', hue: 190 },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export type Difficulty = 1 | 2 | 3;

export const DIFFICULTY: Record<Difficulty, string> = {
  1: 'Легко',
  2: 'Середньо',
  3: 'Складно',
};

export interface Ingredient {
  name: string;
  qty?: number;
  unit?: string;
}

export interface Dish {
  id: string;
  name: string;
  category: Category;
  /** кухня світу */
  cuisine?: Cuisine;
  /** ккал на одну порцію */
  calories: number;
  /** хвилин */
  time: number;
  difficulty: Difficulty;
  servings: number;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  notes?: string;
  /** шлях/URL до фото, або "idb:<id>" для фото, збереженого в браузері */
  photo?: string;
  favorite: boolean;
  cookedCount: number;
  lastCooked?: number;
  createdAt: number;
  /** коли страву востаннє змінювали (для синхронізації між пристроями) */
  updatedAt?: number;
  /** моя оцінка 1–10 */
  rating?: number;
  /** мої нотатки (окремо від приміток рецепта) */
  myNotes?: string;
  /** власна страва: показувати всім (спільні рецепти) */
  shared?: boolean;
  /** рецепт від іншої людини — хто автор */
  author?: DishAuthor;
  /** версія спільного рецепта, яку вже отримали */
  sharedAt?: number;
}

export interface DishAuthor {
  uid: string;
  name: string;
  emoji?: string | null;
  photo?: string | null;
}

export type Cuisine =
  | 'ukrainian'
  | 'italian'
  | 'french'
  | 'spanish'
  | 'greek'
  | 'european'
  | 'georgian'
  | 'caucasian'
  | 'central-asian'
  | 'crimean-tatar'
  | 'middle-eastern'
  | 'indian'
  | 'chinese'
  | 'japanese'
  | 'korean'
  | 'thai'
  | 'vietnamese'
  | 'american'
  | 'mexican'
  | 'latin'
  | 'soviet'
  | 'international';

export const CUISINES: Record<Cuisine, string> = {
  ukrainian: 'Українська',
  italian: 'Італійська',
  french: 'Французька',
  spanish: 'Іспанська',
  greek: 'Грецька',
  european: 'Європейська',
  georgian: 'Грузинська',
  caucasian: 'Кавказька',
  'central-asian': 'Середньоазійська',
  'crimean-tatar': 'Кримськотатарська',
  'middle-eastern': 'Близькосхідна',
  indian: 'Індійська',
  chinese: 'Китайська',
  japanese: 'Японська',
  korean: 'Корейська',
  thai: 'Тайська',
  vietnamese: "В'єтнамська",
  american: 'Американська',
  mexican: 'Мексиканська',
  latin: 'Латиноамериканська',
  soviet: 'Пострадянська',
  international: 'Інтернаціональна',
};

export const CUISINE_KEYS = Object.keys(CUISINES) as Cuisine[];

/** прапор або символ кухні — для фільтрів */
export const CUISINE_FLAGS: Record<Cuisine, string> = {
  ukrainian: '🇺🇦',
  italian: '🇮🇹',
  french: '🇫🇷',
  spanish: '🇪🇸',
  greek: '🇬🇷',
  european: '🇪🇺',
  georgian: '🇬🇪',
  caucasian: '⛰️',
  'central-asian': '🇺🇿',
  'crimean-tatar': '🌙',
  'middle-eastern': '🇱🇧',
  indian: '🇮🇳',
  chinese: '🇨🇳',
  japanese: '🇯🇵',
  korean: '🇰🇷',
  thai: '🇹🇭',
  vietnamese: '🇻🇳',
  american: '🇺🇸',
  mexican: '🇲🇽',
  latin: '🇧🇷',
  soviet: '🥫',
  international: '🌍',
};
