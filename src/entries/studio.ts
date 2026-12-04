import { startPage } from '../account/boot';

await startPage('studio', () => import('../studio/main'));
