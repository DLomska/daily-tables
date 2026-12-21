module.exports = async function handler(req, res) {

  if (req.method !== "POST") {

    return res.status(405).json({

      error: "Only POST requests are allowed."

    });

  }

  const { ingredients, time, equipment, servings, preferences } =

    req.body || {};

  if (

    typeof ingredients !== "string" ||

    !ingredients.trim() ||

    typeof equipment !== "string" ||

    !equipment.trim() ||

    !Number.isFinite(Number(time)) ||

    Number(time) < 5 ||

    Number(time) > 180 ||

    !Number.isInteger(Number(servings)) ||

    Number(servings) < 1 ||

    Number(servings) > 12

  ) {

    return res.status(400).json({

      error: "Please check your recipe details."

    });

  }

  if (!process.env.OPENAI_API_KEY) {

    return res.status(500).json({

      error: "The AI service has not been configured yet."

    });

  }

  const instructions = `

You are the AI recipe assistant inside Daily Table.

Create one original, practical recipe using the user's available

ingredients, cooking time, kitchen equipment, serving count and

preferences.

Rules:

- Prioritize the ingredients the user already has.

- Respect the available time and equipment.

- Give clear quantities and numbered preparation steps.

- Aim for a balanced, varied meal with a useful protein source.

- Do not promote weight loss, restrictive eating or skipping meals.

- Do not invent ingredients as if the user already owns them.

- Put any additional ingredients in shopping_items.

- Do not claim that a recipe has been tested.

- Include sensible food-safety advice when relevant.

- Return valid JSON only, with no Markdown fences.

Use exactly this structure:

{

  "title": "Recipe name",

  "summary": "Short description",

  "time_minutes": 15,

  "servings": 2,

  "ingredients": [

    {"name": "Ingredient", "quantity": "100 g"}

  ],

  "steps": ["First step", "Second step"],

  "substitutions": ["Optional alternative"],

  "shopping_items": ["Ingredient not already available"],

  "safety_note": "Short practical safety reminder"

}

`;

  const input = {

    ingredients: ingredients.slice(0, 2000),

    available_time_minutes: Number(time),

    kitchen_equipment: equipment.slice(0, 500),

    servings: Number(servings),

    preferences: String(preferences || "").slice(0, 1000)

  };

  try {

    const response = await fetch(

      "https://api.openai.com/v1/responses",

      {

        method: "POST",

        headers: {

          "Content-Type": "application/json",

          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`

        },

        body: JSON.stringify({

          model: process.env.OPENAI_MODEL || "gpt-4.1-mini",

          instructions,

          input: JSON.stringify(input),

          max_output_tokens: 1600

        })

      }

    );

    const result = await response.json();

    if (!response.ok) {

      return res.status(502).json({

        error: "The AI service could not create a recipe."

      });

    }

    const outputText = (result.output || [])

      .filter(item => item.type === "message")

      .flatMap(item => item.content || [])

      .find(item => item.type === "output_text")?.text;

    if (!outputText) {

      throw new Error("No recipe was returned.");

    }

    const recipe = JSON.parse(outputText);

    if (

      !recipe.title ||

      !Array.isArray(recipe.ingredients) ||

      !Array.isArray(recipe.steps)

    ) {

      throw new Error("The recipe format was incomplete.");

    }

    return res.status(200).json({ recipe });

  } catch (error) {

    return res.status(500).json({

      error: "Could not generate the recipe. Please try again."

    });

  }

};
