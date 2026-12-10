import { build } from 'esbuild';
await build({entryPoints:['node_modules/@supabase/supabase-js/dist/index.mjs'],bundle:true,format:'esm',platform:'browser',outfile:'assets/supabase.js',minify:true});
