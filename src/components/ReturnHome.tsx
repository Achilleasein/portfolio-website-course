import React from "react";
import { useNavigate } from "react-router-dom";
import "styles/landing_page.css";

interface ReturnHomeProps {
  to?: string; // where the button goes (home by default)
  label?: string;
}

// Fade-in and hover/press scaling are plain CSS (returnbutton.css). This used
// to need framer-motion, a ~34 KB gzipped download for one button.
const ReturnHome: React.FC<ReturnHomeProps> = ({ to = "/", label = "Return to Home" }) => {
  const navigate = useNavigate();

  return (
    <div className="return-home">
      <button onClick={() => navigate(to)} className="return-button">
        {label}
      </button>
    </div>
  );
};

export default ReturnHome;
