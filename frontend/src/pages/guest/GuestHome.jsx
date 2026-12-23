import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import BrandMark from "../../components/common/BrandMark";
import ThemeToggle from "../../components/guest/ThemeToggle";
import GuestFooter from "../../components/guest/GuestFooter";
import { useTheme } from "../../hooks/useTheme";

const pricingPlans = [
  {
    name: "Free",
    price: "₹0",
    period: "/month",
    label: "For exploring Interviqo",
    description: "A simple starting point for teams evaluating the platform.",
    features: [
      "1 company workspace",
      "Basic candidate management",
      "Core interview workflow",
    ],
  },
  {
    name: "Starter",
    price: "₹999",
    period: "/month",
    label: "For growing teams",
    description:
      "Core recruitment and interview capabilities for smaller teams.",
    features: [
      "Everything in Free",
      "Job management",
      "Team collaboration",
      "Interview scheduling",
    ],
  },
  {
    name: "Professional",
    price: "₹2,499",
    period: "/month",
    label: "For active hiring teams",
    description:
      "A broader workflow for teams running regular recruitment operations.",
    featured: true,
    features: [
      "Everything in Starter",
      "Advanced interview workflow",
      "AI-assisted features",
      "Hiring analytics",
    ],
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "contact sales",
    label: "For larger organizations",
    description:
      "A configurable platform experience for larger hiring operations.",
    features: [
      "Everything in Professional",
      "Custom configuration",
      "Platform support",
      "Flexible subscription",
    ],
  },
];

const features = [
  {
    number: "01",
    title: "Centralized hiring workflow",
    text: "Manage jobs, candidates, interviews and evaluations from one connected platform.",
  },
  {
    number: "02",
    title: "Real-time interviews",
    text: "Give interviewers and candidates a focused workspace for every interview stage.",
  },
  {
    number: "03",
    title: "AI-assisted recruitment",
    text: "Use AI to analyze resumes, support interview workflows and generate useful insights.",
  },
  {
    number: "04",
    title: "Role-based access",
    text: "Keep platform, company, recruiter, interviewer and candidate experiences separated.",
  },
  {
    number: "05",
    title: "Hiring analytics",
    text: "Understand recruitment activity through clear operational and interview insights.",
  },
  {
    number: "06",
    title: "Multi-company platform",
    text: "Support multiple organizations with isolated company-level workflows and data.",
  },
];

