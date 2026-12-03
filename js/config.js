export const ITEM_PRICES = {
  'top-bun': 3,
  'bottom-bun': 3,
  'beef-patty': 6,
  'chicken-patty': 6,
  'fish-patty': 7,
  'hashbrown': 5,
  'raw-egg': 4,
  'raw-bacon': 5,
  'champignons': 4,
  'lettuce': 3,
  'tomato': 4,
  'pickles': 4,
  'red-onion': 4,
  'white-onion': 4,
  'cheese': 5,
  'ketchup': 2,
  'mayo': 2,
  'spicy': 2
};

export const SHOP_ITEMS = [
  { id: 'top-bun', name: 'Top Bun', category: 'buns', image: 'images/top-bun.png' },
  { id: 'bottom-bun', name: 'Bottom Bun', category: 'buns', image: 'images/bottom-bun.png' },
  { id: 'beef-patty', name: 'Raw Beef Patty', category: 'meats', image: 'images/raw-beef-patty.png' },
  { id: 'chicken-patty', name: 'Raw Chicken Patty', category: 'meats', image: 'images/raw-chicken-patty.png' },
  { id: 'fish-patty', name: 'Raw Fish Patty', category: 'meats', image: 'images/raw-fish-patty.png' },
  { id: 'hashbrown', name: 'Raw Hashbrown', category: 'meats', image: 'images/raw-hashbrown.png' },
  { id: 'raw-egg', name: 'Raw Egg', category: 'meats', image: 'images/raw-egg.png' },
  { id: 'raw-bacon', name: 'Raw Bacon', category: 'meats', image: 'images/raw-bacon.png' },
  { id: 'champignons', name: 'Uncut Champignons', category: 'veggies', image: 'images/uncut-champignons.png' },
  { id: 'lettuce', name: 'Uncut Lettuce', category: 'veggies', image: 'images/uncut-lettuce.png' },
  { id: 'tomato', name: 'Uncut Tomato', category: 'veggies', image: 'images/uncut-tomato.png' },
  { id: 'pickles', name: 'Uncut Pickles', category: 'veggies', image: 'images/uncut-pickles.png' },
  { id: 'red-onion', name: 'Uncut Red Onion', category: 'veggies', image: 'images/uncut-red-onion.png' },
  { id: 'white-onion', name: 'Uncut White Onion', category: 'veggies', image: 'images/uncut-white-onion.png' },
  { id: 'cheese', name: 'Uncut Cheese', category: 'veggies', image: 'images/uncut-cheese.png' },
  { id: 'ketchup', name: 'Ketchup', category: 'sauces', image: 'images/ketchup.png' },
  { id: 'mayo', name: 'Mayo', category: 'sauces', image: 'images/mayo.png' },
  { id: 'spicy', name: 'Spicy Sauce', category: 'sauces', image: 'images/spicy.png' }
];

export const UPGRADES_CONFIG = {
  extra_slots: {
    id: 'extra_slots',
    name: 'Extra Station Slots',
    icon: '🧩',
    maxLevel: 3,
    prices: [0, 35, 70, 120],
    descriptions: [
      '2 slots on Grill, Board, and Sink',
      '3 slots on Grill, Board, and Sink',
      '4 slots on Grill, Board, and Sink',
      '5 slots on Grill, Board, and Sink (MAX)'
    ]
  },
  auto_grill_speed: {
    id: 'auto_grill_speed',
    name: 'Grill Speed Boost',
    icon: '🔥',
    maxLevel: 3,
    prices: [0, 30, 65, 110],
    descriptions: [
      'Standard cooking & flipping speed',
      '+20% faster grill progress & flipping',
      '+40% faster grill progress & flipping',
      '+60% faster grill progress & flipping (MAX)'
    ]
  },
  auto_chop_speed: {
    id: 'auto_chop_speed',
    name: 'Board Chop Speed',
    icon: '🔪',
    maxLevel: 3,
    prices: [0, 25, 55, 95],
    descriptions: [
      'Standard cutting progress speed',
      '+25% faster cutting on board',
      '+50% faster cutting on board',
      '+75% faster cutting on board (MAX)'
    ]
  },
  sink_wash_speed: {
    id: 'sink_wash_speed',
    name: 'Sink Wash Speed',
    icon: '🚿',
    maxLevel: 3,
    prices: [0, 25, 55, 95],
    descriptions: [
      'Standard washing progress speed',
      '+25% faster washing in sink',
      '+50% faster washing in sink',
      '+75% faster washing in sink (MAX)'
    ]
  },
  tip_bonus: {
    id: 'tip_bonus',
    name: 'Customer Tip Multiplier',
    icon: '💸',
    maxLevel: 3,
    prices: [0, 40, 80, 140],
    descriptions: [
      '1.0x order & quest payout multiplier',
      '1.25x order & quest payout multiplier',
      '1.5x order & quest payout multiplier',
      '1.85x order & quest payout multiplier (MAX)'
    ]
  }
};

