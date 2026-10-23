import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd());
const { getDataProvider }=await import('./lib/data');
if(process.env.DATA_PROVIDER!=='sheets')throw new Error('Set DATA_PROVIDER=sheets before running this check');
const provider=getDataProvider();
const page=await provider.listStartups({lifeSciencesOnly:false});
const filters=await provider.getFilterOptions();
console.log(JSON.stringify({provider:'sheets',startupCount:page.total,lifeSciencesCount:(await provider.listStartups({})).total,sourceCount:filters.sources.length,toolCount:(await provider.listTools()).length,writeCredentialsConfigured:Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL&&process.env.GOOGLE_PRIVATE_KEY)},null,2));
