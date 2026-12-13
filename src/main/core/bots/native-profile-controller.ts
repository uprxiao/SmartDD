import type {IpcMainInvokeEvent} from 'electron';
import type {z} from 'zod';
import {createScopedRPCController} from '@shared/ipc/rpc';
import type {botNativeProfileTargetSchema,botNativeProfileProbeSchema} from '@shared/bot-native-profile';
import type {NativeProfileQualificationService} from './native-profile-qualification';
export function createNativeProfileController(service:NativeProfileQualificationService,trusted:(event:IpcMainInvokeEvent)=>boolean){
  const check=(event:IpcMainInvokeEvent)=>{if(!trusted(event))throw Error('仅可信主界面可请求原生资格验证');};
  return createScopedRPCController({
    status:(event,target:z.input<typeof botNativeProfileTargetSchema>)=>{check(event);return service.statusForRenderer(target);},
    start:(event,input:z.input<typeof botNativeProfileProbeSchema>)=>{check(event);return service.start(input);},
    receipt:(event,input:z.input<typeof botNativeProfileProbeSchema>)=>{check(event);return service.receipt(input);},
    authorStatus:(event,target:z.input<typeof botNativeProfileTargetSchema>)=>{check(event);return service.authorStatus(target);},
    startAuthor:(event,input:z.input<typeof botNativeProfileProbeSchema>)=>{check(event);return service.startAuthor(input);},
    authorReceipt:(event,input:z.input<typeof botNativeProfileProbeSchema>)=>{check(event);return service.authorReceipt(input);},
  });
}
