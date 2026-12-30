// Netlify Serverless Function: Google Calendar iCal (.ics) Proxy
// Fetches your private Google Calendar "Secret address in iCal format" without browser CORS errors.
// Store GCAL_ICS_URL in Netlify Environment Variables, or pass via x-gcal-url header from Settings.

function parseICS(icsText) {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const events = [];
  let cur = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      cur = {};
    } else if (line === 'END:VEVENT' && cur) {
      if (cur.dtstart && cur.summary) events.push(cur);
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).split(';')[0].toUpperCase();
      const val = line.slice(idx + 1).trim();
      if (key === 'SUMMARY') cur.summary = val.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, ' ');
      if (key === 'DTSTART') cur.dtstart = val;
      if (key === 'DTEND') cur.dtend = val;
      if (key === 'UID') cur.uid = val;
    }
  }

  const fmtDate = (raw) => {
    if (!raw || raw.length < 8) return null;
    const y = raw.slice(0, 4), m = raw.slice(4, 6), d = raw.slice(6, 8);
    let time = '';
    if (raw.includes('T') && raw.length >= 13) {
      time = `${raw.slice(9, 11)}:${raw.slice(11, 13)}`;
    }
    return { date: `${y}-${m}-${d}`, time };
  };

  return events
    .map((e) => {
      const s = fmtDate(e.dtstart);
      const en = fmtDate(e.dtend);
      if (!s) return null;
      return {
        id: 'gcal-' + (e.uid || (s.date + e.summary)),
        title: e.summary,
        date: s.date,
        start: s.time || '',
        end: (en && en.time) ? en.time : '',
        source: 'gcal'
      };
    })
    .filter(Boolean);
}

exports.handler = async function (event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-gcal-url',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const icsUrl = process.env.GCAL_ICS_URL || event.headers['x-gcal-url'];
  if (!icsUrl || !icsUrl.startsWith('https://')) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({
        error: 'Missing Google Calendar Secret iCal URL. Paste it in Settings or set GCAL_ICS_URL in Netlify.'
      })
    };
  }

  try {
    const res = await fetch(icsUrl);
    if (!res.ok) {
      return {
        statusCode: res.status,
        headers,
        body: JSON.stringify({ error: `Google Calendar returned ${res.status}` })
      };
    }
    const text = await res.text();
    const events = parseICS(text);
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ syncedAt: new Date().toISOString(), count: events.length, events })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Calendar proxy failed', details: err.message })
    };
  }
};
