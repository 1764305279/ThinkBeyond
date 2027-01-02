// An explicit release, even a malformed one, must never fall back to a local game.
export function gameRoute({ releaseId, game }) {
  return releaseId != null ? { kind: 'cloud', releaseId } : { kind: 'local', game }
}

export function readRoute(url) {
  const query = url.searchParams
  return gameRoute({
    releaseId: query.get('release') ?? query.get('releaseId') ?? url.pathname.match(/^\/play\/(.+)$/)?.[1],
    game: query.get('game')
  })
}
