import type { StartupQuery } from './types';
import { querySchema } from './data/validation';
export function parseStartupParams(params:URLSearchParams):StartupQuery {
 const candidate={search:params.get('q')||undefined,verticals:params.get('vertical')?[params.get('vertical')!]:undefined,sourceIds:params.get('source')?[params.get('source')!]:undefined,sortBy:['name','vertical','stage','hqCity','employeeCountMax'].includes(params.get('sort')??'')?params.get('sort')!:'name',sortDirection:params.get('direction')||'asc',page:Math.max(1,Number(params.get('page'))||1),pageSize:25,lifeSciencesOnly:params.get('all')!=='1'};
 const result=querySchema.safeParse(candidate);return result.success?result.data:{page:1,pageSize:25};
}
