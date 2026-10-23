import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const cwd=fileURLToPath(new URL('./',import.meta.url));
const env={...process.env};
const socket=join(homedir(),'.colima/galsi/docker.sock');
if(existsSync(socket))env.DOCKER_HOST=`unix://${socket}`;
const status=spawnSync(fileURLToPath(new URL('./node_modules/.bin/supabase',import.meta.url)),['status','--workdir',root,'-o','json'],{env,encoding:'utf8'});
if(status.status!==0)throw new Error('Start the local Supabase stack before testing. No remote database is used.');
let values;
try{values=JSON.parse(status.stdout);}catch{throw new Error('Could not read local Supabase configuration');}
const url=values.API_URL;
if(!url||!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw new Error('Refusing non-local integration tests');
Object.assign(env,{RUN_SUPABASE_TESTS:'1',NEXT_PUBLIC_SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:values.SERVICE_ROLE_KEY,SUPABASE_ANON_KEY:values.ANON_KEY});
// Keys are kept in child-process environment only; never printed or written to files.
const result=spawnSync(fileURLToPath(new URL('./node_modules/.bin/vitest',import.meta.url)),['run','lib/data/supabase/provider.integration.test.ts'],{cwd,env,stdio:'inherit'});
process.exit(result.status??1);
