// Additive, unpaused draft for import into a NEW GTM workspace. Review existing tags before publishing.
import { readFileSync, writeFileSync } from 'node:fs';
const events = [...readFileSync('packages/analytics/src/events.ts', 'utf8').split('] as const;')[0].matchAll(/"([a-z0-9_]+)"/g)].map(m => m[1]);
const params = ['page_location','page_path','page_title','page_category','page_section','module_name','page_referrer','auth_state',
  'feature_name','experiment_name','simulation_type','scenario_name','component_name','subsystem_name','model_name','interaction_type','completion_status','error_code','file_type','cta_id','section_name','duration_seconds','percent_scrolled','link_url',
  'platform_name','access_status','authentication_provider'];
const p = (key, value, type='TEMPLATE') => ({ type, key, value });
const table = (key, values) => ({ type:'LIST', key, list: Object.entries(values).map(([k,v]) => ({ type:'MAP', map:[p('parameter',k),p('parameterValue',String(v), typeof v === 'boolean' ? 'BOOLEAN' : 'TEMPLATE')] })) });
const dlv = (name, key, version='1') => ({ name:`CT - ${name}`, type:'v', parameter:[p('name',key),p('dataLayerVersion',version,'INTEGER')] });
const variable = [dlv('Event name','ct_event_name'), dlv('Consent','ct_consent'), dlv('Params','ct_params'),dlv('User ID','ct_user_id'),
  ...params.map(key => dlv(key, `ct_params.${key}`, '2'))];
variable.forEach((v,i) => v.variableId=String(1000+i));
const eq=(a,b)=>({type:'EQUALS',parameter:[p('arg0',a),p('arg1',b)]});
// Both CubeTwin hosts are one platform (one container, one GA4 property); GA4's Hostname dimension separates them.
const hosts={type:'MATCH_REGEX',parameter:[p('arg0','{{Page Hostname}}'),p('arg1','^cubetwin\\.(ev\\.engineer|gamyaa\\.in)$')]};
const trigger = [{triggerId:'1000',name:'CT - Approved application events',type:'CUSTOM_EVENT',customEventFilter:[eq('{{_event}}','ct_event')],filter:[eq('{{CT - Consent}}','granted'),hosts,{type:'MATCH_REGEX',parameter:[p('arg0','{{CT - Event name}}'),p('arg1',`^(${events.join('|')})$`)]}]},
{triggerId:'1001',name:'CT - Identity changed',type:'CUSTOM_EVENT',customEventFilter:[eq('{{_event}}','ct_identity')],filter:[eq('{{CT - Consent}}','granted'),hosts]}];
const consentSettings={consentStatus:'NEEDED',consentType:{type:'LIST',list:[{type:'TEMPLATE',value:'analytics_storage'}]}};
const settings={send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:'{{CT - page_location}}',page_referrer:'{{CT - page_referrer}}',page_title:'{{CT - page_title}}',user_id:'{{CT - User ID}}'};
const tag=[{tagId:'1000',name:'CT - Google tag (manual views)',type:'googtag',parameter:[p('tagId','G-11F1WR76KG'),table('configSettingsTable',settings)],tagFiringOption:'ONCE_PER_LOAD',consentSettings},
{tagId:'1001',name:'CT - GA4 approved events',type:'gaawe',parameter:[p('measurementIdOverride','G-11F1WR76KG'),p('eventName','{{CT - Event name}}'),p('sendEcommerceData','false','BOOLEAN'),p('enhancedUserId','false','BOOLEAN'),table('eventSettingsTable',Object.fromEntries([...params.map(k=>[k,`{{CT - ${k}}}`]),['user_id','{{CT - User ID}}']]))],firingTriggerId:['1000'],setupTag:[{tagName:'CT - Google tag (manual views)',stopOnSetupFailure:true}],tagFiringOption:'ONCE_PER_EVENT',consentSettings},
{tagId:'1002',name:'CT - Google identity update (no view)',type:'googtag',parameter:[p('tagId','G-11F1WR76KG'),table('configSettingsTable',settings)],firingTriggerId:['1001'],tagFiringOption:'ONCE_PER_EVENT',consentSettings}];
const out={exportFormatVersion:2,containerVersion:{name:'CubeTwin consent-gated analytics draft',container:{publicId:'GTM-KWCW77PM',name:'CubeTwin analytics draft',usageContext:['WEB']},tag,trigger,variable,builtInVariable:[{type:'PAGE_HOSTNAME',name:'Page Hostname'},{type:'EVENT',name:'Event'}]}};
writeFileSync('documentation/analytics/gtm-container-draft.json',JSON.stringify(out,null,2)+'\n');
console.log(`${events.length} allowed events; ${variable.length} variables; ${tag.length} tags. Draft only; no remote changes.`);
