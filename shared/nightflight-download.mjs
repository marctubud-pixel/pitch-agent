// The service revalidates the active delivery. A historical link may point
// to the same stored bytes as an accepted edition, but never inherits it.
export function proposalDownloadLabel(p, file, historical = false) {
  if (historical || file.kind !== 'pptx' || p?.stage !== 'final' || p.status !== 'done' ||
      p.delivery?.state !== 'accepted' || p.delivery.cleared !== true) return '内审稿';
  const matches = p.artifacts.filter(a => a.kind === 'pptx' && a.name === file.name);
  if (matches.length !== 1 || !file.url || matches[0].url !== file.url || matches[0].stage !== file.stage) return '内审稿';
  const {focus, creativeTeam: team, finalReview: review} = p;
  if (focus) {
    const book = focus.result?.book;
    return p.fullProposal && focus.state === 'accepted' && book?.key === focus.key && book?.pptx === file.name
      ? '定稿' : '内审稿';
  }
  if (file.stage !== 'layout') return '内审稿';
  if (p.fullProposal) {
    return team?.audit?.refined && !team.audit.blocked && team.routes?.length === 3 &&
      team.routes.some(route => route.pptx === file.name) ? '定稿' : '内审稿';
  }
  return !team && review?.outcome === 'ready' && review.auditComplete && review.acceptedAt &&
    !review.blockingPages?.length && review.pptx === file.name ? '定稿' : '内审稿';
}

export function proposalDownloadName(p, file, historical = false) {
  if (file.kind !== 'pptx') return file.name;
  const original = file.name.replace(/^(?:【(?:内审稿|定稿)】)+/u, '');
  return '【' + proposalDownloadLabel(p, file, historical) + '】' + original;
}
