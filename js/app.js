(function () {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const browseBtn = document.getElementById('browseBtn');
  const uploaderStatus = document.getElementById('uploaderStatus');
  const stageUpload = document.getElementById('stage-upload');
  const stageReview = document.getElementById('stage-review');
  const preview = document.getElementById('preview');
  const removedPanel = document.getElementById('removedPanel');
  const removedChips = document.getElementById('removedChips');
  const startOverBtn = document.getElementById('startOverBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const useAiCheckbox = document.getElementById('useAiCheckbox');
  const toast = document.getElementById('toast');

  let currentStructured = null;
  let toastTimer = null;

  function showToast(msg, ms = 3200) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
  }

  function setStep(name) {
    const steps = document.querySelectorAll('.pipeline__step');
    const order = ['upload', 'scrub', 'condense', 'format', 'download'];
    const idx = order.indexOf(name);
    steps.forEach((el) => {
      const stepIdx = order.indexOf(el.dataset.step);
      el.classList.remove('is-active', 'is-done');
      if (stepIdx < idx) el.classList.add('is-done');
      else if (stepIdx === idx) el.classList.add('is-active');
    });
  }

  function setStatus(msg, isError = false) {
    uploaderStatus.textContent = msg;
    uploaderStatus.classList.toggle('is-error', isError);
  }

  // ---------------- extraction ----------------
  async function extractText(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    const buf = await file.arrayBuffer();

    if (ext === 'txt') {
      return new TextDecoder('utf-8').decode(buf);
    }

    if (ext === 'docx') {
      const result = await mammoth.extractRawText({ arrayBuffer: buf });
      return result.value;
    }

    if (ext === 'pdf') {
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      let text = '';
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        let lastY = null;
        content.items.forEach((item) => {
          if (lastY !== null && Math.abs(item.transform[5] - lastY) > 2) text += '\n';
          text += item.str + ' ';
          lastY = item.transform[5];
        });
        text += '\n\n';
      }
      return text;
    }

    throw new Error('Unsupported file type: ' + ext);
  }

  // ---------------- rendering ----------------
  function renderList(items) {
    if (!items || !items.length) return '';
    return `<ul>${items.map((i) => `<li contenteditable="true">${escapeHtml(i)}</li>`).join('')}</ul>`;
  }

  function escapeHtml(s) {
    return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderPreview(structured) {
    let html = '';
    html += `<div class="doc-logo-row"><img src="assets/ewg-logo.png" alt="EWG logo" /></div>`;
    html += `<div class="doc-title" contenteditable="true" data-field="name">${escapeHtml(structured.name || '{Employee Name}')}</div>`;
    html += `<p contenteditable="true" data-field="title" style="margin:0 0 20px;">${escapeHtml(structured.title || '')}</p>`;

    if (structured.summary) {
      html += `<div class="doc-section" data-section="summary">
        <p class="doc-section__heading">Professional Summary</p>
        <p contenteditable="true" data-field="summary">${escapeHtml(structured.summary)}</p>
      </div>`;
    }

    if (structured.coreCompetencies && structured.coreCompetencies.length) {
      html += `<div class="doc-section" data-section="coreCompetencies">
        <p class="doc-section__heading">Core Competencies</p>
        ${renderList(structured.coreCompetencies)}
      </div>`;
    }

    if (structured.education && structured.education.length) {
      html += `<div class="doc-section" data-section="education">
        <p class="doc-section__heading">Education</p>
        ${renderList(structured.education)}
      </div>`;
    }

    if (structured.experience && structured.experience.length) {
      html += `<div class="doc-section" data-section="experience"><p class="doc-section__heading">Professional Experience</p>`;
      structured.experience.forEach((job, idx) => {
        html += `<div class="doc-job" data-job-index="${idx}">
          <p class="doc-job__line" contenteditable="true" data-field="heading">${escapeHtml(job.heading || '')}</p>
          ${job.customer ? `<p class="doc-job__customer" contenteditable="true" data-field="customer">${escapeHtml(job.customer)}</p>` : ''}
          ${renderList(job.bullets)}
        </div>`;
      });
      html += `</div>`;
    }

    if (structured.technicalSkills && structured.technicalSkills.length) {
      html += `<div class="doc-section" data-section="technicalSkills">
        <p class="doc-section__heading">Technical Skills</p>
        ${renderList(structured.technicalSkills)}
      </div>`;
    }

    if (structured.certifications && structured.certifications.length) {
      html += `<div class="doc-section" data-section="certifications">
        <p class="doc-section__heading">Certifications</p>
        ${renderList(structured.certifications)}
      </div>`;
    }

    if (structured.achievements && structured.achievements.length) {
      html += `<div class="doc-section" data-section="achievements">
        <p class="doc-section__heading">Major Achievements</p>
        ${renderList(structured.achievements)}
      </div>`;
    }

    preview.innerHTML = html;
  }

  function collectEditedStructured() {
    const clone = JSON.parse(JSON.stringify(currentStructured));
    const nameEl = preview.querySelector('[data-field="name"]');
    const titleEl = preview.querySelector('[data-field="title"]');
    if (nameEl) clone.name = nameEl.textContent.trim();
    if (titleEl) clone.title = titleEl.textContent.trim();

    const summaryEl = preview.querySelector('[data-section="summary"] [data-field="summary"]');
    if (summaryEl) clone.summary = summaryEl.textContent.trim();

    const readList = (selector) => {
      const container = preview.querySelector(selector);
      if (!container) return [];
      return Array.from(container.querySelectorAll('li')).map((li) => li.textContent.trim()).filter(Boolean);
    };

    clone.coreCompetencies = readList('[data-section="coreCompetencies"]');
    clone.education = readList('[data-section="education"]');
    clone.technicalSkills = readList('[data-section="technicalSkills"]');
    clone.certifications = readList('[data-section="certifications"]');
    clone.achievements = readList('[data-section="achievements"]');

    const jobEls = preview.querySelectorAll('[data-job-index]');
    clone.experience = Array.from(jobEls).map((jobEl) => {
      const heading = jobEl.querySelector('[data-field="heading"]');
      const customer = jobEl.querySelector('[data-field="customer"]');
      const bullets = Array.from(jobEl.querySelectorAll('li')).map((li) => li.textContent.trim()).filter(Boolean);
      return {
        heading: heading ? heading.textContent.trim() : '',
        customer: customer ? customer.textContent.trim() : '',
        bullets,
      };
    });

    return clone;
  }

  function renderRemoved(removedItems) {
    if (!removedItems.length) { removedPanel.hidden = true; return; }
    removedPanel.hidden = false;
    const labels = { email: 'email', phone: 'phone', address: 'address', link: 'link' };
    removedChips.innerHTML = removedItems
      .map((r) => `<span>${labels[r.type] || r.type} redacted</span>`)
      .join('');
  }

  // ---------------- main pipeline ----------------
  async function processFile(file) {
    try {
      setStatus(`Reading ${file.name}...`);
      setStep('upload');
      const rawText = await extractText(file);

      setStep('scrub');
      setStatus('Removing contact details...');
      const { text: scrubbed, removed } = ContactScrub.scrub(rawText);

      setStep('condense');
      setStatus('Parsing sections...');
      const structured = ResumeParser.parse(scrubbed);

      let condensed;
      const useAi = useAiCheckbox.checked && apiKeyInput.value.trim();
      if (useAi) {
        setStatus('Asking Claude to tighten the summary and bullets...');
        try {
          condensed = await Condense.aiCondense(structured, apiKeyInput.value.trim());
        } catch (e) {
          console.warn('AI condense failed, falling back to heuristic:', e);
          showToast('AI condensing failed — used local condensing instead.');
          condensed = Condense.heuristicCondense(structured);
        }
      } else {
        condensed = Condense.heuristicCondense(structured);
      }

      setStep('format');
      setStatus('Applying EWG template formatting...');
      currentStructured = condensed;
      renderPreview(condensed);
      renderRemoved(removed);

      setStep('download');
      stageUpload.hidden = true;
      stageReview.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      setStatus('Something went wrong reading that file: ' + err.message, true);
    }
  }

  // ---------------- events ----------------
  browseBtn.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('click', (e) => { if (e.target === dropzone) fileInput.click(); });

  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) processFile(fileInput.files[0]);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove('is-dragover'); });
  });
  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  });

  startOverBtn.addEventListener('click', () => {
    currentStructured = null;
    fileInput.value = '';
    setStatus('');
    setStep('upload');
    stageReview.hidden = true;
    stageUpload.hidden = false;
  });

  downloadBtn.addEventListener('click', async () => {
    try {
      downloadBtn.disabled = true;
      downloadBtn.textContent = 'Building document...';
      const edited = collectEditedStructured();
      const blob = await DocxExport.generate(edited);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const fileName = (edited.name || 'candidate').replace(/[^a-z0-9]+/gi, '_');
      a.href = url;
      a.download = `EWG_Resume_${fileName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Downloaded — ready to attach or send.');
    } catch (err) {
      console.error(err);
      showToast('Could not build the document: ' + err.message, 5000);
    } finally {
      downloadBtn.disabled = false;
      downloadBtn.textContent = 'Download EWG .docx';
    }
  });
})();
