'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const cp = require('node:child_process');
const code = fs.readFileSync('js/admin-content.js','utf8').replace(
  "  document.addEventListener('DOMContentLoaded', render);",
  '  window.seoTest = { robotsDirective, setRobots, setArticleSeo, renderArticleDetail };'
);
function context(hostname = 'theangle.co.za') {
  const tags = [];
  function element(tag, attrs = {}) { return { tag, attrs: { ...attrs }, setAttribute(k,v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, remove() { const i=tags.indexOf(this); if(i>=0) tags.splice(i,1); } }; }
  const detail = { innerHTML: '' };
  const document = { title: '', createElement: tag => element(tag), querySelector: s => s === '[data-admin-article-detail]' ? detail : null, querySelectorAll: () => [], head: {
    appendChild(el) { tags.push(el); },
    querySelectorAll(s) { return s === 'meta[name]' ? tags.filter(el=>el.tag==='meta' && el.attrs.name !== undefined) : []; },
    querySelector(s) { const m=s.match(/^meta\[name="([^"]+)"\]$/); return m ? tags.find(el=>el.tag==='meta' && el.attrs.name===m[1]) || null : null; }
  } };
  const window = { location: { hostname, pathname: '/Article.html', search: '?slug=sample', href:'https://'+hostname+'/Article.html?slug=sample', replace() {} }, AngleWordPress: {}, DOMPurify: { sanitize() { return ''; } } };
  vm.runInNewContext(code, { window, document, URL, URLSearchParams, console, DOMParser: class {} });
  return { ...window.seoTest, window, document, tags, detail, add(attrs) { const el=element('meta',attrs); tags.push(el); return el; }, robots() { return tags.filter(t=>String(t.attrs.name||'').toLowerCase()==='robots'); } };
}
const cases = [
  ['theangle.co.za', null, 'index, follow'],
  ['www.theangle.co.za', {}, 'index, follow'],
  ['THEANGLE.CO.ZA', {index:'noindex', follow:'follow'}, 'noindex, follow'],
  ['theangle.co.za', {index:'index', follow:'nofollow'}, 'index, nofollow'],
  ['theangle.co.za', {index:'noindex', follow:'nofollow'}, 'noindex, nofollow'],
  ['theangle.co.za', {index:'unexpected', follow:42}, 'noindex, nofollow'],
  ['theangle.co.za', 'malformed', 'noindex, nofollow'],
  ['theangle.co.za', [], 'index, follow'],
  ['theangle.co.za', ['invalid'], 'noindex, nofollow'],
  ['localhost', {}, 'noindex, nofollow'],
  ['127.0.0.1', {}, 'noindex, nofollow'],
  ['preview.theangle.co.za', {}, 'noindex, nofollow'],
  ['theangle.co.za.attacker.example', {}, 'noindex, nofollow']
];
test('production, Yoast, malformed and preview robots policies', () => {
  const c=context(); for (const [host, robots, expected] of cases) assert.equal(c.robotsDirective(robots, host), expected);
});
test('server robots metadata is preserved on production and duplicates removed', () => {
  const c=context(); c.add({name:'robots',content:'index, follow'}); const server=c.add({name:'robots',content:'noindex, follow','data-angle-seo':'server'}); c.setRobots('index, follow',true); assert.equal(c.robots().length,1); assert.equal(c.robots()[0],server); assert.equal(server.attrs.content,'noindex, follow');
});
test('preview and unavailable results override existing tags and remove duplicates', async () => {
  const preview=context('localhost'); preview.add({name:'robots',content:'index, follow','data-angle-seo':'server'}); preview.add({name:'ROBOTS',content:'index, follow'}); preview.setRobots(preview.robotsDirective({},'localhost'),false); assert.equal(preview.robots().length,1); assert.equal(preview.robots()[0].attrs.content,'noindex, nofollow');
  const unavailable=context(); unavailable.add({name:'robots',content:'index, follow','data-angle-seo':'server'}); unavailable.window.AngleWordPress.getPost=async()=>null; await unavailable.renderArticleDetail(); assert.equal(unavailable.robots().length,1); assert.equal(unavailable.robots()[0].attrs.content,'noindex, nofollow'); assert.match(unavailable.detail.innerHTML,/unavailable/);
  const invalid=context(); invalid.window.location.search='?slug=INVALID'; let called=false; invalid.window.AngleWordPress.getPost=async()=>{called=true}; await invalid.renderArticleDetail(); assert.equal(called,false); assert.equal(invalid.robots()[0].attrs.content,'noindex, nofollow');
  const draft=context(); draft.window.AngleWordPress.getPost=async()=>({status:'draft'}); await draft.renderArticleDetail(); assert.equal(draft.robots()[0].attrs.content,'noindex, nofollow');
});
test('Yoast normalisation distinguishes missing metadata from malformed values', () => {
  const source=fs.readFileSync('js/wordpress-adapter.js','utf8'); const doc={createElement(){return {set innerHTML(v){this.textContent=v||''},textContent:''}}}; const c={window:{},document:doc,URL,URLSearchParams,console,DOMParser:class{parseFromString(){return {querySelectorAll(){return []}}}}}; vm.runInNewContext(source,c);
  const base={id:1,status:'publish',categories:[5],date:'2025-01-01',slug:'sample',title:{rendered:'T'},excerpt:{rendered:''},content:{rendered:''}};
  assert.equal(c.window.AngleWordPress.normalizePost(base).seoRobots,null);
  assert.equal(c.window.AngleWordPress.normalizePost({...base,yoast_head_json:'bad'}).seoRobots,false);
  assert.equal(c.window.AngleWordPress.normalizePost({...base,yoast_head_json:{robots:''}}).seoRobots,'');
});
const php = cp.spawnSync('php',['-v'],{encoding:'utf8'});
test('PHP and JavaScript robots policy agree for the same fixtures', {skip: Boolean(php.error || php.status !== 0)}, () => {
  const source=fs.readFileSync('server/article-seo-production.php','utf8'); const start=source.indexOf('function isProductionHost('), end=source.indexOf('function unavailable(',start); assert(start>=0&&end>start);
  const functions=source.slice(start,end); const c=context();
  for(const [host,robots,expected] of cases) {
    const seo=robots===null?{}:{robots}; const input=Buffer.from(JSON.stringify({host,seo})).toString('base64');
    const program=functions+' $x=json_decode(base64_decode($argv[1]),true); echo robotsDirective($x["seo"],$x["host"]);';
    const actual=cp.execFileSync('php',['-r',program,input],{encoding:'utf8'}); assert.equal(actual,expected); assert.equal(actual,c.robotsDirective(robots,host));
  }
});
test('article SEO applies defaults, Yoast restrictions and production server authority', () => {
  function item(robots) { return { slug:'sample', id:'wp-1', source:'wordpress', categoryIds:[5], title:'Title', excerpt:'Excerpt', authors:[], seoRobots:robots }; }
  for (const [host, robots, expected] of [
    ['theangle.co.za', undefined, 'index, follow'],
    ['www.theangle.co.za', {index:'noindex'}, 'noindex, follow'],
    ['theangle.co.za', {follow:'nofollow'}, 'index, nofollow'],
    ['localhost', {}, 'noindex, nofollow'],
    ['preview.example', {}, 'noindex, nofollow']
  ]) {
    const c=context(host); c.setArticleSeo(item(robots),''); assert.equal(c.robots().length,1); assert.equal(c.robots()[0].attrs.content,expected);
  }
  const production=context(); const server=production.add({name:'robots',content:'noindex, nofollow','data-angle-seo':'server'}); production.setArticleSeo(item({index:'index',follow:'follow'}),''); assert.equal(production.robots().length,1); assert.equal(production.robots()[0],server); assert.equal(server.attrs.content,'noindex, nofollow');
});
test('PHP strips duplicate robots tags before inserting the authoritative tag', {skip: Boolean(php.error || php.status !== 0)}, () => {
  const source=fs.readFileSync('server/article-seo-production.php','utf8');
  const start=source.indexOf('function withoutRobotsMeta('), end=source.indexOf('function isProductionHost(',start); assert(start>=0&&end>start);
  const html='<head><meta name="robots" content="index"><meta content="nofollow" name="ROBOTS"><meta name="description" content="safe"></head>';
  const program=source.slice(start,end)+' echo withoutRobotsMeta(base64_decode($argv[1]));';
  const result=cp.execFileSync('php',['-r',program,Buffer.from(html).toString('base64')],{encoding:'utf8'});
  assert.doesNotMatch(result,/name="robots"/i); assert.match(result,/name="description"/i);
});
