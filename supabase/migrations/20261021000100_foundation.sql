-- GALSI backend foundation. All API access is service-role only.
create type public.startup_stage as enum ('pre_seed','seed','seed_extension','series_a','series_b_plus','grant_funded','unknown');
create type public.priority_tier as enum ('high','medium','low');
create type public.outreach_status as enum ('not_contacted','contacted','replied','meeting','beta_user','declined','do_not_contact');
create type public.run_status as enum ('queued','running','succeeded','failed');
create table public.sources (
 id uuid primary key default gen_random_uuid(), name text not null, university text not null, url text not null,
 adapter_key text unique not null, kind text not null check (kind in ('accelerator','incubator','tech_transfer','venture_fund')),
 last_run_at timestamptz, last_status public.run_status, last_count integer not null default 0 check(last_count>=0),
 is_manual_seed boolean not null default false, notes text not null default '', errors jsonb not null default '[]'
);
create table public.startups (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), website text, domain text unique, logo_url text,
 description_short text not null default '', description_long text not null default '', hq_city text, hq_state text, hq_country text,
 lat double precision check(lat between -90 and 90), lng double precision check(lng between -180 and 180), vertical text, sub_horizontal text,
 stage public.startup_stage not null default 'unknown', last_funding_date date,
 employee_count_min integer check(employee_count_min>=0), employee_count_max integer check(employee_count_max>=0),
 is_life_sciences boolean not null default true, life_sciences_confidence numeric not null default 0 check(life_sciences_confidence between 0 and 1),
 priority_score numeric not null default 0 check(priority_score between 0 and 100), priority_tier public.priority_tier not null default 'low',
 outreach_status public.outreach_status not null default 'not_contacted', notes text not null default '', locked_fields text[] not null default '{}',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_scraped_at timestamptz,
 search_vector tsvector generated always as (to_tsvector('english', coalesce(name,'') || ' ' || coalesce(description_short,'') || ' ' || coalesce(description_long,''))) stored,
 check(employee_count_min is null or employee_count_max is null or employee_count_min<=employee_count_max),
 check(domain is null or (domain=lower(domain) and domain !~ '[/[:space:]]'))
);
create index startups_search_idx on public.startups using gin(search_vector);
create index startups_priority_idx on public.startups(priority_score desc, id);
create table public.startup_sources (
 startup_id uuid not null references public.startups on delete cascade, source_id uuid not null references public.sources on delete cascade,
 source_profile_url text not null, cohort_or_year text, raw_tags text[] not null default '{}',
 first_seen_at timestamptz not null default now(), last_seen_at timestamptz not null default now(), primary key(startup_id, source_id)
);
create index startup_sources_source_idx on public.startup_sources(source_id,startup_id);
create table public.contacts (
 id uuid primary key default gen_random_uuid(), startup_id uuid not null references public.startups on delete cascade,
 name text not null, title text, email text, phone text, linkedin_url text, source_url text not null, is_founder boolean not null default false
);
create index contacts_startup_idx on public.contacts(startup_id);
create table public.tools (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), description text not null,
 audience text not null check(audience in ('startup','venture_builder','pharma_medtech','tech_transfer')),
 ideal_stages public.startup_stage[] not null default '{}', ideal_verticals text[] not null default '{}', keywords text[] not null default '{}', active boolean not null default true
);
create table public.startup_tool_matches (
 startup_id uuid not null references public.startups on delete cascade, tool_id uuid not null references public.tools on delete cascade,
 rule_score numeric not null check(rule_score between 0 and 100), llm_score numeric not null check(llm_score between 0 and 100),
 score numeric not null check(score between 0 and 100), reason text not null, model text, matched_at timestamptz not null default now(), primary key(startup_id, tool_id)
);
create index matches_tool_idx on public.startup_tool_matches(tool_id);
create table public.scoring_settings (
 id boolean primary key default true check(id), settings jsonb not null, revision bigint not null default 0
);
create table public.pipeline_runs (
 id uuid primary key default gen_random_uuid(), mode text not null check(mode in ('all','sources','rematch')), status public.run_status not null default 'queued',
 source_ids uuid[] not null default '{}', triggered_at timestamptz not null default now(), finished_at timestamptz,
 per_source_counts jsonb not null default '{}', errors jsonb not null default '[]', external_url text, github_run_id bigint,
 input_tokens bigint not null default 0, output_tokens bigint not null default 0, cost_usd numeric not null default 0, summary text not null default ''
);
create index pipeline_runs_date_idx on public.pipeline_runs(triggered_at desc,id);
create table public.raw_pages (
 url text primary key, fetched_at timestamptz not null default now(), content_hash text not null, html text, storage_path text,
 check(html is not null or storage_path is not null)
);
-- Every scoring input mutation serializes through this row. A snapshot/commit pair
-- uses revision compare-and-swap; a concurrent ingestion/edit cannot leave stale scores.
create function public.galsi_bump_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin update public.scoring_settings set revision=revision+1 where id; return null; end $$;
create trigger startups_revision after insert or update or delete on public.startups for each statement execute function public.galsi_bump_revision();
create trigger contacts_revision after insert or update or delete on public.contacts for each statement execute function public.galsi_bump_revision();
create trigger startup_tool_matches_revision after insert or update or delete on public.startup_tool_matches for each statement execute function public.galsi_bump_revision();
create trigger tools_revision after insert or update or delete on public.tools for each statement execute function public.galsi_bump_revision();

