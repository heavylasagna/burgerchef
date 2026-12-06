export const MAX_INGREDIENTS = 30;

export const ITEM_PRICES = {
  'top-bun': 2, 'bottom-bun': 2,
  'beef-patty': 5, 'chicken-patty': 5, 'fish-patty': 5, 'hashbrown': 4,
  'fried-bacon': 3, 'fried-egg': 4, 'cheese': 5, 'raw-cheese': 5, 'champignons': 3,
  'lettuce': 3, 'tomato': 3, 'pickles': 3, 'red-onion': 3, 'white-onion': 3,
  'raw-beef-patty': 5, 'raw-chicken-patty': 5, 'raw-fish-patty': 5, 'raw-hashbrown': 4,
  'raw-bacon': 3, 'raw-egg': 4,
  'uncut-cheese': 5,
  'unwashed-uncut-champignons': 3, 'uncut-champignons': 3,
  'unwashed-uncut-lettuce': 3, 'uncut-lettuce': 3,
  'unwashed-uncut-tomato': 3, 'uncut-tomato': 3,
  'unwashed-uncut-pickles': 3, 'uncut-pickles': 3,
  'unwashed-uncut-red-onion': 3, 'uncut-red-onion': 3,
  'unwashed-uncut-white-onion': 3, 'uncut-white-onion': 3,
  'mayo': 5, 'ketchup': 5, 'mustard': 5, 'spicy': 5, 'bbq': 5
};

export const ASSEMBLY_RAW_FALLBACK = {
  'beef-patty': 'raw-beef-patty',
  'chicken-patty': 'raw-chicken-patty',
  'fish-patty': 'raw-fish-patty',
  'hashbrown': 'raw-hashbrown',
  'fried-bacon': 'raw-bacon',
  'fried-egg': 'raw-egg',
  'champignons': 'raw-champignons',
  'cheese': 'raw-cheese'
};

export const RAW_TO_COOKED_RECIPE_ITEM = {
  'raw-beef-patty': 'beef-patty',
  'raw-chicken-patty': 'chicken-patty',
  'raw-fish-patty': 'fish-patty',
  'raw-hashbrown': 'hashbrown',
  'raw-bacon': 'fried-bacon',
  'raw-egg': 'fried-egg',
  'raw-champignons': 'champignons',
  'raw-cheese': 'cheese'
};

export const RAW_ITEM_IMAGES = {
  'raw-beef-patty': 'images/raw-beef-patty.png',
  'raw-chicken-patty': 'images/raw-chicken-patty.png',
  'raw-fish-patty': 'images/raw-fish-patty.png',
  'raw-hashbrown': 'images/raw-hashbrown.png',
  'raw-bacon': 'images/raw-bacon.png',
  'raw-egg': 'images/raw-egg.png',
  'raw-champignons': 'images/raw-champignons.png',
  'raw-cheese': 'images/raw-cheese.png'
};

export const RAW_ITEM_POISON_CHANCE = {
  'raw-egg': 0.50,
  'raw-bacon': 0.35,
  'raw-chicken-patty': 0.40,
  'raw-fish-patty': 0.35,
  'raw-beef-patty': 0.25
};

export const ITEM_IMAGES = {
  'top-bun': 'images/top-bun.png', 'bottom-bun': 'images/bottom-bun.png',
  'beef-patty': 'images/beef-patty.png', 'cheese': 'images/cheese.png',
  'hashbrown': 'images/hashbrown.png', 'fried-egg': 'images/fried-egg.png',
  'champignons': 'images/champignons.png', 'fried-bacon': 'images/fried-bacon.png',
  'lettuce': 'images/lettuce.png', 'tomato': 'images/tomato.png',
  'pickles': 'images/pickles.png', 'red-onion': 'images/red-onion.png',
  'white-onion': 'images/white-onion.png', 'chicken-patty': 'images/chicken-patty.png',
  'fish-patty': 'images/fish-patty.png', 'mayo': 'images/sauce-mayo.png',
  'ketchup': 'images/sauce-ketchup.png', 'mustard': 'images/sauce-mustard.png',
  'spicy': 'images/sauce-spicy.png', 'bbq': 'images/sauce-bbq.png',
  ...RAW_ITEM_IMAGES
};

