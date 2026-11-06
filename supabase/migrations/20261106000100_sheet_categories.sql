-- Keep the selectable provider contracts aligned with the updated outreach sheet.
alter type public.outreach_status add value if not exists 'sent';
alter type public.outreach_status add value if not exists 'opened';
alter type public.outreach_status add value if not exists 'clicked';
alter type public.outreach_status add value if not exists 'bounced';

alter table public.startups drop constraint startups_vertical_check;
alter table public.startups add constraint startups_vertical_check check (
 vertical is null or vertical in ('Therapeutics','Med-Tech / Devices','Diagnostics','Digital Health','Research Tools & Platforms','Other Life Sciences','Digital Tech','Other (Environmental)')
);
alter table public.tools drop constraint tools_verticals_check;
alter table public.tools add constraint tools_verticals_check check (
 ideal_verticals <@ array['Therapeutics','Med-Tech / Devices','Diagnostics','Digital Health','Research Tools & Platforms','Other Life Sciences','Digital Tech','Other (Environmental)']::text[]
);

-- Backfill the new multiplier keys without replacing customized existing weights.
update public.scoring_settings
set settings = jsonb_set(settings, '{verticalMultipliers}',
 '{"Digital Tech":0,"Other (Environmental)":0}'::jsonb || (settings->'verticalMultipliers')),
 revision = revision + 1;
