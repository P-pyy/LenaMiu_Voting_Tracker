interface LeaderboardSkeletonProps {
  label: string
}

export default function LeaderboardSkeleton({ label }: LeaderboardSkeletonProps) {
  return (
    <div className="leaderboard-loading-skeleton" role="status" aria-label={label}>
      <div className="leaderboard-podium" aria-hidden="true">
        {(['second', 'first', 'third'] as const).map((placement) => (
          <div
            className={`podium-member podium-member--${placement} leaderboard-skeleton-podium-member`}
            key={placement}
          >
            <span className="leaderboard-skeleton-crown ui-skeleton-block" />
            <span className="podium-avatar ui-skeleton-block" />
            <span className="podium-base leaderboard-skeleton-podium-base">
              <span className="ui-skeleton-block" />
              <span className="ui-skeleton-block" />
            </span>
          </div>
        ))}
      </div>

      <section className="leaderboard-table-panel">
        <div className="leaderboard-toolbar" aria-hidden="true">
          <div className="leaderboard-metrics leaderboard-skeleton-metrics">
            {['overall', 'tbo', 'line', 'submitted'].map((metric) => (
              <span className="ui-skeleton-block" key={metric} />
            ))}
          </div>
          <span className="leaderboard-period leaderboard-skeleton-period ui-skeleton-block" />
        </div>

        <div className="leaderboard-table-wrap">
          <div className="leaderboard-skeleton-table" aria-hidden="true">
            <div className="leaderboard-skeleton-table-row is-header">
              {Array.from({ length: 6 }, (_, index) => (
                <span className="ui-skeleton-block" key={index} />
              ))}
            </div>
            {Array.from({ length: 6 }, (_, row) => (
              <div className="leaderboard-skeleton-table-row" key={row}>
                {Array.from({ length: 6 }, (_, column) => (
                  <span className="ui-skeleton-block" key={column} />
                ))}
              </div>
            ))}
          </div>

          <ol
            className="leaderboard-mobile-list leaderboard-skeleton-mobile-list"
            aria-hidden="true"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <li className="leaderboard-mobile-row" key={index}>
                <span className="leaderboard-skeleton-rank ui-skeleton-block" />
                <span className="leaderboard-row-avatar ui-skeleton-block" />
                <span className="leaderboard-skeleton-mobile-member">
                  <span className="ui-skeleton-block" />
                  <span className="ui-skeleton-block" />
                </span>
                <span className="leaderboard-skeleton-mobile-total ui-skeleton-block" />
              </li>
            ))}
          </ol>
        </div>

        <footer className="leaderboard-footer" aria-hidden="true">
          <span className="leaderboard-skeleton-footer-copy ui-skeleton-block" />
          <span className="leaderboard-skeleton-footer-controls ui-skeleton-block" />
        </footer>
      </section>
    </div>
  )
}
