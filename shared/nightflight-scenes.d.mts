export type SceneProfile = 'launch'|'festival'|'brand'|'beverage'|'youth'|'present'|'retail';
export type SceneId = 'phone'|'metro'|'elevator'|'mall'|'outdoor'|'highway'|'station'|'airport'|'bus'|'rail'|'studio'
  |'carry'|'use'|'store'|'cooler'|'shelf'|'gifting'|'gift';
export const sceneProfiles: Readonly<Record<SceneProfile,string>>;
export interface SceneInput {
  target:'kv'|'packaging'; brief:string; seed?:string; title?:string; idea?:string; profile?:string;
}
export interface ScenePlan {
  profile:SceneProfile; label:string; reason:string; recommended:SceneId[]; available:SceneId[];
}
export function recommendScenes(input:SceneInput): ScenePlan;
