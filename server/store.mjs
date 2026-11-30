import fs from 'node:fs';
/** In-memory JSON tree with a Firebase-Realtime-Database-like ref API, change notifications and file persistence. */
export function createStore(file) {
  let data = {};
  if (file) try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* start empty */ }
  const listeners = new Set();
  let timer;
  const split = path => path.split('/').filter(Boolean);
  const read = keys => keys.reduce((value, key) => value?.[key], data) ?? null;
  const snapshot = (key, value) => ({
    key,
    val: () => structuredClone(value ?? null),
    forEach: fn => Object.entries(value ?? {}).forEach(([k, v]) => fn({ key: k, val: () => structuredClone(v) }))
  });
  function save() {
    if (!file) return;
    clearTimeout(timer);
    timer = setTimeout(() => fs.writeFile(file, JSON.stringify(data), () => {}), 200);
  }
  function write(keys, value) {
    if (!keys.length) data = value ?? {};
    else if (value === null || value === undefined) {
      const parent = read(keys.slice(0, -1));
      if (parent && typeof parent === 'object') delete parent[keys.at(-1)];
      for (let i = keys.length - 1; i > 0; i--) {   // prune empty ancestors, as Firebase does
        const node = read(keys.slice(0, i));
        if (node && typeof node === 'object' && !Object.keys(node).length) delete read(keys.slice(0, i - 1))[keys[i - 1]];
        else break;
      }
    } else {
      let parent = data;
      for (const key of keys.slice(0, -1)) {
        if (!parent[key] || typeof parent[key] !== 'object') parent[key] = {};
        parent = parent[key];
      }
      parent[keys.at(-1)] = structuredClone(value);
    }
  }
  const changed = path => { save(); listeners.forEach(fn => fn(path)); };
  function ref(path = '') {
    const keys = split(path);
    return {
      key: keys.at(-1) ?? null,
      get: async () => snapshot(keys.at(-1), read(keys)),
      set: async value => { write(keys, value); changed(path); },
      remove: async () => { write(keys, null); changed(path); },
      child: key => ref(`${path}/${key}`),
      update: async changes => {
        for (const [key, value] of Object.entries(changes)) write([...keys, ...split(key)], value);
        changed(path);
      },
      transaction: async fn => {
        const next = fn(structuredClone(read(keys)));
        if (next === undefined) return { committed: false, snapshot: snapshot(keys.at(-1), read(keys)) };
        write(keys, next);
        changed(path);
        return { committed: true, snapshot: snapshot(keys.at(-1), read(keys)) };
      }
    };
  }
  return { ref, read: path => structuredClone(read(split(path))), onChange: fn => (listeners.add(fn), () => listeners.delete(fn)), raw: () => data };
}
