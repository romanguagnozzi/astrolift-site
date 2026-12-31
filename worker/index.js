/*
  AstroLift waitlist

  The form on /join sends its answers here. This file checks them and passes them on to
  the AstroLift Google Form, so every signup lands in the same Google Sheet as before.
  Nothing is stored or logged here.

  If you change a question in the Google Form, change it in three places: the Google Form,
  this file and join.html. The answer choices must match the Google Form exactly.
*/

const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSfPdGLD9jiYLGzWCD7IvP_3JWhrtfipBIdIMoFrSDOHSYvMsQ/formResponse';
const CONSENT = "I agree to be contacted by AstroLift about launch updates. We won't share your info.";

// id: the question's number in the Google Form. pick: allowed answers. many: more than one is fine.
const EVERYONE = {
  name: { id: 409164187, need: true },
  email: { id: 862454673, need: true, email: true }
};
const LAST = { note: { id: 1164194178, max: 2000 } };

const KINDS = {
  team: {
    answer: 'Student team', pages: '0,1,4',
    ask: {
      team: { id: 100386765, need: true },
      school: { id: 1023307506, need: true },
      competitions: { id: 1619790800, need: true, many: true, pick: ['Design/Build/Fly', 'SAE Aero Design', 'Rocketry', 'CubeSat', 'Other'] },
      role: { id: 1132353050, need: true, pick: ['Captain', 'Sponsorship lead', 'Officer', 'Member'] },
      instagram: { id: 1953684812 },
      needs: { id: 163319175, need: true, many: true, pick: ['Cash', 'Parts & materials', 'Software', 'Mentorship', 'Travel'] },
      amount: { id: 126443958, pick: ['Under $2,500', '$2,500\u2013$10,000', '$10,000\u2013$25,000', '$25,000+'] },
      featured: { id: 592789283, need: true, pick: ['Yes', 'Maybe later'] }
    }
  },
  company: {
    answer: 'Company or sponsor', pages: '0,2,4',
    ask: {
      company: { id: 1093551471, need: true },
      title: { id: 1208960953, need: true },
      interests: { id: 1715119405, need: true, many: true, pick: ['Sponsoring teams', 'Recruiting students', 'Donating parts or software', 'Just learning more'] },
      call: { id: 105648309 }
    }
  },
  student: {
    answer: 'Student, not on a team yet', pages: '0,3,4',
    ask: {
      year: { id: 1813896355, need: true },
      looking: { id: 277786386, need: true, many: true, pick: ['Joining a build team', 'Internships', 'Both'] }
    }
  }
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
}

/* Returns the answers ready for Google, or the names of the questions that need another look */
export function check(data) {
  const kind = Object.hasOwn(KINDS, data.kind) ? KINDS[data.kind] : null;
  if (!kind) return { wrong: ['kind'] };

  const out = new URLSearchParams();
  const wrong = [];
  out.append('entry.232975740', kind.answer);

  for (const [key, q] of Object.entries({ ...EVERYONE, ...kind.ask, ...LAST })) {
    const given = data[key];
    const list = (Array.isArray(given) ? given.slice(0, 10) : [given])
      .filter((v) => typeof v === 'string')
      .map((v) => v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').trim())
      .filter(Boolean);
    const bad = (!list.length && q.need)
      || (!q.many && list.length > 1)
      || list.some((v) => v.length > (q.max || 200) || (q.pick && !q.pick.includes(v)) || (q.email && !EMAIL.test(v)));
    if (bad) { wrong.push(key); continue; }
    // A typed answer that starts like a spreadsheet formula gets a space in front, so a sheet reads it as text
    for (const v of new Set(list)) out.append('entry.' + q.id, !q.pick && /^[=+\-]/.test(v) ? ' ' + v : v);
  }
  if (data.consent !== true) wrong.push('consent');

  out.append('entry.1469190306', CONSENT);
  out.append('fvv', '1');
  out.append('pageHistory', kind.pages);
  return wrong.length ? { wrong } : { out };
}

async function join(request) {
  if (request.method !== 'POST') return reply(405, { ok: false });

  // Only our own page may use this
  const from = request.headers.get('Origin');
  if (from !== new URL(request.url).origin) return reply(403, { ok: false });
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return reply(415, { ok: false });

  let data;
  try {
    const text = await request.text();
    if (text.length > 10000) return reply(413, { ok: false });
    data = JSON.parse(text);
  } catch { return reply(400, { ok: false }); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return reply(400, { ok: false });

  // A box people cannot see. Only robots fill it in, and they are told it worked
  if (data.website) return reply(200, { ok: true });

  const { out, wrong } = check(data);
  if (wrong) return reply(422, { ok: false, wrong });

  try {
    const res = await fetch(FORM, { method: 'POST', body: out, signal: AbortSignal.timeout(12000) });
    // Google answers 200 on this address only when the entry was saved. A missing answer gives 400,
    // and a closed form sends you to a different address
    await res.body?.cancel();
    if (res.ok && new URL(res.url || FORM).pathname.endsWith('/formResponse')) return reply(200, { ok: true });
  } catch { /* falls through to the message below */ }
  return reply(502, { ok: false });
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/join') return join(request);
    return env.ASSETS.fetch(request);
  }
};