export const INGREDIENTS = [
  { id: 'top-bun', name: 'Top Bun', category: 'bread', image: 'images/top-bun.png' },
  { id: 'bottom-bun', name: 'Bottom Bun', category: 'bread', image: 'images/bottom-bun.png' },
  { id: 'beef-patty', name: 'Beef Patty', category: 'patty', image: 'images/beef-patty.png' },
  { id: 'chicken-patty', name: 'Chicken Patty', category: 'patty', image: 'images/chicken-patty.png' },
  { id: 'fish-patty', name: 'Fish Patty', category: 'patty', image: 'images/fish-patty.png' },
  { id: 'hashbrown', name: 'Hashbrown', category: 'patty', image: 'images/hashbrown.png' },
  { id: 'fried-bacon', name: 'Bacon', category: 'protein', image: 'images/fried-bacon.png' },
  { id: 'fried-egg', name: 'Egg', category: 'protein', image: 'images/fried-egg.png' },
  { id: 'cheese', name: 'Cheese', category: 'protein', image: 'images/cheese.png' },
  { id: 'lettuce', name: 'Lettuce', category: 'vegetables', image: 'images/lettuce.png' },
  { id: 'tomato', name: 'Tomato', category: 'vegetables', image: 'images/tomato.png' },
  { id: 'pickles', name: 'Pickles', category: 'vegetables', image: 'images/pickles.png' },
  { id: 'red-onion', name: 'Red Onion', category: 'vegetables', image: 'images/red-onion.png' },
  { id: 'white-onion', name: 'White Onion', category: 'vegetables', image: 'images/white-onion.png' },
  { id: 'champignons', name: 'Champignons', category: 'vegetables', image: 'images/champignons.png' }
];

export const SAUCES = [
  { id: 'mayo', name: '⚪️ Mayo', image: 'images/sauce-mayo.png' },
  { id: 'ketchup', name: '🔴 Ketchup', image: 'images/sauce-ketchup.png' },
  { id: 'mustard', name: '🟡 Mustard', image: 'images/sauce-mustard.png' },
  { id: 'spicy', name: '🟠 Spicy', image: 'images/sauce-spicy.png' },
  { id: 'bbq', name: '🟤 BBQ', image: 'images/sauce-bbq.png' }
];

export const SHOP_ITEMS = [
  { id: 'top-bun', name: 'Top Bun', category: 'bread', image: 'images/top-bun.png' },
  { id: 'bottom-bun', name: 'Bottom Bun', category: 'bread', image: 'images/bottom-bun.png' },
  { id: 'raw-beef-patty', name: 'Beef Patty (Raw)', category: 'patty', image: 'images/raw-beef-patty.png' },
  { id: 'raw-chicken-patty', name: 'Chicken Patty (Raw)', category: 'patty', image: 'images/raw-chicken-patty.png' },
  { id: 'raw-fish-patty', name: 'Fish Patty (Raw)', category: 'patty', image: 'images/raw-fish-patty.png' },
  { id: 'raw-hashbrown', name: 'Hashbrown (Raw)', category: 'patty', image: 'images/raw-hashbrown.png' },
  { id: 'raw-bacon', name: 'Bacon (Raw)', category: 'protein', image: 'images/raw-bacon.png' },
  { id: 'raw-egg', name: 'Egg (Raw)', category: 'protein', image: 'images/egg.png' },
  { id: 'uncut-cheese', name: 'Cheese (Uncut)', category: 'protein', image: 'images/uncut-cheese.png' },
  { id: 'unwashed-uncut-lettuce', name: 'Lettuce (Dirty)', category: 'vegetables', image: 'images/uncut-lettuce.png' },
  { id: 'unwashed-uncut-tomato', name: 'Tomato (Dirty)', category: 'vegetables', image: 'images/uncut-tomato.png' },
  { id: 'unwashed-uncut-pickles', name: 'Pickles (Dirty)', category: 'vegetables', image: 'images/uncut-pickles.png' },
  { id: 'unwashed-uncut-red-onion', name: 'Red Onion (Dirty)', category: 'vegetables', image: 'images/uncut-red-onion.png' },
  { id: 'unwashed-uncut-white-onion', name: 'White Onion (Dirty)', category: 'vegetables', image: 'images/uncut-white-onion.png' },
  { id: 'unwashed-uncut-champignons', name: 'Champignons (Dirty)', category: 'vegetables', image: 'images/uncut-champignons.png' },
  { id: 'mayo', name: 'Mayo', category: 'sauce', image: 'images/sauce-mayo.png', isSauce: true },
  { id: 'ketchup', name: 'Ketchup', category: 'sauce', image: 'images/sauce-ketchup.png', isSauce: true },
  { id: 'mustard', name: 'Mustard', category: 'sauce', image: 'images/sauce-mustard.png', isSauce: true },
  { id: 'spicy', name: 'Spicy', category: 'sauce', image: 'images/sauce-spicy.png', isSauce: true },
  { id: 'bbq', name: 'BBQ', category: 'sauce', image: 'images/sauce-bbq.png', isSauce: true }
];

