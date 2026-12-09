import { mkdir, cp, copyFile } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await copyFile('favicon.svg', 'dist/favicon.svg');
await cp('src', 'dist/src', { recursive: true });
console.log('Build thành công: dist/ — website tĩnh, không có dependency bên ngoài.');
