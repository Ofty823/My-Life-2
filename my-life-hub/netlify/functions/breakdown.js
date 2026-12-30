// Netlify Serverless Function: AI Task Breakdown via Gemini API
// Set GEMINI_API_KEY in Netlify Site Settings -> Environment Variables (free tier via Google AI Studio).

exports.handler = async function (event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-gemini-api-key',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const apiKey = process.env.GEMINI_API_KEY || event.headers['x-gemini-api-key'];
  if (!apiKey) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Missing GEMINI_API_KEY' })
    };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const task = String(body.task || '').trim();
    const energy = String(body.energy || 'normal');
    if (!task) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Task is required' }) };
    }

    const prompt = `You are an ADHD-friendly executive function coach.
Break down this task: "${task}"
User's current energy mode: ${energy} (full = high energy, normal = standard, survival = very low energy, needs tiny ultra-gentle steps).
Return ONLY valid JSON with this exact shape:
{
  "first30": "One ridiculously small 30-second physical action to start",
  "steps": ["Step 1", "Step 2", "Step 3", "Step 4"]
}
Keep steps concrete, short (under 10 words each), and zero-shame.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    if (!res.ok) {
      const txt = await res.text();
      return { statusCode: res.status, headers, body: JSON.stringify({ error: 'Gemini API error', details: txt.slice(0, 200) }) };
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        first30: parsed.first30 || `Open or touch what you need for "${task}"`,
        steps: Array.isArray(parsed.steps) ? parsed.steps.slice(0, 5) : []
      })
    };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Breakdown failed', details: err.message }) };
  }
};
