/**
 * resume-parser.js
 * Heuristically splits free-form resume text into the sections the EWG
 * template expects. No AI required — pure pattern matching, so it works
 * fully offline. AI condensing (condense.js) can refine the result afterward.
 */
(function (global) {

  const SECTION_PATTERNS = [
    { key: 'summary', re: /^(professional\s+)?(summary|profile|objective)s?\b/i },
    { key: 'competencies', re: /^(core\s+)?(competenc(y|ies)|key\s+skills|skills?\s+summary|areas?\s+of\s+expertise)\b/i },
    { key: 'education', re: /^education(al)?\b|^academic\b/i },
    { key: 'experience', re: /^(professional\s+|work\s+|employment\s+)?(experience|history|employment)\b/i },
    { key: 'technicalSkills', re: /^technical\s+skills\b|^technolog(y|ies)\b|^tools?\s*(&|and)?\s*technolog/i },
    { key: 'certifications', re: /^certifications?\b|^licenses?\b/i },
    { key: 'achievements', re: /^(major\s+)?(achievements?|accomplishments?|awards?)\b/i },
  ];

  const BULLET_RE = /^[\s]*[-•▪●◦*·]\s*/;
  const DATE_RE = /(\b(19|20)\d{2}\b|\bpresent\b|\bcurrent\b|\d{1,2}\/\d{4}|\d{2}\/\d{2}\/\d{4})/i;
  const ROLE_HINT_RE = /\b(manager|administrator|engineer|developer|analyst|director|architect|consultant|specialist|lead|scientist|designer|coordinator)\b/i;

  function stripBullet(line) {
    return line.replace(BULLET_RE, '').trim();
  }

  function isSectionHeader(line) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length > 60) return null;
    if (BULLET_RE.test(trimmed)) return null;
    for (const p of SECTION_PATTERNS) {
      if (p.re.test(trimmed)) return p.key;
    }
    return null;
  }

  // A job header line: reasonably short, contains a date OR separators typical of "Company | Role | Dates"
  function isJobHeaderLine(line) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length > 140) return false;
    if (BULLET_RE.test(trimmed)) return false;
    const hasPipe = trimmed.includes('|');
    const hasDate = DATE_RE.test(trimmed);
    const hasDashRange = /\d{4}\s*[-–—to]+\s*(\d{4}|present|current)/i.test(trimmed);
    return (hasPipe && hasDate) || hasDashRange || (hasDate && trimmed.split(' ').length <= 12 && !trimmed.endsWith('.'));
  }

  function isCustomerLine(line) {
    return /^customer\s*:/i.test(line.trim()) || /^client\s*:/i.test(line.trim());
  }

  function splitListish(lines) {
    // turns a block of lines (bulleted or comma/pipe separated) into an array of short items
    const items = [];
    lines.forEach((raw) => {
      const line = stripBullet(raw);
      if (!line) return;
      if (!BULLET_RE.test(raw) && /[,|]/.test(line) && line.length > 40) {
        line.split(/[,|]/).forEach((part) => {
          const p = part.trim();
          if (p) items.push(p);
        });
      } else {
        items.push(line);
      }
    });
    return items;
  }

  function parseExperienceBlock(lines) {
    const jobs = [];
    let current = null;

    lines.forEach((raw) => {
      const line = raw.trim();
      if (!line) return;

      if (isJobHeaderLine(line) && !isCustomerLine(line)) {
        current = { heading: line.replace(/\*\*/g, ''), customer: '', bullets: [] };
        jobs.push(current);
        return;
      }
      if (isCustomerLine(line)) {
        if (!current) { current = { heading: '', customer: '', bullets: [] }; jobs.push(current); }
        current.customer = line.replace(/\*\*/g, '');
        return;
      }
      if (!current) {
        current = { heading: line, customer: '', bullets: [] };
        jobs.push(current);
        return;
      }
      current.bullets.push(stripBullet(line));
    });

    return jobs.filter((j) => j.heading || j.bullets.length);
  }

  function guessTitle(headLines, experienceJobs) {
    const candidates = headLines.filter((l) => l && l.length < 100);
    let best = candidates.find((l) => ROLE_HINT_RE.test(l));
    if (!best && experienceJobs.length) {
      const firstHeading = experienceJobs[0].heading;
      const parts = firstHeading.split('|').map((s) => s.trim());
      best = parts.length >= 2 ? parts[1] : firstHeading;
    }
    return best || 'Professional Resume';
  }

  const NAME_LINE_RE = /^[A-Z][a-zA-Z'.-]+(\s+[A-Z][a-zA-Z'.-]+){1,3}$/;

  function guessName(headLines) {
    const candidate = headLines.find((l) => l.length < 40 && NAME_LINE_RE.test(l.trim()) && !ROLE_HINT_RE.test(l));
    return candidate || '';
  }

  function parse(rawText) {
    const lines = rawText.split('\n').map((l) => l.trim());

    const buckets = { summary: [], competencies: [], education: [], experience: [], technicalSkills: [], certifications: [], achievements: [] };
    const headLines = [];

    let activeSection = null;
    let sawAnySection = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const sectionKey = isSectionHeader(line);
      if (sectionKey) {
        activeSection = sectionKey;
        sawAnySection = true;
        continue;
      }
      if (activeSection) {
        buckets[activeSection].push(line);
      } else if (!sawAnySection) {
        headLines.push(line);
      }
    }

    const experienceJobs = parseExperienceBlock(buckets.experience);

    const structured = {
      name: guessName(headLines),
      title: guessTitle(headLines, experienceJobs),
      summary: buckets.summary.filter((l) => !isSectionHeader(l)).join(' ').replace(/\s{2,}/g, ' ').trim(),
      coreCompetencies: splitListish(buckets.competencies),
      education: splitListish(buckets.education),
      experience: experienceJobs,
      technicalSkills: splitListish(buckets.technicalSkills),
      certifications: splitListish(buckets.certifications),
      achievements: splitListish(buckets.achievements),
    };

    // Fallback: if nothing was detected as sections at all (e.g. plain unstructured text),
    // treat the whole thing as a summary so the user still gets something to edit.
    if (!sawAnySection) {
      structured.summary = rawText.replace(/\s{2,}/g, ' ').trim().slice(0, 1200);
    }

    return structured;
  }

  global.ResumeParser = { parse };
})(window);