function GuestHome() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const scrollToSection = (id) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className={`iq-guest ${isDark ? "iq-theme-dark" : ""}`}>
      <header className="iq-guest-navbar">
        <Link
          to="/"
          className="iq-navbar-brand-button"
          onClick={() => {
            window.scrollTo({
              top: 0,
              behavior: "smooth",
            });
          }}
          aria-label="Interviqo home"
        >
          <BrandMark />
        </Link>

        <nav className={`iq-guest-nav-links ${menuOpen ? "open" : ""}`}>
          <button onClick={() => scrollToSection("about")}>About</button>
          <button onClick={() => scrollToSection("features")}>Features</button>
          <button onClick={() => scrollToSection("pricing")}>Pricing</button>
          <button onClick={() => scrollToSection("contact")}>Contact</button>
        </nav>

        <div className="iq-guest-nav-actions">
          <ThemeToggle
            isDark={isDark}
            onToggle={toggleTheme}
          />
          <button
            className="iq-btn iq-btn-primary iq-nav-signin"
            onClick={() => navigate("/login")}
          >
            Sign in
          </button>
          <button
            className="iq-mobile-nav-toggle"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label="Open navigation"
          >
            ☰
          </button>
        </div>
      </header>

      <main>
        <section className="iq-guest-hero" id="platform">
          <div className="iq-hero-grid-glow" />
          <div className="iq-guest-hero-content">
            <div className="iq-hero-kicker">
              <span /> AI-powered real-time interview platform
            </div>
            <h1>
              Turn every interview into a <span>better hiring decision.</span>
            </h1>
            <p>
              Interviqo connects companies, recruiters, interviewers and
              candidates in one intelligent recruitment workspace.
            </p>
            <div className="iq-guest-actions">
              <button
                className="iq-btn iq-btn-primary iq-btn-large"
                onClick={() => navigate("/login")}
              >
                Sign in to Interviqo <span>→</span>
              </button>
              <button
                className="iq-btn iq-btn-secondary iq-btn-large"
                onClick={() => scrollToSection("features")}
              >
                Explore platform
              </button>
            </div>
            <div className="iq-hero-trust-row">
              <span>Multi-company ready</span>
              <span>Role-based access</span>
              <span>AI-ready workflow</span>
            </div>
          </div>

          <div className="iq-hero-dashboard-card">
            <div className="iq-preview-top">
              <div>
                <span className="iq-preview-dot" />
                <span className="iq-preview-dot" />
                <span className="iq-preview-dot" />
              </div>
              <span>Interviqo Workspace</span>
            </div>
            <div className="iq-preview-header">
              <div>
                <small>Recruitment overview</small>
                <strong>Hiring command center</strong>
              </div>
              <span className="iq-preview-badge">LIVE</span>
            </div>
            <div className="iq-preview-stats">
              <div>
                <small>Open jobs</small>
                <strong>12</strong>
                <span>+3 this month</span>
              </div>
              <div>
                <small>Candidates</small>
                <strong>284</strong>
                <span>+14.8%</span>
              </div>
              <div>
                <small>Interviews</small>
                <strong>68</strong>
                <span>+11.2%</span>
              </div>
              <div>
                <small>AI insights</small>
                <strong>86%</strong>
                <span>Profile match</span>
              </div>
            </div>
            <div className="iq-preview-chart">
              <div className="iq-chart-head">
                <span>Interview activity</span>
                <span>Last 30 days</span>
              </div>
              <div className="iq-chart-bars">
                <i style={{ height: "34%" }} />
                <i style={{ height: "52%" }} />
                <i style={{ height: "42%" }} />
                <i style={{ height: "68%" }} />
                <i style={{ height: "58%" }} />
                <i style={{ height: "84%" }} />
                <i style={{ height: "74%" }} />
                <i style={{ height: "94%" }} />
              </div>
            </div>
          </div>
        </section>

        <section className="iq-about-section iq-section-shell" id="about">
          <div className="iq-section-label">ABOUT INTERVIQO</div>
          <div className="iq-about-grid">
            <div>
              <h2>
                A connected interview platform for the complete hiring journey.
              </h2>
            </div>
            <div>
              <p>
                Interviqo is designed as a multi-company interview and
                recruitment platform where every role gets the tools it
                needs—from platform administration to candidate participation.
              </p>
              <p>
                Instead of separating jobs, candidates, interviews and
                evaluations across different systems, Interviqo brings the
                workflow together so teams can move from application to decision
                with less friction.
              </p>
            </div>
          </div>
          <div className="iq-about-pillars">
            <div>
              <strong>01</strong>
              <span>One workspace</span>
            </div>
            <div>
              <strong>02</strong>
              <span>Connected teams</span>
            </div>
            <div>
              <strong>03</strong>
              <span>AI-assisted decisions</span>
            </div>
            <div>
              <strong>04</strong>
              <span>Secure role access</span>
            </div>
          </div>
        </section>

        <section
          className="iq-features-section iq-dark-section iq-section-shell"
          id="features"
        >
          <div className="iq-section-heading iq-dark-heading">
            <div className="iq-section-label">PLATFORM FEATURES</div>
            <h2>Everything needed to run a modern interview process.</h2>
            <p>
              Designed around the real workflow between hiring teams,
              interviewers and candidates.
            </p>
          </div>
          <div className="iq-feature-grid">
            {features.map((feature) => (
              <article className="iq-feature-card-v2" key={feature.number}>
                <span>{feature.number}</span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
                <div className="iq-feature-arrow">↗</div>
              </article>
            ))}
          </div>
        </section>

        <section className="iq-pricing-section iq-section-shell" id="pricing">
          <div className="iq-section-heading">
            <div className="iq-section-label">SUBSCRIPTION & PRICING</div>
            <h2>Plans that can grow with your hiring operation.</h2>
            <p>
              Demo pricing is shown below for the current product build. Final
              limits, billing and plan entitlements can be configured by the
              platform owner before launch.
            </p>
          </div>
          <div className="iq-pricing-grid">
            {pricingPlans.map((plan) => (
              <article
                className={`iq-pricing-card ${plan.featured ? "featured" : ""}`}
                key={plan.name}
              >
                {plan.featured && (
                  <div className="iq-pricing-featured-label">
                    RECOMMENDED FOR GROWING TEAMS
                  </div>
                )}
                <div className="iq-pricing-top">
                  <span>{plan.name}</span>
                  <small>{plan.label}</small>
                </div>
                <p>{plan.description}</p>
                <div className="iq-pricing-price">
                  {plan.price}
                  <small>{plan.period}</small>
                </div>
                <ul>
                  {plan.features.map((item) => (
                    <li key={item}>
                      <span>✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
                <button
                  className={`iq-btn ${plan.featured ? "iq-btn-primary" : "iq-btn-secondary"}`}
                  onClick={() => scrollToSection("contact")}
                >
                  {plan.name === "Free" ? "Get started" : "Contact us"}
                </button>
              </article>
            ))}
          </div>
        </section>

        <section
          className="iq-contact-section iq-dark-section iq-section-shell"
          id="contact"
        >
          <div className="iq-contact-card">
            <div>
              <div className="iq-section-label">CONTACT INTERVIQO</div>
              <h2>Ready to discuss your hiring workflow?</h2>
              <p>
                For company onboarding, subscriptions, platform access and
                business enquiries, contact the Interviqo owner.
              </p>
            </div>
            <div className="iq-contact-details">
              <div>
                <span>Email</span>
                <strong>support@interviqo.com</strong>
                {/* <small>Demo contact — replace before production launch.</small> */}
              </div>
              <div>
                <span>Business enquiries</span>
                <strong>+91 79 4000 1234</strong>
                <small>Surat, Gujarat, India</small>
              </div>
              <button
                className="iq-btn iq-btn-light"
                onClick={() => navigate("/login")}
              >
                Sign in to your workspace →
              </button>
            </div>
          </div>
        </section>
      </main>

      <GuestFooter />
    </div>
  );
}

export default GuestHome;
