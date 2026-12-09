import { defineIsolatedConfig } from '@typegpu/tgpu-dev-cli/tsdown';
import typegpu from 'unplugin-typegpu/rolldown';

export default defineIsolatedConfig({
  root: import.meta.dirname,
  plugins: [typegpu({ include: [/\.ts$/], exclude: [/\.d\.ts$/] })],
});
