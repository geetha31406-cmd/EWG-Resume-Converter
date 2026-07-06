# EWG Resume Converter

A single-page tool for EWG HR: upload any candidate resume (PDF, DOCX, or TXT) and it will:

1. **Extract** the text, entirely in the browser.
2. **Scrub** emails, phone numbers, street addresses, and social/portfolio links.
3. **Condense** long summaries and job bullets down to short, EWG-style lines.
4. **Reformat** everything into the official EWG template — colors, fonts, header logo, footer, section order.
5. Let HR **edit anything inline** before exporting a real, editable `.docx`.

No backend, no database, no build step. It's plain HTML/CSS/JS, so it can be hosted for free on GitHub Pages.

## Run it locally

Just open `index.html` in a browser — or, since some browsers restrict `fetch()` on `file://` pages (which this app uses to load the logo image), serve it locally instead:

```bash
cd ewg-resume-converter
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy free on GitHub Pages

1. Create a new GitHub repository and push this folder's contents to it (root of the repo, or a `/docs` folder — your choice).
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Pick your branch (e.g. `main`) and the folder (`/root` or `/docs`).
5. Save. GitHub will give you a URL like `https://<your-username>.github.io/<repo-name>/` within a minute or two.

That's the whole deployment — no CI, no npm install, no server.

## How the AI (optional) condensing works

By default, condensing is done with local JavaScript rules (sentence trimming, bullet scoring/deduping) — nothing is sent anywhere.

If you check **"Use AI condensing"** and paste an Anthropic API key, the app calls `api.anthropic.com` directly from the browser to rewrite the summary and bullets in a tighter voice. The key:

- lives only in that browser tab's memory (a plain JS variable read from the password field),
- is never written to localStorage, cookies, or any server of ours,
- is sent only in the request header straight to Anthropic's API for that one call.

If the API call fails for any reason (no key, network issue, rate limit), the app automatically falls back to the local heuristic condensing so the tool never gets stuck.

## What gets removed vs. what's kept

Removed automatically: email addresses, phone numbers, street/city/zip address lines, LinkedIn/GitHub/portfolio links.

Kept: candidate name and professional headline (the template has a name line, same as EWG's Word template placeholder `{Employee Name}`) — edit or blank it out in the review screen if your process wants it fully anonymized before it reaches a client.

## Project structure

```
ewg-resume-converter/
├── index.html            # page structure + the 3 CDN libraries (pdf.js, mammoth, docx)
├── css/style.css         # EWG-branded styling incl. the live "paper" preview
├── js/
│   ├── contact-scrub.js  # PII detection/removal
│   ├── resume-parser.js  # raw text → structured resume sections
│   ├── condense.js       # heuristic + optional Claude-powered condensing
│   ├── docx-export.js    # structured resume → real .docx (docx.js), matches template
│   └── app.js            # wires it all together, drag/drop, editable preview
└── assets/ewg-logo.png   # logo pulled from the EWG template for header/preview
```

## Known limitations (good to mention in your demo)

- Section parsing is heuristic (keyword + pattern based), not a full NLP resume parser — resumes with unusual formatting or headings may need a manual tweak in the review screen. That review screen is exactly why everything is editable before download.
- PDF extraction relies on pdf.js reading text layers; a scanned/image-only PDF (no real text layer) won't extract text.
- The generated `.docx` is built fresh to match the template's colors/fonts/header/footer — it isn't literally editing the uploaded `EWG-_template.docx` file (that would require a server-side step); this keeps the whole tool client-side and free to host.
