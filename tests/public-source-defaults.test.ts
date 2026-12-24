import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { CURATED_IMAGE_DATABASE, CURATED_IMAGES, getCuratedImage, FALLBACK_IMAGE_DATA_URI } from '../src/utils/imageDatabase';
import { buildEvidenceFirstAnalysisPrompt, generateDeterministicEvidenceAnalysis, validateAndCleanProductAnalysis } from '../src/utils/productAnalysis';

test('starter templates have no legacy images, publication defaults or false merchant links', () => {
  const serialized = JSON.stringify(STARTER_TEMPLATES);
  assert.doesNotMatch(serialized, /\/images\/editorial-|src\/assets\/|foundforward-|https:\/\/amazon\.com|https:\/\/example\.com\/product/i);
  for (const template of STARTER_TEMPLATES) {
    assert.equal(template.featuredImageUrl, '');
    assert.equal(template.canonicalBase, '');
  }
});

test('empty bundled image catalogue never returns a stock or inferred product photo', () => {
  assert.deepEqual(CURATED_IMAGE_DATABASE, {});
  assert.deepEqual(CURATED_IMAGES, []);
  assert.deepEqual(getCuratedImage('wireless headphones', 'headphones'), {url:'', alt:'', caption:'', keywords:[]});
  assert.match(decodeURIComponent(FALLBACK_IMAGE_DATA_URI), /Image unavailable/);
});

test('product analysis without explicit source or photo keeps missing fields empty', () => {
  const input = {productName: 'Example product'};
  const prompt = buildEvidenceFirstAnalysisPrompt(input);
  assert.match(prompt, /"imageUrl": ""/);
  assert.match(prompt, /"productUrl": ""/);
  assert.doesNotMatch(prompt, /foundforward-|editorial-.*\.jpg|https:\/\/amazon\.com/);
  const deterministic = generateDeterministicEvidenceAnalysis(input);
  const model = validateAndCleanProductAnalysis({brand:'Invented',productUrl:'https://unknown.example/buy',imageUrl:'https://unknown.example/photo.jpg'}, input);
  for (const result of [deterministic,model]) {
    assert.equal(result.brand, 'Manufacturer not specified');
    assert.equal(result.productUrl, '');
    assert.equal(result.imageUrl, '');
  }
});

test('provided product identity, destination and image remain unchanged', () => {
  const input = {productName:'Example product',brand:'Example maker',rawUrl:'https://maker.example/model',imageUrl:'https://maker.example/approved.png'};
  for (const result of [generateDeterministicEvidenceAnalysis(input),validateAndCleanProductAnalysis({},input)]) {
    assert.equal(result.brand,input.brand);
    assert.equal(result.productUrl,input.rawUrl);
    assert.equal(result.imageUrl,input.imageUrl);
  }
});
