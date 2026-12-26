import {proposalDownloadLabel, proposalDownloadName} from '../../../../../shared/nightflight-download.mjs';
import {safeURL, type Artifact, type Project} from '../live';

export function proposalDownload(p: Project, file: Artifact, historical = false) {
  const name = proposalDownloadName(p, file, historical);
  const label = proposalDownloadLabel(p, file, historical);
  const href = file.url?.trim() && safeURL(file.url);
  if (historical && href) {
    const url = new URL(href);
    url.searchParams.set('history', '1');
    return {name, label, href: url.href};
  }
  return {name, label, href};
}