create function public.galsi_detail(s public.startups) returns jsonb language sql stable security invoker set search_path='' as $$
 select (to_jsonb(s)-'search_vector') || jsonb_build_object(
 'sources', coalesce((select jsonb_agg((to_jsonb(l)-'startup_id') || jsonb_build_object('source_name',src.name) order by src.name,src.id) from public.startup_sources l join public.sources src on src.id=l.source_id where l.startup_id=s.id),'[]'),
 'contacts', coalesce((select jsonb_agg(to_jsonb(c)-'startup_id' order by c.is_founder desc,c.id) from public.contacts c where c.startup_id=s.id),'[]'),
 'matches', coalesce((select jsonb_agg(jsonb_build_object('tool_id',t.id,'tool_name',t.name,'score',m.score,'reason',m.reason,'matched_at',m.matched_at) order by m.score desc,t.id) from public.startup_tool_matches m join public.tools t on t.id=m.tool_id where m.startup_id=s.id and t.active and t.audience='startup'),'[]')
 );
$$;
create function public.galsi_get_startup(p_id text) returns jsonb language sql stable security invoker set search_path='' as $$
 select public.galsi_detail(s) from public.startups s where s.id::text=p_id;
$$;
create function public.galsi_list_startups(q jsonb, all_rows boolean default false) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare col text; dir text; p integer; n integer; result jsonb;
begin
 col := case coalesce(q->>'sortBy','priorityScore') when 'name' then 'lower(s.name)' when 'vertical' then 'lower(s.vertical)' when 'stage' then 's.stage::text' when 'hqCity' then 'lower(s.hq_city)' when 'employeeCountMax' then 's.employee_count_max' when 'priorityScore' then 's.priority_score' when 'outreachStatus' then 's.outreach_status::text' when 'updatedAt' then 's.updated_at' else null end;
 if col is null then raise exception 'Invalid sort key'; end if;
 dir := case coalesce(q->>'sortDirection','desc') when 'asc' then 'asc' when 'desc' then 'desc' else null end;
 if dir is null then raise exception 'Invalid sort direction'; end if;
 p:=greatest(1,coalesce((q->>'page')::integer,1)); n:=least(100,greatest(1,coalesce((q->>'pageSize')::integer,25)));
 execute format($query$
 with filtered as materialized (
 select s.* from public.startups s where
 (not coalesce(($1->>'lifeSciencesOnly')::boolean,true) or s.is_life_sciences)
 and (coalesce(trim($1->>'search'),'')='' or position(lower(trim($1->>'search')) in lower(s.name || ' ' || s.description_short || ' ' || s.description_long))>0)
 and (coalesce(jsonb_array_length($1->'verticals'),0)=0 or ($1->'verticals') ? s.vertical)
 and (coalesce(jsonb_array_length($1->'subHorizontals'),0)=0 or ($1->'subHorizontals') ? s.sub_horizontal)
 and (coalesce(jsonb_array_length($1->'stages'),0)=0 or ($1->'stages') ? s.stage::text)
 and (coalesce(jsonb_array_length($1->'priorityTiers'),0)=0 or ($1->'priorityTiers') ? s.priority_tier::text)
 and (coalesce(jsonb_array_length($1->'states'),0)=0 or ($1->'states') ? s.hq_state)
 and (coalesce(jsonb_array_length($1->'countries'),0)=0 or ($1->'countries') ? s.hq_country)
 and (coalesce(jsonb_array_length($1->'outreachStatuses'),0)=0 or ($1->'outreachStatuses') ? s.outreach_status::text)
 and (coalesce(jsonb_array_length($1->'sourceIds'),0)=0 or exists(select 1 from public.startup_sources l where l.startup_id=s.id and ($1->'sourceIds') ? l.source_id::text))
 ), selected as (select s.* from filtered s order by %s %s nulls last,s.id asc limit $2 offset $3)
 select jsonb_build_object('items',coalesce((select jsonb_agg(public.galsi_detail(s) order by %s %s nulls last,s.id asc) from selected s),'[]'), 'total',(select count(*) from filtered),'page',$4,'pageSize',$5,'totalPages',ceil((select count(*) from filtered)::numeric/$5))
 $query$,col,dir,col,dir) into result using q,case when all_rows then null else n end,case when all_rows then 0::bigint else (p::bigint-1)*n end,p,n;
 return result;
