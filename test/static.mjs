import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {example} from '../src/visual.mjs'
import {load, serialize} from '../src/model.mjs'
import {issues} from '../src/refs.mjs'
const site=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8')
const code=[...site.matchAll(/<script>([\s\S]*?)<\/script>/gi)]
assert.equal(code.length,1)
assert.ok(site.includes("script-src 'sha256-"+createHash('sha256').update(code[0][1]).digest('base64')+"'"))
assert.ok(site.includes("connect-src 'none'"))
assert.ok(site.includes("form-action 'none'"))
assert.ok(site.includes('Copyright Eemeli Aro'))
assert.doesNotMatch(site,/<script\s[^>]*src\s*=|<link\s[^>]*href\s*=|<iframe\b|<form\b/i)
const sample=load(example)
assert.deepEqual(issues(sample.data),[])
assert.equal(serialize(sample,sample.data),example)
assert.ok(sample.data.proxies.every(p=>p.server.endsWith('.invalid')))
console.log('Static page and example OK')
