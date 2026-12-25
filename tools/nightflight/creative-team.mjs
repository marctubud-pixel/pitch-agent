import {runCreativeTeamAI} from './creative-team-ai.mjs';
export async function runTeamProject(input){
  const result=await runCreativeTeamAI({...input,includeScenes:true});
  const {publishTeam}=await import('./creative-team-publication.mjs');
  return publishTeam(input,result);
}
