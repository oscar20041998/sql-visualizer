globalThis.window = globalThis;

const { init, parse } = await import('@guanmingchiu/sqlparser-ts');
await init();
self.onmessage = ({ data }) => self.postMessage(parse(data.sql, 'oracle'));