export const GRILLABLE_ITEMS = {
  'beef-patty': {
    rawId: 'beef-patty',
    cookedId: 'beef-patty',
    name: 'Beef Patty',
    rawImage: 'images/raw-beef-patty.png',
    cookedImage: 'images/beef-patty.png',
    menuImage: 'images/raw-beef-patty.png',
    cookDuration: 7000,
    burnDuration: 8000,
    requiresFlip: true
  },
  'chicken-patty': {
    rawId: 'chicken-patty',
    cookedId: 'chicken-patty',
    name: 'Chicken Patty',
    rawImage: 'images/raw-chicken-patty.png',
    cookedImage: 'images/chicken-patty.png',
    menuImage: 'images/raw-chicken-patty.png',
    cookDuration: 7000,
    burnDuration: 8000,
    requiresFlip: true
  },
  'fish-patty': {
    rawId: 'fish-patty',
    cookedId: 'fish-patty',
    name: 'Fish Patty',
    rawImage: 'images/raw-fish-patty.png',
    cookedImage: 'images/fish-patty.png',
    menuImage: 'images/raw-fish-patty.png',
    cookDuration: 6500,
    burnDuration: 7500,
    requiresFlip: true
  },
  'hashbrown': {
    rawId: 'hashbrown',
    cookedId: 'hashbrown',
    name: 'Hashbrown',
    rawImage: 'images/raw-hashbrown.png',
    cookedImage: 'images/hashbrown.png',
    menuImage: 'images/raw-hashbrown.png',
    cookDuration: 6000,
    burnDuration: 7500,
    requiresFlip: true
  },
  'raw-egg': {
    rawId: 'raw-egg',
    cookedId: 'fried-egg',
    name: 'Fried Egg',
    rawImage: 'images/raw-egg.png',
    cookedImage: 'images/fried-egg.png',
    menuImage: 'images/raw-egg.png',
    cookDuration: 5500,
    burnDuration: 7000,
    requiresFlip: false
  },
  'raw-bacon': {
    rawId: 'raw-bacon',
    cookedId: 'fried-bacon',
    name: 'Fried Bacon',
    rawImage: 'images/raw-bacon.png',
    cookedImage: 'images/fried-bacon.png',
    menuImage: 'images/raw-bacon.png',
    cookDuration: 5500,
    burnDuration: 7000,
    requiresFlip: false
  }
};

export const RAW_ITEM_IMAGES = {
  'beef-patty': 'images/raw-beef-patty.png',
  'chicken-patty': 'images/raw-chicken-patty.png',
  'fish-patty': 'images/raw-fish-patty.png',
  'hashbrown': 'images/raw-hashbrown.png',
  'raw-egg': 'images/raw-egg.png',
  'raw-bacon': 'images/raw-bacon.png'
};

