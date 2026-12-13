import type {CodexAppServerInstance} from './codex-app-server';
import type {DriverOpenOptions, TurnInput} from '../driver';

export interface WriterFixtureScope {
  profileId:string;
  configPath:string;
  configDigest:string;
  executableDigest:string;
  cwd:string;
  writableRoots:string[];
  filesystem:Record<string,'read'|'write'|'deny'>;
  sourceHash:string;
  receiptDigest:string;
  commandDigest:string;
}

export function writerOpenOptions(options:DriverOpenOptions,scope:WriterFixtureScope):DriverOpenOptions{
  return {...options,codexCliPermissions:scope.profileId,nativeGitAuthor:{
    receiptDigest:scope.receiptDigest,commandDigest:scope.commandDigest,
    codex:{profile:scope.profileId,configSha256:scope.configDigest,filesystem:Object.freeze({...scope.filesystem})},
  }};
}

export function prepareWriterTurn(driver:CodexAppServerInstance,{clientInputId,model,effort,tier}:TurnInput){
  return driver.prepareNativeGitAuthorTurn({clientInputId,model,effort,tier});
}
