export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY || req.body?.customKey;
  if (!apiKey) {
    return res.status(400).json({ error: 'Server par GEMINI_API_KEY set nahi hai' });
  }

  const { parts } = req.body || {};
  const models = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3-flash-preview',
    'gemini-3.5-flash'
  ];
  let lastError = '';

  for (const model of models) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        lastError = data?.error?.message || `HTTP ${response.status}`;
        continue;
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (rawText) {
        const clean = rawText.replace(/```json|```/g, '').trim();
        return res.status(200).json({ result: JSON.parse(clean) });
      }
    } catch (err: any) {
      lastError = err?.message || 'Network error';
    }
  }

  return res.status(500).json({ error: lastError || 'AI response failed' });
}
