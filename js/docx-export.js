/**
 * docx-export.js
 * Builds a downloadable .docx from the structured/edited resume, matching
 * the EWG template's exact palette, fonts, header logo and footer:
 *   - Name: 26pt, #17365D, bottom border rule (Title style)
 *   - Headline: plain paragraph
 *   - Section headings: bold, 16pt, #17365D, no underline
 *   - Job heading (Company | Role | Dates): bold, 13pt, #365F91
 *   - Customer line: bold, normal size
 *   - Body / bullets: 11pt Calibri
 *   - Footer: "EWG CS Inc | Confidential", centered, small gray
 */
(function (global) {
  const { Document, Packer, Paragraph, TextRun, ImageRun, Header, Footer,
    AlignmentType, BorderStyle, LevelFormat, convertInchesToTwip } = window.docx;

  const NAVY = '17365D';
  const BLUE_MID = '365F91';
  const BLUE_BRIGHT = '4F81BD';
  const GRAY = '8A97A6';
  const FONT = 'Calibri';

  async function fetchLogoBytes() {
    try {
      const res = await fetch('assets/ewg-logo.png');
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    } catch (e) {
      return null;
    }
  }

  function sectionHeading(text) {
    return new Paragraph({
      spacing: { before: 260, after: 120 },
      children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 32, color: NAVY, font: FONT })],
    });
  }

  function bulletParagraph(text) {
    return new Paragraph({
      numbering: { reference: 'ewg-bullets', level: 0 },
      spacing: { after: 60 },
      children: [new TextRun({ text, size: 22, font: FONT })],
    });
  }

  function bodyParagraph(text) {
    return new Paragraph({
      spacing: { after: 120 },
      children: [new TextRun({ text, size: 22, font: FONT })],
    });
  }

  function buildJob(job) {
    const children = [];
    children.push(new Paragraph({
      spacing: { before: 160, after: 40 },
      children: [new TextRun({ text: job.heading || '', bold: true, size: 26, color: BLUE_MID, font: FONT })],
    }));
    if (job.customer) {
      children.push(new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun({ text: job.customer, bold: true, size: 22, font: FONT })],
      }));
    }
    (job.bullets || []).forEach((b) => children.push(bulletParagraph(b)));
    return children;
  }

  async function generate(structured) {
    const logoBytes = await fetchLogoBytes();

    const headerChildren = [];
    if (logoBytes) {
      headerChildren.push(new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new ImageRun({ data: logoBytes, transformation: { width: 70, height: 70 }, type: 'png' })],
      }));
    }

    const body = [];

    // Name (Title-style line)
    body.push(new Paragraph({
      border: { bottom: { color: BLUE_BRIGHT, space: 4, style: BorderStyle.SINGLE, size: 8 } },
      spacing: { after: 200 },
      children: [new TextRun({ text: structured.name || '{Employee Name}', size: 52, color: NAVY, font: FONT })],
    }));

    // Headline
    if (structured.title) {
      body.push(new Paragraph({
        spacing: { after: 200 },
        children: [new TextRun({ text: structured.title, size: 22, font: FONT })],
      }));
    }

    if (structured.summary) {
      body.push(sectionHeading('Professional Summary'));
      body.push(bodyParagraph(structured.summary));
    }

    if (structured.coreCompetencies && structured.coreCompetencies.length) {
      body.push(sectionHeading('Core Competencies'));
      structured.coreCompetencies.forEach((c) => body.push(bulletParagraph(c)));
    }

    if (structured.education && structured.education.length) {
      body.push(sectionHeading('Education'));
      structured.education.forEach((e) => body.push(bulletParagraph(e)));
    }

    if (structured.experience && structured.experience.length) {
      body.push(sectionHeading('Professional Experience'));
      structured.experience.forEach((job) => buildJob(job).forEach((p) => body.push(p)));
    }

    if (structured.technicalSkills && structured.technicalSkills.length) {
      body.push(sectionHeading('Technical Skills'));
      structured.technicalSkills.forEach((s) => body.push(bulletParagraph(s)));
    }

    if (structured.certifications && structured.certifications.length) {
      body.push(sectionHeading('Certifications'));
      structured.certifications.forEach((c) => body.push(bulletParagraph(c)));
    }

    if (structured.achievements && structured.achievements.length) {
      body.push(sectionHeading('Major Achievements'));
      structured.achievements.forEach((a) => body.push(bulletParagraph(a)));
    }

    const doc = new Document({
      numbering: {
        config: [{
          reference: 'ewg-bullets',
          levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: convertInchesToTwip(0.28), hanging: convertInchesToTwip(0.18) } } } }],
        }],
      },
      sections: [{
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 1440, right: 1170, bottom: 1420, left: 1440, header: 890, footer: 720 },
          },
        },
        headers: { default: new Header({ children: headerChildren.length ? headerChildren : [new Paragraph('')] }) },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: 'EWG CS Inc | Confidential', size: 16, color: GRAY, font: FONT })],
            })],
          }),
        },
        children: body,
      }],
    });

    return Packer.toBlob(doc);
  }

  global.DocxExport = { generate };
})(window);