export const ITEM_NAMES = (() => {
  const map = {
    'raw-beef-patty': 'Beef Patty (Raw)',
    'raw-chicken-patty': 'Chicken Patty (Raw)',
    'raw-fish-patty': 'Fish Patty (Raw)',
    'raw-hashbrown': 'Hashbrown (Raw)',
    'raw-bacon': 'Bacon (Raw)',
    'raw-egg': 'Egg (Raw)',
    'raw-cheese': 'Cheese (Raw)',
    'raw-champignons': 'Champignons (Raw)',
    'uncut-cheese': 'Cheese (Uncut)',
    'uncut-lettuce': 'Lettuce (Uncut)',
    'uncut-tomato': 'Tomato (Uncut)',
    'uncut-pickles': 'Pickles (Uncut)',
    'uncut-red-onion': 'Red Onion (Uncut)',
    'uncut-white-onion': 'White Onion (Uncut)',
    'uncut-champignons': 'Champignons (Uncut)',
    'unwashed-uncut-lettuce': 'Lettuce (Dirty)',
    'unwashed-uncut-tomato': 'Tomato (Dirty)',
    'unwashed-uncut-pickles': 'Pickles (Dirty)',
    'unwashed-uncut-red-onion': 'Red Onion (Dirty)',
    'unwashed-uncut-white-onion': 'White Onion (Dirty)',
    'unwashed-uncut-champignons': 'Champignons (Dirty)'
  };
  INGREDIENTS.forEach(i => { if (!map[i.id]) map[i.id] = i.name; });
  SAUCES.forEach(s => { if (!map[s.id]) map[s.id] = s.name; });
  SHOP_ITEMS.forEach(s => { if (!map[s.id]) map[s.id] = s.name; });
  return map;
})();

export const GRILLABLE_ITEMS = {
  'raw-beef-patty': {
    name: 'Beef Patty', menuImage: 'images/raw-beef-patty.png', rawImage: 'images/raw-beef-patty.png',
    flip1Image: 'images/beef-patty-flip1.png', flip2Image: 'images/beef-patty-flip2.png',
    cookedId: 'beef-patty', cookedImage: 'images/beef-patty.png',
    needsFlip: true, cookTime: 22, burnTime: 11, category: 'patty'
  },
  'raw-chicken-patty': {
    name: 'Chicken Patty', menuImage: 'images/raw-chicken-patty.png', rawImage: 'images/raw-chicken-patty.png',
    flip1Image: 'images/chicken-patty-flip1.png', flip2Image: 'images/chicken-patty-flip2.png',
    cookedId: 'chicken-patty', cookedImage: 'images/chicken-patty.png',
    needsFlip: true, cookTime: 22, burnTime: 11, category: 'patty'
  },
  'raw-fish-patty': {
    name: 'Fish Patty', menuImage: 'images/raw-fish-patty.png', rawImage: 'images/raw-fish-patty.png',
    flip1Image: 'images/fish-patty-flip1.png', flip2Image: 'images/fish-patty-flip2.png',
    cookedId: 'fish-patty', cookedImage: 'images/fish-patty.png',
    needsFlip: true, cookTime: 22, burnTime: 11, category: 'patty'
  },
  'raw-hashbrown': {
    name: 'Hashbrown', menuImage: 'images/raw-hashbrown.png', rawImage: 'images/raw-hashbrown.png',
    flip1Image: 'images/hashbrown-flip1.png', flip2Image: 'images/hashbrown-flip2.png',
    cookedId: 'hashbrown', cookedImage: 'images/hashbrown.png',
    needsFlip: true, cookTime: 18, burnTime: 10, category: 'patty'
  },
  'raw-bacon': {
    name: 'Bacon', menuImage: 'images/raw-bacon.png', rawImage: 'images/raw-bacon.png',
    flip1Image: 'images/raw-bacon.png', flip2Image: 'images/fried-bacon.png',
    cookedId: 'fried-bacon', cookedImage: 'images/fried-bacon.png',
    needsFlip: false, cookTime: 15, burnTime: 9, category: 'protein'
  },
  'raw-egg': {
    name: 'Egg', menuImage: 'images/egg.png', rawImage: 'images/raw-egg.png',
    flip1Image: 'images/raw-egg.png', flip2Image: 'images/fried-egg.png',
    cookedId: 'fried-egg', cookedImage: 'images/fried-egg.png',
    needsFlip: false, cookTime: 15, burnTime: 9, category: 'protein'
  },
  'raw-cheese': {
    name: 'Cheese', menuImage: 'images/raw-cheese.png', rawImage: 'images/raw-cheese.png',
    flip1Image: 'images/raw-cheese.png', flip2Image: 'images/cheese.png',
    cookedId: 'cheese', cookedImage: 'images/cheese.png',
    needsFlip: false, cookTime: 12, burnTime: 8, category: 'protein'
  },
  'raw-champignons': {
    name: 'Champignons', menuImage: 'images/raw-champignons.png', rawImage: 'images/raw-champignons.png',
    flip1Image: 'images/raw-champignons.png', flip2Image: 'images/champignons.png',
    cookedId: 'champignons', cookedImage: 'images/champignons.png',
    needsFlip: false, cookTime: 15, burnTime: 9, category: 'vegetables'
  }
};

