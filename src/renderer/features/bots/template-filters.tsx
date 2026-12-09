import {useBotTypes} from './api';
import type {BotConfigInput} from '@shared/bot-config';
import {Field} from './common';
export type BotFilter={workTypeId:string;model:string};
export const emptyBotFilter=():BotFilter=>({workTypeId:'',model:''});
export const matchesBotFilter=(config:BotConfigInput,filter:BotFilter)=>
  (!filter.workTypeId||config.workTypeIds.includes(filter.workTypeId))&&(!filter.model||config.model.model===filter.model);
export function BotTemplateFilters({configs,filter,change}:{configs:readonly BotConfigInput[];filter:BotFilter;change:(filter:BotFilter)=>void}){
  const types=useBotTypes(),models=[...new Set(configs.map(c=>c.model.model))].sort();
  return <div className="wy-bot-filter-pair">
    <Field label="工作类型筛选"><select aria-label="工作类型筛选" value={filter.workTypeId} onChange={e=>change({...filter,workTypeId:e.target.value})}>
      <option value="">全部工作类型</option>{types.data?.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}</select></Field>
    <Field label="模型筛选"><select aria-label="模型筛选" value={filter.model} onChange={e=>change({...filter,model:e.target.value})}>
      <option value="">全部模型</option>{models.map(model=><option key={model} value={model}>{model}</option>)}</select></Field>
  </div>;
}
