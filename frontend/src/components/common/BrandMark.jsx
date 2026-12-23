import { useId } from "react";

function BrandMark({ showText = true, compact = false, textColor, className = "" }) {
  const gradientId = useId();

  return (
    <span
      className={`iq-brand ${compact ? "iq-brand-compact" : ""} ${className}`.trim()}
      aria-label="Interviqo"
    >
      <svg
        className="iq-brand-symbol"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="7"
            y1="7"
            x2="42"
            y2="43"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#8B5CF6" />
            <stop offset="0.55" stopColor="#6366F1" />
            <stop offset="1" stopColor="#4F46E5" />
          </linearGradient>
        </defs>

        {/* Main rounded brand shape */}
        <rect
          x="4"
          y="4"
          width="40"
          height="40"
          rx="13"
          fill={`url(#${gradientId})`}
        />

        {/* i dot */}
        <circle cx="18.5" cy="15.5" r="2.2" fill="white" />

        {/* i stem */}
        <rect x="16.2" y="20" width="4.6" height="14" rx="2.3" fill="white" />

        {/* q / conversation shape */}
        <path
          d="M30.2 19.2C25.95 19.2 22.5 22.65 22.5 26.9C22.5 31.15 25.95 34.6 30.2 34.6C32.05 34.6 33.75 33.95 35.05 32.85L38.8 36.55V27.1C38.8 22.74 35.4 19.2 30.2 19.2Z"
          fill="white"
        />

        {/* q inner dots */}
        <circle cx="28.2" cy="26.8" r="1.35" fill="#6366F1" />
        <circle cx="32.5" cy="26.8" r="1.35" fill="#6366F1" />
      </svg>

      {showText && (
        <span
          className="iq-brand-text"
          style={textColor ? { color: textColor } : undefined}
        >
          Interviqo
        </span>
      )}
    </span>
  );
}

export default BrandMark;
