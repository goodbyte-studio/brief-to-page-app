import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inferArticleArchetype, normalizeArchetype } from '../src/server/articleArchetype';
import {
  validatePublicHttpUrl,
  validateLocalLmStudioUrl,
  validateLocalAiEndpointUrl,
  validateCustomAiEndpointUrl,
  sanitizeExternalHttpUrl,
} from '../src/server/urlSafety';
import { extractReadableTextFromHtml, parseDuckDuckGoHtml } from '../src/server/webSurfer';
import { cleanLlmJsonText, isLocalProvider } from '../src/server/aiProvider';
import { BUILTIN_WRITING_SKILLS, buildWritingSkillPromptBlock } from '../src/utils/writingSkills';
import { identifyStoreFromUrl, applyAffiliateTag } from '../src/server/storeResearch';

describe('Auto-Detect Article Formats, Web Surfer & LM Studio Safety Suite', () => {
  describe('1. Article Archetype Auto-Detection', () => {
    it('detects how-to guides without forcing products', () => {
      const res = inferArticleArchetype('How to build a daily deep work routine that sticks');
      assert.equal(res.archetype, 'howto_tutorial');
      assert.equal(res.includesProducts, false);
    });

    it('detects conceptual comparisons without forcing products', () => {
      const res = inferArticleArchetype('Index funds vs ETFs: which is better for long-term investors?');
      assert.equal(res.archetype, 'comparison');
      assert.equal(res.includesProducts, false);
    });

    it('detects product comparisons with products enabled', () => {
      const res = inferArticleArchetype('Sony WH-1000XM5 vs Bose QuietComfort Ultra headphones');
      assert.equal(res.archetype, 'comparison');
      assert.equal(res.includesProducts, true);
    });

    it('detects non-product travel/idea listicles without forcing products', () => {
      const res = inferArticleArchetype('7 underrated weekend trips in Japan beyond Tokyo');
      assert.equal(res.archetype, 'listicle_ideas');
      assert.equal(res.includesProducts, false);
    });

    it('detects deep-dive explainers without forcing products', () => {
      const res = inferArticleArchetype('Why morning sunlight improves sleep and circadian rhythm');
      assert.equal(res.archetype, 'explainer_guide');
      assert.equal(res.includesProducts, false);
    });

    it('detects product buying guides with products enabled', () => {
      const res = inferArticleArchetype('Best ergonomic office chairs under $500 for back pain');
      assert.equal(res.archetype, 'product_roundup');
      assert.equal(res.includesProducts, true);
    });

    it('normalizes legacy and modern format names safely', () => {
      assert.equal(normalizeArchetype('buying_guide', 'explainer_guide'), 'product_roundup');
      assert.equal(normalizeArchetype('howto', 'explainer_guide'), 'howto_tutorial');
      assert.equal(normalizeArchetype('unknown_type', 'explainer_guide'), 'explainer_guide');
    });
  });

  describe('2. SSRF & URL Boundary Safeguards', () => {
    it('blocks private, loopback, metadata, and non-http URLs in public web surfer', () => {
      const blocked = [
        'http://127.0.0.1:1234/v1/models',
        'http://localhost:3000/api/health',
        'http://169.254.169.254/latest/meta-data/',
        'http://192.168.1.10/admin',
        'http://10.0.0.5/internal',
        'javascript:alert(1)',
        'file:///etc/passwd',
      ];
      for (const bad of blocked) {
        assert.throws(() => validatePublicHttpUrl(bad), `Expected ${bad} to be rejected`);
      }
    });

    it('allows valid public https URLs', () => {
      const u = validatePublicHttpUrl('https://en.wikipedia.org/wiki/Circadian_rhythm');
      assert.equal(u.hostname, 'en.wikipedia.org');
    });

    it('allows loopback and RFC1918 LAN IPs for local AI while blocking cloud metadata & public URLs', () => {
      assert.equal(validateLocalLmStudioUrl('http://127.0.0.1:1234'), 'http://127.0.0.1:1234/v1');
      assert.equal(validateLocalLmStudioUrl('http://localhost:1234/v1/'), 'http://localhost:1234/v1');
      assert.equal(validateLocalAiEndpointUrl('http://127.0.0.1:11434'), 'http://127.0.0.1:11434/v1');
      assert.equal(validateLocalAiEndpointUrl('http://localhost:11434/v1', false), 'http://localhost:11434/v1');
      assert.equal(validateLocalAiEndpointUrl('http://10.105.195.89:8080'), 'http://10.105.195.89:8080/v1');
      assert.equal(validateLocalAiEndpointUrl('10.105.195.89:8080'), 'http://10.105.195.89:8080/v1');
      assert.equal(validateLocalAiEndpointUrl('http://192.168.1.5:11434'), 'http://192.168.1.5:11434/v1');
      assert.throws(() => validateLocalLmStudioUrl('http://169.254.169.254/latest'));
      assert.throws(() => validateLocalAiEndpointUrl('https://example.com/v1'));
      assert.throws(() => validateLocalAiEndpointUrl('http://0.0.0.0:8080'));
    });

    it('identifies local vs cloud AI providers accurately', () => {
      assert.equal(isLocalProvider('lmstudio'), true);
      assert.equal(isLocalProvider('ollama'), true);
      assert.equal(isLocalProvider('llamacpp'), true);
      assert.equal(isLocalProvider('custom_local'), true);
      assert.equal(isLocalProvider('gemini'), false);
      assert.equal(isLocalProvider('unknown'), false);
    });

    it('sanitizes unsafe schemes out of external links', () => {
      assert.equal(sanitizeExternalHttpUrl('javascript:alert(1)'), '');
      assert.equal(sanitizeExternalHttpUrl('https://example.com/test'), 'https://example.com/test');
    });
  });

  describe('3. Web Surfer HTML Extraction & Local LLM JSON Cleaning', () => {
    it('strips scripts/nav/styles and extracts readable article text', () => {
      const html = `
        <html>
          <head><title>Sleep &amp; Sunlight</title><style>body{color:red}</style></head>
          <body>
            <nav>Home About Contact</nav>
            <article>
              <h1>Morning Sunlight</h1>
              <p>Viewing natural daylight within 30 minutes of waking anchors circadian rhythm.</p>
              <script>console.log("ignore me")</script>
            </article>
            <footer>Copyright 2026</footer>
          </body>
        </html>`;
      const extracted = extractReadableTextFromHtml(html);
      assert.equal(extracted.title, 'Sleep & Sunlight');
      assert.ok(extracted.text.includes('anchors circadian rhythm'));
      assert.ok(!extracted.text.includes('ignore me'));
      assert.ok(!extracted.text.includes('Copyright 2026'));
    });

    it('unwraps DuckDuckGo redirect links and filters private targets', () => {
      const sampleDdg = `
        <div class="result">
          <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fguide">Real Guide</a>
          <a class="result__snippet">Helpful summary text here.</a>
        </div>
        <div class="result">
          <a class="result__a" href="//duckduckgo.com/l/?uddg=http%3A%2F%2F127.0.0.1%3A8080%2Fsecret">Local Blocked</a>
          <a class="result__snippet">Should never appear.</a>
        </div>`;
      const results = parseDuckDuckGoHtml(sampleDdg);
      assert.equal(results.length, 1);
      assert.equal(results[0].url, 'https://example.org/guide');
      assert.equal(results[0].title, 'Real Guide');
    });

    it('cleans reasoning model <think> tags, trailing commas, and code fences from local Qwen/Ollama JSON outputs', () => {
      const raw = `<think>Let me classify this topic first...</think>\n\`\`\`json\n{"detectedType":"howto_tutorial","includesProducts":false,}\n\`\`\``;
      const parsed = JSON.parse(cleanLlmJsonText(raw));
      assert.equal(parsed.detectedType, 'howto_tutorial');
      assert.equal(parsed.includesProducts, false);
    });

    it('ignores JSON examples in reasoning without removing examples in the answer', () => {
      const answer = { text: 'Example: &lt;think&gt;quoted&lt;/think&gt;' };
      for (const reasoning of ['<think>{"guess":1}</think>', '&lt;think&gt;[1,2]&lt;/think&gt;']) {
        const raw = reasoning + '\n' + JSON.stringify(answer);
        assert.deepEqual(JSON.parse(cleanLlmJsonText(raw)), answer);
      }
    });
  });

  describe('4. Custom AI Endpoints, Writing Skills & Online Store Connectivity', () => {
    it('allows local/LAN IPs and public HTTPS Custom AI endpoints while blocking metadata and public HTTP', () => {
      assert.equal(validateCustomAiEndpointUrl('http://10.105.195.89:8080'), 'http://10.105.195.89:8080/v1');
      assert.equal(validateCustomAiEndpointUrl('https://openrouter.ai/api/v1'), 'https://openrouter.ai/api/v1');
      assert.equal(validateCustomAiEndpointUrl('https://api.groq.com/openai/v1'), 'https://api.groq.com/openai/v1');
      assert.throws(() => validateCustomAiEndpointUrl('http://169.254.169.254/latest'));
      assert.throws(() => validateCustomAiEndpointUrl('http://example.com/v1'));
      assert.throws(() => validateCustomAiEndpointUrl('http://0.0.0.0:8080'));
    });

    it('builds structured Writing Skill prompt instructions with anti-AI-slop rules', () => {
      const block = buildWritingSkillPromptBlock(BUILTIN_WRITING_SKILLS[0]);
      assert.ok(block.includes(BUILTIN_WRITING_SKILLS[0].name));
      assert.ok(block.includes('delve'));
    });

    it('identifies Amazon.in and Flipkart URLs and injects affiliate tags safely', () => {
      const amz = identifyStoreFromUrl('https://www.amazon.in/dp/B09XS7JWHH');
      assert.equal(amz?.id, 'amazon_in');
      const taggedAmz = applyAffiliateTag('https://www.amazon.in/dp/B09XS7JWHH', { amazonInTag: 'mytag-21' });
      assert.ok(taggedAmz.includes('tag=mytag-21'));

      const fk = identifyStoreFromUrl('https://www.flipkart.com/sony-wh-1000xm5/p/itm123');
      assert.equal(fk?.id, 'flipkart');
      const taggedFk = applyAffiliateTag('https://www.flipkart.com/sony-wh-1000xm5/p/itm123', { flipkartAffId: 'fk123' });
      assert.ok(taggedFk.includes('affid=fk123'));
    });
  });
});
