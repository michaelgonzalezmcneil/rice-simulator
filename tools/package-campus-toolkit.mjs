import { exportCampusToolkit } from './export-campus-toolkit.mjs';

console.log(await exportCampusToolkit(process.argv[2] ?? 'release'));
