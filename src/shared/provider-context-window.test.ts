import { expect, it } from 'vitest';
import { contextWindowInput, contextWindowSourceLabel, effectiveContextWindow, formatContextWindow, parseContextWindowInput } from './provider-context-window';

it.each([
  ['128',128000],['128K',128000],['1m',1000000],['1.5M',1500000],['1048576T',1048576],['1048.576K',1048576],
  ['1T',1],[' 256 k ',256000],['9007199254740991T',Number.MAX_SAFE_INTEGER],
] as const)('parses %s as exact tokens', (input, tokens)=>expect(parseContextWindowInput(input)).toBe(tokens));

it.each(['','0','-1K','1.1T','1e6','1.0000001M','9007199254740992T','x','1MM'])('rejects invalid input %s',input=>expect(parseContextWindowInput(input)).toBeNull());

it('retains exact unknown/default, auto, preset and manual values through formatting and editing',()=>{
  expect(effectiveContextWindow({contextWindow:null})).toBe(128000);
  expect(contextWindowSourceLabel({contextWindow:null})).toContain('默认');
  expect(formatContextWindow(1048576)).toBe('1M');
  expect(parseContextWindowInput(contextWindowInput(1048576))).toBe(1048576);
  expect(formatContextWindow(1500000)).toBe('1.5M');
  expect(effectiveContextWindow({contextWindow:1048576,contextWindowOverride:1000000})).toBe(1000000);
  expect(effectiveContextWindow({contextWindow:1048576,contextWindowOverride:null})).toBe(1048576);
});

it('distinguishes conflicting total declarations and only accepts protocol input limits',async()=>{
  const {directoryContextWindow}=await import('./provider-context-window');
  expect(directoryContextWindow({context_window:256000,context_length:128000},'responses')).toEqual({contextWindow:128000,contextWindowSource:'catalog'});
  expect(directoryContextWindow({context_window:'1000000',context_length:-1,max_input_tokens:200000},'responses')).toEqual({contextWindow:null});
  expect(directoryContextWindow({max_input_tokens:200000,max_tokens:1000},'anthropic')).toEqual({contextWindow:200000,contextWindowSource:'input-limit'});
});
