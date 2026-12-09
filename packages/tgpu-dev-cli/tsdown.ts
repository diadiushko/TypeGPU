import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type UserConfig } from 'tsdown';

type Plugin = Exclude<NonNullable<UserConfig['plugins']>, readonly unknown[]>;

/**
 * Makes every file its own isolated module. Rolldown's `unbundle` mode still links
 * modules together: it flattens barrel files and turns `export * as ns` into a runtime
 * `__exportAll({...})` object, which consumers' bundlers can't tree-shake. Marking
 * relative imports as external keeps each import/export statement as written, so
 * the output is a 1:1 transpilation of `src/`, the same as `tsc` would emit.
 *
 * Rolldown also routes `require(...)` calls in ESM output through its own `__require`
 * shim (`output.polyfillRequire: false` doesn't turn that off when modules are preserved).
 * Metro relies on spotting `require` inside `try` to treat a dependency as optional,
 * so we hide `require` from rolldown and restore it in the output.
 */
export function isolateModules(): Plugin {
  const requireCall = /\brequire(\s*\()/g;
  const placeholder = '__tgpu_keep_require__';
  const placeholderCall = new RegExp(`${placeholder}(\\s*\\()`, 'g');

  return {
    name: 'tgpu:isolate-modules',
    resolveId(id, importer) {
      if (importer && id.startsWith('.')) {
        return { id: id.replace(/\.[cm]?tsx?$/, '.js'), external: true };
      }
      return null;
    },
    transform: {
      filter: { code: requireCall },
      handler(code, id) {
        if (code.includes(placeholder)) {
          throw new Error(`${id} contains the reserved identifier '${placeholder}'`);
        }
        return code.replace(requireCall, `${placeholder}$1`);
      },
    },
    renderChunk(code) {
      return code.includes(placeholder) ? code.replace(placeholderCall, 'require$1') : null;
    },
  };
}

/**
 * Inlines `import { version } from '<...>package.json'`, so that we don't ship JSON imports.
 * Throws if any other JSON import is left in the output.
 */
export function inlinePackageVersion(version: string): Plugin {
  const versionImport =
    /import\s*\{\s*version\s*\}\s*from\s*['"][^'"]*package\.json['"](\s*with\s*\{[^}]*\})?;?/g;
  const jsonImport = /from\s*['"][^'"]*\.json['"]/;

  return {
    name: 'tgpu:inline-package-version',
    transform: {
      filter: { code: '.json' },
      handler(code, id) {
        const replaced = code.replace(versionImport, `const version = ${JSON.stringify(version)};`);
        if (jsonImport.test(replaced)) {
          throw new Error(`Not all JSON imports have been inlined in ${id}`);
        }
        return replaced === code ? null : replaced;
      },
    },
  };
}

export interface IsolatedConfigOptions extends UserConfig {
  /**
   * Package root, used to locate `package.json` and as tsdown's `cwd`.
   * Pass `import.meta.dirname` from the package's `tsdown.config.ts`.
   */
  root: string;
}

/**
 * The shared build config for TypeGPU packages. Each file in `src/` is transpiled on its
 * own into `dist/`, keeping the source structure 1:1 (no bundling, no tree-shaking).
 *
 * To pass files through `unplugin-typegpu`, add it to `plugins`, with `include` set to
 * the files that should be transformed.
 */
export function defineIsolatedConfig(options: IsolatedConfigOptions): UserConfig {
  const { root, plugins, ...rest } = options;
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    version: string;
  };

  return defineConfig({
    cwd: root,
    entry: ['src/**/*.{ts,tsx,js}', '!src/**/*.d.ts', '!src/**/*.test.{ts,tsx}'],
    outDir: 'dist',
    format: 'esm',
    platform: 'neutral',
    target: false,
    unbundle: true,
    dts: true,
    sourcemap: false,
    clean: true,
    logLevel: 'warn',
    ...rest,
    plugins: [isolateModules(), inlinePackageVersion(version), plugins],
  });
}
