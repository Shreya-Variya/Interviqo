import { Link } from "react-router-dom";

function UpcomingInterviewsCard({ interviews = [], loading }) {
  if (loading) {
    return (
      <div className="iq-card p-4 mb-4">
        <div className="placeholder-glow">
          <div className="placeholder col-6 mb-3" style={{ height: "20px" }} />
          <div className="placeholder col-12 mb-2" style={{ height: "60px" }} />
        </div>
      </div>
    );
  }

  const getTypeBadge = (type) => {
    switch (type) {
      case "ONLINE":
        return <span className="badge bg-primary-subtle text-primary border border-primary-subtle">Online Video</span>;
      case "IN_PERSON":
        return <span className="badge bg-info-subtle text-info border border-info-subtle">In Person</span>;
      case "PHONE":
        return <span className="badge bg-secondary-subtle text-secondary border">Phone Call</span>;
      default:
        return <span className="badge bg-light text-dark">{type}</span>;
    }
  };

  return (
    <div className="iq-card p-4 mb-4">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-cand-mobile-card-header">
        <div className="d-flex align-items-center gap-2">
          <div
            className="rounded-circle bg-warning bg-opacity-10 text-warning d-flex align-items-center justify-content-center"
            style={{ width: "36px", height: "36px" }}
          >
            <i className="bi bi-calendar-check fs-5" />
          </div>
          <div>
            <h3 className="h6 fw-bold mb-0">Scheduled Interview Rounds</h3>
            <p className="text-secondary small mb-0">Upcoming live sessions and meetings</p>
          </div>
        </div>

        <Link
          to="/candidate/interviews"
          className="btn btn-sm btn-outline-secondary"
          style={{ fontSize: "12px" }}
        >
          View Full Schedule
        </Link>
      </div>

      {interviews.length === 0 ? (
        <div className="p-4 text-center bg-light rounded border border-dashed">
          <i className="bi bi-calendar-x text-secondary fs-2 d-block mb-2" />
          <div className="fw-semibold text-dark small mb-1">No Upcoming Interviews</div>
          <div className="text-secondary small">
            When recruiters schedule an interview round for your applications, details and meeting links will appear here.
          </div>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {interviews.map((iv) => {
            const schedDate = new Date(iv.scheduledAt);
            const timeStr = schedDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            const dateStr = schedDate.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

            return (
              <div key={iv._id} className="p-3 bg-light rounded border">
                <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-2">
                  <div>
                    <div className="d-flex align-items-center gap-2 mb-1 iq-cand-mobile-wrap">
                      <span className="fw-bold text-dark">{iv.title}</span>
                      {getTypeBadge(iv.interviewType)}
                      {iv.status === "IN_PROGRESS" && (
                        <span className="badge bg-danger animate-pulse">Live Now</span>
                      )}
                    </div>
                    <div className="text-secondary small">
                      {iv.job?.title || "Role"} • {iv.company?.name || "Company"}
                    </div>
                  </div>

                  {/* Join Room or Meeting CTA */}
                  <div className="iq-cand-mobile-full-btn">
                    {iv.canJoin ? (
                      iv.roomId ? (
                        <Link
                          to={`/interviews/${iv._id}/room`}
                          className="btn btn-sm btn-success d-flex align-items-center gap-1 shadow-sm"
                        >
                          <i className="bi bi-camera-video-fill" />
                          <span>Join Interview Room</span>
                        </Link>
                      ) : iv.meetingLink ? (
                        <a
                          href={iv.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-sm btn-success d-flex align-items-center gap-1 shadow-sm"
                        >
                          <i className="bi bi-box-arrow-up-right" />
                          <span>Join Meeting</span>
                        </a>
                      ) : (
                        <span className="badge bg-secondary">Awaiting Meeting Link</span>
                      )
                    ) : (
                      <span className="badge bg-light text-secondary border">
                        Join opens 15m before start
                      </span>
                    )}
                  </div>
                </div>

                {/* Details row */}
                <div className="row g-2 pt-2 border-top text-secondary small" style={{ fontSize: "12px" }}>
                  <div className="col-12 col-sm-4 d-flex align-items-center gap-1">
                    <i className="bi bi-calendar3 text-primary" />
                    <span>{dateStr}</span>
                  </div>
                  <div className="col-12 col-sm-4 d-flex align-items-center gap-1">
                    <i className="bi bi-clock text-primary" />
                    <span>{timeStr} ({iv.duration || 45} mins)</span>
                  </div>
                  <div className="col-12 col-sm-4 d-flex align-items-center gap-1">
                    <i className="bi bi-globe text-primary" />
                    <span>{iv.timezone || "Asia/Kolkata"}</span>
                  </div>
                </div>

                {/* Instructions snippet if present */}
                {iv.instructions && (
                  <div className="mt-2 p-2 bg-white rounded border small text-secondary">
                    <span className="fw-semibold text-dark">Instructions: </span>
                    {iv.instructions}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default UpcomingInterviewsCard;
