'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

/**
 * Хранилище коллекции в JSON-файле.
 * - данные читаются при старте и держатся в памяти;
 * - каждая запись сохраняется атомарно: во временный файл, затем rename;
 * - записи выстраиваются в очередь (promise chain), чтобы параллельные
 *   запросы не перезаписали файл друг другу.
 */
class JsonStore {
  constructor(file) {
    this.file = file;
    this.items = [];
    this.queue = Promise.resolve();
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) throw new Error('ожидается массив');
      this.items = data;
    } catch (e) {
      if (e.code === 'ENOENT') {
        this.items = [];
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        fs.writeFileSync(this.file, '[]\n');
      } else {
        throw new Error(`Не удалось прочитать ${path.basename(this.file)}: ${e.message}`);
      }
    }
  }

  all() { return this.items; }
  findById(id) { return this.items.find((x) => x.id === Number(id)); }
  find(pred) { return this.items.find(pred); }
  filter(pred) { return this.items.filter(pred); }
  nextId() { return this.items.reduce((m, x) => Math.max(m, x.id), 0) + 1; }

  async insert(item) {
    const created = { id: this.nextId(), ...item };
    this.items.push(created);
    await this.save();
    return created;
  }

  async replace(id, item) {
    const i = this.items.findIndex((x) => x.id === Number(id));
    if (i < 0) return null;
    this.items[i] = { ...item, id: Number(id) };
    await this.save();
    return this.items[i];
  }

  async update(id, patch) {
    const item = this.findById(id);
    if (!item) return null;
    Object.assign(item, patch, { id: item.id });
    await this.save();
    return item;
  }

  async remove(id) {
    const i = this.items.findIndex((x) => x.id === Number(id));
    if (i < 0) return null;
    const [removed] = this.items.splice(i, 1);
    await this.save();
    return removed;
  }

  save() {
    const snapshot = JSON.stringify(this.items, null, 2) + '\n';
    const tmp = `${this.file}.${process.pid}.tmp`;
    this.queue = this.queue
      .catch(() => {})
      .then(async () => {
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, this.file);
      });
    return this.queue;
  }
}

module.exports = { JsonStore };