export const BOARD_PRODUCE_ITEMS = {
  champignons: {
    produceKey: 'champignons',
    name: 'Champignons',
    rawImage: 'images/uncut-champignons.png',
    cutImage: 'images/champignons.png',
    cutDuration: 5000
  },
  lettuce: {
    produceKey: 'lettuce',
    name: 'Lettuce',
    rawImage: 'images/uncut-lettuce.png',
    cutImage: 'images/lettuce.png',
    cutDuration: 5000
  },
  tomato: {
    produceKey: 'tomato',
    name: 'Tomato',
    rawImage: 'images/uncut-tomato.png',
    cutImage: 'images/tomato.png',
    cutDuration: 5000
  },
  pickles: {
    produceKey: 'pickles',
    name: 'Pickles',
    rawImage: 'images/uncut-pickles.png',
    cutImage: 'images/pickles.png',
    cutDuration: 5000
  },
  'red-onion': {
    produceKey: 'red-onion',
    name: 'Red Onion',
    rawImage: 'images/uncut-red-onion.png',
    cutImage: 'images/red-onion.png',
    cutDuration: 5000
  },
  'white-onion': {
    produceKey: 'white-onion',
    name: 'White Onion',
    rawImage: 'images/uncut-white-onion.png',
    cutImage: 'images/white-onion.png',
    cutDuration: 5000
  },
  cheese: {
    produceKey: 'cheese',
    name: 'Cheese',
    rawImage: 'images/uncut-cheese.png',
    cutImage: 'images/cheese.png',
    cutDuration: 5000
  }
};

export const SINK_WASHABLE_ITEMS = {
  champignons: {
    unwashedId: 'champignons',
    washedId: 'champignons',
    name: 'Champignons',
    rawImage: 'images/uncut-champignons.png',
    washedImage: 'images/uncut-champignons.png',
    washDuration: 6000
  },
  lettuce: {
    unwashedId: 'lettuce',
    washedId: 'lettuce',
    name: 'Lettuce',
    rawImage: 'images/uncut-lettuce.png',
    washedImage: 'images/uncut-lettuce.png',
    washDuration: 6000
  },
  tomato: {
    unwashedId: 'tomato',
    washedId: 'tomato',
    name: 'Tomato',
    rawImage: 'images/uncut-tomato.png',
    washedImage: 'images/uncut-tomato.png',
    washDuration: 6000
  },
  pickles: {
    unwashedId: 'pickles',
    washedId: 'pickles',
    name: 'Pickles',
    rawImage: 'images/uncut-pickles.png',
    washedImage: 'images/uncut-pickles.png',
    washDuration: 6000
  },
  'red-onion': {
    unwashedId: 'red-onion',
    washedId: 'red-onion',
    name: 'Red Onion',
    rawImage: 'images/uncut-red-onion.png',
    washedImage: 'images/uncut-red-onion.png',
    washDuration: 6000
  },
  'white-onion': {
    unwashedId: 'white-onion',
    washedId: 'white-onion',
    name: 'White Onion',
    rawImage: 'images/uncut-white-onion.png',
    washedImage: 'images/uncut-white-onion.png',
    washDuration: 6000
  },
  cheese: {
    unwashedId: 'cheese',
    washedId: 'cheese',
    name: 'Cheese',
    rawImage: 'images/uncut-cheese.png',
    washedImage: 'images/uncut-cheese.png',
    washDuration: 6000
  }
};

export const SAUCES_LIST = [
  { id: 'ketchup', name: 'Ketchup' },
  { id: 'mayo', name: 'Mayo' },
  { id: 'spicy', name: 'Spicy Sauce' }
];

