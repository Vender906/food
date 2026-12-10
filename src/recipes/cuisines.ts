import type { Cuisine } from '../types';

/** Кухня для рецептів, створених до появи поля `cuisine` (id страви → кухня). */
const GROUPS: Partial<Record<Cuisine, string[]>> = {
  ukrainian: [
    'seed-2', 'seed-5', 'seed-10', 'seed-11', 'seed-17',
    'rassolnik', 'pea-soup', 'green-borscht', 'ukha', 'kapusniak', 'mushroom-soup', 'buckwheat-merchant', 'hrechanyky',
    'buckwheat-liver', 'pearl-barley', 'buckwheat-milk', 'liver-pancakes', 'pike-perch',
    'herring-potatoes', 'potato-village', 'mashed-potatoes', 'potato-mushrooms', 'cabbage-cutlets', 'cottage-casserole',
    'lazy-varenyky', 'varenyky', 'pelmeni', 'holubtsi', 'chicken-kyiv', 'banosh', 'vinegret', 'shuba', 'uzvar', 'kompot',
    'semolina', 'oladky', 'millet-porridge', 'meatball-soup', 'cold-borscht', 'bean-soup', 'nalysnyky', 'zrazy', 'pot-roast',
    'pozharsky', 'chicken-liver', 'mimosa', 'crab-salad', 'pirozhki', 'deviled-eggs', 'napoleon', 'medovik', 'donuts',
    'kyiv-cake', 'kartoshka', 'kissel', 'mors', 'chicken-buckwheat', 'chicken-meatballs-gravy', 'chicken-cutlets',
    'kulish', 'zatirka', 'halushky-soup', 'buckwheat-soup', 'chicken-rice-soup', 'okroshka', 'lenten-borscht',
    'carpathian-yushka', 'varenyky-cheese', 'varenyky-cabbage', 'halushky', 'kruchenyky', 'holodets', 'kartoplianyky',
    'bigos', 'fish-sichenyky', 'holubtsi-buckwheat', 'buzhenyna', 'rabbit', 'pampushky', 'pyrizhky-potato', 'salo',
    'varenyky-cherry', 'verhuny', 'makivnyk', 'beans-meat', 'pork-prunes', 'sharlotka',
    'seed-15', 'chicken-julienne', 'green-beans-stew',
  ],
  italian: [
    'seed-8', 'frittata', 'minestrone', 'tuna-pasta', 'arancini', 'carbonara', 'bolognese', 'lasagna', 'risotto', 'pizza',
    'caprese', 'bruschetta', 'tiramisu', 'panna-cotta', 'gnocchi', 'pesto-pasta', 'cacciatore', 'chicken-parmesan',
    'panzanella', 'eggplant-rolls',
  ],
  french: [
    'french-toast', 'ratatouille', 'nicoise', 'croque-monsieur', 'quiche', 'onion-soup', 'mussels', 'eclairs', 'creme-brulee',
    'chicken-fricassee', 'pork-french', 'baked-beans', 'seed-7', 'cauliflower-cheese',
  ],
  spanish: ['gazpacho', 'paella', 'garlic-shrimp'],
  greek: ['seed-14', 'moussaka'],
  european: [
    'schnitzel', 'goulash', 'stuffed-peppers', 'bograch', 'stroganoff', 'full-breakfast', 'fish-chips', 'shepherds-pie',
    'strudel', 'duck-apples', 'mulled-wine', 'shopska', 'lecho', 'pork-ribs', 'cod-baked', 'mackerel', 'solyanka',
  ],
  georgian: [
    'kharcho', 'khachapuri', 'shashlik', 'dolma', 'tabaka', 'lula-kebab', 'shkmeruli', 'chakhokhbili', 'satsivi', 'lobio',
  ],
  'middle-eastern': [
    'seed-4', 'tabbouleh', 'hummus', 'falafel', 'shawarma', 'fattoush', 'mujaddara', 'couscous', 'bulgur', 'plov',
    'chicken-plov', 'shurpa', 'lagman', 'manti', 'samsa', 'chebureki',
  ],
  indian: ['biryani', 'curry', 'butter-chicken', 'tandoori', 'tikka-masala', 'chana-masala', 'dal', 'lassi'],
  chinese: ['pork-rice', 'beef-broccoli', 'kung-pao', 'sweet-sour-pork', 'spring-rolls', 'orange-chicken', 'chicken-wings'],
  japanese: ['california-rolls', 'onigiri', 'teriyaki', 'ramen', 'miso-soup'],
  korean: ['bibimbap', 'korean-carrot'],
  thai: ['tom-yum', 'pad-thai', 'chicken-satay'],
  vietnamese: ['pho'],
  american: [
    'pancakes', 'eggs-benedict', 'jambalaya', 'burger', 'mac-cheese', 'coleslaw', 'club-sandwich', 'cheesecake', 'brownie',
    'banana-bread', 'muffins', 'bagel-salmon', 'chowder', 'steak', 'waldorf', 'cobb', 'nuggets', 'hot-dog', 'carrot-cake',
    'cookies', 'milkshake', 'red-beans-rice', 'bean-burger', 'poke', 'chicken-drumsticks', 'seed-13', 'seed-16', 'iced-tea',
  ],
  mexican: ['chili', 'tacos', 'guacamole', 'quesadilla', 'huevos-rancheros', 'fajitas', 'enchiladas', 'burrito', 'nachos', 'veg-chili'],
  latin: ['feijoada', 'mojito'],
  international: [
    'seed-1', 'seed-3', 'seed-6', 'seed-9', 'seed-12', 'seed-18', 'scrambled', 'granola', 'rice-porridge', 'lentil-soup',
    'rice-veg', 'rice-mushrooms', 'stuffed-zucchini', 'potato-casserole', 'quinoa-salad', 'zucchini-fritters',
    'beef-stew', 'eggplant-saute', 'grilled-veg', 'turkey-veg', 'eggs-tomatoes', 'roast-chicken', 'waffles', 'cocoa',
    'lemonade', 'broccoli-soup', 'cheese-soup', 'pork-chops', 'chicken-rice-oven', 'chicken-green-beans',
    'chicken-mushrooms-cream', 'chicken-cheese-chops', 'chicken-veg-stew', 'chicken-skewers-pan', 'chicken-roll-spinach',
    'beans-tomato', 'green-beans-garlic', 'bean-salad-croutons', 'green-beans-salad', 'tuna-bean-salad', 'bean-pate',
    'green-beans-egg', 'green-bean-soup', 'meatballs',
  ],
};

