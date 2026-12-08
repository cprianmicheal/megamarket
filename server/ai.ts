import { GoogleGenAI, Type } from '@google/genai';

function getAiClient(): GoogleGenAI | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ProductSummaryForAi {
  id: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  rating: number;
  stock: number;
  sellerName: string;
  description: string;
}

export async function runMegaAiAssistant(params: {
  query: string;
  budgetMax?: number;
  products: ProductSummaryForAi[];
  historyText?: string;
}): Promise<{
  answer: string;
  recommendedProductIds: string[];
  comparisonNote?: string;
}> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }

  const catalogContext = params.products
    .map(
      (p) =>
        `ID:${p.id} | ${p.name} | Brand:${p.brand} | Cat:${p.category} | Price:$${p.price} | Stock:${p.stock} | Rating:${p.rating} | Seller:${p.sellerName} | Desc:${p.description}`
    )
    .join('\n');

  const prompt = `
Customer Question: ${params.query}
${params.budgetMax ? `Customer Max Budget: $${params.budgetMax}` : ''}
${params.historyText ? `Customer Context (shared with privacy consent): ${params.historyText}` : ''}

Live Mega Store Catalog:
${catalogContext}
`.trim();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are Mega AI, the intelligent shopping assistant for Mega Store (Kogi State Pay-on-Delivery & multi-vendor marketplace). Answer concisely and accurately using ONLY products from the Live Mega Store Catalog provided. Respect customer budget constraints. Return JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: 'Helpful shopping recommendation, product answer, or natural language search summary.',
          },
          recommendedProductIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact IDs of matching Mega Store products from the catalog (up to 6).',
          },
          comparisonNote: {
            type: Type.STRING,
            description: 'Optional side-by-side comparison tip if comparing products.',
          },
        },
        required: ['answer', 'recommendedProductIds'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    answer?: string;
    recommendedProductIds?: string[];
    comparisonNote?: string;
  };

  const validIds = new Set(params.products.map((p) => p.id));
  return {
    answer: parsed.answer || 'Here are the best matches from our live Mega Store catalog.',
    recommendedProductIds: (parsed.recommendedProductIds || []).filter((id) => validIds.has(id)),
    comparisonNote: parsed.comparisonNote,
  };
}

export async function runMegaVisualSearch(params: {
  imageBase64: string;
  mimeType: string;
  products: ProductSummaryForAi[];
}): Promise<{
  detectedItem: string;
  visualAttributes: string[];
  matchedProductIds: string[];
}> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }

  const catalogContext = params.products
    .map(
      (p) =>
        `ID:${p.id} | ${p.name} | Brand:${p.brand} | Cat:${p.category} | Price:$${p.price} | Desc:${p.description}`
    )
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.imageBase64,
          },
        },
        {
          text: `Identify the product in this uploaded photo and match it to the closest products in our Mega Store catalog:\n${catalogContext}`,
        },
      ],
    },
    config: {
      systemInstruction:
        'You are Mega Visual Search. Analyze the uploaded product image and pick the closest matching product IDs from the provided Mega Store catalog.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedItem: {
            type: Type.STRING,
            description: 'Short description of what appears in the uploaded image.',
          },
          visualAttributes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Key visual tags like category, color, material, or style.',
          },
          matchedProductIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact IDs of matching Mega Store products (up to 6).',
          },
        },
        required: ['detectedItem', 'visualAttributes', 'matchedProductIds'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    detectedItem?: string;
    visualAttributes?: string[];
    matchedProductIds?: string[];
  };

  const validIds = new Set(params.products.map((p) => p.id));
  return {
    detectedItem: parsed.detectedItem || 'Product analyzed',
    visualAttributes: parsed.visualAttributes || [],
    matchedProductIds: (parsed.matchedProductIds || []).filter((id) => validIds.has(id)),
  };
}
