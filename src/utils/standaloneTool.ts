/**
 * Generates an upgraded, modern, standalone single-file HTML version
 * of the Editorial Publisher tool that can run offline in any web browser.
 */
export function generateStandaloneToolHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Brief to Page — standalone editor</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap" rel="stylesheet">
  <style>
    :root {
      --ink: #173a36;
      --paper: #fffdf8;
      --cream: #f8f4ec;
      --sage: #d5e0d1;
      --coral: #ed765c;
      --line: #c8d1c6;
      --muted: #527069;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--cream);
      color: var(--ink);
      font: 14px 'DM Sans', -apple-system, sans-serif;
      line-height: 1.6;
    }
    header {
      background: var(--paper);
      border-bottom: 1px solid var(--line);
      padding: 16px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-badge {
      width: 32px;
      height: 32px;
      background: var(--ink);
      color: var(--paper);
      font-weight: 700;
      border-radius: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .brand-badge span { color: var(--coral); }
    .brand-title {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 20px;
      font-weight: 600;
    }
    main {
      max-width: 1400px;
      margin: 0 auto;
      padding: 24px 20px 80px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
    @media (max-width: 980px) {
      main { grid-template-columns: 1fr; }
    }
    h1, h2, h3, h4 {
      font-family: 'Playfair Display', Georgia, serif;
      margin-top: 0;
    }
    .notice {
      grid-column: 1 / -1;
      background: #fff4d6;
      border-left: 4px solid var(--coral);
      padding: 14px 18px;
      font-size: 13px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .panel {
      background: var(--paper);
      border: 1px solid var(--line);
      padding: 20px;
      border-radius: 4px;
      margin-bottom: 20px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .field.full { grid-column: 1 / -1; }
    label {
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: .06em;
      color: var(--ink);
    }
    input, textarea, select {
      width: 100%;
      border: 1px solid var(--line);
      background: #fff;
      padding: 9px 12px;
      color: var(--ink);
      font: inherit;
      border-radius: 3px;
    }
    textarea { min-height: 80px; resize: vertical; }
    .btn {
      border: 1px solid var(--ink);
      background: var(--ink);
      color: var(--paper);
      padding: 9px 15px;
      font-weight: 600;
      cursor: pointer;
      border-radius: 3px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      transition: opacity 0.15s ease;
    }
    .btn:hover { opacity: 0.9; }
    .btn.secondary { background: transparent; color: var(--ink); }
    .btn.coral { background: var(--coral); border-color: var(--coral); color: white; }
    .btn.danger { background: #a63d2e; border-color: #a63d2e; color: white; }
    .btn.sm { padding: 5px 10px; font-size: 11px; }
    .btn-group { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0; }
    .block-card {
      border: 1px solid var(--line);
      background: #fff;
      padding: 14px;
      margin-top: 12px;
      border-radius: 3px;
    }
    .block-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      border-bottom: 1px solid var(--line);
      padding-bottom: 8px;
    }
    .block-badge {
      background: var(--sage);
      padding: 2px 8px;
      border-radius: 2px;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .preview-pane {
      position: sticky;
      top: 90px;
      height: calc(100vh - 120px);
      display: flex;
      flex-direction: column;
    }
    .preview-frame {
      width: 100%;
      flex: 1;
      border: 1px solid var(--line);
      background: white;
      border-radius: 4px;
    }
    .preview-tabs {
      display: flex;
      gap: 6px;
      margin-bottom: 10px;
    }
    .preview-tab {
      padding: 6px 12px;
      border: 1px solid var(--line);
      background: var(--paper);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      border-radius: 3px;
    }
    .preview-tab.active {
      background: var(--ink);
      color: var(--paper);
    }
  </style>
</head>
<body>
  <header>
    <div class="brand-wrap">
      <div class="brand-badge">F<span>+</span></div>
      <div>
        <div class="brand-title">found <i>&amp;</i> forward</div>
        <small style="color:var(--muted);text-transform:uppercase;font-size:10px;letter-spacing:1px;font-weight:700">Standalone Journal Studio</small>
      </div>
    </div>
    <div class="btn-group" style="margin:0">
      <button class="btn coral" id="exportAll">Download Article HTML</button>
      <button class="btn secondary" id="exportCard">Card Snippet</button>
      <button class="btn secondary" id="exportSitemap">Sitemap XML</button>
      <button class="btn secondary" id="exportGuide">Upload Guide</button>
    </div>
  </header>

  <main>
    <div class="notice">
      <span><strong>Standalone Offline Studio:</strong> All data is generated in your browser. Never upload this studio file to InfinityFree. Upload generated files to <code>blog/</code>.</span>
      <span id="saveStatus" style="font-weight:600;color:#2e6a4f">Ready</span>
    </div>

    <!-- LEFT COLUMN: EDITOR -->
    <div class="editor-col">
      <section class="panel">
        <h2>Article Details &amp; SEO</h2>
        <div class="grid">
          <div class="field full">
            <label for="title">Title</label>
            <input id="title" value="A thoughtful guide to better everyday choices">
          </div>
          <div class="field">
            <label for="slug">Slug / Filename</label>
            <input id="slug" value="thoughtful-guide">
          </div>
          <div class="field">
            <label for="category">Category</label>
            <input id="category" value="Buying guide">
          </div>
          <div class="field">
            <label for="readTime">Read time</label>
            <input id="readTime" value="6 min read">
          </div>
          <div class="field">
            <label for="date">Published date</label>
            <input id="date" type="date">
          </div>
          <div class="field">
            <label for="author">Author</label>
            <input id="author" value="Editorial team">
          </div>
          <div class="field">
            <label for="canonicalBase">Canonical Site URL</label>
            <input id="canonicalBase" value="https://example.com">
          </div>
          <div class="field full">
            <label for="description">SEO Description (150–160 chars recommended)</label>
            <textarea id="description">A practical, evergreen guide from Editorial team with useful ideas, clear comparisons, and thoughtful recommendations for everyday life.</textarea>
          </div>
        </div>
      </section>

      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <h2>Content Blocks</h2>
          <div class="btn-group" style="margin:0">
            <button class="btn secondary sm" id="addStoryBtn">+ Story Paragraph</button>
            <button class="btn secondary sm" id="addProductBtn">+ Product Pick</button>
            <button class="btn secondary sm" id="addNoteBtn">+ Editorial Note</button>
            <button class="btn secondary sm" id="addFaqBtn">+ FAQ</button>
          </div>
        </div>
        <div id="blocksContainer"></div>
      </section>
    </div>

    <!-- RIGHT COLUMN: PREVIEW -->
    <div class="preview-pane">
      <div class="preview-tabs">
        <button class="preview-tab active" id="tabArticle">Article Preview</button>
        <button class="preview-tab" id="tabCard">Index Card Preview</button>
        <button class="preview-tab" id="tabSerp">Google Search Preview</button>
      </div>
      <iframe id="previewFrame" class="preview-frame" title="Editorial Live Preview"></iframe>
    </div>
  </main>

  <script>
    const $ = s => document.querySelector(s);
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const slugify = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const today = new Date().toISOString().slice(0, 10);
    $('#date').value = today;

    let blocks = [
      {
        id: 1,
        type: 'story',
        heading: 'Start with the problem you want to solve',
        body: 'The best recommendations begin with a real need. Start by describing the friction, routine, or decision this guide will help the reader understand.\\n\\nWhen you anchor decisions in genuine utility, purchasing becomes quiet and deliberate.'
      },
      {
        id: 2,
        type: 'product',
        title: 'Hasami Porcelain Mug (385ml)',
        badge: 'Best Everyday Choice',
        price: '$32.00',
        url: 'https://amazon.com',
        verdict: 'Made in Hasami, Nagasaki, using a centuries-old pottery heritage. Its matte, unglazed exterior offers a grounding tactile texture, while the modular base stacks cleanly into quiet open shelving.',
        pros: 'Modular stackable base\\nTactile natural clay\\nMicrowave & dishwasher safe',
        cons: 'Rinse promptly after strong tea'
      },
      {
        id: 3,
        type: 'note',
        title: 'A Editorial Principle',
        body: 'We believe your home should not look like a showroom, but rather a calm archive of things that serve you quietly and age with character.'
      },
      {
        id: 4,
        type: 'faq',
        question: 'How do you vet recommended objects?',
        answer: 'We test materials for weight, ergonomics, ease of cleaning, and long-term repairability before featuring them in the journal.'
      }
    ];

    let currentView = 'article';

    function renderBlocks() {
      const container = $('#blocksContainer');
      container.innerHTML = '';
      blocks.forEach((b, idx) => {
        const el = document.createElement('div');
        el.className = 'block-card';
        if (b.type === 'story') {
          el.innerHTML = \`
            <div class="block-head">
              <span class="block-badge">Story Section</span>
              <button class="btn danger sm" onclick="removeBlock(\${idx})">Remove</button>
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Heading</label>
              <input value="\${esc(b.heading)}" oninput="updateBlock(\${idx}, 'heading', this.value)">
            </div>
            <div class="field">
              <label>Body Text</label>
              <textarea oninput="updateBlock(\${idx}, 'body', this.value)">\${esc(b.body)}</textarea>
            </div>
          \`;
        } else if (b.type === 'product') {
          el.innerHTML = \`
            <div class="block-head">
              <span class="block-badge" style="background:var(--sage)">Product Pick Card</span>
              <button class="btn danger sm" onclick="removeBlock(\${idx})">Remove</button>
            </div>
            <div class="grid" style="margin-bottom:8px">
              <div class="field">
                <label>Product Name</label>
                <input value="\${esc(b.title)}" oninput="updateBlock(\${idx}, 'title', this.value)">
              </div>
              <div class="field">
                <label>Tag / Badge</label>
                <input value="\${esc(b.badge)}" oninput="updateBlock(\${idx}, 'badge', this.value)">
              </div>
              <div class="field">
                <label>Price Display</label>
                <input value="\${esc(b.price)}" oninput="updateBlock(\${idx}, 'price', this.value)">
              </div>
              <div class="field">
                <label>Affiliate URL</label>
                <input value="\${esc(b.url)}" oninput="updateBlock(\${idx}, 'url', this.value)">
              </div>
              <div class="field full">
                <label>Verdict / Why We Recommend</label>
                <textarea oninput="updateBlock(\${idx}, 'verdict', this.value)">\${esc(b.verdict)}</textarea>
              </div>
              <div class="field">
                <label>Pros (one per line)</label>
                <textarea oninput="updateBlock(\${idx}, 'pros', this.value)">\${esc(b.pros)}</textarea>
              </div>
              <div class="field">
                <label>Cons (one per line)</label>
                <textarea oninput="updateBlock(\${idx}, 'cons', this.value)">\${esc(b.cons)}</textarea>
              </div>
            </div>
          \`;
        } else if (b.type === 'note') {
          el.innerHTML = \`
            <div class="block-head">
              <span class="block-badge" style="background:#fff4d6">Editorial Note</span>
              <button class="btn danger sm" onclick="removeBlock(\${idx})">Remove</button>
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Note Title</label>
              <input value="\${esc(b.title)}" oninput="updateBlock(\${idx}, 'title', this.value)">
            </div>
            <div class="field">
              <label>Note Body</label>
              <textarea oninput="updateBlock(\${idx}, 'body', this.value)">\${esc(b.body)}</textarea>
            </div>
          \`;
        } else if (b.type === 'faq') {
          el.innerHTML = \`
            <div class="block-head">
              <span class="block-badge" style="background:#e0f2fe">FAQ Item</span>
              <button class="btn danger sm" onclick="removeBlock(\${idx})">Remove</button>
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Question</label>
              <input value="\${esc(b.question)}" oninput="updateBlock(\${idx}, 'question', this.value)">
            </div>
            <div class="field">
              <label>Answer</label>
              <textarea oninput="updateBlock(\${idx}, 'answer', this.value)">\${esc(b.answer)}</textarea>
            </div>
          \`;
        }
        container.appendChild(el);
      });
      refresh();
    }

    window.updateBlock = (idx, key, val) => {
      blocks[idx][key] = val;
      refresh();
    };

    window.removeBlock = (idx) => {
      blocks.splice(idx, 1);
      renderBlocks();
    };

    $('#addStoryBtn').onclick = () => {
      blocks.push({ id: Date.now(), type: 'story', heading: 'New Section', body: 'Write section details...' });
      renderBlocks();
    };
    $('#addProductBtn').onclick = () => {
      blocks.push({ id: Date.now(), type: 'product', title: 'Product Name', badge: 'Curator Pick', price: '$40', url: 'https://amazon.com', verdict: 'Why it works...', pros: 'Pro 1\\nPro 2', cons: 'Con 1' });
      renderBlocks();
    };
    $('#addNoteBtn').onclick = () => {
      blocks.push({ id: Date.now(), type: 'note', title: 'Editorial Note', body: 'Thoughtful advice...' });
      renderBlocks();
    };
    $('#addFaqBtn').onclick = () => {
      blocks.push({ id: Date.now(), type: 'faq', question: 'Question?', answer: 'Helpful answer...' });
      renderBlocks();
    };

    function getData() {
      const title = $('#title').value.trim();
      const slug = slugify($('#slug').value) || slugify(title);
      const base = $('#canonicalBase').value.trim().replace(/\\/$/, '');
      const date = $('#date').value || today;
      return {
        title,
        slug,
        category: $('#category').value.trim(),
        readTime: $('#readTime').value.trim(),
        author: $('#author').value.trim(),
        description: $('#description').value.trim(),
        base,
        date,
        url: \`\${base}/blog/\${slug}.html\`,
        blocks
      };
    }

    function buildHtml(d) {
      let content = '';
      d.blocks.forEach(b => {
        if (b.type === 'story') {
          content += \`<section class="content-block">\${b.heading ? \`<h2>\${esc(b.heading)}</h2>\` : ''}<p>\${esc(b.body).replace(/\\n/g, '<br>')}</p></section>\`;
        } else if (b.type === 'product') {
          const pros = (b.pros || '').split('\\n').filter(Boolean).map(p => \`<li>\${esc(p)}</li>\`).join('');
          const cons = (b.cons || '').split('\\n').filter(Boolean).map(c => \`<li>\${esc(c)}</li>\`).join('');
          content += \`
            <div class="product-card">
              \${b.badge ? \`<span class="product-card-badge">\${esc(b.badge)}</span>\` : ''}
              <h3 class="product-card-title">\${esc(b.title)}</h3>
              \${b.price ? \`<div class="product-card-price">\${esc(b.price)}</div>\` : ''}
              <p class="product-card-verdict">\${esc(b.verdict)}</p>
              \${pros || cons ? \`
                <div class="product-pros-cons">
                  \${pros ? \`<div class="product-pros"><h4>What We Like</h4><ul>\${pros}</ul></div>\` : ''}
                  \${cons ? \`<div class="product-cons"><h4>Good to Know</h4><ul>\${cons}</ul></div>\` : ''}
                </div>
              \` : ''}
              \${b.url ? \`<a href="\${esc(b.url)}" target="_blank" rel="noopener noreferrer nofollow" class="product-btn">View Details ↗</a>\` : ''}
            </div>\`;
        } else if (b.type === 'note') {
          content += \`<div class="article-note"><strong>\${esc(b.title)}</strong><p>\${esc(b.body).replace(/\\n/g, '<br>')}</p></div>\`;
        } else if (b.type === 'faq') {
          content += \`<details class="faq-item"><summary class="faq-question">\${esc(b.question)}</summary><div class="faq-answer"><p>\${esc(b.answer)}</p></div></details>\`;
        }
      });

      return \`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>\${esc(d.title)}</title>
  <meta name="description" content="\${esc(d.description)}">
  <link rel="canonical" href="\${esc(d.url)}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="\${esc(d.title)}">
  <meta property="og:description" content="\${esc(d.description)}">
  <meta property="og:url" content="\${esc(d.url)}">
  
  <meta property="article:published_time" content="\${esc(d.date)}">
  <link rel="stylesheet" href="blog.css">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&display=swap" rel="stylesheet">
  <style>
    :root{--ink:#173a36;--paper:#fffdf8;--cream:#f8f4ec;--sage:#d5e0d1;--coral:#ed765c;--line:#c8d1c6;--muted:#527069}
    *{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:16px 'DM Sans',sans-serif;line-height:1.7}
    .journal-header{max-width:1100px;margin:0 auto;padding:24px 20px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-family:'Playfair Display',serif;font-size:20px;font-weight:600;color:var(--ink)}
    .brand-mark{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;background:var(--ink);color:var(--paper);border-radius:4px;font-weight:700;font-size:14px}
    .brand-mark span{color:var(--coral)}.journal-nav a{text-decoration:none;color:var(--muted);margin-left:16px;font-size:14px}
    .journal-main{max-width:820px;margin:0 auto;padding:40px 20px 80px}.article-back{font-size:14px;color:var(--muted);text-decoration:none;margin-bottom:28px;display:inline-block}
    .article-header{margin-bottom:40px;border-bottom:1px solid var(--line);padding-bottom:30px}
    .eyebrow{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--coral);margin:0 0 12px}
    .article-header h1{font-family:'Playfair Display',serif;font-size:clamp(32px,5vw,46px);margin:0 0 16px;line-height:1.2}
    .article-meta{font-size:18px;color:var(--muted);margin:0 0 16px}
    .article-content h2{font-family:'Playfair Display',serif;font-size:28px;margin:40px 0 16px}
    .product-card{background:var(--paper);border:1px solid var(--line);padding:24px;margin:32px 0;border-radius:4px}
    .product-card-badge{background:var(--sage);color:var(--ink);font-size:11px;font-weight:700;text-transform:uppercase;padding:3px 8px;border-radius:2px;display:inline-block;margin-bottom:10px}
    .product-card-title{font-family:'Playfair Display',serif;font-size:22px;margin:0 0 8px}.product-card-price{color:var(--coral);font-weight:700;font-size:15px;margin-bottom:12px}
    .product-pros-cons{display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#fdfbf7;border:1px dashed var(--line);padding:12px;margin:16px 0}
    .product-pros h4{color:#2e6a4f;margin:0 0 6px;font-size:11px;text-transform:uppercase}.product-cons h4{color:#9a4332;margin:0 0 6px;font-size:11px;text-transform:uppercase}
    .product-pros-cons ul{margin:0;padding-left:16px;font-size:13px}
    .product-btn{display:inline-block;background:var(--ink);color:var(--paper)!important;text-decoration:none;padding:10px 20px;font-weight:600;font-size:14px;border-radius:3px;margin-top:10px}
    .article-note{background:#fff4d6;border-left:4px solid var(--coral);padding:16px 20px;margin:32px 0}
    .faq-item{border:1px solid var(--line);background:var(--paper);margin-bottom:10px;border-radius:3px}
    .faq-question{padding:14px 18px;font-family:'Playfair Display',serif;font-size:17px;font-weight:600;cursor:pointer}
    .faq-answer{padding:0 18px 14px;color:var(--muted);font-size:15px}
    .disclosure{font-size:13px;color:#79958e;border-top:1px solid var(--line);padding-top:24px;margin-top:40px}
    .journal-footer{max-width:1100px;margin:60px auto 0;padding:24px 20px;border-top:1px solid var(--line);display:flex;justify-content:space-between;color:var(--muted);font-size:13px}
  </style>
</head>
<body>
  <header class="journal-header">
    <a class="brand" href="../index.html"><span class="brand-mark">F<span>+</span></span><span>found <i>&amp;</i> forward</span></a>
    <nav class="journal-nav"><a href="index.html">Journal</a><a href="../index.html#collection">Shop the edit</a></nav>
  </header>
  <main class="journal-main">
    <article class="article">
      <a class="article-back" href="index.html">← Back to Journal</a>
      <header class="article-header">
        <p class="eyebrow">\${esc(d.category)} · \${esc(d.readTime)}</p>
        <h1>\${esc(d.title)}</h1>
        <p class="article-meta">\${esc(d.description)}</p>
      </header>
      <div class="article-content">\${content}</div>
      <aside class="disclosure"><strong>Affiliate disclosure:</strong> Some links may earn Editorial team a commission at no extra cost to you. Recommendations are editorial.</aside>
    </article>
  </main>
  <footer class="journal-footer">
    
    <span>© 2025 Editorial team</span>
  </footer>
</body>
</html>\`;
    }

    function refresh() {
      const d = getData();
      if (currentView === 'article') {
        $('#previewFrame').srcdoc = buildHtml(d);
      } else if (currentView === 'card') {
        $('#previewFrame').srcdoc = \`<!doctype html><html><body style="background:#f8f4ec;font-family:'DM Sans',sans-serif;padding:30px">
          <div style="background:#fffdf8;border:1px solid #c8d1c6;padding:24px;max-width:400px;border-radius:4px">
            <span style="font-size:11px;font-weight:700;color:#ed765c;text-transform:uppercase;letter-spacing:1px">\${esc(d.category)} · \${esc(d.readTime)}</span>
            <h2 style="font-family:'Playfair Display',serif;font-size:22px;margin:8px 0">\${esc(d.title)}</h2>
            <p style="color:#527069;font-size:14px;line-height:1.5">\${esc(d.description)}</p>
            <span style="font-weight:600;font-size:13px;color:#173a36">Read guide ↗</span>
          </div>
        </body></html>\`;
      } else if (currentView === 'serp') {
        $('#previewFrame').srcdoc = \`<!doctype html><html><body style="font-family:Arial,sans-serif;padding:30px">
          <div style="max-width:600px">
            <div style="font-size:12px;color:#202124">\${esc(d.base)} &gt; blog &gt; \${esc(d.slug)}</div>
            <h3 style="color:#1a0dab;font-size:18px;margin:4px 0;font-weight:400">\${esc(d.title)}</h3>
            <p style="font-size:13px;color:#4d5156">\${esc(d.date)} — \${esc(d.description)}</p>
          </div>
        </body></html>\`;
      }
      $('#saveStatus').textContent = \`Ready: blog/\${d.slug}.html (\${d.blocks.length} blocks)\`;
    }

    function downloadFile(name, text, mime='text/html;charset=utf-8') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: mime }));
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    $('#exportAll').onclick = () => { const d = getData(); downloadFile(\`\${d.slug}.html\`, buildHtml(d)); };
    $('#exportCard').onclick = () => {
      const d = getData();
      const card = \`<a class="post-card" href="\${esc(d.slug)}.html">
  <span class="post-tag">\${esc(d.category)} · \${esc(d.readTime)}</span>
  <h2>\${esc(d.title)}</h2>
  <p>\${esc(d.description)}</p>
  <span class="read-more">Read guide ↗</span>
</a>\`;
      downloadFile(\`\${d.slug}-card.html\`, card);
    };
    $('#exportSitemap').onclick = () => {
      const d = getData();
      const sm = \`  <url>
    <loc>\${esc(d.url)}</loc>
    <lastmod>\${esc(d.date)}</lastmod>
  </url>\`;
      downloadFile(\`\${d.slug}-sitemap.xml\`, sm, 'application/xml');
    };
    $('#exportGuide').onclick = () => {
      const d = getData();
      const g = \`UPLOAD GUIDE — \${d.title}
1. Upload \${d.slug}.html to htdocs/blog/ via InfinityFree File Manager or FTP.
2. Edit htdocs/blog/index.html and paste the post-card snippet in post-grid.
3. Edit htdocs/sitemap.xml and paste sitemap entry before </urlset>.
4. Test \${d.url} on browser and mobile.
5. Request Indexing in Google Search Console.\`;
      downloadFile(\`\${d.slug}-guide.txt\`, g, 'text/plain');
    };

    $('#tabArticle').onclick = () => { currentView = 'article'; updateTabs(); refresh(); };
    $('#tabCard').onclick = () => { currentView = 'card'; updateTabs(); refresh(); };
    $('#tabSerp').onclick = () => { currentView = 'serp'; updateTabs(); refresh(); };

    function updateTabs() {
      ['Article', 'Card', 'Serp'].forEach(t => {
        const btn = $('#tab' + t);
        if (currentView.toLowerCase() === t.toLowerCase()) {
          btn.className = 'preview-tab active';
        } else {
          btn.className = 'preview-tab';
        }
      });
    }

    document.querySelectorAll('input, textarea').forEach(x => x.addEventListener('input', refresh));
    renderBlocks();
  </script>
</body>
</html>`;
}
