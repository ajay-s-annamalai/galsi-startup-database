import type { StartupQuery } from './types';
import { querySchema } from './data/validation';
export function parseStartupParams(params:URLSearchParams):StartupQuery {
 const candidate={search:params.get('q')||undefined,verticals:params.get('vertical')?[params.get('vertical')!]:undefined,priorityTiers:params.get('tier')?[params.get('tier')!]:undefined,outreachStatuses:params.get('status')?[params.get('status')!]:undefined,sourceIds:params.get('source')?[params.get('source')!]:undefined,sortBy:params.get('sort')||'priorityScore',sortDirection:params.get('direction')||'desc',page:Math.max(1,Number(params.get('page'))||1),pageSize:25,lifeSciencesOnly:params.get('all')!=='1'};
 const result=querySchema.safeParse(candidate);return result.success?result.data:{page:1,pageSize:25};
}
