import {z} from 'zod';
import {botCanonicalDigest} from './content-store';
import {pythonContainerRecipeSchema,pythonObserverRecipeSchema,pythonRuntimeId,runApprovedPythonObservation,runApprovedPythonVerification,type PythonSourceReader} from './software-python-container';
import {runApprovedNodeVerification,softwareVerificationRuntimeId as nodeRuntimeId,trustedNodeRecipeSchema,type SoftwareVerificationEnvironment} from './software-test-runner';

export const softwareVerificationRecipeSchema=z.union([trustedNodeRecipeSchema,pythonContainerRecipeSchema,pythonObserverRecipeSchema]);
export type SoftwareVerificationRecipe=z.infer<typeof softwareVerificationRecipeSchema>;
type Runtime=Pick<z.infer<typeof trustedNodeRecipeSchema>,'node'|'executableDigest'|'libraries'>|Pick<z.infer<typeof pythonContainerRecipeSchema>|z.infer<typeof pythonObserverRecipeSchema>,'runtime'|'image'>;

export function softwareVerificationRequiresPrivateCwd(recipe:Pick<z.infer<typeof trustedNodeRecipeSchema>,'workingDirectory'>|{runtime:string}){
  return !('runtime' in recipe)&&recipe.workingDirectory==='private-scratch';
}

export function softwareVerificationRuntimeId(recipe:Runtime){
  return 'runtime' in recipe?pythonRuntimeId(recipe.runtime):nodeRuntimeId(recipe);
}

export function softwareVerificationEnvironmentReceipt(recipe:Runtime,observed:SoftwareVerificationEnvironment){
  const id=softwareVerificationRuntimeId(recipe);
  return {id,digest:botCanonicalDigest({runtimeDigest:id.slice('software-runtime:'.length),observed})};
}

export function runApprovedSoftwareVerification(root:string,ref:Parameters<typeof runApprovedNodeVerification>[1],
  recipe:SoftwareVerificationRecipe,signal:AbortSignal,environmentDigest:string,read?:PythonSourceReader,
){
  if(!('runtime' in recipe))return runApprovedNodeVerification(root,ref,recipe,signal,environmentDigest);
  if(recipe.runtime==='python-container')return runApprovedPythonVerification(root,ref,recipe,signal,environmentDigest);
  if(!read)throw Error('独立验证缺当前 Work 的冻结源文件读取权限');
  return runApprovedPythonObservation(root,ref,recipe,signal,environmentDigest,read);
}
