import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { defineConfig, type UserConfig } from 'tsdown';
import typegpu from 'unplugin-typegpu/rolldown';
import pkg from './package.json' with { type: 'json' };

type Plugin = NonNullable<UserConfig['plugins']>;

/**
 * Source files that get passed through `unplugin-typegpu` before being shipped,
 * so that 'use gpu' functions carry their embedded metadata in the published package.
 * Paths are relative to the package root. Leave empty to skip the plugin entirely
 * (an empty `include` would make the plugin match every file).
 */
const typegpuPluginInclude: string[] = [];

/**
 * Makes every file its own isolated module. Rolldown's `unbundle` mode still links
 * modules together: it flattens barrel files and turns `export * as ns` into a runtime
 * `__exportAll({...})` object, which consumers' bundlers can't tree-shake. Marking
 * relative imports as external keeps each import/export statement as written, so
 * the output is a 1:1 transpilation of `src/`, same as `tsc`.
 */
const isolateModules: Plugin = {
  name: 'typegpu:isolate-modules',
  resolveId(id, importer) {
    if (importer && id.startsWith('.')) {
      return { id: id.replace(/\.ts$/, '.js'), external: true };
    }
    return null;
  },
};

/**
 * Inlines `import { version } from 'typegpu/package.json'`, so that we don't ship a JSON import.
 */
const inlineVersion: Plugin = {
  name: 'typegpu:inline-version',
  transform: {
    filter: { code: 'typegpu/package.json' },
    handler(code) {
      const versionImport = /import\s*\{\s*version\s*\}\s*from\s*['"]typegpu\/package\.json['"];?/g;
      const replaced = code.replace(
        versionImport,
        `const version = ${JSON.stringify(pkg.version)};`,
      );
      if (/from\s*['"]\S*\.json['"]/.test(replaced)) {
        throw new Error('Not all JSON imports have been inlined');
      }
      return replaced;
    },
  },
};

const agentsMd = `# typegpu ${pkg.version}

This is the installed copy of TypeGPU. Prefer it over anything you remember about TypeGPU.

- Start with ./skills/typegpu/SKILL.md. It routes to ./skills/typegpu/references/.
- The exact API is in ./index.d.ts and the .d.ts files next to it. Most public functions
  have TSDoc with @example blocks.
- Docs: https://docs.swmansion.com/TypeGPU/
`;

async function finalizeDist() {
  await writeFile('dist/bin.mjs', await readFile('bin.mjs'));
  await cp('skills', 'dist/skills', { recursive: true });

  const skillPath = 'dist/skills/typegpu/SKILL.md';
  const skill = await readFile(skillPath, 'utf8');
  const stampedSkill = skill
    .replace(
      '\n  library: typegpu\n',
      `\n  library: typegpu\n  library_version: '${pkg.version}'\n`,
    )
    .replace(
      /^This skill targets TypeGPU `[^`]+`\./m,
      `This copy of the skill ships with TypeGPU \`${pkg.version}\` and matches its API.`,
    );
  if (!stampedSkill.includes('library_version') || !stampedSkill.includes('ships with TypeGPU')) {
    throw new Error(`Could not stamp the version into ${skillPath}`);
  }
  await writeFile(skillPath, stampedSkill);

  await writeFile('dist/AGENTS.md', agentsMd);
  await writeFile('dist/CLAUDE.md', agentsMd);

  // Overriding the generated declaration file with a custom one, that
  // better complies with older TypeScript versions
  await rm('dist/index.d.ts', { force: true });
  await writeFile('dist/index.d.ts', await readFile('src/index.d.ts'));
}

export default defineConfig({
  entry: ['src/**/*.{ts,js}', '!src/**/*.d.ts'],
  outDir: 'dist',
  format: 'esm',
  platform: 'neutral',
  target: false,
  unbundle: true,
  dts: true,
  sourcemap: false,
  clean: true,
  plugins: [
    isolateModules,
    inlineVersion,
    typegpuPluginInclude.length > 0 &&
      typegpu({ include: typegpuPluginInclude, exclude: [/\.d\.ts$/] }),
  ],
  hooks: {
    'build:done': finalizeDist,
  },
});
