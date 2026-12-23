function CandidateStageFunnel({ funnel = [], statusDistribution = [] }) {
  const maxFunnel = Math.max(...funnel.map((f) => f.count || 0), 1);

  return (
    <div className="row g-4 mb-4">
      {/* Recruitment Stage Progression Funnel */}
      <div className="col-12 col-lg-6">
        <div className="iq-card p-4 h-100">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <div>
              <h3 className="h6 fw-bold mb-0 text-dark">Recruitment Stage Funnel</h3>
              <p className="text-secondary small mb-0">Progression across hiring checkpoints</p>
            </div>
            <i className="bi bi-funnel text-primary fs-5" />
          </div>

          <div className="d-flex flex-column gap-3">
            {funnel.map((item, idx) => {
              const pct = Math.round(((item.count || 0) / maxFunnel) * 100);
              return (
                <div key={idx}>
                  <div className="d-flex justify-content-between small mb-1">
                    <span className="fw-semibold text-dark">{item.stage}</span>
                    <span className="text-secondary">{item.count}</span>
                  </div>
                  <div className="progress" style={{ height: "7px", borderRadius: "4px" }}>
                    <div
                      className={`progress-bar ${
                        idx === 0
                          ? "bg-secondary"
                          : idx === 1
                          ? "bg-info"
                          : idx === 2
                          ? "bg-primary"
                          : idx === 3
                          ? "bg-warning"
                          : "bg-success"
                      }`}
                      role="progressbar"
                      style={{ width: `${pct}%`, transition: "width 0.4s ease" }}
                      aria-valuenow={pct}
                      aria-valuemin="0"
                      aria-valuemax="100"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Application Status Distribution */}
      <div className="col-12 col-lg-6">
        <div className="iq-card p-4 h-100">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <div>
              <h3 className="h6 fw-bold mb-0 text-dark">Application Status Distribution</h3>
              <p className="text-secondary small mb-0">Lifetime status shares across all jobs</p>
            </div>
            <i className="bi bi-pie-chart text-info fs-5" />
          </div>

          <div className="d-flex flex-column gap-3">
            {statusDistribution.map((item, idx) => (
              <div key={idx}>
                <div className="d-flex justify-content-between small mb-1">
                  <span className="text-secondary">{item.label}</span>
                  <span className="fw-semibold text-dark">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="progress" style={{ height: "6px", borderRadius: "3px" }}>
                  <div
                    className="progress-bar bg-primary"
                    role="progressbar"
                    style={{ width: `${item.percentage}%` }}
                    aria-valuenow={item.percentage}
                    aria-valuemin="0"
                    aria-valuemax="100"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CandidateStageFunnel;
