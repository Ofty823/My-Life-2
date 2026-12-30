// Netlify Serverless Function: Hevy API Proxy
// Keeps your Hevy Pro API key safe in Netlify Environment Variables (HEVY_API_KEY)
// and bypasses browser CORS restrictions.

exports.handler = async function (event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-hevy-api-key',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const apiKey = process.env.HEVY_API_KEY || event.headers['x-hevy-api-key'];
  if (!apiKey) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({
        error: 'Missing Hevy API Key. Add HEVY_API_KEY in Netlify Site Settings -> Environment Variables, or enter it in the app Settings tab.'
      })
    };
  }

  const maxPages = Math.min(parseInt(event.queryStringParameters?.pages || '5', 10) || 5, 15);
  const pageSize = 10; // Hevy API max pageSize for /v1/workouts is 10

  try {
    let allWorkouts = [];
    for (let page = 1; page <= maxPages; page++) {
      const res = await fetch(
        `https://api.hevyapp.com/v1/workouts?page=${page}&pageSize=${pageSize}`,
        {
          headers: {
            'api-key': apiKey,
            'accept': 'application/json'
          }
        }
      );

      if (!res.ok) {
        const errText = await res.text();
        return {
          statusCode: res.status,
          headers,
          body: JSON.stringify({
            error: `Hevy API returned ${res.status}`,
            details: errText.slice(0, 300)
          })
        };
      }

      const data = await res.json();
      const workouts = data.workouts || [];
      allWorkouts = allWorkouts.concat(workouts);

      if (page >= (data.page_count || 1) || workouts.length < pageSize) {
        break;
      }
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        syncedAt: new Date().toISOString(),
        count: allWorkouts.length,
        workouts: allWorkouts
      })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Proxy request failed', details: err.message })
    };
  }
};
