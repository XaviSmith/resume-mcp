#!/usr/bin/env node
// npm entry point: `npx @your-npm-scope/resume-mcp` runs the server over stdio.
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.js';
import { VERSION } from './version.js';

const handle = serveStdio(createServer);

// stdout carries JSON-RPC, so anything for humans goes to stderr.
console.error(`resume-mcp ${VERSION} is running on stdio`);

const shutdown = () => {
  void handle.close();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