export const BOARD_PRODUCE_ITEMS = {
  cheese: { key: 'cheese', name: 'Cheese', cleanUncutId: 'uncut-cheese', dirtyUncutId: null, rawImage: 'images/uncut-cheese.png', slicedId: 'raw-cheese', slicedImage: 'images/raw-cheese.png', cutTime: 12, category: 'protein', canBeDirty: false },
  lettuce: { key: 'lettuce', name: 'Lettuce', cleanUncutId: 'uncut-lettuce', dirtyUncutId: 'unwashed-uncut-lettuce', rawImage: 'images/uncut-lettuce.png', slicedId: 'lettuce', slicedImage: 'images/lettuce.png', cutTime: 11, category: 'vegetables', canBeDirty: true },
  tomato: { key: 'tomato', name: 'Tomato', cleanUncutId: 'uncut-tomato', dirtyUncutId: 'unwashed-uncut-tomato', rawImage: 'images/uncut-tomato.png', slicedId: 'tomato', slicedImage: 'images/tomato.png', cutTime: 11, category: 'fruit', canBeDirty: true },
  pickles: { key: 'pickles', name: 'Pickles', cleanUncutId: 'uncut-pickles', dirtyUncutId: 'unwashed-uncut-pickles', rawImage: 'images/uncut-pickles.png', slicedId: 'pickles', slicedImage: 'images/pickles.png', cutTime: 11, category: 'vegetables', canBeDirty: true },
  'red-onion': { key: 'red-onion', name: 'Red Onion', cleanUncutId: 'uncut-red-onion', dirtyUncutId: 'unwashed-uncut-red-onion', rawImage: 'images/uncut-red-onion.png', slicedId: 'red-onion', slicedImage: 'images/red-onion.png', cutTime: 11, category: 'vegetables', canBeDirty: true },
  'white-onion': { key: 'white-onion', name: 'White Onion', cleanUncutId: 'uncut-white-onion', dirtyUncutId: 'unwashed-uncut-white-onion', rawImage: 'images/uncut-white-onion.png', slicedId: 'white-onion', slicedImage: 'images/white-onion.png', cutTime: 11, category: 'vegetables', canBeDirty: true },
  champignons: { key: 'champignons', name: 'Champignons', cleanUncutId: 'uncut-champignons', dirtyUncutId: 'unwashed-uncut-champignons', rawImage: 'images/uncut-champignons.png', slicedId: 'raw-champignons', slicedImage: 'images/raw-champignons.png', cutTime: 12, category: 'vegetables', canBeDirty: true }
};

