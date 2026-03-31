import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GCounter, PNCounter, LWWRegister, ORSet } from '../src/index.js';

describe('GCounter', () => {
  it('should increment', () => {
    const c = new GCounter('A');
    c.increment(); c.increment();
    assert.equal(c.value, 2);
  });
  it('should merge', () => {
    const a = new GCounter('A');
    const b = new GCounter('B');
    a.increment(3); b.increment(5);
    a.merge(b);
    assert.equal(a.value, 8);
  });
  it('should be idempotent on merge', () => {
    const a = new GCounter('A');
    const b = new GCounter('B');
    a.increment(3); b.increment(2);
    a.merge(b); a.merge(b);
    assert.equal(a.value, 5);
  });
});

describe('PNCounter', () => {
  it('should increment and decrement', () => {
    const c = new PNCounter('A');
    c.increment(5); c.decrement(2);
    assert.equal(c.value, 3);
  });
  it('should merge', () => {
    const a = new PNCounter('A');
    const b = new PNCounter('B');
    a.increment(10); b.decrement(3);
    a.merge(b);
    assert.equal(a.value, 7);
  });
});

describe('LWWRegister', () => {
  it('should set and get', () => {
    const r = new LWWRegister('A');
    r.set('hello', 1);
    assert.equal(r.value, 'hello');
  });
  it('should keep latest write', () => {
    const r = new LWWRegister('A');
    r.set('old', 1);
    r.set('new', 2);
    assert.equal(r.value, 'new');
  });
  it('should merge (last writer wins)', () => {
    const a = new LWWRegister('A');
    const b = new LWWRegister('B');
    a.set('from-a', 10);
    b.set('from-b', 20);
    a.merge(b);
    assert.equal(a.value, 'from-b');
  });
  it('should not overwrite with older value', () => {
    const r = new LWWRegister('A');
    r.set('new', 100);
    r.set('old', 50);
    assert.equal(r.value, 'new');
  });
});

describe('ORSet', () => {
  it('should add and check', () => {
    const s = new ORSet('A');
    s.add('apple');
    assert.equal(s.has('apple'), true);
    assert.equal(s.size, 1);
  });
  it('should remove', () => {
    const s = new ORSet('A');
    s.add('apple');
    s.remove('apple');
    assert.equal(s.has('apple'), false);
  });
  it('should merge adds', () => {
    const a = new ORSet('A');
    const b = new ORSet('B');
    a.add('x'); b.add('y');
    a.merge(b);
    assert.equal(a.has('x'), true);
    assert.equal(a.has('y'), true);
  });
  it('should handle concurrent add+remove', () => {
    const a = new ORSet('A');
    const b = new ORSet('B');
    a.add('item');
    // B doesn't know about A's add, but adds same item
    b.add('item');
    // A removes it
    a.remove('item');
    // After merge, B's add should survive since it wasn't observed by A's remove
    a.merge(b);
    assert.equal(a.has('item'), true);
  });
});