export const REGULAR_RECIPES = [
  { name: 'Classic Cheeseburger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'cheese', 'lettuce', 'tomato', 'pickles', 'ketchup', 'top-bun'] },
  { name: 'Double Smash Cheeseburger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'cheese', 'beef-patty', 'cheese', 'white-onion', 'ketchup', 'top-bun'] },
  { name: 'Bacon BBQ Burger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'fried-bacon', 'cheese', 'red-onion', 'spicy', 'top-bun'] },
  { name: 'Mushroom Swiss Burger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'champignons', 'cheese', 'mayo', 'top-bun'] },
  { name: 'Spicy Jalapeño Beef Burger', category: 'beef', ids: ['bottom-bun', 'beef-patty', 'cheese', 'pickles', 'red-onion', 'spicy', 'top-bun'] },
  { name: 'Crispy Chicken Burger', category: 'chicken', ids: ['bottom-bun', 'chicken-patty', 'lettuce', 'mayo', 'top-bun'] },
  { name: 'Chicken & Cheese Melt', category: 'chicken', ids: ['bottom-bun', 'chicken-patty', 'cheese', 'tomato', 'mayo', 'top-bun'] },
  { name: 'Spicy Chicken Crunch', category: 'chicken', ids: ['bottom-bun', 'chicken-patty', 'pickles', 'spicy', 'top-bun'] },
  { name: 'Crispy Fish Fillet Burger', category: 'fish', ids: ['bottom-bun', 'fish-patty', 'lettuce', 'mayo', 'top-bun'] },
  { name: 'Morning Hashbrown & Egg Burger', category: 'hashbrown', ids: ['bottom-bun', 'hashbrown', 'fried-egg', 'cheese', 'ketchup', 'top-bun'] },
  { name: 'Breakfast Egg & Cheese Melt', category: 'egg', ids: ['bottom-bun', 'fried-egg', 'cheese', 'white-onion', 'top-bun'] },
  { name: 'Veggie Garden Burger', category: 'vegetarian', ids: ['bottom-bun', 'lettuce', 'tomato', 'pickles', 'red-onion', 'champignons', 'cheese', 'mayo', 'top-bun'] },
  { name: 'Vegan Crunch Stack', category: 'vegan', ids: ['bottom-bun', 'lettuce', 'tomato', 'pickles', 'red-onion', 'champignons', 'ketchup', 'top-bun'] }
];

export const SECRET_ACHIEVEMENTS = [
  { id: 'god_burger', title: 'Burger God', desc: 'Assemble the sacred 18-layer god burger!', sound: 'achievement', ids: ['bottom-bun', 'beef-patty', 'chicken-patty', 'fish-patty', 'hashbrown', 'fried-egg', 'fried-bacon', 'champignons', 'lettuce', 'tomato', 'pickles', 'red-onion', 'white-onion', 'cheese', 'ketchup', 'mayo', 'spicy', 'top-bun'] },
  { id: 'twin_tower', title: 'Twin Tower', desc: 'Stack two raw patties with ketchup and top bun.', sound: 'secret', ids: ['bottom-bun', 'beef-patty', 'beef-patty', 'ketchup', 'top-bun'] },
  { id: 'cheese_monolith', title: 'Cheese Monolith', desc: 'Build a pure cheese tower between buns.', sound: 'achievement', ids: ['bottom-bun', 'cheese', 'cheese', 'cheese', 'top-bun'] },
  { id: 'midnight_snack', title: 'Midnight Snack', desc: 'Assemble a quick egg and bacon snack.', sound: 'secret', ids: ['bottom-bun', 'fried-egg', 'fried-bacon', 'mayo', 'top-bun'] },
  { id: 'sauce_overload', title: 'Sauce Overload', desc: 'Combine all three sauces on a bun stack.', sound: 'secret', ids: ['bottom-bun', 'ketchup', 'mayo', 'spicy', 'top-bun'] },
  { id: 'raw_chaos', title: 'Raw Chaos', desc: 'Stack raw patties directly on the bottom bun.', sound: 'achievement', ids: ['bottom-bun', 'beef-patty', 'chicken-patty', 'top-bun'] }
];

export const SIMPLE_QUESTS_POOL = [
  { id: 'serve_3', title: 'Serve 3 Orders', target: 3, reward: 18.00, type: 'serve_orders' },
  { id: 'serve_6', title: 'Serve 6 Orders', target: 6, reward: 36.00, type: 'serve_orders' },
  { id: 'cook_5', title: 'Cook 5 Items on Grill', target: 5, reward: 15.00, type: 'cook_items' },
  { id: 'cut_5', title: 'Cut 5 Produce Items', target: 5, reward: 14.00, type: 'cut_items' },
  { id: 'wash_5', title: 'Wash 5 Items in Sink', target: 5, reward: 14.00, type: 'wash_items' },
  { id: 'buy_8', title: 'Buy 8 Shop Items', target: 8, reward: 16.00, type: 'buy_items' },
  { id: 'eat_2', title: 'Eat 2 Burgers', target: 2, reward: 12.00, type: 'eat_burgers' }
];

export const ITEM_IMAGES = {
  'top-bun': 'images/top-bun.png',
  'bottom-bun': 'images/bottom-bun.png',
  'beef-patty': 'images/beef-patty.png',
  'chicken-patty': 'images/chicken-patty.png',
  'fish-patty': 'images/fish-patty.png',
  'hashbrown': 'images/hashbrown.png',
  'fried-egg': 'images/fried-egg.png',
  'fried-bacon': 'images/fried-bacon.png',
  'champignons': 'images/champignons.png',
  'lettuce': 'images/lettuce.png',
  'tomato': 'images/tomato.png',
  'pickles': 'images/pickles.png',
  'red-onion': 'images/red-onion.png',
  'white-onion': 'images/white-onion.png',
  'cheese': 'images/cheese.png',
  'ketchup': 'images/ketchup.png',
  'mayo': 'images/mayo.png',
  'spicy': 'images/spicy.png'
};

export const DISPLAY_NAMES = {
  'top-bun': 'Top Bun',
  'bottom-bun': 'Bottom Bun',
  'beef-patty': 'Beef Patty',
  'chicken-patty': 'Chicken Patty',
  'fish-patty': 'Fish Patty',
  'hashbrown': 'Hashbrown',
  'fried-egg': 'Fried Egg',
  'fried-bacon': 'Fried Bacon',
  'champignons': 'Champignons',
  'lettuce': 'Lettuce',
  'tomato': 'Tomato',
  'pickles': 'Pickles',
  'red-onion': 'Red Onion',
  'white-onion': 'White Onion',
  'cheese': 'Cheese',
  'ketchup': 'Ketchup',
  'mayo': 'Mayo',
  'spicy': 'Spicy Sauce'
};

export const INGREDIENT_HEIGHTS = {
  'top-bun': 52,
  'bottom-bun': 36,
  'beef-patty': 28,
  'chicken-patty': 28,
  'fish-patty': 26,
  'hashbrown': 24,
  'fried-egg': 20,
  'fried-bacon': 18,
  'champignons': 20,
  'lettuce': 20,
  'tomato': 18,
  'pickles': 16,
  'red-onion': 18,
  'white-onion': 18,
  'cheese': 14,
  'ketchup': 12,
  'mayo': 12,
  'spicy': 12
};

export const CUSTOMER_TYPES = {
  patient: { id: 'patient', name: 'Patient', badge: '🟢', color: '#4caf50', patienceMult: 1.45, rewardMult: 1.0, minTip: 0.5, maxTip: 2.0 },
  impatient: { id: 'impatient', name: 'Impatient', badge: '🔴', color: '#ff5252', patienceMult: 0.65, rewardMult: 1.35, minTip: 2.0, maxTip: 6.0 },
  indecisive: { id: 'indecisive', name: 'Indecisive', badge: '🎲', color: '#ffb74d', patienceMult: 1.0, rewardMult: 1.2, minTip: 1.0, maxTip: 4.0 },
  vip: { id: 'vip', name: 'VIP', badge: '👑', color: '#ffd54f', patienceMult: 0.85, rewardMult: 1.75, minTip: 5.0, maxTip: 12.0 },
  modest: { id: 'modest', name: 'Modest', badge: '🌱', color: '#81c784', patienceMult: 1.2, rewardMult: 0.85, minTip: 0.0, maxTip: 1.5 },
  capricious: { id: 'capricious', name: 'Capricious', badge: '✨', color: '#ce93d8', patienceMult: 0.9, rewardMult: 1.4, minTip: 1.5, maxTip: 5.0 },
  critic: { id: 'critic', name: 'Critic', badge: '🧐', color: '#64b5f6', patienceMult: 0.95, rewardMult: 1.5, minTip: 2.0, maxTip: 7.0 }
};

export const CRITIC_MODIFIERS = [
  { id: 'strict_quality', name: 'Strict Quality', desc: 'Must match every layer and sauce cleanly.', rewardMult: 1.35, fineMult: 1.4 },
  { id: 'speed_run', name: 'Speed Run', desc: 'Faster patience drain, higher payout.', rewardMult: 1.4, fineMult: 1.25 },
  { id: 'no_waste', name: 'Zero Waste', desc: 'Higher penalty for bad/incomplete orders.', rewardMult: 1.3, fineMult: 1.6 }
];
