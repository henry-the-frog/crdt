// crdt.js — Conflict-free Replicated Data Types

// G-Counter: grow-only counter
export class GCounter {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this.counts = {};
    this.counts[nodeId] = 0;
  }
  increment(n = 1) { this.counts[this.nodeId] = (this.counts[this.nodeId] || 0) + n; }
  get value() { return Object.values(this.counts).reduce((s, v) => s + v, 0); }
  merge(other) {
    for (const [key, val] of Object.entries(other.counts)) {
      this.counts[key] = Math.max(this.counts[key] || 0, val);
    }
  }
  toJSON() { return { type: 'GCounter', nodeId: this.nodeId, counts: { ...this.counts } }; }
}

// PN-Counter: positive-negative counter
export class PNCounter {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this.positive = new GCounter(nodeId);
    this.negative = new GCounter(nodeId);
  }
  increment(n = 1) { this.positive.increment(n); }
  decrement(n = 1) { this.negative.increment(n); }
  get value() { return this.positive.value - this.negative.value; }
  merge(other) {
    this.positive.merge(other.positive);
    this.negative.merge(other.negative);
  }
}

// LWW-Register: Last-Writer-Wins Register
export class LWWRegister {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this._value = null;
    this._timestamp = 0;
  }
  set(value, timestamp = Date.now()) {
    if (timestamp >= this._timestamp) {
      this._value = value;
      this._timestamp = timestamp;
    }
  }
  get value() { return this._value; }
  get timestamp() { return this._timestamp; }
  merge(other) {
    if (other._timestamp > this._timestamp) {
      this._value = other._value;
      this._timestamp = other._timestamp;
    }
  }
}

// OR-Set: Observed-Remove Set
export class ORSet {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this._elements = new Map(); // value → Set<tag>
    this._tombstones = new Set(); // removed tags
    this._tagCounter = 0;
  }
  add(value) {
    const tag = `${this.nodeId}:${++this._tagCounter}`;
    if (!this._elements.has(value)) this._elements.set(value, new Set());
    this._elements.get(value).add(tag);
    return tag;
  }
  remove(value) {
    const tags = this._elements.get(value);
    if (tags) {
      for (const tag of tags) this._tombstones.add(tag);
      this._elements.delete(value);
    }
  }
  has(value) { return this._elements.has(value) && this._elements.get(value).size > 0; }
  get values() {
    const result = [];
    for (const [val, tags] of this._elements) {
      const alive = [...tags].filter(t => !this._tombstones.has(t));
      if (alive.length > 0) result.push(val);
    }
    return result;
  }
  get size() { return this.values.length; }
  merge(other) {
    // Add all tags from other
    for (const [val, tags] of other._elements) {
      if (!this._elements.has(val)) this._elements.set(val, new Set());
      for (const tag of tags) {
        if (!this._tombstones.has(tag)) this._elements.get(val).add(tag);
      }
    }
    // Merge tombstones
    for (const tag of other._tombstones) this._tombstones.add(tag);
    // Clean up elements with only tombstoned tags
    for (const [val, tags] of this._elements) {
      for (const tag of tags) { if (this._tombstones.has(tag)) tags.delete(tag); }
      if (tags.size === 0) this._elements.delete(val);
    }
  }
}