export const SINK_WASHABLE_ITEMS = {
  'unwashed-uncut-lettuce': { name: 'Lettuce', rawImage: 'images/uncut-lettuce.png', washedId: 'uncut-lettuce', washedImage: 'images/uncut-lettuce.png', washTime: 11, category: 'vegetables' },
  'unwashed-uncut-tomato': { name: 'Tomato', rawImage: 'images/uncut-tomato.png', washedId: 'uncut-tomato', washedImage: 'images/uncut-tomato.png', washTime: 11, category: 'fruit' },
  'unwashed-uncut-pickles': { name: 'Pickles', rawImage: 'images/uncut-pickles.png', washedId: 'uncut-pickles', washedImage: 'images/uncut-pickles.png', washTime: 11, category: 'vegetables' },
  'unwashed-uncut-red-onion': { name: 'Red Onion', rawImage: 'images/uncut-red-onion.png', washedId: 'uncut-red-onion', washedImage: 'images/uncut-red-onion.png', washTime: 11, category: 'vegetables' },
  'unwashed-uncut-white-onion': { name: 'White Onion', rawImage: 'images/uncut-white-onion.png', washedId: 'uncut-white-onion', washedImage: 'images/uncut-white-onion.png', washTime: 11, category: 'vegetables' },
  'unwashed-uncut-champignons': { name: 'Champignons', rawImage: 'images/uncut-champignons.png', washedId: 'uncut-champignons', washedImage: 'images/uncut-champignons.png', washTime: 11, category: 'vegetables' }
};

export const UPGRADES_CONFIG = {
  extra_slots: {
    id: 'extra_slots', name: 'Extra Slots', icon: '🍽️', maxLevel: 3,
    prices: { 1: 150, 2: 350, 3: 750 },
    descriptions: {
      0: '+1 slot on Grill, Board and Sink (3 → 4)',
      1: '+1 slot on Grill, Board and Sink (4 → 5)',
      2: '+1 slot on Grill, Board and Sink (5 → 6)',
      3: 'Max level reached (6 slots per station)'
    }
  },
  speed_up: {
    id: 'speed_up', name: 'Speed Up', icon: '⚡', maxLevel: 3,
    prices: { 1: 120, 2: 280, 3: 600 },
    descriptions: {
      0: '-20% cooking, chopping and washing time',
      1: '-40% cooking, chopping and washing time',
      2: 'Instant completion (click slot to collect)',
      3: 'Max level reached (Instant completion)'
    }
  },
  slow_burn: {
    id: 'slow_burn', name: 'Slow Burn', icon: '🔥', maxLevel: 3,
    prices: { 1: 100, 2: 240, 3: 520 },
    descriptions: {
      0: '+50% time before grill items burn',
      1: '+100% time before grill items burn',
      2: 'Prevents grill items from burning completely',
      3: 'Max level reached (No burning)'
    }
  },
  charm: {
    id: 'charm', name: 'Charm', icon: '✨', maxLevel: 3,
    prices: { 1: 140, 2: 320, 3: 700 },
    descriptions: {
      0: '+15s Turbo timer & helps with mixed layer order',
      1: '+30s Turbo timer & softer wrong/poison penalties',
      2: '+45s Turbo timer & minimal penalties',
      3: 'Max level reached (+45s & strong protection)'
    }
  }
};

