'use strict';

const dataPath = new URLSearchParams(location.search).get('data');
const pageSize = 40;
const recentBlocks = new Map();
let archive;
let currentSearch;

async function load(path) {
  const response = await fetch(`${dataPath}/${path}`);
  if (!response.ok || !response.body) throw new Error('Das Datenarchiv konnte nicht geladen werden.');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function getArchive() {
  archive ??= load('catalog.json.gz').then(({ columns, catalog, blockSize }) => ({
    columns, catalog, blockSize, positions: new Map(catalog.map((row, i) => [row[0], i]))
  })).catch(error => {
    archive = null;
    throw error;
  });
  return archive;
}

function getBlock(index) {
  const existing = recentBlocks.get(index);
  if (existing) recentBlocks.delete(index);
  const block = existing ?? load(`records/${index}.json.gz`).catch(error => {
    recentBlocks.delete(index);
    throw error;
  });
  recentBlocks.set(index, block);
  if (recentBlocks.size > 12) recentBlocks.delete(recentBlocks.keys().next().value);
  return block;
}

function normalized(value) {
  return value.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function tokenMatchers(value) {
  const tokens = normalized(value.slice(0, 300)).match(/[\p{L}\p{N}]+/gu) ?? [];
  return tokens.slice(0, 20).map(token => new RegExp(`(?:^|[^\\p{L}\\p{N}])${token}`, 'u'));
}

async function matchingPositions(params, { columns, catalog, blockSize }, signal) {
  const matchers = tokenMatchers(params.get('q') ?? '');
  const filters = ['id', 'kind', 'version', 'district', 'postcode', 'practice', 'lane'].flatMap(column => {
    const value = params.get(column);
    return value ? [[columns.indexOf(column), value]] : [];
  });
  const groups = new Map();
  const positions = [];
  catalog.forEach((row, index) => {
    if (!filters.every(([column, value]) => row[column] === value)) return;
    if (!matchers.length) {
      positions.push(index);
      return;
    }
    const blockIndex = Math.floor(index / blockSize);
    const group = groups.get(blockIndex) ?? [];
    group.push(index);
    groups.set(blockIndex, group);
  });
  if (!matchers.length) return positions;

  const queue = groups.entries();
  await Promise.all(Array.from({ length: Math.min(groups.size, 8) }, async () => {
    for (const [index, group] of queue) {
      signal.throwIfAborted();
      const block = await getBlock(index);
      signal.throwIfAborted();
      for (const position of group) {
        const text = normalized(Object.values(block[position % blockSize]).join('\n'));
        if (matchers.every(matcher => matcher.test(text))) positions.push(position);
      }
    }
  }));
  return positions.sort((a, b) => a - b);
}

async function dispatch(operation, params) {
  const data = await getArchive();
  if (operation === 'record') {
    const position = data.positions.get(params.get('id'));
    if (position === undefined) throw new Error('Datensatz nicht gefunden.');
    const block = await getBlock(Math.floor(position / data.blockSize));
    return block[position % data.blockSize];
  }

  const pageNumber = parseInt(params.get('page'), 10) || 1;
  params.delete('page');
  params.sort();
  const key = params.toString();
  if (currentSearch?.key !== key) {
    currentSearch?.controller.abort();
    const controller = new AbortController();
    const pending = { key, controller };
    currentSearch = pending;
    pending.positions = matchingPositions(params, data, controller.signal).catch(error => {
      if (currentSearch === pending) currentSearch = null;
      throw error;
    });
  }
  const positions = await currentSearch.positions;
  const count = positions.length;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const page = Math.min(pages, Math.max(1, pageNumber));
  const items = positions.slice((page - 1) * pageSize, page * pageSize).map(index =>
    Object.fromEntries(data.columns.map((column, i) => [column, data.catalog[index][i]])));
  return { count, pages, page, items };
}

self.addEventListener('message', async ({ data: { id, operation, query } }) => {
  try {
    const result = await dispatch(operation, new URLSearchParams(query));
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error.name === 'AbortError' ? 'Suche ersetzt.' : error.message });
  }
});