end $$;
create function public.galsi_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('revision',st.revision,'settings',st.settings,'startups',coalesce((select jsonb_agg(public.galsi_detail(s) order by s.id) from public.startups s),'[]')) from public.scoring_settings st where st.id;
$$;
-- Scores are calculated by lib/scoring.ts, never reimplemented in SQL.
create function public.galsi_commit(p_revision bigint, p_operation text, p_payload jsonb, p_scores jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
declare current_revision bigint; r public.startups; patch jsonb; allowed text[] := array['name','website','domain','logo_url','description_short','description_long','hq_city','hq_state','hq_country','lat','lng','vertical','sub_horizontal','stage','last_funding_date','employee_count_min','employee_count_max','is_life_sciences','outreach_status','notes'];
begin
 select revision into current_revision from public.scoring_settings where id for update;
 if current_revision is distinct from p_revision then return false; end if;
 if p_operation='settings' then
  update public.scoring_settings set settings=p_payload,revision=revision+1 where id;
 elsif p_operation in ('startup','unlock') then
  select * into r from public.startups where id::text=p_payload->>'id' for update;
  if not found then raise exception 'Startup not found'; end if;
  if p_operation='unlock' then
   update public.startups set locked_fields=array_remove(locked_fields,p_payload->>'field'),updated_at=clock_timestamp() where id=r.id;
  else
   patch:=p_payload->'patch';
   if exists(select 1 from jsonb_object_keys(patch) k where not(k=any(allowed))) then raise exception 'Invalid startup patch'; end if;
   r:=jsonb_populate_record(r,patch);
   update public.startups set name=r.name,website=r.website,domain=r.domain,logo_url=r.logo_url,description_short=r.description_short,description_long=r.description_long,hq_city=r.hq_city,hq_state=r.hq_state,hq_country=r.hq_country,lat=r.lat,lng=r.lng,vertical=r.vertical,sub_horizontal=r.sub_horizontal,stage=r.stage,last_funding_date=r.last_funding_date,employee_count_min=r.employee_count_min,employee_count_max=r.employee_count_max,is_life_sciences=r.is_life_sciences,outreach_status=r.outreach_status,notes=r.notes,
   locked_fields=array(select distinct x from unnest(r.locked_fields || array(select jsonb_array_elements_text(p_payload->'locks'))) x order by x),updated_at=clock_timestamp() where id=r.id;
  end if;
 elsif p_operation='rescore' then null;
 else raise exception 'Unknown commit operation'; end if;
 update public.startups s set priority_score=(v->>'priorityScore')::numeric,priority_tier=(v->>'priorityTier')::public.priority_tier,updated_at=clock_timestamp()
 from jsonb_array_elements(p_scores) v where s.id::text=v->>'id';
 return true;
end $$;
-- Ingestion is required to use this RPC instead of overwriting full rows.
-- Incoming SQL keys are checked against the camelCase locks in the shared contract.
create function public.galsi_ingest_startup(p_id uuid, p_patch jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.startups; filtered jsonb; k text; camel text;
begin
 perform 1 from public.scoring_settings where id for update;
 select * into r from public.startups where id=p_id for update;
 if not found then insert into public.startups(id,name) values(p_id,coalesce(p_patch->>'name','Unnamed startup')) returning * into r; end if;
 filtered:='{}';
 for k in select jsonb_object_keys(p_patch) loop
  if k not in ('name','website','domain','logo_url','description_short','description_long','hq_city','hq_state','hq_country','lat','lng','vertical','sub_horizontal','stage','last_funding_date','employee_count_min','employee_count_max','is_life_sciences','life_sciences_confidence','last_scraped_at') then raise exception 'Invalid ingestion field: %',k; end if;
  select string_agg(case when ord=1 then part else initcap(part) end,'' order by ord) into camel from unnest(string_to_array(k,'_')) with ordinality a(part,ord);
  if not(camel=any(r.locked_fields)) then filtered:=filtered || jsonb_build_object(k,p_patch->k); end if;
 end loop;
 r:=jsonb_populate_record(r,filtered);
 update public.startups set name=r.name,website=r.website,domain=r.domain,logo_url=r.logo_url,description_short=r.description_short,description_long=r.description_long,hq_city=r.hq_city,hq_state=r.hq_state,hq_country=r.hq_country,lat=r.lat,lng=r.lng,vertical=r.vertical,sub_horizontal=r.sub_horizontal,stage=r.stage,last_funding_date=r.last_funding_date,employee_count_min=r.employee_count_min,employee_count_max=r.employee_count_max,is_life_sciences=r.is_life_sciences,life_sciences_confidence=r.life_sciences_confidence,last_scraped_at=r.last_scraped_at,updated_at=clock_timestamp() where id=p_id;
 return p_id;
end $$;
alter table public.sources enable row level security;
revoke all on public.sources from public,anon,authenticated;
grant all on public.sources to service_role;
alter table public.startups enable row level security;
revoke all on public.startups from public,anon,authenticated;
grant all on public.startups to service_role;
alter table public.startup_sources enable row level security;
revoke all on public.startup_sources from public,anon,authenticated;
grant all on public.startup_sources to service_role;
alter table public.contacts enable row level security;
revoke all on public.contacts from public,anon,authenticated;
grant all on public.contacts to service_role;
alter table public.tools enable row level security;
revoke all on public.tools from public,anon,authenticated;
grant all on public.tools to service_role;
alter table public.startup_tool_matches enable row level security;
revoke all on public.startup_tool_matches from public,anon,authenticated;
grant all on public.startup_tool_matches to service_role;
alter table public.scoring_settings enable row level security;
revoke all on public.scoring_settings from public,anon,authenticated;
grant all on public.scoring_settings to service_role;
alter table public.pipeline_runs enable row level security;
revoke all on public.pipeline_runs from public,anon,authenticated;
grant all on public.pipeline_runs to service_role;
alter table public.raw_pages enable row level security;
revoke all on public.raw_pages from public,anon,authenticated;
grant all on public.raw_pages to service_role;
revoke all on function public.galsi_bump_revision() from public,anon,authenticated;
grant execute on function public.galsi_bump_revision() to service_role;
revoke all on function public.galsi_detail(public.startups) from public,anon,authenticated;
grant execute on function public.galsi_detail(public.startups) to service_role;
revoke all on function public.galsi_get_startup(text) from public,anon,authenticated;
grant execute on function public.galsi_get_startup(text) to service_role;
revoke all on function public.galsi_list_startups(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.galsi_list_startups(jsonb,boolean) to service_role;
revoke all on function public.galsi_snapshot() from public,anon,authenticated;
grant execute on function public.galsi_snapshot() to service_role;
revoke all on function public.galsi_commit(bigint,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.galsi_commit(bigint,text,jsonb,jsonb) to service_role;
revoke all on function public.galsi_ingest_startup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.galsi_ingest_startup(uuid,jsonb) to service_role;
