import { useNavigate } from "react-router-dom";

function Unauthorized() {
  const navigate = useNavigate();

  return (
    <div className="iq-centered-page">
      <div className="iq-empty-box">
        <div className="iq-empty-code">403</div>

        <h1 className="h3 mb-2">Access denied</h1>

        <p className="text-secondary small mb-4">
          You don't have permission to access this page.
        </p>

        <button
          type="button"
          className="iq-btn iq-btn-primary"
          onClick={() => navigate(-1)}
        >
          Go back
        </button>
      </div>
    </div>
  );
}

export default Unauthorized;