export const CUISINE_BY_ID = new Map<string, Cuisine>();
for (const [c, ids] of Object.entries(GROUPS) as [Cuisine, string[]][]) {
  for (const id of ids) CUISINE_BY_ID.set(id.startsWith('seed-') ? id : `r-${id}`, c);
}

/**
 * Уточнення кухні (мають пріоритет над полем `cuisine` у рецептах).
 * Страви, що лише поширені в Україні, але походять з інших кухонь, позначено за походженням.
 */
const FIXES: Partial<Record<Cuisine, string[]>> = {
  'central-asian': ['plov', 'chicken-plov', 'pork-plov', 'lagman', 'manti', 'samsa', 'shurpa'],
  'crimean-tatar': ['chebureki'],
  // вірменські, азербайджанські й загальнокавказькі (решта колишньої «Кавказької» — грузинські)
  caucasian: ['dolma', 'lula-kebab', 'shashlik', 'baku-pakhlava', 'homemade-lavash'],
  soviet: [
    'seed-15', 'vinegret', 'shuba', 'mimosa', 'crab-salad', 'napoleon', 'medovik', 'kartoshka', 'bird-milk-cake',
    'zebra-cake', 'navy-pasta', 'liver-stroganoff', 'stroganoff', 'pozharsky', 'pelmeni', 'fried-pelmeni-cheese',
    'rassolnik', 'okroshka', 'solyanka', 'mors', 'obzhorka-salad', 'goat-in-garden-salad', 'tender-chicken-salad',
    'wheat-porridge-artek', 'druzhba-porridge', 'canned-fish-soup', 'canteen-beef-gravy', 'pork-pineapple-cheese',
    'pork-french', 'chicken-julienne', 'mushroom-julienne', 'korean-carrot', 'fish-carrot-marinade', 'azu-tatar',
    'cod-liver-salad', 'rice-egg-fish-salad', 'zucchini-caviar', 'buckwheat-merchant', 'sharlotka', 'pear-sharlotka',
    'kefir-sharlotka', 'apple-cinnamon-sharlotka', 'canned-stew-gravy', 'beef-goulash-gravy',
  ],
  international: [
    'cocoa-sponge-cake', 'sponge-roll', 'cracker-banana-kiwi-cake', 'banana-cottage-dessert', 'lemon-glaze-cake',
    'skillet-pizza', 'raisin-cake', 'chicken-thighs-baked', 'chicken-shashlik-oven', 'pork-neck-baked',
    'chicken-potatoes-roasting-bag', 'pollock-batter', 'hake-sour-cream-baked', 'hake-fish-cakes',
    'vegetable-ragout-zucchini', 'veg-stuffed-peppers', 'stuffed-mushrooms', 'cabbage-sausages',
    'chicken-meatballs-gravy', 'chicken-rice-soup', 'garlic-sauce', 'ham-cheese-salad', 'smoked-chicken-croutons-salad',
    'corn-cheese-croutons-salad', 'squid-egg-salad', 'napa-cabbage-corn-salad', 'chicken-mushroom-salad',
    'carrot-garlic-cheese-salad', 'green-pea-egg-salad', 'deviled-eggs', 'milk-buns', 'shortbread-cookies',
    'semolina', 'chicken-cutlets', 'sausage-gravy',
  ],
};

export const CUISINE_FIX = new Map<string, Cuisine>();
for (const [c, ids] of Object.entries(FIXES) as [Cuisine, string[]][]) {
  for (const id of ids) CUISINE_FIX.set(id.startsWith('seed-') ? id : `r-${id}`, c);
}
