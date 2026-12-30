interface VoteResultsSkeletonProps {
  label: string
}

export default function VoteResultsSkeleton({ label }: VoteResultsSkeletonProps) {
  return (
    <div className="results-loading-skeleton" role="status" aria-label={label}>
      <section className="results-summary-card results-skeleton-summary">
        <div className="results-summary-heading" aria-hidden="true">
          <div className="results-skeleton-title">
            <span className="ui-skeleton-block" />
            <span className="ui-skeleton-block" />
          </div>
          <span className="results-skeleton-mascot ui-skeleton-block" />
        </div>
        <div className="results-overview" aria-hidden="true">
          {['lead', 'average', 'rising'].map((metric) => (
            <div className="results-skeleton-metric" key={metric}>
              <span className="ui-skeleton-block" />
              <span className="ui-skeleton-block" />
            </div>
          ))}
        </div>
        <div className="results-vote-links" aria-hidden="true">
          <span className="results-skeleton-action ui-skeleton-block" />
          <span className="results-skeleton-action ui-skeleton-block" />
        </div>
      </section>

      <div className="results-skeleton-filters" aria-hidden="true">
        <span className="ui-skeleton-block" />
        <span className="ui-skeleton-block" />
        <span className="ui-skeleton-block" />
      </div>

      <div className="results-workspace" aria-hidden="true">
        <section className="results-inspector results-skeleton-inspector">
          <div className="results-inspector-top">
            <div className="results-inspector-status">
              <span className="ui-skeleton-block" />
              <span className="ui-skeleton-block" />
              <span className="ui-skeleton-block" />
            </div>
            <span className="results-skeleton-total ui-skeleton-block" />
          </div>
          <span className="results-skeleton-inspector-title ui-skeleton-block" />
          <span className="results-skeleton-leader ui-skeleton-block" />
          <div className="results-skeleton-splits">
            <span className="ui-skeleton-block" />
            <span className="ui-skeleton-block" />
          </div>
          <div className="results-skeleton-table">
            <span className="ui-skeleton-block" />
            <span className="ui-skeleton-block" />
            <span className="ui-skeleton-block" />
            <span className="ui-skeleton-block" />
          </div>
        </section>

        <section className="results-category-list results-skeleton-categories">
          <header>
            <span className="results-skeleton-list-title ui-skeleton-block" />
            <span className="ui-skeleton-block" />
          </header>
          <div className="results-category-rows">
            {Array.from({ length: 9 }, (_, index) => (
              <div className="results-skeleton-category-row" key={index}>
                <span className="ui-skeleton-block" />
                <span className="ui-skeleton-block" />
                <span className="ui-skeleton-block" />
                <span className="ui-skeleton-block" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
