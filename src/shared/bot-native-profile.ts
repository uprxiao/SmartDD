import {z} from 'zod';
import {botModelBindingSchema} from './bot-config';
export const botNativeProfileTargetSchema=botModelBindingSchema.options[0];
export const botNativeProfileProbeSchema=z.object({target:botNativeProfileTargetSchema,requestId:z.string().uuid()}).strict();
export type BotNativeProfileTarget=z.infer<typeof botNativeProfileTargetSchema>;
