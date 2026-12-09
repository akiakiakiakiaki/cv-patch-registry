#!/usr/bin/env node
// KIT-OWNED. MCP servers prepared but only active when needed (no context overhead when idle).
//   node scripts/mcp.mjs list              available templates + active servers
//   node scripts/mcp.mjs enable <name>     copy template mcp/<name>.json into .mcp.json
//   node scripts/mcp.mjs disable <name>    remove server from .mcp.json
// Never put secrets here: templates use ${VAR} placeholders, values come from the environment.
import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, '.mcp.json');
const tplDir = join(root, 'mcp');

const read = () => (existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : { mcpServers: {} });
const write = (cfg) => {
  if (Object.keys(cfg.mcpServers).length === 0) {
    if (existsSync(target)) unlinkSync(target);
    return;
  }
  writeFileSync(target, JSON.stringify(cfg, null, 2) + '\n');
};

const [cmd = 'list', name] = process.argv.slice(2);
const cfg = read();

if (cmd === 'list') {
  const tpls = readdirSync(tplDir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
  console.log('Templates: ' + tpls.join(', '));
  console.log('Active:    ' + (Object.keys(cfg.mcpServers).join(', ') || 'none'));
} else if (cmd === 'enable') {
  const tplFile = join(tplDir, `${name}.json`);
  if (!existsSync(tplFile)) { console.error(`No template mcp/${name}.json`); process.exit(1); }
  const tpl = JSON.parse(readFileSync(tplFile, 'utf8'));
  const { _notes, ...server } = tpl;
  cfg.mcpServers[name] = server;
  write(cfg);
  console.log(`'${name}' enabled. In Claude Code use /mcp to sign in and check the status.`);
  if (_notes) console.log('Notes: ' + _notes);
} else if (cmd === 'disable') {
  delete cfg.mcpServers[name];
  write(cfg);
  console.log(`'${name}' disabled.`);
} else {
  console.error('Commands: list | enable <name> | disable <name>');
  process.exit(1);
}
