"""Run local-only Supabase commands, suppressing local credentials in tool output."""
from pathlib import Path
import os, re, subprocess, sys
root = Path(__file__).resolve().parent.parent
cli = root / 'web/node_modules/.bin/supabase'
action = sys.argv[1]
commands = {'start': ['start','--exclude','realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'], 'reset':['db','reset','--local','--yes'], 'test':['test','db'], 'lint':['db','lint','--local']}
if action not in commands: raise SystemExit('Use start, reset, test, or lint')
socket = Path.home() / '.colima/galsi/docker.sock'
env = dict(os.environ, DOCKER_HOST=f'unix://{socket}') if socket.exists() else os.environ.copy()
result = subprocess.run([str(cli),*commands[action]],cwd=root,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
output = re.sub(r'eyJ[A-Za-z0-9_.-]+', '[REDACTED]', result.stdout)
output = re.sub(r'sb_(?:secret|publishable)_[A-Za-z0-9_-]+', '[REDACTED]', output)
output = re.sub(r'(?im)^.*(?:service.role.key|secret.key|anon.key|jwt.secret|publishable.key|S3 Access|S3 Secret).*$','[local credential omitted]',output)
print(output[-18000:])
raise SystemExit(result.returncode)
