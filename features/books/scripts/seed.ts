// Usage: node scripts/seed.ts <originals-dir> <store> [<stamps-from>]   (<store>: a store folder, or `r2` for the buckets)
// Fills <store> from the Book folders in <originals-dir>; unchanged Books keep their updatedAt from <stamps-from> (see `seed` in src/seed.ts).
import { seed } from '../src/node.ts';

const [originalsDir, storeDir, stampsFrom] = process.argv.slice(2);
if (!originalsDir || !storeDir) throw new Error('usage: seed.ts <originals-dir> <store-dir> [<stamps-from>]');
await seed(originalsDir, storeDir, stampsFrom);
