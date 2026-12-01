import { createApp } from '../dist/app.js';
import { prisma } from '../dist/config/prisma.js';

const server = createApp().listen(0, '127.0.0.1', () => {
  process.send(server.address().port);
});

process.once('disconnect', () => {
  server.close(() => void prisma.$disconnect());
});
