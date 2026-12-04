'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const adapterCode = fs.readFileSync('js/wordpress-adapter.js', 'utf8');
const rendererCode = fs.readFileSync('js/admin-content.js', 'utf8').replace(
  "  document.addEventListener('DOMContentLoaded', render);",
  '  window.testRenderer = { postSection, postHref, articleDetailHref, renderArticleDetail };'
);
function post(id, options = {}) {
  return { id, slug: options.slug || 'post-' + id, status: options.status || 'publish', categories: options.categories || [5], date: '2025-01-01T00:00:00', title: { rendered: 'Title' }, excerpt: { rendered: 'Excerpt' }, content: { rendered: '' }, _embedded: {}, ...options };
}
function response(items, pages = null, status = 200, code = '') {
  return { ok: status === 200, status, headers: { get(name) { return name === 'X-WP-TotalPages' ? pages : null; } }, async json() { return status === 200 ? items : { code }; } };
}
function adapter(fetch) {
  const document = { createElement() { return { set innerHTML(v) { this.textContent = v || ''; }, textContent: '' }; } };
  const context = { window: {}, document, URL, URLSearchParams, fetch, console, DOMParser: class { parseFromString() { return { querySelectorAll() { return []; } }; } } };
  vm.runInNewContext(adapterCode, context);
  return context.window.AngleWordPress;
}
function renderer(wp, search = '', pathname = '/Article.html') {
  const head = [];
  const detail = { innerHTML: '' };
  const document = { title: '', querySelector(s) { return s === '[data-admin-article-detail]' ? detail : null; }, querySelectorAll() { return []; }, createElement(tag) { return { tag, attrs: {}, setAttribute(k,v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, remove() { const index = head.indexOf(this); if (index >= 0) head.splice(index, 1); } }; }, head: { querySelector(s) { const match = s.match(/^meta\[name="([^"]+)"\]$/); return match ? head.find(el => el.tag === 'meta' && el.attrs.name === match[1]) || null : null; }, querySelectorAll() { return head.filter(el => el.tag === 'meta' && el.attrs.name !== undefined); }, appendChild(el) { head.push(el); } } };
  const window = { AngleWordPress: wp, location: { search, pathname, hostname: 'theangle.co.za', href: 'https://theangle.co.za' + pathname + search, replace(url) { this.redirect = url; } }, DOMPurify: { sanitize() { return '<p>Sanitized</p>'; } } };
  vm.runInNewContext(rendererCode, { window, document, URL, URLSearchParams, console });
  return { ...window.testRenderer, window, document, detail, head };
}
test('valid slugs match the PHP contract, including exact boundaries', async () => {
  const requests = [];
  const wp = adapter(async url => { const slug = new URL(url).searchParams.get('slug'); requests.push(slug); return response([post(1, { slug })]); });
  for (const value of ['article', 'a'.repeat(90), 'b'.repeat(91), 'c'.repeat(200)]) {
    assert.equal(wp.validSlug(value), true);
    assert.equal((await wp.getPost(value)).slug, value);
  }
  for (const value of ['', 'a'.repeat(201), 'Bad', 'a/b', 'a b', 'a\n', 'a?b', 'é']) {
    assert.equal(wp.validSlug(value), false, JSON.stringify(value));
    assert.equal(await wp.getPost(value), null);
  }
  assert.equal(requests.length, 4);
  assert.equal(await adapter(async () => response([post(1, { slug: 'different' })])).getPost('article'), null);
});
test('article renderer preserves a 200-character slug in lookup and canonical metadata', async () => {
  const slug = 'a'.repeat(200); let lookedUp;
  const item = { id: 'wp-1', slug, source: 'wordpress', status: 'published', categoryIds: [5], category: 'Articles', categories: ['Articles'], mediaType: 'article', title: 'Title', author: 'Author', excerpt: 'Excerpt', contentHtml: '<p>Body</p>', authors: [], date: '2025' };
  const r = renderer({ async getPost(value) { lookedUp = value; return item; }, async getCategoryPosts() { return { posts: [], hasMore: false }; } }, '?slug=' + slug);
  await r.renderArticleDetail();
  assert.equal(lookedUp, slug); assert.equal(r.head.find(el => el.attrs.rel === 'canonical').attrs.href, 'https://theangle.co.za/Article.html?slug=' + slug); assert.match(r.detail.innerHTML, /Sanitized/); assert.equal(r.window.location.redirect, undefined);
  let called = false; const invalid = renderer({ async getPost() { called = true; } }, '?slug=' + 'b'.repeat(201)); await invalid.renderArticleDetail(); assert.equal(called, false); assert.match(invalid.detail.innerHTML, /unavailable/);
});
test('category IDs match PHP routing, including renamed and multi-category terms', () => {
  const r = renderer({});
  const cases = [[[5], 'articles', 'Article.html'], [[12,5], 'perspectives', 'PerspectiveArticle.html'], [[12,11,5], 'elections', 'ElectionArticle.html'], [[11,9], 'podcast', 'Podcast.html'], [[9,10,12], 'shorts', 'Podcast.html']];
  for (const [ids, section, route] of cases) { const p = { source: 'wordpress', categoryIds: ids, categories: ['renamed'], slug: 'sample', id: 'wp-8', videoId: 'abcdefghijk' }; assert.equal(r.postSection(p), section); assert.ok(r.postHref(p).startsWith(route)); }
  assert.equal(r.postHref({ source: 'wordpress', categoryIds: [5], slug: 'bad slug', id: 'wp-1' }), '#');
  const a = adapter(async () => response([]));
  assert.equal(a.normalizePost(post(1, { categories: [9,11] })).mediaType, 'podcast');
  assert.equal(a.normalizePost(post(2, { categories: [10,9] })).mediaType, 'short');
});
test('pagination follows exposed headers, deduplicates overlap, filters drafts and shares concurrent requests', async () => {
  const calls = []; const page1 = Array.from({ length: 100 }, (_, i) => post(i+1)); const page2 = [post(100), post(101), post(102, { status: 'draft' })];
  const wp = adapter(async url => { const page = Number(new URL(url).searchParams.get('page')); calls.push(page); await Promise.resolve(); return response(page === 1 ? page1 : page2, '2'); });
  const [a,b] = await Promise.all([wp.getPosts(), wp.getPosts()]); assert.equal(a.length, 101); assert.equal(b.length, 101); assert.equal(new Set(a.map(p=>p.id)).size, 101); assert.deepEqual(calls, [1,2]);
});
test('headerless pagination follows full pages and handles the WordPress end-of-pages error', async () => {
  const calls = []; const wp = adapter(async url => { const page = Number(new URL(url).searchParams.get('page')); calls.push(page); if (page <= 2) return response(Array.from({ length: 100 }, (_, i) => post((page-1)*100+i+1))); return response([], null, 400, 'rest_post_invalid_page_number'); });
  assert.equal((await wp.getPosts()).length, 200); assert.deepEqual(calls, [1,2,3]);
});
test('pagination rejects repeated pages and unexpected errors', async () => {
  let page = Array.from({ length: 100 }, (_, i) => post(i+1));
  await assert.rejects(adapter(async () => response(page)).getPosts(), /repeated a page/);
  const wp = adapter(async url => Number(new URL(url).searchParams.get('page')) === 1 ? response(page) : response([], null, 400, 'other_error'));
  await assert.rejects(wp.getPosts(), /WordPress API error/);
  const advertised = adapter(async url => Number(new URL(url).searchParams.get('page')) === 1 ? response(page, '3') : response([], null, 400, 'rest_post_invalid_page_number'));
  await assert.rejects(advertised.getPosts(), /advertised final page/);
});
test('chronological sort puts unknown migration dates after dated content in archive order', () => {
  const wp = adapter(async () => response([])); const items = [{id:1,publishDate:'2024-01-01'},{id:2,publishDate:'2025-01-01'},{id:3,originalDateUnknown:true,archiveOrder:2,publishDate:'2027-01-01'},{id:4,originalDateUnknown:true,archiveOrder:1,publishDate:'2026-01-01'}];
  assert.deepEqual(items.sort(wp.comparePublished).map(x=>x.id),[2,1,4,3]);
});
test('featured articles, perspectives and podcasts use sticky selection without repeating homepage posts', async () => {
  const selectors = ['[data-homepage-hero-title]','[data-homepage-hero-category]','[data-homepage-hero-kicker]','[data-homepage-hero-author]','[data-homepage-hero-date]','[data-homepage-hero-excerpt]','[data-homepage-hero-image]','[data-homepage-hero-link]','[data-homepage-sidebar]','[data-admin-content="featured"]','[data-admin-content="homepage-perspectives"]','[data-admin-content="podcasts"]'];
  async function homepage(posts) {
    let callback; const nodes = {};
    for (const selector of selectors) nodes[selector] = { textContent: '', innerHTML: '', style: {}, setAttribute() {}, closest() { return null; } };
    const document = { querySelector(s) { return nodes[s] || null; }, querySelectorAll() { return []; }, addEventListener(name, fn) { callback = fn; }, body: { classList: { add() {} } } };
    const window = { AngleWordPress: { async getPosts() { return posts; }, comparePublished(a,b) { return Date.parse(b.publishDate) - Date.parse(a.publishDate); } }, location: { search:'', pathname:'/', href:'https://theangle.co.za/', origin:'https://theangle.co.za' } };
    vm.runInNewContext(fs.readFileSync('js/admin-content.js','utf8'), { window, document, URL, URLSearchParams, console, DOMParser: class {} }); await callback(); return nodes;
  }
  function normalized(id, ids, mediaType, sticky = false) { return { id:'wp-'+id, source:'wordpress', status:'published', categoryIds:ids, categories:['renamed'], category:'Editorial', mediaType, sticky, title:'POST-'+id, slug:'post-'+id, author:'Author', date:'2025', publishDate:'2025-01-01', excerpt:'Excerpt', videoId:mediaType==='podcast'?'abcdefghijk':'', videoUrl:mediaType==='podcast'?'https://youtube.com/watch?v=abcdefghijk':'' }; }
  for (const [ids, type, target] of [[[5], 'article', 'Article.html'], [[12], 'article', 'PerspectiveArticle.html'], [[9], 'podcast', 'Podcast.html?video=']]) {
    const nodes = await homepage([normalized(1,[5],'article'), normalized(2,ids,type,true)]);
    assert.equal(nodes['[data-homepage-hero-title]'].textContent,'POST-2'); assert.ok(nodes['[data-homepage-hero-link]'].href.includes(target));
  }
  const posts = [normalized(10,[9],'podcast',true), normalized(9,[11],'article',true), normalized(8,[12],'article',true), ...[1,2,3,4].map(id => normalized(id,[5],'article'))];
  const nodes = await homepage(posts); assert.equal(nodes['[data-homepage-hero-title]'].textContent,'POST-10');
  for (const selector of ['[data-admin-content="featured"]','[data-admin-content="homepage-perspectives"]','[data-admin-content="podcasts"]']) for (const id of [8,9,10]) assert.ok(!nodes[selector].innerHTML.includes('POST-'+id+'<'));
  assert.equal((nodes['[data-admin-content="featured"]'].innerHTML.match(/class="story-card/g)||[]).length,3);
});
test('a valid wp-123 slug is queried as a slug, not mistaken for an ID', async () => {
  let requested;
  const wp = adapter(async url => { requested = new URL(url).searchParams; return response([post(8, { slug: 'wp-123' })]); });
  assert.equal((await wp.getPost('wp-123', 'slug')).slug, 'wp-123');
  assert.equal(requested.get('slug'), 'wp-123'); assert.equal(requested.get('include'), null);
  let lookupType;
  const item = { id: 'wp-8', slug: 'wp-123', source: 'wordpress', status: 'published', categoryIds: [5], category: 'Articles', categories: ['Articles'], mediaType: 'article', title: 'Title', author: 'Author', excerpt: 'Excerpt', contentHtml: '', authors: [], date: '2025' };
  const r = renderer({ async getPost(value, type) { lookupType = type; return item; }, async getCategoryPosts() { return { posts: [], hasMore: false }; } }, '?slug=wp-123');
  await r.renderArticleDetail(); assert.equal(lookupType, 'slug');
  assert.equal(r.head.find(el => el.attrs.rel === 'canonical').attrs.href, 'https://theangle.co.za/Article.html?slug=wp-123');
});
test('a repeated page containing only filtered drafts stops without looping', async () => {
  let calls = 0;
  const rows = Array.from({ length: 100 }, (_, i) => post(i+1, { status: 'draft' }));
  const wp = adapter(async () => { calls++; return response(rows); });
  await assert.rejects(wp.getPosts(), /repeated a page/);
  assert.equal(calls, 2);
});
test('article detail redirects follow PHP category precedence without conflicting redirects', async () => {
  const scenarios = [
    { ids: [5], route: 'Article.html', wrong: 'PerspectiveArticle.html' },
    { ids: [12, 5], route: 'PerspectiveArticle.html', wrong: 'Article.html' },
    { ids: [12, 11, 5], route: 'ElectionArticle.html', wrong: 'PerspectiveArticle.html' }
  ];
  for (const item of scenarios) {
    const post = { id:'wp-5', slug:'sample', source:'wordpress', status:'published', categoryIds:item.ids, categories:['Renamed'], category:'Editorial', mediaType:'article', title:'Title', author:'Author', excerpt:'Excerpt', contentHtml:'', authors:[], date:'2025' };
    const wp = { async getPost() { return post; }, async getCategoryPosts() { return { posts:[], hasMore:false }; } };
    const correct = renderer(wp, '?slug=sample', '/' + item.route); await correct.renderArticleDetail();
    assert.equal(correct.window.location.redirect, undefined); assert.equal(correct.head.find(e=>e.attrs.rel==='canonical').attrs.href, 'https://theangle.co.za/'+item.route+'?slug=sample');
    const wrong = renderer(wp, '?slug=sample', '/' + item.wrong); await wrong.renderArticleDetail();
    assert.equal(wrong.window.location.redirect, item.route+'?slug=sample');
  }
});