export const REGULAR_RECIPES = [
  { name: 'Classic Burger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'top-bun'] },
  { name: 'Cheeseburger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'cheese', 'top-bun'] },
  { name: 'Vegan Burger', category: 'vegan', ids: ['bottom-bun', 'hashbrown', 'lettuce', 'tomato', 'red-onion', 'top-bun'] },
  { name: 'Juicy Burger', category: 'chicken', ids: ['bottom-bun', 'mayo', 'chicken-patty', 'cheese', 'tomato', 'ketchup', 'top-bun'] },
  { name: 'Breakfast Burger', category: 'egg', ids: ['bottom-bun', 'mayo', 'beef-patty', 'fried-egg', 'fried-bacon', 'top-bun'] },
  { name: 'Mushroom Burger', category: 'beef', ids: ['bottom-bun', 'bbq', 'beef-patty', 'champignons', 'top-bun'] },
  { name: 'Chicken Burger', category: 'chicken', ids: ['bottom-bun', 'chicken-patty', 'mayo', 'pickles', 'top-bun'] },
  { name: 'Double Burger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'cheese', 'beef-patty', 'ketchup', 'top-bun'] },
  { name: 'Chicken Delux', category: 'chicken', ids: ['bottom-bun', 'mayo', 'chicken-patty', 'cheese', 'tomato', 'lettuce', 'pickles', 'top-bun'] },
  { name: 'Fish Burger', category: 'fish', ids: ['bottom-bun', 'fish-patty', 'mayo', 'pickles', 'lettuce', 'top-bun'] }
];

export const SECRET_ACHIEVEMENTS = [
  { id: 'cheeseburgerAch', title: 'Cheezeburger', category: 'secret', desc: 'Ideal Roblox burger', sound: 'cheeseburger', ids: ['bottom-bun', 'beef-patty', 'cheese', 'top-bun'] },
  { id: 'tomatonatorAch', title: 'Tomatonator', category: 'secret', desc: 'If you don\'t like tomatoes why you even eat burgers?', sound: 'tomatonator', ids: ['bottom-bun', 'beef-patty', 'cheese', 'tomato', 'tomato', 'tomato', 'top-bun'] },
  { id: 'lilypadAch', title: 'Lilypad', category: 'secret', desc: 'Straight from the swamp', sound: 'lilypad', ids: ['bottom-bun', 'beef-patty', 'cheese', 'lettuce', 'lettuce', 'top-bun'] },
  { id: 'saturnBurgerAch', title: 'Saturn Burger', category: 'secret', desc: 'Saturn has the most moons of any planet in the solar system.', sound: 'saturnBurger', ids: ['bottom-bun', 'beef-patty', 'white-onion', 'top-bun'] },
  { id: 'bustanatorAch', title: 'Bustanator', category: 'secret', desc: 'I know you like this one', sound: 'bustanator', ids: ['bottom-bun', 'beef-patty', 'mayo', 'mayo', 'mayo', 'top-bun'] },
  { id: 'mcPicklePounderAch', title: 'McPickle Pounder', category: 'secret', desc: 'You\'re probably the kind of people who would eat a pickle tiramisu', sound: 'mcPicklePounder', ids: ['bottom-bun', 'beef-patty', 'cheese', 'pickles', 'pickles', 'pickles', 'top-bun'] },
  { id: 'extremeHygieneAch', title: 'Extreme Hygiene', category: 'secret', desc: 'Washed all ingredients properly!', sound: 'achievement', ids: [] }
];

export const SIMPLE_QUESTS_POOL = [
  { id: 'make_burgers_3', title: 'Make 3 burgers', target: 3, reward: 2.50, type: 'make_burgers' },
  { id: 'make_burgers_5', title: 'Make 5 burgers', target: 5, reward: 5.00, type: 'make_burgers' },
  { id: 'cook_patties_4', title: 'Cook 4 items on grill', target: 4, reward: 3.00, type: 'cook_patties' },
  { id: 'slice_items_6', title: 'Slice 6 ingredients', target: 6, reward: 3.00, type: 'slice_items' },
  { id: 'buy_items_5', title: 'Buy 5 items in shop', target: 5, reward: 2.00, type: 'buy_items' },
  { id: 'earn_money_30', title: 'Earn $30 from orders', target: 30, reward: 4.00, type: 'earn_money' }
];

export const CUSTOMER_TRAITS = {
  patient: { id: 'patient', name: 'Patient', icon: '🐢', desc: 'They have all the time in the world. Longer patience timer.' },
  impatient: { id: 'impatient', name: 'Impatient', icon: '⚡', desc: 'Does not want to wait in line! Shorter patience timer.' },
  indecisive: { id: 'indecisive', name: 'Indecisive', icon: '❓', desc: 'This customer type has a chance to change their order once.' },
  vip: { id: 'vip', name: 'VIP', icon: '👑', desc: 'Satisfy them and they will reward you with generous tips.' },
  modest: { id: 'modest', name: 'Modest', icon: '😇', desc: 'Higher chance to forgive unwashed, raw, mismatched items or food poisoning.' },
  capricious: { id: 'capricious', name: 'Capricious', icon: '😤', desc: 'Higher chance to complain about unwashed, raw, mismatched items or poisoning, even with upgrade Charm.' },
  critic: { id: 'critic', name: 'Critic', icon: '🧐', desc: 'Very picky about the order, requires full compliance with the recipe, and checks every ingredient.' }
};
