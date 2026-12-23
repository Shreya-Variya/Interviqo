import { Link } from "react-router-dom";
import BrandMark from "../common/BrandMark";

function GuestFooter() {
  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <footer className="iq-guest-footer">
      <div className="iq-guest-footer-main">
        <div className="iq-footer-brand-column">
          <BrandMark />
          <p>
            Interviqo brings jobs, candidates, interviews and evaluations into
            one structured hiring workspace for modern teams.
          </p>
          {/* <div className="iq-footer-demo-badge">DEMO CONTACT DETAILS</div> */}
        </div>

        <div>
          <h4>Platform</h4>
          <button onClick={() => scrollToSection("about")}>About</button>
          <button onClick={() => scrollToSection("features")}>Features</button>
          <button onClick={() => scrollToSection("pricing")}>Pricing</button>
        </div>

        <div>
          <h4>Company</h4>
          <button onClick={() => scrollToSection("contact")}>Contact</button>
          <Link to="/login">Sign in</Link>
        </div>

        <div className="iq-footer-contact">
          <h4>Contact</h4>
          <p>For onboarding, subscriptions and platform support.</p>
          <a href="mailto:hello@interviqo.demo">support@interviqo.com</a>
          <a href="tel:+917940001234">+91 79 4000 1234</a>
          <span>Surat, Gujarat, India</span>
        </div>
      </div>

      <div className="iq-guest-footer-bottom">
        <span>
          © {new Date().getFullYear()} Interviqo. All rights reserved.
        </span>
        <span>Real-time interviews · Intelligent hiring · One workspace</span>
      </div>
    </footer>
  );
}

export default GuestFooter;
