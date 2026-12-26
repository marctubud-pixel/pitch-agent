import type {Artifact, Project} from '../apps/workbench-preview/nightflight/src/live';

export function proposalDownloadLabel(p: Project, file: Artifact, historical?: boolean): '内审稿' | '定稿';
export function proposalDownloadName(p: Project, file: Artifact, historical?: boolean): string;
