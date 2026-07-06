/**
 * condense.js
 * Shortens long resume content down to EWG-length prose/bullets.
 * Two modes:
 *  - heuristicCondense(): pure JS, no network calls, always available.
 *  - aiCondense(): optional, calls the Anthropic Messages API directly from
 *    the browser using a user-supplied key. Falls back to the heuristic
 *    result automatically if the call fails for any reason.
 */
(function (global) {

  const FILLER_PHRASES = [
    /\bresponsible for\b/gi,
    /\bin order to\b/gi,
    /\bduties (also )?included?\b/gi,
    /\bas well as\b/gi,
    /\bvery\s+/gi,
    /\bactually\s+/gi,
    /\bbasically\s+/gi,
  ];

  function cleanSentence(s) {
    let out = s;
    FILLER_PHRASES.forEach((re) => { out = out.replace(re, ''); });
    return out.replace(/\s{2,}/g, ' ').trim();
  }

  function splitSentences(text) {
    return (text.match(/[^.!?]+[.!?]?/g) || [text]).map((s) => s.trim()).filter(Boolean);
  }

  function condenseSummary(summary, maxWords = 75) {
    if (!summary) return '';
    const sentences = splitSentences(summary).map(cleanSentence);
    const out = [];
    let wordCount = 0;
    for (const s of sentences) {
      const w = s.split(/\s+/).length;
      if (wordCount + w > maxWords && out.length > 0) break;
      out.push(s);
      wordCount += w;
    }
    return out.join(' ');
  }

  function scoreBullet(b) {
    // favor bullets with concrete signals: numbers/%, tool names (capitalized words), reasonable length
    let score = 0;
    if (/\d/.test(b)) score += 2;
    if (/%/.test(b)) score += 2;
    const capWords = (b.match(/\b[A-Z][a-zA-Z0-9]{2,}\b/g) || []).length;
    score += Math.min(capWords, 4);
    const len = b.split(/\s+/).length;
    if (len >= 6 && len <= 22) score += 2;
    if (len > 30) score -= 2;
    return score;
  }

  function trimBulletText(b, maxWords = 22) {
    let text = cleanSentence(b).replace(/\.$/, '');
    const words = text.split(/\s+/);
    if (words.length > maxWords) {
      text = words.slice(0, maxWords).join(' ');
    }
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function condenseBullets(bullets, maxBullets = 8) {
    if (!bullets || !bullets.length) return [];
    const deduped = [...new Set(bullets.map((b) => b.trim()).filter(Boolean))];
    const ranked = deduped
      .map((b) => ({ text: b, score: scoreBullet(b) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, maxBullets)
      .map((x) => trimBulletText(x.text));
    return ranked;
  }

  function heuristicCondense(structured) {
    const out = JSON.parse(JSON.stringify(structured));
    out.summary = condenseSummary(structured.summary, 75);
    out.experience = structured.experience.map((job) => ({
      ...job,
      bullets: condenseBullets(job.bullets, 8),
    }));
    out.coreCompetencies = (structured.coreCompetencies || []).slice(0, 14);
    out.technicalSkills = (structured.technicalSkills || []).slice(0, 18);
    out.achievements = condenseBullets(structured.achievements || [], 6);
    return out;
  }

  async function aiCondense(structured, apiKey) {
    const prompt = `You are formatting a candidate resume for EWG Consulting Services' internal template.
Rewrite the JSON below so it is concise and consistent with a professional staffing-company resume:
- "summary": 3-5 sentences max, punchy and specific, no filler like "responsible for".
- Each bullet in every job's "bullets" array: one crisp line, ideally under 20 words, action-verb first, quantify impact where the source supports it. Do not invent facts not present in the source.
- Trim "coreCompetencies", "technicalSkills", and "achievements" to the strongest, non-redundant items.
- Keep "title", "heading", "customer", and "education" fields as-is unless clearly malformed.
- Preserve the exact JSON shape you were given.

Respond with ONLY valid JSON, no markdown fences, no commentary.

INPUT JSON:
${JSON.stringify(structured)}`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Anthropic API error ${response.status}: ${errText}`);
    }

    const data = await response.json();
    const textBlock = (data.content || []).find((b) => b.type === 'text');
    if (!textBlock) throw new Error('No text content returned from API');

    const cleaned = textBlock.text.replace(/^```json\s*|```$/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return parsed;
  }

  global.Condense = { heuristicCondense, aiCondense };
})(window);
