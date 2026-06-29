import { NextResponse } from 'next/server';

// Common cooking units and measurements
const UNITS = [
  'cup', 'cups', 'tablespoon', 'tablespoons', 'tbsp', 'teaspoon', 'teaspoons', 'tsp',
  'ounce', 'ounces', 'oz', 'pound', 'pounds', 'lb', 'lbs',
  'gram', 'grams', 'g', 'kilogram', 'kilograms', 'kg',
  'ml', 'milliliter', 'milliliters', 'liter', 'liters', 'l',
  'pinch', 'pinches', 'dash', 'dashes', 'handful', 'handfuls',
  'clove', 'cloves', 'slice', 'slices', 'piece', 'pieces',
  'stick', 'sticks', 'can', 'cans', 'bunch', 'bunches',
  'sprig', 'sprigs', 'head', 'heads', 'quart', 'quarts',
];

// Common cooking ingredients (extended list)
const INGREDIENTS = [
  // Proteins
  'chicken', 'beef', 'pork', 'salmon', 'tuna', 'shrimp', 'tofu', 'egg', 'eggs',
  'turkey', 'lamb', 'duck', 'bacon', 'sausage', 'ham',
  // Produce
  'garlic', 'onion', 'onions', 'tomato', 'tomatoes', 'potato', 'potatoes',
  'carrot', 'carrots', 'celery', 'spinach', 'kale', 'broccoli', 'cauliflower',
  'pepper', 'peppers', 'zucchini', 'eggplant', 'mushroom', 'mushrooms',
  'lemon', 'lime', 'orange', 'avocado', 'cucumber', 'lettuce',
  'ginger', 'scallion', 'scallions', 'shallot', 'shallots',
  'jalapeño', 'chili', 'chilis', 'cilantro', 'parsley', 'basil', 'thyme', 'rosemary',
  'mint', 'bay leaf', 'bay leaves', 'dill', 'oregano', 'sage',
  // Dairy
  'butter', 'milk', 'cream', 'cheese', 'parmesan', 'mozzarella', 'cheddar',
  'yogurt', 'sour cream', 'cream cheese', 'heavy cream', 'half and half',
  // Pantry
  'flour', 'sugar', 'salt', 'pepper', 'olive oil', 'vegetable oil', 'oil',
  'vinegar', 'soy sauce', 'honey', 'maple syrup', 'vanilla', 'baking soda',
  'baking powder', 'cornstarch', 'rice', 'pasta', 'bread', 'breadcrumbs',
  'broth', 'stock', 'water', 'wine', 'beer', 'coconut milk', 'tomato paste',
  'tomato sauce', 'hot sauce', 'mustard', 'mayo', 'mayonnaise', 'ketchup',
  'worcestershire', 'fish sauce', 'sesame oil', 'tahini', 'miso',
  'paprika', 'cumin', 'coriander', 'turmeric', 'cinnamon', 'nutmeg',
  'cayenne', 'chili powder', 'garlic powder', 'onion powder', 'black pepper',
  'red pepper flakes', 'dried oregano',
  'beans', 'lentils', 'chickpeas', 'quinoa', 'oats', 'almonds', 'walnuts',
  'cashews', 'peanuts', 'peanut butter', 'almond milk', 'oat milk',
];

// Normalize fractions in text (½ → 1/2 etc.)
function normalizeFractions(text) {
  return text
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/¾/g, '3/4')
    .replace(/⅓/g, '1/3')
    .replace(/⅔/g, '2/3');
}

export async function POST(request) {
  try {
    const { transcript } = await request.json();

    if (!transcript) {
      return NextResponse.json({ ingredients: '' }, { status: 400 });
    }

    const text = normalizeFractions(transcript.toLowerCase());
    const lines = text.split('\n');
    const found = new Map(); // ingredient -> best quantity string

    const numberPattern = '(\\d+(?:[\\./]\\d+)?(?:\\s*-\\s*\\d+(?:[\\./]\\d+)?)?)';
    const unitPattern = `(${UNITS.join('|')})s?`;

    for (const ingredient of INGREDIENTS) {
      const escaped = ingredient.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      // Try to find "amount unit ingredient" pattern
      const withUnit = new RegExp(
        `${numberPattern}\\s+${unitPattern}\\.?\\s+(?:of\\s+)?(?:fresh\\s+|dried\\s+|chopped\\s+|minced\\s+|sliced\\s+)?${escaped}`,
        'gi'
      );

      // Try to find "amount ingredient" without unit
      const withAmount = new RegExp(
        `${numberPattern}\\s+(?:fresh\\s+|dried\\s+|chopped\\s+|minced\\s+|sliced\\s+)?${escaped}`,
        'gi'
      );

      let matched = false;
      for (const line of lines) {
        let match = withUnit.exec(line);
        if (match) {
          const qty = `${match[1]} ${match[2]}`.trim();
          const label = `${ingredient.charAt(0).toUpperCase()}${ingredient.slice(1)}`;
          if (!found.has(ingredient)) {
            found.set(ingredient, `• ${qty} ${label}`);
          }
          matched = true;
          break;
        }

        match = withAmount.exec(line);
        if (match) {
          const qty = match[1].trim();
          const label = `${ingredient.charAt(0).toUpperCase()}${ingredient.slice(1)}`;
          if (!found.has(ingredient)) {
            found.set(ingredient, `• ${qty} ${label}`);
          }
          matched = true;
          break;
        }
      }

      // Fallback: ingredient mentioned without quantity
      if (!matched && new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
        const label = `${ingredient.charAt(0).toUpperCase()}${ingredient.slice(1)}`;
        if (!found.has(ingredient)) {
          found.set(ingredient, `• ${label}`);
        }
      }
    }

    const ingredientsList = Array.from(found.values()).join('\n');

    return NextResponse.json({ ingredients: ingredientsList });
  } catch (error) {
    console.error('Error extracting ingredients:', error);
    return NextResponse.json(
      { error: 'Failed to extract ingredients.' },
      { status: 500 }
    );
  }
}
